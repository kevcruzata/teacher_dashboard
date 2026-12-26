import type { AttendanceDay, Mark, Student } from "./db";
import { monthLabel } from "./format";
import { columnShort, describe, DESCRIPTORS, EXAMS, hasColumn, TRANSMUTATION_TABLE } from "./grading";
import { fitLogo, tint, type Letterhead, type Logo } from "./letterhead";
import type { ClassData, ClassMetrics } from "./metrics";
import { monthlyDays } from "./monthly-days";
import { ratingName } from "./ratings";
import { ratingSections, type EntryColumn, type TemplateMap } from "./template-map";
import { buildXlsx, COLUMN_PIXELS, columnLetter, type Cell, type Picture, type SheetSpec, type Style } from "./xlsx-writer";

/**
 * The school's own Excel class record: DepEd's sheets, columns and formulas under the school's heading and
 * logos, with only the learners, columns and terms in use. It is not a DepEd form.
 */

const DETAILS = "Class list";
const SCALE = "Grade scale";
const ATTENDANCE = "Attendance";
/** The names on DepEd's form. */
const DEPED_GROUPS: Record<string, string> = {
  writtenWorks: "Written / oral works (WWs)", performanceTasks: "Product / performance tasks (PTs)", examinations: "Examinations (EXs)",
};
const FOOTER = "The school's own copy, made with Track N Teach. Submit the official file to DepEd.";

const line: Style = { border: true };
const INK = "1C211E";
const stylesOf = (color: string) => ({
  heading: { align: "center", color: INK },
  headingBold: { align: "center", color: INK, bold: true, size: 12 },
  title: { bold: true, size: 16, color, align: "center" },
  part: { bold: true, size: 11, color: INK, align: "center" },
  fact: { ...line, align: "left", wrap: true },
  note: { color: "56625A" },
  label: { bold: true },
  group: { ...line, bold: true, fill: color, color: "FFFFFF", align: "center", wrap: true },
  head: { ...line, bold: true, fill: tint(color, 0.2), align: "center", wrap: true },
  headLeft: { ...line, bold: true, fill: tint(color, 0.2), align: "left" },
  top: { ...line, bold: true, fill: tint(color, 0.09), align: "center" },
  topLeft: { ...line, bold: true, fill: tint(color, 0.09), align: "left" },
  M: { ...line, bold: true, fill: "DCE8F5" },
  F: { ...line, bold: true, fill: "F8E1E4" },
  name: { ...line, align: "left" },
  cell: { ...line, align: "center" },
  sum: { ...line, align: "center", fill: tint(color, 0.05) },
  grade: { ...line, align: "center", bold: true, fill: tint(color, 0.09) },
  text: { ...line, align: "left", wrap: true },
  signer: { bold: true, align: "center", valign: "bottom" },
  role: { align: "center", border: "top" },
}) satisfies Record<string, Style>;
type Styles = ReturnType<typeof stylesOf>;
const decimals = (s: Style): Style => ({ ...s, format: "0.00" });
const percent = (s: Style): Style => ({ ...s, format: "0%" });

interface Column {
  width?: number;
  group?: string;
  head: string;
  /** The row under the headings, like the highest possible scores. */
  top?: Cell;
  cell: (s: Student, row: number) => Cell;
  /** Set on tables that may be split across printed pages. Neighbors with the same name stay on one page. */
  keep?: string;
}

const at = (column: number, row: number | string) => `${columnLetter(column)}${row}`;
/** The narrowest sheet, in digits, so the heading fits between the logos and fills an upright page. */
const MIN_WIDTH = 98;
const MIN_COLUMNS = 4;
const FACTS_PER_ROW = 3;
const LOGO_SIZE = 76;
const GAP = 8;

/** Smaller than this, in percent, text is hard to read on paper. */
const SMALLEST_SCALE = 65;
/** What fits across a wide A4 page at that size, in digits. A little room is left, as printers differ. */
const PAGE_WIDTH = 210;
/** Score sheets stay together a little longer: a usual term, at 55% or more, is easier to follow on one page. */
const SCORES_WIDTH = 265;

