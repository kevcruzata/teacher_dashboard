import type { EntryRow } from "./db";
import { inClass } from "./enrollment";
import type { ClassData } from "./metrics";
import type { EntryColumn, TemplateMap } from "./template-map";

const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

/** The file has two September columns. Term 1 ends mid-month, so the 1st to 15th counts as Term 1. */
export function columnFor(date: string, keys: string[]) {
  const [, month, day] = date.split("-").map(Number);
  const name = Object.keys(MONTHS).find((k) => MONTHS[k] === month);
  const matches = keys.filter((k) => name && k.startsWith(name));
  return matches.length > 1 ? matches[day <= 15 ? 0 : 1] : matches[0];
}

/**
 * Days present per month, for the Grade 1 file. A month without a typed number is worked out from the
 * daily marks: class days less the absences marked and the days before enrolling or after leaving. Late counts as present. A learner without a single
 * mark that month stays blank.
 */
export function monthlyDays({ cls, students, entries, days }: ClassData, map: TemplateMap) {
  const grid = map.grids.find((g) => g.kind === "daysPresent");
  const columns: EntryColumn[] = grid?.columns ?? [];
  const keys = columns.map((c) => c.key);
  const typed = new Map(entries.filter((e) => e.grid === grid?.id).map((e) => [e.studentId, e.values]));
  const months = columns.map((c) => days.filter((d) => columnFor(d.date, keys) === c.key && students.some((s) => d.marks[s.id])));
  /** Typed by the teacher, or DepEd's own count, or more when more days than that were recorded. */
  const classDays = columns.map((c, i) => {
    const field = map.fields.find((f) => f.cell === c.classDaysCell && f.prefilled !== undefined);
    const own = cls.extras?.[field?.id ?? ""];
    return { id: field?.id ?? c.key, value: own === undefined ? Math.max(Number(field?.prefilled ?? 0), months[i].length) : Number(own) };
  });
  const counted = new Set<string>();

  const rows = !grid ? [] : students.map((s): EntryRow => {
    const values = { ...typed.get(s.id) };
    columns.forEach((c, i) => {
      if (values[c.key] !== undefined) return;
      const marks = months[i].map((d) => d.marks[s.id]).filter(Boolean);
      if (!marks.length) return;
      const away = months[i].filter((d) => !d.marks[s.id] && !inClass(s, d.date)).length;
      values[c.key] = Math.max(0, classDays[i].value - marks.filter((m) => m === "A").length - away);
      counted.add(c.key);
    });
    return { id: `${s.id}:${grid.id}`, classId: cls.id, studentId: s.id, grid: grid.id, values };
  });

  return {
    grid, columns, classDays, typed,
    values: new Map(rows.map((r) => [r.studentId, r.values])),
    /** Every entry of the class, with the counted months filled in. */
    entries: [...entries.filter((e) => e.grid !== grid?.id), ...rows.filter((r) => Object.keys(r.values).length)],
    /** Months counted from daily marks, and how much of each was marked. */
    counted: columns.flatMap((c, i) => (counted.has(c.key) ? [{ ...c, marked: months[i].length, of: classDays[i].value }] : [])),
    /** Totals that stay blank because the learner had not joined yet, or had left. */
    away: rows.reduce((sum, r, n) => sum + columns.filter((c, i) =>
      r.values[c.key] === undefined && months[i].length > 0 && months[i].every((d) => !inClass(students[n], d.date))).length, 0),
    /** Months that have daily marks. */
    recorded: columns.filter((_, i) => months[i].length > 0),
  };
}
