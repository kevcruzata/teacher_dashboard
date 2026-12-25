import Dexie, { type EntityTable, type Table } from "dexie";
import type { SlotSet, Weights } from "./grading";

/** Everything lives in this browser's IndexedDB. Nothing is sent to a server. */

export type Sex = "M" | "F";
export type Term = 1 | 2 | 3;
export type Mark = "P" | "A" | "L";
export const TERMS: Term[] = [1, 2, 3];

/** Extra details that only the official DepEd file needs. */
export interface ExportDetails {
  region?: string;
  division?: string;
  schoolId?: string;
  schoolName?: string;
  schoolHead?: string;
  /** Grades 7 to 10: the subject as written in the official dropdown. */
  learningArea?: string;
  /** Senior High School: picked from the official subject list. */
  category?: string;
  cluster?: string;
  shsSubject?: string;
  termBlock?: string;
}

export interface ClassRecord {
  id: string;
  subject: string;
  gradeLevel: number;
  section: string;
  schoolYear: string; // "2026-2027"
  teacher: string;
  weights: Weights;
  details: ExportDetails;
  isDemo?: boolean;
  createdAt: string;
}

export interface Student {
  id: string;
  classId: string;
  name: string; // "Last, First Middle"
  lrn: string;
  sex: Sex;
}

/** Highest possible scores for one class and term. Array length = number of columns shown. */
export interface TermSheet {
  id: string; // `${classId}:${term}`
  classId: string;
  term: Term;
  hps: SlotSet;
}

export interface ScoreRow {
  id: string; // `${studentId}:${term}`
  classId: string;
  studentId: string;
  term: Term;
  scores: SlotSet;
}

export interface AttendanceDay {
  id: string; // `${classId}:${date}`
  classId: string;
  date: string; // "YYYY-MM-DD"
  marks: Record<string, Mark>; // by student id; no entry = not marked yet
}

class TeachDatabase extends Dexie {
  classes!: EntityTable<ClassRecord, "id">;
  students!: Table<Student, string>;
  terms!: Table<TermSheet, string>;
  scores!: Table<ScoreRow, string>;
  attendance!: Table<AttendanceDay, string>;

  constructor() {
    super("teach");
    this.version(1).stores({
      classes: "id, createdAt",
      students: "id, classId",
      terms: "id, classId",
      scores: "id, classId, studentId",
      attendance: "id, classId",
    });
  }
}

export const db = new TeachDatabase();

export const emptyTermSheet = (classId: string, term: Term): TermSheet => ({
  id: `${classId}:${term}`,
  classId,
  term,
  hps: { ww: Array(5).fill(null), pt: Array(5).fill(null), ex: Array(3).fill(null) },
});

export const emptyScoreRow = (classId: string, studentId: string, term: Term): ScoreRow => ({
  id: `${studentId}:${term}`,
  classId,
  studentId,
  term,
  scores: { ww: [], pt: [], ex: [] },
});

/** crypto.randomUUID is missing when testing over plain http on a tablet, so build the id by hand. */
export function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