/** The first and last column of each printed page, counted from the first column after the names. One page when all of it fits. */
function pagesOf(columns: Column[], widths: number[], onePage: number): [first: number, last: number][] {
  const names = widths[0] + widths[1];
  const width = (from: number, to: number) => widths.slice(from + 2, to + 3).reduce((sum, w) => sum + w, names);
  if (!columns[0]?.keep || width(0, columns.length - 1) <= onePage) return [[0, columns.length - 1]];
  const split = (room: number) => {
    const pages: [number, number][] = [];
    let first = 0;
    for (let i = 0; i < columns.length; ) {
      let end = i;
      while (end + 1 < columns.length && columns[end + 1].keep === columns[i].keep) end++;
      if (i > first && width(first, end) > room) {
        pages.push([first, i - 1]);
        first = i;
      }
      i = end + 1;
    }
    return [...pages, [first, columns.length - 1] as [number, number]];
  };
  // As narrow as the same number of pages allows, so the last one is not left with a few columns.
  let pages = split(PAGE_WIDTH);
  for (let room = PAGE_WIDTH - 5; room > names; room -= 5) {
    const next = split(room);
    if (next.length > pages.length) break;
    pages = next;
  }
  return pages;
}

/** The columns split in three parts about as wide as each other: [first, last] of each. */
function thirds(widths: number[]): [number, number][] {
  const total = widths.reduce((sum, w) => sum + w, 0);
  const ends = [1, 2].map((part) => {
    let best = 0;
    let x = 0;
    let off = Infinity;
    widths.forEach((w, i) => {
      x += w;
      const distance = Math.abs(x - (total * part) / FACTS_PER_ROW);
      if (distance < off) [best, off] = [i, distance];
    });
    return best;
  });
  const first = Math.max(1, Math.min(ends[0], widths.length - 3)); // 'No.' and the name stay together
  const second = Math.max(first + 1, Math.min(ends[1], widths.length - 2));
  return [[0, first], [first + 1, second], [second + 1, widths.length - 1]];
}

/** Makes a sheet wide enough for the heading. Half of the extra room goes to the names. */
function fillWidth(widths: number[]) {
  const wide = [...widths];
  while (wide.length < MIN_COLUMNS) wide.push(16);
  const extra = Math.max(0, MIN_WIDTH - wide.reduce((sum, w) => sum + w, 0));
  return wide.map((w, i) => (i === 0 ? w : w + (i === 1 ? extra / 2 : extra / 2 / (wide.length - 2))));
}

/** What is on top of every sheet: the school's lines between its logos, the title and the class. Always the same number of rows. */
function headingOf(head: Letterhead, S: Styles, widths: number[], part: string) {
  const last = widths.length - 1;
  const rows: SheetSpec["rows"] = [];
  const merges: string[] = [];
  const heights: Record<number, number> = {};
  const across = (v: string | null, s: Style, height: number) => {
    rows.push([{ v, s }]);
    merges.push(`A${rows.length}:${at(last, rows.length)}`);
    heights[rows.length] = height;
  };
  const lines = head.lines.length ? head.lines : [{ text: "", bold: false }];
  const logos = head.left.length + head.right.length > 0;
  const natural = lines.reduce((sum, l) => sum + (l.bold ? 19 : 16), 0);
  const stretch = logos ? Math.max(1, 60 / natural) : 1; // room for the logos beside a short heading
  for (const l of lines) across(l.text || null, l.bold ? S.headingBold : S.heading, Math.round((l.bold ? 19 : 16) * stretch));
  const headingHeight = Object.values(heights).reduce((sum, h) => sum + h, 0) * (4 / 3);

  // Beside the lines, or smaller when there is little room.
  const width = widths.reduce((sum, w) => sum + Math.round(w * COLUMN_PIXELS), 0);
  const half = Math.min(width / 2 - GAP, Math.max(...lines.map((l) => l.text.length * (l.bold ? 9.5 : 7))) / 2 + 2 * GAP);
  const pictures: Picture[] = [];
  let box = Math.min(LOGO_SIZE, headingHeight);
  const span = (list: Logo[]) => list.reduce((sum, l) => sum + fitLogo(l, box).width, 0) + GAP * (list.length - 1);
  while (box > 24 && Math.max(span(head.left), span(head.right)) > width / 2 - half - GAP) box -= 2; // both sides match
  const place = (list: Logo[], side: "left" | "right") => {
    let x = side === "left" ? width / 2 - half - span(list) : width / 2 + half;
    list.map((l) => fitLogo(l, box)).forEach((size, i) => {
      pictures.push({ src: list[i].src, name: list[i].name, x: Math.max(0, x), y: (headingHeight - size.height) / 2, ...size });
      x += size.width + GAP;
    });
  };
  place(head.left, "left");
  place(head.right, "right");

  across(null, {}, 6);
  across(head.title, S.title, 28);
  across(part, S.part, 20);
  across(null, {}, 6);

  const bands = thirds(widths);
  for (let i = 0; i < head.facts.length; i += FACTS_PER_ROW) {
    const cells: Cell[] = widths.map(() => ({ s: S.fact }));
    let tallest = 1;
    bands.forEach(([from, to], b) => {
      const fact = head.facts[i + b];
      if (fact) cells[from] = { label: fact[0], v: fact[1], s: S.fact };
      if (to > from) merges.push(`${at(from, rows.length + 1)}:${at(to, rows.length + 1)}`);
      const room = widths.slice(from, to + 1).reduce((sum, w) => sum + w, 0) * 0.85; // bold is wider
      tallest = Math.max(tallest, Math.ceil((fact?.[1].length ?? 0) / room));
    });
    rows.push(cells);
    heights[rows.length] = 17 + 15 * tallest;
  }
  across(null, {}, 8);
  return { rows, merges, heights, pictures };
}

