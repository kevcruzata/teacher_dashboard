import type { UnsavedRow } from "./draft";
import type { SchoolTemplate } from "./letterhead";
import Dexie, { type EntityTable, type Table } from "dexie";
import type { ComponentDef, SlotSet } from "./grading";
import { migrateV1 } from "./migrate";

/** Everything lives in this browser's IndexedDB. Nothing is sent to a server. */

export type Sex = "M" | "F";
export type Term = 1 | 2 | 3;
export type Mark = "P" | "A" | "L";

export interface SchoolDetails {
  region?: string;
  division?: string;
  schoolId?: string;
  schoolName?: string;
  schoolHead?: string;
  /** Kinder and Grade 1 files only. */
  municipality?: string;
  district?: string;
}

/** Senior High School subject, as listed in the official file. */
export interface ShsSubject {
  category: string;
  cluster: string;
  terms: 1 | 2 | 3;
  termBlock?: string;
  weights: [written: number, performance: number, exams: number]; // whole percents
  examSplit: number[]; // whole percents
  /** Set for 'Other elective' subjects, which are not in the catalog. */
  units?: number;
}

export interface ClassRecord {
  id: string;
  subject: string;
  gradeLevel: number; // 0 = Kinder
  section: string;
  schoolYear: string; // "2026-2027"
  teacher: string; // the adviser for Kinder and Grade 1
  shs?: ShsSubject;
  details: SchoolDetails;
  /** The teacher profile it belongs to. See ownerOf in profile.ts. */
  profile?: string;
  /** Grade 1 only: class days per month, by field id in the template map. */
  extras?: Record<string, string | number>;
  isDemo?: boolean;
  createdAt: string;
  /** Place in the class list. Classes without one come last, oldest first. */
  order?: number;
  /** Set while the class is in the trash. */
  deletedAt?: string;
}

export interface Student {
  id: string;
  classId: string;
  name: string; // "Last, First Middle"
  lrn: string;
  sex: Sex;
  birthdate?: string; // "YYYY-MM-DD"
  photo?: string; // a small square JPG as a data address
  /** Only for a learner who was not there from the start. 'date' is the first day in class. */
  joined?: { how: "late" | "transfer"; date: string; school?: string };
  /** Only for a learner who left. 'date' is the last day in class. */
  left?: { how: "dropped" | "transfer"; date: string; school?: string; reason?: string };
}

/** Highest possible scores for one official score sheet. Array length = number of columns shown. */
export interface HpsRow {
  id: string; // `${classId}:${sheet}`
  classId: string;
  sheet: string; // grid id in the template map
  hps: SlotSet;
}

export interface ScoreRow {
  id: string; // `${studentId}:${sheet}`
  classId: string;
  studentId: string;
  sheet: string;
  scores: SlotSet;
}

/** Everything that is not a score: ratings, report card notes, days present, remarks. */
export interface EntryRow {
  id: string; // `${studentId}:${grid}`
  classId: string;
  studentId: string;
  grid: string; // grid id in the template map
  values: Record<string, string | number>; // by column key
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
  terms!: Table<HpsRow, string>;
  scores!: Table<ScoreRow, string>;
  entries!: Table<EntryRow, string>;
  attendance!: Table<AttendanceDay, string>;
  settings!: Table<SchoolTemplate, string>;
  /** How rows looked before edits that are not saved yet. See draft.ts. */
  unsaved!: Table<UnsavedRow, string>;

  constructor() {
    super("teach");
    const tables = {
      classes: "id, createdAt",
      students: "id, classId",
      terms: "id, classId",
      scores: "id, classId, studentId",
      attendance: "id, classId",
    };
    this.version(1).stores(tables);
    this.version(2)
      .stores({ ...tables, entries: "id, classId, studentId" })
      .upgrade(async (tx) => {
        const names = ["classes", "terms", "scores"] as const;
        const [classes, terms, scores] = await Promise.all(names.map((name) => tx.table(name).toArray()));
        const next = migrateV1({ classes, terms, scores });
        for (const name of names) {
          await tx.table(name).clear();
          await tx.table(name).bulkAdd(next[name]);
        }
      });
    this.version(3).stores({ settings: "id" });
    this.version(4).stores({ unsaved: "id, session" });
    // Profiles used to share one template. Each gets a copy, so they can differ from now on.
    this.version(5).stores({}).upgrade(async (tx) => {
      const settings = tx.table("settings");
      const shared = await settings.get("template");
      if (!shared) return;
      for (const key of await settings.where("id").startsWith("profile:").primaryKeys()) {
        await settings.put({ ...shared, id: String(key).replace("profile", "template") });
      }
    });
  }
}

export const db = new TeachDatabase();

export const emptySlots = (components: ComponentDef[]): SlotSet =>
  Object.fromEntries(components.map((c) => [c.key, Array(c.columns).fill(null)]));

/** crypto.randomUUID is missing when testing over plain http on a tablet, so build the id by hand. */
export function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
