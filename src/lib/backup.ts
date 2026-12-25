import { db, type AttendanceDay, type ClassRecord, type ScoreRow, type Student, type TermSheet } from "./db";
import { COMPONENTS } from "./grading";

interface Backup {
  app: "teach";
  version: 1;
  exportedAt: string;
  data: {
    classes: ClassRecord[];
    students: Student[];
    terms: TermSheet[];
    scores: ScoreRow[];
    attendance: AttendanceDay[];
  };
}

export async function createBackup(): Promise<Backup> {
  const [classes, students, terms, scores, attendance] = await db.transaction("r", db.tables, () =>
    Promise.all([
      db.classes.toArray(), db.students.toArray(), db.terms.toArray(), db.scores.toArray(), db.attendance.toArray(),
    ]),
  );
  return {
    app: "teach",
    version: 1,
    exportedAt: new Date().toISOString(),
    data: { classes, students, terms, scores, attendance },
  };
}

type Loose = Record<string, unknown>;
const isObject = (v: unknown): v is Loose => typeof v === "object" && v !== null && !Array.isArray(v);
const strings = (row: Loose, ...keys: string[]) => keys.every((k) => typeof row[k] === "string");
const isTerm = (v: unknown) => v === 1 || v === 2 || v === 3;
const isSlots = (v: unknown) =>
  isObject(v) &&
  COMPONENTS.every((c) => {
    const slots = v[c];
    return Array.isArray(slots) && slots.length <= 10 && slots.every((n) => n === null || (Number.isFinite(n) && n >= 0));
  });

const CHECKS: Record<keyof Backup["data"], (row: Loose) => boolean> = {
  classes: (r) =>
    strings(r, "id", "subject", "section", "schoolYear", "teacher", "createdAt") &&
    Number.isInteger(r.gradeLevel) &&
    isObject(r.details) &&
    isObject(r.weights) &&
    COMPONENTS.every((c) => Number.isFinite((r.weights as Loose)[c])),
  students: (r) => strings(r, "id", "classId", "name", "lrn") && (r.sex === "M" || r.sex === "F"),
  terms: (r) => strings(r, "id", "classId") && isTerm(r.term) && isSlots(r.hps),
  scores: (r) => strings(r, "id", "classId", "studentId") && isTerm(r.term) && isSlots(r.scores),
  attendance: (r) =>
    strings(r, "id", "classId", "date") &&
    /^\d{4}-\d{2}-\d{2}$/.test(r.date as string) &&
    isObject(r.marks) &&
    Object.values(r.marks).every((m) => m === "P" || m === "A" || m === "L"),
};

/** Reads a backup file. Throws a message a teacher can act on if anything is off. */
export function parseBackup(text: string): Backup {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    throw new Error("This file is not a Teach backup. Choose a .json file saved with “Export all data”.");
  }
  if (!isObject(file) || file.app !== "teach" || !isObject(file.data)) {
    throw new Error("This file is not a Teach backup. Choose a .json file saved with “Export all data”.");
  }
  if (file.version !== 1) throw new Error("This backup was made by a newer version of Teach.");
  for (const [table, check] of Object.entries(CHECKS)) {
    const rows = file.data[table];
    if (!Array.isArray(rows) || !rows.every((row) => isObject(row) && check(row))) {
      throw new Error(`This backup is damaged: its ${table} could not be read. Nothing was changed.`);
    }
  }
  return file as unknown as Backup;
}

/** Replaces everything on this device. All or nothing. */
export const restoreBackup = ({ data }: Backup) =>
  db.transaction("rw", db.tables, async () => {
    for (const table of db.tables) await table.clear();
    await db.classes.bulkAdd(data.classes);
    await db.students.bulkAdd(data.students);
    await db.terms.bulkAdd(data.terms);
    await db.scores.bulkAdd(data.scores);
    await db.attendance.bulkAdd(data.attendance);
  });
