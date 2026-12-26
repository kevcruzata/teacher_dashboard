/** A small Excel file writer: values, formulas and a few styles. Runs in the browser without a library. */

export interface Style {
  bold?: boolean;
  size?: number;
  color?: string; // 'RRGGBB'
  fill?: string;
  align?: "left" | "center";
  valign?: "top" | "bottom";
  wrap?: boolean;
  /** All around, or only a line on top to sign above. */
  border?: boolean | "top";
  format?: string;
}

export interface Cell {
  /** With a formula, 'v' is its result, for previews that do not calculate. */
  v?: string | number | null;
  f?: string;
  s?: Style;
  /** A small gray label on its own line above the text. */
  label?: string;
}

/** A picture on the sheet, placed in pixels from its top left corner. */
export interface Picture {
  /** PNG as a data URL. */
  src: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SheetSpec {
  name: string;
  rows: (Cell | undefined)[][];
  widths: number[];
  heights?: Record<number, number>; // by row number
  merges?: string[];
  /** The first cell that scrolls, like 'C7'. */
  freeze?: string;
  /** Rows repeated on every printed page. */
  titleRows?: [number, number];
  /** Numbers kept as text on purpose, like LRNs, so Excel does not flag them. */
  textNumbers?: string;
  pictures?: Picture[];
  /** How many columns the heading with the pictures spans. All of them when left out. */
  headingColumns?: number;
  portrait?: boolean;
  /** Splits a sheet that is too wide for one page. Every area is a page, or more when it is long, with 'columns' repeated at the left. */
  pages?: { areas: string[]; columns: string; scale: number };
  /** Printed at the bottom left of every page. The page number is on the right. */
  footer?: string;
}

/** Arial 10 is as wide as the usual Calibri 11, so the same text fits. */
const FONT = "Arial";
const FONT_SIZE = 10;
/** That font is 7 pixels per digit, and a point is 4/3 of a pixel. */
export const COLUMN_PIXELS = 7;
const DEFAULT_HEIGHT = 18;
const PREVIEW_STRETCH = 1.17; // measured in macOS Quick Look

export function columnLetter(index: number): string {
  let name = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
}

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const RELS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PACKAGE = "http://schemas.openxmlformats.org/package/2006";

const escape = (text: string) =>
  text
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "") // not allowed in XML
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Gives every different style a number, as the file format wants. */
function styleBook() {
  const lists = {
    fonts: [`<font><sz val="${FONT_SIZE}"/><color rgb="FF1C211E"/><name val="${FONT}"/><family val="2"/></font>`],
    fills: ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'],
    borders: ["<border><left/><right/><top/><bottom/><diagonal/></border>"],
    formats: [] as string[],
    xfs: ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'],
  };
  const add = (list: string[], xml: string) => (list.includes(xml) ? list.indexOf(xml) : list.push(xml) - 1);
  const known = new Map<string, number>();

  const idOf = (s: Style = {}) => {
    const key = JSON.stringify(s);
    let id = known.get(key);
    if (id === undefined) {
      const font = add(lists.fonts, `<font>${s.bold ? "<b/>" : ""}<sz val="${s.size ?? FONT_SIZE}"/><color rgb="FF${s.color ?? "1C211E"}"/><name val="${FONT}"/><family val="2"/></font>`);
      const fill = s.fill ? add(lists.fills, `<fill><patternFill patternType="solid"><fgColor rgb="FF${s.fill}"/><bgColor indexed="64"/></patternFill></fill>`) : 0;
      const side = (name: string) => `<${name} style="thin"><color rgb="FFC3CDC6"/></${name}>`;
      const sides = s.border === "top" ? '<left/><right/><top style="thin"><color rgb="FF1C211E"/></top><bottom/>' : ["left", "right", "top", "bottom"].map(side).join("");
      const border = s.border ? add(lists.borders, `<border>${sides}<diagonal/></border>`) : 0;
      const format = s.format ? 164 + add(lists.formats, s.format) : 0;
      const align = `<alignment vertical="${s.valign ?? "center"}"${s.align ? ` horizontal="${s.align}"` : ""}${s.wrap ? ' wrapText="1"' : ""}/>`;
      id = add(lists.xfs, `<xf numFmtId="${format}" fontId="${font}" fillId="${fill}" borderId="${border}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">${align}</xf>`);
      known.set(key, id);
    }
    return id;
  };

  const list = (tag: string, items: string[]) => (items.length ? `<${tag} count="${items.length}">${items.join("")}</${tag}>` : "");
  const xml = () =>
    `${HEAD}<styleSheet xmlns="${MAIN}">` +
    list("numFmts", lists.formats.map((f, i) => `<numFmt numFmtId="${164 + i}" formatCode="${escape(f)}"/>`)) +
    list("fonts", lists.fonts) + list("fills", lists.fills) + list("borders", lists.borders) +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    list("cellXfs", lists.xfs) +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
  return { idOf, xml };
}