/** Room to sign under the table, spread like the class details. */
function signatureRows(head: Letterhead, S: Styles, widths: number[], from: number) {
  const bands = thirds(widths);
  const slots = [bands[0], bands[2]];
  const merges: string[] = [];
  const row = (n: number, cells: { v: string | null; s: Style }[]) => {
    const list: (Cell | undefined)[] = widths.map(() => undefined);
    cells.forEach((cell, i) => {
      const [a, b] = slots[i];
      for (let c = a; c <= b; c++) list[c] = { s: cell.s };
      list[a] = cell;
      if (b > a) merges.push(`${at(a, n)}:${at(b, n)}`);
    });
    return list;
  };
  const people = head.signatures;
  return {
    rows: [
      [],
      row(from + 1, people.map((p) => ({ v: p.heading, s: { align: "left" } as Style }))),
      row(from + 2, people.map((p) => ({ v: p.name || null, s: S.signer }))),
      row(from + 3, people.map((p) => ({ v: p.role, s: S.role }))),
    ],
    merges, heights: { [from + 2]: 40 } as Record<number, number>,
  };
}

const quote = (sheet: string) => `'${sheet}'!`;

/** The months are one choice, together with the sheet that adds them up. */
const choiceOf = (sheet: SheetSpec) => (sheet.name.startsWith(ATTENDANCE) ? ATTENDANCE : sheet.name);

/** The sheets a teacher can leave out. The grade scale comes along when a formula needs it. */
export const sheetChoices = (sheets: SheetSpec[]) => [...new Set(sheets.map(choiceOf))].filter((name) => name !== SCALE);

/** The file without the sheets in 'skip'. A formula that read one of those keeps its result as a plain value. */
export function cleanWorkbook(sheets: SheetSpec[], skip: string[] = []): Uint8Array<ArrayBuffer> {
  const chosen = sheets.filter((s) => !skip.includes(choiceOf(s)));
  const gone = sheets.filter((s) => !chosen.includes(s)).map((s) => quote(s.name));
  const kept = gone.length === 0 ? chosen : chosen.map((sheet) => ({
    ...sheet,
    rows: sheet.rows.map((row) => row.map((cell) => (cell?.f && gone.some((name) => cell.f!.includes(name)) ? { ...cell, f: undefined } : cell))),
  }));
  const scaled = kept.some((s) => s.rows.some((row) => row.some((cell) => cell?.f?.includes(quote(SCALE)))));
  return buildXlsx(scaled ? kept : kept.filter((s) => s.name !== SCALE));
}

