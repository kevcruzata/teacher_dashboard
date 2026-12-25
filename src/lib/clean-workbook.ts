import type { Student } from "./db";
import { schoolYearLabel } from "./format";
import { columnShort, describe, DESCRIPTORS, EXAMS, hasColumn, TRANSMUTATION_TABLE } from "./grading";
import type { ClassData, ClassMetrics } from "./metrics";
import { monthlyDays } from "./monthly-days";
import { gradeName } from "./plan";
import { ratingName } from "./ratings";
import { ratingSections, type EntryColumn, type TemplateMap } from "./template-map";
import { buildXlsx, columnLetter, type Cell, type SheetSpec, type Style } from "./xlsx-writer";

/**
 * A plain Excel class record: the sheets, columns and formulas of the official file, but only the
 * learners, columns and terms in use. It is not a DepEd form.
 */

const DETAILS = "Class details";
const SCALE = "Grade scale";
/** The first row of numbers in the grade scale. */
const SCALE_ROW = 4;

const GREEN = "355E3B";
const line: Style = { border: true };
const S = {
  title: { bold: true, size: 16, color: GREEN },
  note: { color: "56625A" },
  label: { bold: true },
  group: { ...line, bold: true, fill: GREEN, color: "FFFFFF", align: "center", wrap: true },
  head: { ...line, bold: true, fill: "D8E3DA", align: "center", wrap: true },
  headLeft: { ...line, bold: true, fill: "D8E3DA", align: "left" },
  top: { ...line, bold: true, fill: "EEF3EF", align: "center" },
  topLeft: { ...line, bold: true, fill: "EEF3EF", align: "left" },
  M: { ...line, bold: true, fill: "DCE8F5" },
  F: { ...line, bold: true, fill: "F8E1E4" },
  name: { ...line, align: "left" },
  cell: { ...line, align: "center" },
  sum: { ...line, align: "center", fill: "F6F8F6" },
  grade: { ...line, align: "center", bold: true, fill: "EEF3EF" },
  text: { ...line, align: "left", wrap: true },
} satisfies Record<string, Style>;
const decimals = (s: Style): Style => ({ ...s, format: "0.00" });
const percent = (s: Style): Style => ({ ...s, format: "0%" });

interface Column {
  width?: number;
  group?: string;
  head: string;
  /** The row under the headings, like the highest possible scores. */
  top?: Cell;
  cell: (s: Student, row: number) => Cell;
}

const at = (column: number, row: number | string) => `${columnLetter(column)}${row}`;
const quote = (sheet: string) => `'${sheet}'!`;