function cellXml(ref: string, cell: Cell, style: number) {
  const { v, f } = cell;
  const formula = f ? `<f>${escape(f)}</f>` : "";
  if (typeof v === "number") return `<c r="${ref}" s="${style}">${formula}<v>${v}</v></c>`;
  if (f) return `<c r="${ref}" s="${style}" t="str">${formula}<v>${escape(v ?? "")}</v></c>`;
  if (cell.label) {
    const run = (look: string, text: string) => `<r><rPr>${look}<rFont val="${FONT}"/><family val="2"/></rPr><t xml:space="preserve">${escape(text)}</t></r>`;
    return `<c r="${ref}" s="${style}" t="inlineStr"><is>${run('<sz val="8"/><color rgb="FF56625A"/>', `${cell.label}\n`)}${run(`<b/><sz val="${FONT_SIZE}"/><color rgb="FF1C211E"/>`, v ?? "")}</is></c>`;
  }
  if (v) return `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${escape(v)}</t></is></c>`;
  return `<c r="${ref}" s="${style}"/>`;
}

/**
 * Pictures hang on the cell they start in, so they move and print with the sheet. Their size is their own:
 * tied to a second cell, they would stretch wherever a program draws the columns wider or narrower.
 */
function drawingXml(sheet: SheetSpec, pictures: Picture[], idOf: (src: string) => number) {
  const EMU = 9525; // per pixel
  const place = (at: number, sizes: (i: number) => number) => {
    let i = 0;
    while (at >= sizes(i)) at -= sizes(i++);
    return [i, Math.round(at * EMU)];
  };
  // Spreadsheet programs place a picture by its cell. Apple's file preview reads the 'a:off' position instead, and
  // draws columns wider than that position assumes, so there the pictures move along with the middle of the heading.
  const middle = sheet.widths.slice(0, sheet.headingColumns).reduce((sum, w) => sum + w * COLUMN_PIXELS, 0) / 2;
  const previewX = (x: number) => Math.round((x + middle * (PREVIEW_STRETCH - 1)) * EMU);
  return `${HEAD}<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">` +
    pictures.map((p, i) => {
      const size = `cx="${Math.round(p.width * EMU)}" cy="${Math.round(p.height * EMU)}"`;
      const [col, x] = place(p.x, (c) => Math.round((sheet.widths[c] ?? 9) * COLUMN_PIXELS));
      const [row, y] = place(p.y, (r) => (sheet.heights?.[r + 1] ?? DEFAULT_HEIGHT) * (4 / 3));
      return `<xdr:oneCellAnchor><xdr:from><xdr:col>${col}</xdr:col><xdr:colOff>${x}</xdr:colOff><xdr:row>${row}</xdr:row><xdr:rowOff>${y}</xdr:rowOff></xdr:from><xdr:ext ${size}/>` +
        `<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${i + 2}" name="Logo ${i + 1}" descr="${escape(p.name)}"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>` +
        `<xdr:blipFill><a:blip xmlns:r="${RELS}" r:embed="rId${idOf(p.src)}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>` +
        `<xdr:spPr><a:xfrm><a:off x="${previewX(p.x)}" y="${Math.round(p.y * EMU)}"/><a:ext ${size}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>`;
    }).join("") + "</xdr:wsDr>";
}

