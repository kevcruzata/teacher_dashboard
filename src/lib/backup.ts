import { db, type AttendanceDay, type ClassRecord, type EntryRow, type HpsRow, type ScoreRow, type Student } from "./db";
import { immediately, resetDrafts } from "./draft";
import { MAX_LOGOS, type SchoolTemplate } from "./letterhead";
import { migrateV1, type V1Data } from "./migrate";
import { isPhoto } from "./photo";
import { SCHOOL_FIELDS, type TeacherProfile } from "./profile";

interface Tables {
  classes: ClassRecord[];
  students: Student[];
  terms: HpsRow[];
  scores: ScoreRow[];
  entries: EntryRow[];
  attendance: AttendanceDay[];
  /** The templates and the teacher profiles. Older backups do not have them. */
  settings?: (SchoolTemplate | TeacherProfile)[];
}
export interface Backup {
  app: "teach";
  version: 2;
  exportedAt: string;
  data: Tables;
}

const TABLES = ["classes", "students", "terms", "scores", "entries", "attendance", "settings"] as const;

export async function createBackup(): Promise<Backup> {
  const rows = await db.transaction("r", db.tables, () => Promise.all(TABLES.map((name) => db.table(name).toArray())));
  return {
    app: "teach",
    version: 2,
    exportedAt: new Date().toISOString(),
    data: Object.fromEntries(TABLES.map((name, i) => [name, rows[i]])) as unknown as Tables,
  };
}

type Loose = Record<string, unknown>;
const isObject = (v: unknown): v is Loose => typeof v === "object" && v !== null && !Array.isArray(v);
const strings = (row: Loose, ...keys: string[]) => keys.every((k) => typeof row[k] === "string");
const isSlots = (v: unknown) =>
  isObject(v) &&
  Object.values(v).every(
    (slots) => Array.isArray(slots) && slots.length <= 10 && slots.every((n) => n === null || (Number.isFinite(n) && n >= 0)),
  );
const isShs = (v: unknown) =>
  isObject(v) && strings(v, "category", "cluster") && [1, 2, 3].includes(v.terms as number) &&
  [v.weights, v.examSplit].every((list) => Array.isArray(list) && list.length === 3 && list.every((n) => Number.isFinite(n)));

const move = (v: unknown, ...how: string[]) =>
  v === undefined ||
  (isObject(v) && how.includes(v.how as string) && /^\d{4}-\d{2}-\d{2}$/.test(String(v.date)) &&
    [v.school, v.reason].every((text) => text === undefined || typeof text === "string"));
const student = (r: Loose) =>
  strings(r, "id", "classId", "name", "lrn") && (r.sex === "M" || r.sex === "F") && isPhoto(r.photo) &&
  move(r.joined, "late", "transfer") && move(r.left, "dropped", "transfer");
const attendance = (r: Loose) =>
  strings(r, "id", "classId", "date") &&
  /^\d{4}-\d{2}-\d{2}$/.test(r.date as string) &&
  isObject(r.marks) &&
  Object.values(r.marks).every((m) => m === "P" || m === "A" || m === "L");
const cls = (r: Loose) =>
  strings(r, "id", "subject", "section", "schoolYear", "teacher", "createdAt") && Number.isInteger(r.gradeLevel) && isObject(r.details) &&
  (r.profile === undefined || strings(r, "profile")) && (r.order === undefined || Number.isFinite(r.order)) && (r.deletedAt === undefined || strings(r, "deletedAt"));

const logo = (v: unknown) =>
  isObject(v) && strings(v, "id", "name", "src") && /^data:image\/png;base64,[\w+/=]+$/.test(v.src as string) &&
  [v.width, v.height].every((n) => Number.isFinite(n) && (n as number) > 0);
const template = (r: Loose) =>
  /^template(:|$)/.test(String(r.id)) && strings(r, "title", "color") && typeof r.signatures === "boolean" &&
  (r.skip === undefined || (Array.isArray(r.skip) && r.skip.every((name) => typeof name === "string"))) &&
  [r.left, r.right].every((side) => Array.isArray(side) && side.length <= MAX_LOGOS && side.every(logo)) &&
  Array.isArray(r.lines) && r.lines.every((l) => isObject(l) && strings(l, "id", "text"));
const profile = (r: Loose) =>
  /^profile(:|$)/.test(String(r.id)) && strings(r, "teacher") && [r.createdAt, r.usedAt].every((v) => v === undefined || typeof v === "string") && isPhoto(r.photo) && SCHOOL_FIELDS.every((key) => r[key] === undefined || typeof r[key] === "string");

const CHECKS: Record<1 | 2, Record<string, (row: Loose) => boolean>> = {
  1: {
    classes: (r) => cls(r) && isObject(r.weights) && ["ww", "pt", "ex"].every((k) => Number.isFinite((r.weights as Loose)[k])),
    students: student,
    terms: (r) => strings(r, "id", "classId") && [1, 2, 3].includes(r.term as number) && hasOldSlots(r.hps),
    scores: (r) => strings(r, "id", "classId", "studentId") && [1, 2, 3].includes(r.term as number) && hasOldSlots(r.scores),
    attendance,
  },
  2: {
    classes: (r) => cls(r) && (r.shs === undefined || isShs(r.shs)) && (r.extras === undefined || isObject(r.extras)),
    students: student,
    terms: (r) => strings(r, "id", "classId", "sheet") && isSlots(r.hps),
    scores: (r) => strings(r, "id", "classId", "studentId", "sheet") && isSlots(r.scores),
    entries: (r) =>
      strings(r, "id", "classId", "studentId", "grid") && isObject(r.values) &&
      Object.values(r.values).every((v) => typeof v === "string" || Number.isFinite(v)),
    attendance,
    settings: (r) => template(r) || profile(r),
  },
};
function hasOldSlots(v: unknown) {
  return isSlots(v) && ["ww", "pt", "ex"].every((key) => key in (v as Loose));
}

const NOT_A_BACKUP = "This file is not a Track N Teach backup. Choose a .json file saved with “Export all data”.";

/** Reads a backup file from this or an older version. Throws a message a teacher can act on. */
export function parseBackup(text: string): Backup {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    throw new Error(NOT_A_BACKUP);
  }
  if (!isObject(file) || file.app !== "teach" || !isObject(file.data)) throw new Error(NOT_A_BACKUP);
  if (file.version !== 1 && file.version !== 2) throw new Error("This backup was made by a newer version of Track N Teach. Update the app, then try again.");
  for (const [table, check] of Object.entries(CHECKS[file.version])) {
    const rows = file.data[table];
    if (table === "settings" && rows === undefined) continue;
    if (!Array.isArray(rows) || !rows.every((row) => isObject(row) && check(row))) {
      throw new Error(`This backup is damaged: its ${table} could not be read. Nothing was changed.`);
    }
  }
  if (file.version === 2) return file as unknown as Backup;
  return {
    app: "teach", version: 2, exportedAt: String(file.exportedAt),
    data: { ...(file.data as unknown as Tables), entries: [], ...migrateV1(file.data as unknown as V1Data) },
  };
}

/** Replaces everything on this device. All or nothing. */
export async function restoreBackup({ data }: Backup) {
  await immediately(() => db.transaction("rw", db.tables, async () => {
    for (const name of TABLES) {
      const rows = data[name];
      if (!rows) continue; // an older backup has no template, so the one on this device stays
      await db.table(name).clear();
      await db.table(name).bulkAdd(rows);
    }
  }));
  await resetDrafts();
}