/** Every sheet this class can have, in the order of the file. */
export function templateSheets(data: ClassData, metrics: ClassMetrics, map: TemplateMap, head: Letterhead): SheetSpec[] {
  const { cls, students, days } = data;
  const { plan } = metrics;
  const S = stylesOf(head.color);
  /** Rows above the table, the same on every sheet, because formulas point to rows under it. */
  const above = headingOf(head, S, fillWidth([]), "").rows.length;
  const scale = scaleOf(S, above + 2);
  const summaries = new Map(metrics.students.map((s) => [s.student.id, s]));
  const monthTotals = monthlyDays(data, map);
  const entries = new Map(monthTotals.entries.map((e) => [e.id, e.values]));
  const entry = (s: Student, grid: string, key: string) => entries.get(`${s.id}:${grid}`)?.[key] ?? null;
  const used = (grid: string, key: string) => students.some((s) => entry(s, grid, key));

  // ---- The class list, which the other sheets take their names from
  const nameRows = new Map<string, number>();

  /** A sheet with one row per learner. 'below' holds notes for under the table. */
  function learnerSheet(name: string, title: string, columns: Column[], topLabel?: string, below: Cell[][] = [], signed = true) {
    const isList = name === DETAILS;
    const widths = fillWidth([6, 32, ...columns.map((c) => c.width ?? 8)]);
    const pages = pagesOf(columns, widths, topLabel ? SCORES_WIDTH : PAGE_WIDTH);
    const starts = new Set(pages.map(([first]) => first));
    // The heading and the signatures stay on the first printed page.
    const headWidths = pages.length > 1 ? widths.slice(0, pages[0][1] + 3) : widths;
    const { rows, merges, heights, pictures } = headingOf(head, S, headWidths, title);
    const headRow = rows.length + 1;
    const grouped = columns.some((c) => c.group);
    const wraps = columns.some((c) => (c.width ?? 0) >= 40);

    if (grouped) {
      rows.push([{ v: "No.", s: S.head }, { v: "Learners’ names", s: S.headLeft }, ...columns.map((c, i) => ({ v: c.group === columns[i - 1]?.group && c.group && !starts.has(i) ? null : c.group ?? c.head, s: c.group ? S.group : S.head }))]);
      rows.push([{ s: S.head }, { s: S.headLeft }, ...columns.map((c) => ({ v: c.group ? c.head : null, s: S.head }))]);
      merges.push(`A${headRow}:A${headRow + 1}`, `B${headRow}:B${headRow + 1}`);
      for (let i = 0; i < columns.length; i++) {
        if (!columns[i].group) {
          merges.push(`${at(i + 2, headRow)}:${at(i + 2, headRow + 1)}`);
          continue;
        }
        let end = i;
        while (columns[end + 1]?.group === columns[i].group && !starts.has(end + 1)) end++; // each page repeats the name
        if (end > i) merges.push(`${at(i + 2, headRow)}:${at(end + 2, headRow)}`);
        i = end;
      }
      heights[headRow] = 34;
    } else {
      rows.push([{ v: "No.", s: S.head }, { v: "Learners’ names", s: S.headLeft }, ...columns.map((c) => ({ v: c.head, s: S.head }))]);
    }
    heights[rows.length] = columns.some((c) => c.head.length > (c.width ?? 8)) ? 34 : 20;
    if (topLabel) rows.push([{ s: S.top }, { v: topLabel, s: S.topLeft }, ...columns.map((c) => c.top ?? { s: S.top })]);
    const firstRow = rows.length + 1;

    const rowOf = new Map<string, number>();
    for (const [sex, label] of [["M", "Male"], ["F", "Female"]] as const) {
      const group = students.filter((s) => s.sex === sex);
      if (group.length === 0) continue;
      merges.push(`A${rows.length + 1}:${at(columns.length + 1, rows.length + 1)}`);
      heights[rows.length + 1] = 20;
      rows.push([{ v: label, s: S[sex] }, ...Array.from({ length: columns.length + 1 }, () => ({ s: S[sex] }))]);
      group.forEach((s, i) => {
        const row = rows.length + 1;
        rowOf.set(s.id, row);
        if (isList) nameRows.set(s.id, row);
        if (!wraps) heights[row] = 18; // a long note sets its own height
        rows.push([
          { v: i + 1, s: S.cell },
          { v: s.name, f: isList ? undefined : `${quote(DETAILS)}$B$${nameRows.get(s.id)}`, s: S.name },
          ...columns.map((c) => c.cell(s, row)),
        ]);
      });
    }
    const lastRow = rows.length;
    if (below.length) rows.push([], ...below);
    if (signed && head.signatures.length) {
      const signatures = signatureRows(head, S, headWidths, rows.length + 1);
      rows.push(...signatures.rows);
      merges.push(...signatures.merges);
      Object.assign(heights, signatures.heights);
    }
    const spec: SheetSpec = {
      name, rows, merges, heights, widths, pictures, headingColumns: headWidths.length, titleRows: [headRow, firstRow - 1], footer: FOOTER,
      pages: pages.length > 1 ? {
        scale: SMALLEST_SCALE, columns: "A:B",
        areas: pages.map(([first, last], i) => (i === 0 ? `A1:${at(last + 2, rows.length)}` : `${at(first + 2, headRow)}:${at(last + 2, lastRow)}`)),
      } : undefined,
      portrait: widths.reduce((sum, w) => sum + w, 0) <= MIN_WIDTH + 12,
      // Only the names stay in view. With the heading above them, the column titles would fill a small screen.
      freeze: isList ? undefined : "C1",
    };
    return { spec, rowOf, firstRow, headRow };
  }

  // Both columns are always there, so missing ones can be written in.
  const list: Column[] = [
    { head: "LRN", width: 18, cell: (s) => ({ v: s.lrn || null, s: S.cell }) },
    { head: "Birthdate", width: 16, cell: (s) => ({ v: s.birthdate ? daySerial(s.birthdate) : null, s: { ...S.cell, format: "mmm d, yyyy" } }) },
  ];
  const details = learnerSheet(DETAILS, "Class list", list, undefined, [], false);
  details.spec.textNumbers = `C${details.firstRow}:C${details.spec.rows.length}`; // LRNs
  const sheets: SheetSpec[] = [details.spec];

  // ---- Scores: one sheet per term, two for MAPEH
  const gradeCells = new Map<string, (s: Student) => string>(); // by score sheet
  const scores = new Map(data.scores.map((r) => [r.id, r.scores]));
  const round = (formula: string) => (plan.roundsSteps ? `ROUND(${formula},2)` : formula);
  for (const sheet of plan.sheets) {
    const hps = data.hps.find((r) => r.sheet === sheet.id)?.hps ?? {};
    const parts = plan.components
      .map((c) => ({ c, slots: (hps[c.key] ?? []).flatMap((max, slot) => (max && hasColumn(c, slot) ? [{ max, slot }] : [])) }))
      .filter((p) => p.slots.length > 0);
    if (parts.length === 0) continue;

    const topRow = above + 3; // under two rows of column titles
    const columns: Column[] = [];
    const weighted: number[] = [];
    for (const { c, slots } of parts) {
      const group = `${DEPED_GROUPS[c.key] ?? c.label} (${c.weight}%)`;
      const first = columns.length + 2;
      const last = first + slots.length - 1;
      const scoreOf = (s: Student, slot: number) => scores.get(`${s.id}:${sheet.id}`)?.[c.key]?.[slot] ?? null;
      const result = (s: Student) => summaries.get(s.id)!.sheets[sheet.id].components[c.key];
      const range = (row: number) => `${at(first, row)}:${at(last, row)}`;
      for (const { max, slot } of slots) {
        columns.push({ group, keep: c.key, head: columnShort(c, slot), top: { v: max, s: S.top }, cell: (s) => ({ v: scoreOf(s, slot), s: S.cell }) });
      }
      const any = (s: Student) => slots.some(({ slot }) => scoreOf(s, slot) !== null);
      if (c.shares) {
        slots.forEach(({ max, slot }, i) => {
          const col = columns.length + 2;
          const share = c.shares![slot];
          columns.push({
            group, keep: c.key, head: `WS ${EXAMS[slot].short}`, width: 9, top: { v: share, s: S.top },
            cell: (s, row) => {
              const score = scoreOf(s, slot);
              const value = score === null ? null : (score / max) * share;
              return {
                v: value !== null && plan.roundsSteps ? Number(value.toFixed(2)) : value, s: decimals(S.sum),
                f: `IF(${at(first + i, row)}="","",${round(`${at(first + i, row)}/${at(first + i, `$${topRow}`)}*${at(col, `$${topRow}`)}`)})`,
              };
            },
          });
        });
      } else {
        columns.push({
          group, keep: c.key, head: "Total", top: { v: slots.reduce((n, x) => n + x.max, 0), f: `SUM(${range(topRow)})`, s: S.top },
          cell: (s, row) => ({
            v: any(s) ? slots.reduce((n, { slot }) => n + (scoreOf(s, slot) ?? 0), 0) : null,
            f: `IF(COUNT(${range(row)})=0,"",SUM(${range(row)}))`, s: S.sum,
          }),
        });
      }
      const ps = columns.length + 2;
      const before = ps - 1;
      columns.push({
        group, keep: c.key, head: "PS", top: { v: 100, s: S.top },
        cell: (s, row) => ({
          v: result(s)?.percentage ?? null, s: decimals(S.sum),
          f: c.shares
            ? `IF(COUNT(${range(row)})=0,"",SUM(${at(last + 1, row)}:${at(before, row)}))`
            : `IF(${at(before, row)}="","",${round(`${at(before, row)}/${at(before, `$${topRow}`)}*${at(ps, `$${topRow}`)}`)})`,
        }),
      });
      columns.push({
        group, keep: c.key, head: "WS", top: { v: c.weight / 100, s: percent(S.top) },
        cell: (s, row) => ({ v: result(s)?.weighted ?? null, s: decimals(S.sum), f: `IF(${at(ps, row)}="","",${round(`${at(ps, row)}*${at(ps + 1, `$${topRow}`)}`)})` }),
      });
      weighted.push(ps + 1);
    }
    // A grade needs every component, so there is none to compute while one has no columns.
    if (parts.length === plan.components.length) {
      const initial = columns.length + 2;
      const of = (s: Student) => summaries.get(s.id)!.sheets[sheet.id];
      columns.push(
        {
          head: "Initial grade", width: 13, keep: "grade",
          cell: (s, row) => {
            const all = weighted.map((w) => at(w, row)).join(",");
            return { v: of(s).initial, f: `IF(COUNT(${all})<${weighted.length},"",SUM(${all}))`, s: decimals(S.sum) };
          },
        },
        {
          head: "Term grade", width: 12, keep: "grade",
          cell: (s, row) => ({ v: of(s).grade, f: `IF(${at(initial, row)}="","",${scale.lookup(`ROUND(${at(initial, row)},8)`, "A", "B", TRANSMUTATION_TABLE.length)})`, s: S.grade }),
        },
        { ...scale.descriptorColumn(initial + 1, (s) => of(s).grade), keep: "grade" },
      );
    }
    const name = `Term ${sheet.term}${sheet.area ? ` ${sheet.area}` : ""}`;
    const made = learnerSheet(name, `Term ${sheet.term}${sheet.area ? `, ${sheet.area}` : ""}`, columns, "Highest possible score", [
      [{ v: "PS: percentage score. WS: weighted score. A blank score counts as zero once its component has another score.", s: S.note }],
      ...(parts.length < plan.components.length
        ? [[{ v: `The term grade needs scores in every component. Still to add: ${plan.components.filter((c) => !parts.some((p) => p.c === c)).map((c) => c.label.toLowerCase()).join(", ")}.`, s: S.note }]]
        : []),
    ]);
    if (parts.length === plan.components.length) {
      const column = columnLetter(columns.length); // the term grade is next to last
      gradeCells.set(sheet.id, (s) => `${quote(name)}${column}${made.rowOf.get(s.id)}`);
    }
    sheets.push(made.spec);
  }

  // ---- Final grades
  const terms = plan.terms.flatMap((term) => {
    const cells = plan.sheets.flatMap((s) => (s.term === term && gradeCells.has(s.id) ? [gradeCells.get(s.id)!] : []));
    return cells.length ? [{ term, cells }] : [];
  });
  const remarks = used("remarks", "remark");
  if (terms.length || remarks) {
    const columns: Column[] = terms.map(({ term, cells }) => ({
      head: `Term ${term}`, width: 11,
      cell: (s) => {
        const refs = cells.map((c) => c(s));
        return {
          v: summaries.get(s.id)!.termGrades[term - 1], s: S.cell,
          f: refs.length === 1 ? `IF(${refs[0]}="","",${refs[0]})` : `IF(COUNT(${refs.join(",")})=0,"",ROUND(AVERAGE(${refs.join(",")}),0))`,
        };
      },
    }));
    const complete = terms.length > 0 && terms.length === plan.terms.length;
    if (complete) {
      const last = columns.length + 1;
      const final = (s: Student) => summaries.get(s.id)!.final;
      columns.push(
        {
          head: "Final grade", width: 12,
          cell: (s, row) => {
            const range = `${at(2, row)}:${at(last, row)}`;
            return { v: final(s), f: `IF(COUNT(${range})<${terms.length},"",ROUND(AVERAGE(${range}),0))`, s: S.grade };
          },
        },
        scale.descriptorColumn(last + 1, final),
      );
    }
    if (remarks) columns.push({ head: "Remark", width: 40, cell: (s) => ({ v: entry(s, "remarks", "remark"), s: S.text }) });
    sheets.push(learnerSheet("Final grades", "Final grades", columns, undefined, complete ? [] : [
      [{ v: `The final grade needs a grade in every term (${plan.terms.join(", ")}).`, s: S.note }],
    ]).spec);
  }

  // ---- Ratings: the same sheets as the official Kinder and Grade 1 files
  if (plan.kind === "ratings") {
    const sections = ratingSections(map)
      .map((s) => ({ ...s, columns: s.columns.filter((c) => used(s.grid, c.key)) }))
      .filter((s) => s.columns.length > 0);
    for (const grid of new Set(sections.map((s) => s.grid))) {
      const mine = sections.filter((s) => s.grid === grid);
      const kinder = cls.gradeLevel === 0;
      const yearly = map.grids.find((g) => g.id === grid)?.term == null;
      const title = kinder ? `Term ${mine[0].term}` : yearly ? mine[0].area : `Term ${mine[0].term} ${mine[0].area}`;
      const columns = mine.flatMap((s) => s.columns.map((c): Column => ({
        group: yearly ? `Term ${s.term}` : s.area, head: `${c.item}${c.skill ? ` ${c.skill}` : ""}`, width: c.skill ? 11 : 9, keep: `${s.term} ${s.area} ${c.item}`,
        cell: (st) => ({ v: entry(st, grid, c.key), s: S.cell }),
      })));
      sheets.push(learnerSheet(title, `${title} ratings`, columns, undefined, [
        [{ v: `${mine[0].options.map((o) => `${o}: ${ratingName(o)}`).join(". ")}.`, s: S.note }],
        ...mine.flatMap((s) => [
          [],
          [{ v: `What the items mean${mine.length > 1 ? `: ${yearly ? `Term ${s.term}` : s.area}` : ""}`, s: S.label }],
          ...itemsOf(s.columns).map(([item, text]) => [{ v: item, s: { align: "center" } as Style }, { v: text }]),
        ]),
      ]).spec);
    }

    const notes = map.grids.filter((g) => g.kind === "text").flatMap((g) => (g.columns ?? []).filter((c) => used(g.id, c.key)).map((c): Column => ({
      group: `Term ${g.term}`, head: c.label, width: 50, cell: (s) => ({ v: entry(s, g.id, c.key), s: S.text }),
    })));
    if (notes.length) sheets.push(learnerSheet("Notes to parents", "Notes to parents", notes, undefined, [], false).spec);

    const monthly = map.grids.find((g) => g.kind === "daysPresent");
    const months = (monthly?.columns ?? []).filter((c) => used(monthly!.id, c.key));
    if (monthly && months.length) {
      const classDays = (c: EntryColumn) => monthTotals.classDays[monthTotals.columns.indexOf(c)].value;
      const sum = (row: number) => `SUM(${at(2, row)}:${at(months.length + 1, row)})`;
      const topRow = above + 2; // under the column titles
      sheets.push(learnerSheet("Days present", "Days present per month", [
        ...months.map((c): Column => ({
          head: c.label, width: 11, top: { v: classDays(c), s: S.top },
          cell: (s) => {
            const value = entry(s, monthly.id, c.key);
            return { v: value === null || value === "" ? null : Number(value), s: S.cell };
          },
        })),
        {
          head: "Total", top: { v: months.reduce((n, c) => n + classDays(c), 0), f: sum(topRow), s: S.top },
          cell: (s, row) => ({
            v: months.some((c) => entry(s, monthly.id, c.key)) ? months.reduce((n, c) => n + Number(entry(s, monthly.id, c.key) ?? 0), 0) : null,
            f: `IF(COUNT(${at(2, row)}:${at(months.length + 1, row)})=0,"",${sum(row)})`, s: S.grade,
          }),
        },
      ], "Class days").spec);
    }
  }

  // ---- Daily attendance: a sheet per month, so it can be read on paper, and one that adds them up
  const marked = days.filter((day) => students.some((s) => day.marks[s.id]));
  const legend: Cell[][] = [[{ v: "P: present. L: late. A: absent. Late learners were in class.", s: S.note }]];
  const months = [...new Set(marked.map((day) => day.date.slice(0, 7)))].map((month) => {
    const mine = marked.filter((day) => day.date.startsWith(month));
    const count = (code: Mark, label: string): Column => ({
      group: "Total", head: label, width: 9,
      cell: (s, row) => ({ v: countOf(mine, s, code), f: `COUNTIF(${at(2, row)}:${at(mine.length + 1, row)},"${code}")`, s: S.grade }),
    });
    const name = `${ATTENDANCE} ${monthLabel(month, "short")} ${month.slice(0, 4)}`;
    const made = learnerSheet(name, `Attendance, ${monthLabel(month)}`, [
      ...mine.map((day): Column => ({
        group: monthLabel(month), head: String(Number(day.date.slice(8))), width: 5,
        cell: (s) => ({ v: day.marks[s.id] ?? null, s: S.cell }),
      })),
      count("P", "Present"), count("L", "Late"), count("A", "Absent"),
    ], undefined, legend);
    return { month, mine, name, made };
  });
  if (months.length > 1) {
    const codes = ["P", "L", "A"] as const;
    sheets.push(learnerSheet(ATTENDANCE, "Attendance, all months", [
      ...months.flatMap(({ month, mine, name, made }) => codes.map((code, i): Column => ({
        group: monthLabel(month), head: code, width: 6,
        cell: (s) => ({ v: countOf(mine, s, code), f: `${quote(name)}${at(mine.length + 2 + i, made.rowOf.get(s.id)!)}`, s: S.cell }),
      }))),
      ...codes.map((code, i): Column => ({
        group: "Total", head: code, width: 7,
        cell: (s, row) => ({ v: countOf(marked, s, code), f: `SUM(${months.map((_, m) => at(2 + m * codes.length + i, row)).join(",")})`, s: S.grade }),
      })),
    ], undefined, legend).spec);
  }
  sheets.push(...months.map((m) => m.made.spec));

  if (gradeCells.size) sheets.push(scaleSheet(head, S));
  return sheets;
}