export function cleanWorkbook(data: ClassData, metrics: ClassMetrics, map: TemplateMap): Uint8Array<ArrayBuffer> {
  const { cls, students, days } = data;
  const { plan } = metrics;
  const about = `${cls.subject}, ${gradeName(cls.gradeLevel)} ${cls.section}. SY ${schoolYearLabel(cls.schoolYear)}. Teacher: ${cls.teacher}`;
  const summaries = new Map(metrics.students.map((s) => [s.student.id, s]));
  const entries = new Map(monthlyDays(data, map).entries.map((e) => [e.id, e.values]));
  const entry = (s: Student, grid: string, key: string) => entries.get(`${s.id}:${grid}`)?.[key] ?? null;
  const used = (grid: string, key: string) => students.some((s) => entry(s, grid, key));

  // ---- The class list, which the other sheets take their names from
  const d = cls.details;
  const facts = ([
    ["Subject", cls.subject], ["Cluster", cls.shs?.cluster], ["Grade and section", `${gradeName(cls.gradeLevel)}, ${cls.section}`], ["School year", schoolYearLabel(cls.schoolYear)],
    ["Teacher", cls.teacher], ["School", d.schoolName], ["School ID", d.schoolId], ["School head", d.schoolHead],
    ["Region", d.region], ["Division", d.division], ["District", d.district], ["City or municipality", d.municipality],
  ] as [string, string | undefined][]).filter(([, value]) => value?.trim());
  const nameRows = new Map<string, number>();

  /** A sheet with one row per learner. 'below' holds notes for under the table. */
  function learnerSheet(name: string, title: string, columns: Column[], topLabel?: string, below: Cell[][] = []) {
    const isList = name === DETAILS;
    const rows: SheetSpec["rows"] = isList
      ? [[{ v: title, s: S.title }], [], ...facts.map(([label, value]) => [undefined, { v: label, s: S.label }, { v: value }]), []]
      : [[{ v: title, s: S.title }], [{ v: about, s: S.note }], []];
    const merges: string[] = [];
    const heights: Record<number, number> = { 1: 26 };
    const headRow = rows.length + 1;
    const grouped = columns.some((c) => c.group);
    const wraps = columns.some((c) => (c.width ?? 0) >= 40);

    if (grouped) {
      rows.push([{ v: "No.", s: S.head }, { v: "Learner", s: S.headLeft }, ...columns.map((c, i) => ({ v: c.group === columns[i - 1]?.group && c.group ? null : c.group ?? c.head, s: c.group ? S.group : S.head }))]);
      rows.push([{ s: S.head }, { s: S.headLeft }, ...columns.map((c) => ({ v: c.group ? c.head : null, s: S.head }))]);
      merges.push(`A${headRow}:A${headRow + 1}`, `B${headRow}:B${headRow + 1}`);
      for (let i = 0; i < columns.length; i++) {
        if (!columns[i].group) {
          merges.push(`${at(i + 2, headRow)}:${at(i + 2, headRow + 1)}`);
          continue;
        }
        let end = i;
        while (columns[end + 1]?.group === columns[i].group) end++;
        if (end > i) merges.push(`${at(i + 2, headRow)}:${at(end + 2, headRow)}`);
        i = end;
      }
      heights[headRow] = 34;
    } else {
      rows.push([{ v: "No.", s: S.head }, { v: "Learner", s: S.headLeft }, ...columns.map((c) => ({ v: c.head, s: S.head }))]);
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
    if (below.length) rows.push([], ...below);
    const spec: SheetSpec = {
      name, rows, merges, heights, widths: [6, 32, ...columns.map((c) => c.width ?? 8)], titleRows: [headRow, firstRow - 1],
      freeze: isList ? undefined : `C${firstRow}`,
    };
    return { spec, rowOf, firstRow, headRow };
  }

  const list: Column[] = [];
  if (students.some((s) => s.lrn)) list.push({ head: "LRN", width: 18, cell: (s) => ({ v: s.lrn || null, s: S.cell }) });
  if (students.some((s) => s.birthdate)) {
    list.push({ head: "Birthdate", width: 16, cell: (s) => ({ v: s.birthdate ? daySerial(s.birthdate) : null, s: { ...S.cell, format: "mmm d, yyyy" } }) });
  }
  const details = learnerSheet(DETAILS, "Class record", list);
  // The LRN column is also where the details above the list are written, like the school ID.
  details.spec.textNumbers = `C1:C${details.spec.rows.length}`;
  if (list.length === 0) details.spec.widths.push(32);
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

    const topRow = 6; // under the title, the class, a space and two rows of headings
    const columns: Column[] = [];
    const weighted: number[] = [];
    for (const { c, slots } of parts) {
      const group = `${c.label} (${c.weight}%)`;
      const first = columns.length + 2;
      const last = first + slots.length - 1;
      const scoreOf = (s: Student, slot: number) => scores.get(`${s.id}:${sheet.id}`)?.[c.key]?.[slot] ?? null;
      const result = (s: Student) => summaries.get(s.id)!.sheets[sheet.id].components[c.key];
      const range = (row: number) => `${at(first, row)}:${at(last, row)}`;
      for (const { max, slot } of slots) {
        columns.push({ group, head: columnShort(c, slot), top: { v: max, s: S.top }, cell: (s) => ({ v: scoreOf(s, slot), s: S.cell }) });
      }
      const any = (s: Student) => slots.some(({ slot }) => scoreOf(s, slot) !== null);
      if (c.shares) {
        slots.forEach(({ max, slot }, i) => {
          const col = columns.length + 2;
          const share = c.shares![slot];
          columns.push({
            group, head: `WS ${EXAMS[slot].short}`, width: 9, top: { v: share, s: S.top },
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
          group, head: "Total", top: { v: slots.reduce((n, x) => n + x.max, 0), f: `SUM(${range(topRow)})`, s: S.top },
          cell: (s, row) => ({
            v: any(s) ? slots.reduce((n, { slot }) => n + (scoreOf(s, slot) ?? 0), 0) : null,
            f: `IF(COUNT(${range(row)})=0,"",SUM(${range(row)}))`, s: S.sum,
          }),
        });
      }
      const ps = columns.length + 2;
      const before = ps - 1;
      columns.push({
        group, head: "PS", top: { v: 100, s: S.top },
        cell: (s, row) => ({
          v: result(s)?.percentage ?? null, s: decimals(S.sum),
          f: c.shares
            ? `IF(COUNT(${range(row)})=0,"",SUM(${at(last + 1, row)}:${at(before, row)}))`
            : `IF(${at(before, row)}="","",${round(`${at(before, row)}/${at(before, `$${topRow}`)}*${at(ps, `$${topRow}`)}`)})`,
        }),
      });
      columns.push({
        group, head: "WS", top: { v: c.weight / 100, s: percent(S.top) },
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
          head: "Initial grade", width: 13,
          cell: (s, row) => {
            const all = weighted.map((w) => at(w, row)).join(",");
            return { v: of(s).initial, f: `IF(COUNT(${all})<${weighted.length},"",SUM(${all}))`, s: decimals(S.sum) };
          },
        },
        {
          head: "Term grade", width: 12,
          cell: (s, row) => ({ v: of(s).grade, f: `IF(${at(initial, row)}="","",${lookup(`ROUND(${at(initial, row)},8)`, "A", "B", TRANSMUTATION_TABLE.length)})`, s: S.grade }),
        },
        descriptorColumn(initial + 1, (s) => of(s).grade),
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
        descriptorColumn(last + 1, final),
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
        group: yearly ? `Term ${s.term}` : s.area, head: `${c.item}${c.skill ? ` ${c.skill}` : ""}`, width: c.skill ? 11 : 9,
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
    if (notes.length) sheets.push(learnerSheet("Notes to parents", "Notes to parents", notes).spec);

    const monthly = map.grids.find((g) => g.kind === "daysPresent");
    const months = (monthly?.columns ?? []).filter((c) => used(monthly!.id, c.key));
    if (monthly && months.length) {
      const classDays = (c: EntryColumn) => {
        const field = map.fields.find((f) => f.cell === c.classDaysCell);
        return Number(cls.extras?.[field?.id ?? ""] ?? field?.prefilled ?? 0);
      };
      const sum = (row: number) => `SUM(${at(2, row)}:${at(months.length + 1, row)})`;
      const topRow = 5;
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

  // ---- Daily attendance
  const marked = days.filter((day) => students.some((s) => day.marks[s.id]));
  if (marked.length) {
    const count = (code: "P" | "L" | "A", head: string): Column => ({
      group: "Total", head, width: 9,
      cell: (s, row) => ({ v: marked.filter((day) => day.marks[s.id] === code).length, f: `COUNTIF(${at(2, row)}:${at(marked.length + 1, row)},"${code}")`, s: S.grade }),
    });
    sheets.push(learnerSheet("Attendance", "Attendance", [
      ...marked.map((day): Column => {
        const [y, m, date] = day.date.split("-").map(Number);
        return {
          group: new Date(y, m - 1, 1).toLocaleDateString("en-PH", { month: "long", year: "numeric" }), head: String(date), width: 5,
          cell: (s) => ({ v: day.marks[s.id] ?? null, s: S.cell }),
        };
      }),
      count("P", "Present"), count("L", "Late"), count("A", "Absent"),
    ], undefined, [[{ v: "P: present. L: late. A: absent. Late learners were in class.", s: S.note }]]).spec);
  }

  if (gradeCells.size) sheets.push(scaleSheet());
  return buildXlsx(sheets);
}

/** Looks a number up in the grade scale: the last row that is not above it. */
const lookup = (value: string, from: string, to: string, count: number) => {
  const range = (c: string) => `${quote(SCALE)}$${c}$${SCALE_ROW}:$${c}$${SCALE_ROW + count - 1}`;
  return `LOOKUP(${value},${range(from)},${range(to)})`;
};

const descriptorColumn = (gradeColumn: number, gradeOf: (s: Student) => number | null): Column => ({
  head: "Descriptor", width: 15,
  cell: (s, row) => {
    const grade = gradeOf(s);
    return { v: grade === null ? null : describe(grade), f: `IF(${at(gradeColumn, row)}="","",${lookup(at(gradeColumn, row), "D", "E", DESCRIPTORS.length)})`, s: S.sum };
  },
});

function scaleSheet(): SheetSpec {
  const steps = [...TRANSMUTATION_TABLE].reverse(); // LOOKUP needs the lowest first
  const names = [...DESCRIPTORS].reverse();
  return {
    name: SCALE,
    widths: [16, 14, 4, 16, 18],
    heights: { 1: 26 },
    rows: [
      [{ v: "Grade scale", s: S.title }],
      [],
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