function sheetXml(sheet: SheetSpec, first: boolean, styleOf: (s?: Style) => number) {
  const rows = sheet.rows.map((row, r) => {
    const height = sheet.heights?.[r + 1];
    const cells = row.map((cell, c) => (cell ? cellXml(`${columnLetter(c)}${r + 1}`, cell, styleOf(cell.s)) : "")).join("");
    return cells || height ? `<row r="${r + 1}"${height ? ` ht="${height}" customHeight="1"` : ""}>${cells}</row>` : "";
  });
  let pane = "";
  if (sheet.freeze) {
    const [, letters, row] = /^([A-Z]+)(\d+)$/.exec(sheet.freeze)!;
    const x = [...letters].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1;
    if (row === "1") pane = `<pane xSplit="${x}" topLeftCell="${sheet.freeze}" activePane="topRight" state="frozen"/><selection pane="topRight" activeCell="${sheet.freeze}" sqref="${sheet.freeze}"/>`;
    else pane = `<pane xSplit="${x}" ySplit="${Number(row) - 1}" topLeftCell="${sheet.freeze}" activePane="bottomRight" state="frozen"/>` +
      `<selection pane="topRight"/><selection pane="bottomLeft"/><selection pane="bottomRight" activeCell="${sheet.freeze}" sqref="${sheet.freeze}"/>`;
  }
  const merges = sheet.merges ?? [];
  // The order of these parts is fixed by the file format.
  return `${HEAD}<worksheet xmlns="${MAIN}" xmlns:r="${RELS}">${sheet.pages ? "" : '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>'}` +
    `<sheetViews><sheetView showGridLines="0"${first ? ' tabSelected="1"' : ""} workbookViewId="0">${pane}</sheetView></sheetViews>` +
    `<sheetFormatPr defaultRowHeight="${DEFAULT_HEIGHT}" customHeight="1"/>` +
    `<cols>${sheet.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>` +
    `<sheetData>${rows.join("")}</sheetData>` +
    (merges.length ? `<mergeCells count="${merges.length}">${merges.map((m) => `<mergeCell ref="${m}"/>`).join("")}</mergeCells>` : "") +
    '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>' +
    `<pageSetup paperSize="9" orientation="${sheet.portrait ? "portrait" : "landscape"}" ${sheet.pages ? `scale="${sheet.pages.scale}"` : 'fitToWidth="1" fitToHeight="0"'}/>` +
    (sheet.footer ? `<headerFooter><oddFooter>${escape(`&L&"${FONT},Regular"&8${sheet.footer.replace(/&/g, "&&")}${sheet.pages ? `&C&"${FONT},Bold"&8&A` : ""}&R&"${FONT},Regular"&8Page &P of &N`)}</oddFooter></headerFooter>` : "") +
    (sheet.textNumbers ? `<ignoredErrors><ignoredError sqref="${sheet.textNumbers}" numberStoredAsText="1"/></ignoredErrors>` : "") +
    (sheet.pictures?.length ? '<drawing r:id="rId1"/>' : "") +
    "</worksheet>";
}