const countOf = (days: AttendanceDay[], s: Student, code: Mark) => days.filter((day) => day.marks[s.id] === code).length;

/** Formulas that read the grade scale, whose numbers start on 'firstRow'. */
function scaleOf(S: Styles, firstRow: number) {
  /** Looks a number up: the last row that is not above it. */
  const lookup = (value: string, from: string, to: string, count: number) => {
    const range = (c: string) => `${quote(SCALE)}$${c}$${firstRow}:$${c}$${firstRow + count - 1}`;
    return `LOOKUP(${value},${range(from)},${range(to)})`;
  };
  const descriptorColumn = (gradeColumn: number, gradeOf: (s: Student) => number | null): Column => ({
    head: "Descriptor", width: 15,
    cell: (s, row) => {
      const grade = gradeOf(s);
      return { v: grade === null ? null : describe(grade), f: `IF(${at(gradeColumn, row)}="","",${lookup(at(gradeColumn, row), "D", "E", DESCRIPTORS.length)})`, s: S.sum };
    },
  });
  return { lookup, descriptorColumn };
}

function scaleSheet(head: Letterhead, S: Styles): SheetSpec {
  const steps = [...TRANSMUTATION_TABLE].reverse(); // LOOKUP needs the lowest first
  const names = [...DESCRIPTORS].reverse();
  const widths = [22, 20, 8, 22, 26];
  const { rows, ...heading } = headingOf(head, S, widths, SCALE);
  return {
    name: SCALE, widths, ...heading, portrait: true, footer: FOOTER, titleRows: [rows.length + 1, rows.length + 1],
    rows: [
      ...rows,
      [{ v: "Initial grade from", s: S.head }, { v: "Term grade", s: S.head }, undefined, { v: "Grade from", s: S.head }, { v: "Descriptor", s: S.head }],
      ...steps.map(([min, grade], i) => [
        { v: min, s: decimals(S.cell) }, { v: grade, s: S.cell },
        ...(names[i] ? [undefined, { v: names[i].min, s: S.cell }, { v: names[i].name, s: S.cell }] : []),
      ]),
    ],
  };
}

/** Each item once, though Grade 1 rates some in two skills. */
function itemsOf(columns: EntryColumn[]): [item: string, text: string][] {
  const items = new Map(columns.map((c) => [`${c.item}`, `${c.label}${c.subLabel ? ` ${c.subLabel}` : ""}`]));
  return [...items];
}

/** Excel counts days from the end of 1899. */
const daySerial = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000) + 25_569;
};
