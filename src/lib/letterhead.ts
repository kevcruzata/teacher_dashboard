import { db, newId, type ClassRecord, type SchoolDetails } from "./db";
import { schoolYearLabel } from "./format";
import { gradeName } from "./plan";

/** The school's own look for the Excel copy: logos, heading, title and color. One for all classes. */

export interface Logo {
  id: string;
  name: string;
  /** A PNG as a data URL, so it fits in a backup. */
  src: string;
  width: number;
  height: number;
}
export interface HeadLine {
  id: string;
  /** Follows the class's school details until the teacher types something else. */
  from?: "region" | "division" | "schoolName" | "municipality";
  text: string;
  bold?: boolean;
  hidden?: boolean;
}
export interface SchoolTemplate {
  id: "template";
  left: Logo[];
  right: Logo[];
  lines: HeadLine[];
  title: string;
  color: ColorId;
  signatures: boolean;
  /** Sheets left out of the file, by the names from 'sheetChoices'. */
  skip?: string[];
}
export type Side = "left" | "right";

export const MAX_LOGOS = 3;
export const MAX_LINES = 8;

/** All dark enough for white text, also on a black and white printer. */
export const COLORS = [
  { id: "green", name: "Hunter green", hex: "355E3B" },
  { id: "navy", name: "Navy blue", hex: "1F3A5F" },
  { id: "maroon", name: "Maroon", hex: "7A2B34" },
  { id: "brown", name: "Brown", hex: "6B4423" },
  { id: "gray", name: "Dark gray", hex: "3D4349" },
] as const;
export type ColorId = (typeof COLORS)[number]["id"];

export const DEFAULT_TEMPLATE: SchoolTemplate = {
  id: "template", left: [], right: [], title: "Class Record", color: "green", signatures: true,
  lines: [
    { id: "republic", text: "Republic of the Philippines" },
    { id: "deped", text: "Department of Education", bold: true },
    { id: "region", from: "region", text: "" },
    { id: "division", from: "division", text: "" },
    { id: "school", from: "schoolName", text: "", bold: true },
    { id: "address", from: "municipality", text: "" },
  ],
};
/** Lines that come with the template can be hidden. Only added ones can be deleted. */
export const isBuiltIn = (line: HeadLine) => DEFAULT_TEMPLATE.lines.some((l) => l.id === line.id);

export const LINE_LABELS: Record<string, string> = {
  republic: "Country", deped: "Department", region: "Region", division: "Division", school: "School name", address: "Address",
};

export const changeTemplate = (change: (template: SchoolTemplate) => SchoolTemplate) =>
  db.transaction("rw", db.settings, async () => {
    await db.settings.put(change((await db.settings.get("template")) ?? DEFAULT_TEMPLATE));
  });

/** What a line says when nothing is typed: the school details of this class. */
export function lineDefault(line: HeadLine, details: SchoolDetails): string {
  const value = line.from && details[line.from]?.trim();
  if (!value) return "";
  return line.from === "division" && !/division/i.test(value) ? `Schools Division Office of ${value}` : value;
}

export interface Letterhead {
  left: Logo[];
  right: Logo[];
  lines: { text: string; bold: boolean }[];
  title: string;
  /** 'RRGGBB' */
  color: string;
  facts: [label: string, value: string][];
  signatures: { heading: string; name: string; role: string }[];
}

/** The template filled in for one class. */
export function letterheadOf(template: SchoolTemplate, cls: ClassRecord): Letterhead {
  const d = cls.details;
  const facts: [string, string | undefined][] = [
    ["Region", d.region], ["Division", d.division], ["School ID", d.schoolId],
    ["School name", d.schoolName], ["School year", schoolYearLabel(cls.schoolYear)], ["Teacher", cls.teacher],
    ["Grade level", gradeName(cls.gradeLevel)], ["Section", cls.section], ["Subject", cls.subject], ["Cluster", cls.shs?.cluster],
  ];
  return {
    left: template.left, right: template.right,
    lines: template.lines
      .filter((l) => !l.hidden)
      .map((l) => ({ text: l.text.trim() || lineDefault(l, d), bold: Boolean(l.bold) }))
      .filter((l) => l.text),
    title: template.title.trim() || DEFAULT_TEMPLATE.title,
    color: (COLORS.find((c) => c.id === template.color) ?? COLORS[0]).hex,
    facts: facts.flatMap(([label, value]) => (value?.trim() ? [[label, value.trim()] as [string, string]] : [])),
    signatures: template.signatures
      ? [
          { heading: "Prepared by:", name: cls.teacher, role: cls.gradeLevel <= 1 ? "Class adviser" : "Teacher" },
          { heading: "Checked by:", name: d.schoolHead?.trim() ?? "", role: "School head" },
        ]
      : [],
  };
}

/** The color mixed with white, for headings and totals. 0 is white and 1 the color itself. */
export const tint = (hex: string, share: number) =>
  [0, 2, 4].map((i) => Math.round(255 - (255 - parseInt(hex.slice(i, i + 2), 16)) * share).toString(16).padStart(2, "0")).join("").toUpperCase();

/** Fits a logo in a box of this height, and not wider than one and a half times that. */
export function fitLogo({ width, height }: Logo, box: number) {
  const scale = Math.min(box / height, (box * 1.5) / width);
  return { width: width * scale, height: height * scale }; // not rounded, so the proportions stay exact
}

const LARGEST = 360; // pixels. Sharp on paper, and small enough to keep in the browser.

export const LOGO_TYPES = ["image/svg+xml", "image/png", "image/jpeg"];

/** An SVG may only say its proportions. Browsers need a size to draw it, so it gets one. */
async function sizedSvg(file: File): Promise<Blob> {
  const svg = new DOMParser().parseFromString(await file.text(), "image/svg+xml").documentElement;
  if (svg.localName !== "svg") throw new Error("not an SVG");
  const box = svg.getAttribute("viewBox")?.trim().split(/[\s,]+/).map(Number);
  const [width, height] = box?.length === 4 && box[2] > 0 && box[3] > 0
    ? [box[2], box[3]]
    : [parseFloat(svg.getAttribute("width") ?? ""), parseFloat(svg.getAttribute("height") ?? "")];
  if (!(width > 0 && height > 0)) throw new Error("no size");
  if (box?.length !== 4) svg.setAttribute("viewBox", `0 0 ${width} ${height}`); // without it the drawing would not grow
  const scale = LARGEST / Math.max(width, height);
  svg.setAttribute("width", String(width * scale));
  svg.setAttribute("height", String(height * scale));
  return new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" });
}

/** Reads a picture and stores it as a small PNG. Throws a message a teacher can act on. */
export async function readLogo(file: File): Promise<Logo> {
  let url = "";
  try {
    if (!LOGO_TYPES.includes(file.type)) throw new Error("not a picture that works");
    url = URL.createObjectURL(file.type === "image/svg+xml" ? await sizedSvg(file) : file);
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, LARGEST / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
    return {
      id: newId(), name: file.name.replace(/\.\w+$/, "") || "Logo",
      src: canvas.toDataURL("image/png"), width: canvas.width, height: canvas.height,
    };
  } catch {
    throw new Error(`“${file.name}” could not be opened. Use an SVG, PNG or JPG picture.`);
  } finally {
    URL.revokeObjectURL(url);
  }
}