export function buildXlsx(sheets: SheetSpec[]): Uint8Array<ArrayBuffer> {
  const styles = styleBook();
  const pages = sheets.map((s, i) => sheetXml(s, i === 0, styles.idOf));
  const names = sheets.flatMap((s, i) => {
    const define = (name: string, refs: string[]) =>
      refs.length ? [`<definedName name="_xlnm.${name}" localSheetId="${i}">${escape(refs.map((ref) => `'${s.name.replace(/'/g, "''")}'!${ref}`).join(","))}</definedName>`] : [];
    const fixed = (ref: string) => ref.replace(/[A-Z]+|\d+/g, "$$$&"); // 'A1:B2' to '$A$1:$B$2'
    return [
      ...define("Print_Area", s.pages?.areas.map(fixed) ?? []),
      ...define("Print_Titles", [...(s.pages ? [fixed(s.pages.columns)] : []), ...(s.titleRows ? [fixed(s.titleRows.join(":"))] : [])]),
    ];
  });
  // Each picture is in the file once, however many sheets show it.
  const media = [...new Set(sheets.flatMap((s) => s.pictures?.map((p) => p.src) ?? []))];
  const drawn = sheets.flatMap((s, i) => (s.pictures?.length ? [{ sheet: s, pictures: s.pictures, n: i + 1 }] : []));
  const relations = (list: string[]) => `${HEAD}<Relationships xmlns="${PACKAGE}/relationships">${list.join("")}</Relationships>`;
  const relation = (id: number, kind: string, target: string) => `<Relationship Id="rId${id}" Type="${RELS}/${kind}" Target="${target}"/>`;
  const type = (part: string, kind: string) => `<Override PartName="${part}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.${kind}+xml"/>`;
  return zip({
    "[Content_Types].xml":
      `${HEAD}<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>${type("/xl/workbook.xml", "sheet.main")}${type("/xl/styles.xml", "styles")}` +
      `${pages.map((_, i) => type(`/xl/worksheets/sheet${i + 1}.xml`, "worksheet")).join("")}` +
      (media.length ? '<Default Extension="png" ContentType="image/png"/>' : "") +
      `${drawn.map(({ n }) => `<Override PartName="/xl/drawings/drawing${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`).join("")}</Types>`,
    "_rels/.rels": `${HEAD}<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${RELS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml":
      `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${RELS}"><bookViews><workbookView/></bookViews>` +
      `<sheets>${sheets.map((s, i) => `<sheet name="${escape(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets>` +
      `${names.length ? `<definedNames>${names.join("")}</definedNames>` : ""}<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`,
    "xl/_rels/workbook.xml.rels":
      `${HEAD}<Relationships xmlns="${PACKAGE}/relationships">` +
      sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${RELS}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("") +
      `<Relationship Id="rId${sheets.length + 1}" Type="${RELS}/styles" Target="styles.xml"/></Relationships>`,
    "xl/styles.xml": styles.xml(),
    ...Object.fromEntries(pages.map((xml, i) => [`xl/worksheets/sheet${i + 1}.xml`, xml])),
    ...Object.fromEntries(drawn.flatMap(({ sheet, pictures, n }) => {
      const mine = [...new Set(pictures.map((p) => p.src))];
      return [
        [`xl/worksheets/_rels/sheet${n}.xml.rels`, relations([relation(1, "drawing", `../drawings/drawing${n}.xml`)])],
        [`xl/drawings/drawing${n}.xml`, drawingXml(sheet, pictures, (src) => mine.indexOf(src) + 1)],
        [`xl/drawings/_rels/drawing${n}.xml.rels`, relations(mine.map((src, i) => relation(i + 1, "image", `../media/image${media.indexOf(src) + 1}.png`)))],
      ];
    })),
    ...Object.fromEntries(media.map((src, i) => [`xl/media/image${i + 1}.png`, Uint8Array.from(atob(src.split(",")[1]), (c) => c.charCodeAt(0))])),
  });
}

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});
const crc32 = (bytes: Uint8Array) => (bytes.reduce((c, b) => CRC[(c ^ b) & 255] ^ (c >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0;

/** An uncompressed zip, which is what an .xlsx file is. */
function zip(files: Record<string, string | Uint8Array>): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  const index: Uint8Array[] = [];
  let offset = 0;
  const header = (signature: number, fields: [size: 2 | 4, value: number][], name: Uint8Array) => {
    const bytes = new Uint8Array(4 + fields.reduce((n, [size]) => n + size, 0) + name.length);
    const view = new DataView(bytes.buffer);
    view.setUint32(0, signature, true);
    let at = 4;
    for (const [size, value] of fields) {
      if (size === 2) view.setUint16(at, value, true);
      else view.setUint32(at, value, true);
      at += size;
    }
    bytes.set(name, at);
    return bytes;
  };
  const entries = Object.entries(files);
  for (const [path, content] of entries) {
    const name = encoder.encode(path);
    const body = typeof content === "string" ? encoder.encode(content) : content;
    // Version, flags, no compression, time, date (1 January 1980), checksum, sizes, name length, extra length.
    const common: [2 | 4, number][] = [[2, 20], [2, 0], [2, 0], [2, 0], [2, 33], [4, crc32(body)], [4, body.length], [4, body.length], [2, name.length], [2, 0]];
    index.push(header(0x02014b50, [[2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]], name));
    const local = header(0x04034b50, common, name);
    parts.push(local, body);
    offset += local.length + body.length;
  }
  const size = index.reduce((n, b) => n + b.length, 0);
  const end = header(0x06054b50, [[2, 0], [2, 0], [2, entries.length], [2, entries.length], [4, size], [4, offset], [2, 0]], new Uint8Array());
  const file = new Uint8Array(offset + size + end.length);
  let at = 0;
  for (const part of [...parts, ...index, end]) {
    file.set(part, at);
    at += part.length;
  }
  return file;
}
