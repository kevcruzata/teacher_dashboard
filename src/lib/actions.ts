import {
  db, emptySlots, newId, type ClassRecord, type Mark, type SchoolDetails, type Sex, type Student,
} from "./db";
import type { ComponentDef, SlotSet } from "./grading";
import { planFor, type Plan } from "./plan";

/** Every write to the database goes through here. */

export type ClassInput = Pick<ClassRecord, "subject" | "gradeLevel" | "section" | "schoolYear" | "teacher" | "shs">;

const SCHOOL_FIELDS = ["region", "division", "schoolId", "schoolName", "schoolHead", "municipality", "district"] as const;

export async function addClass(input: ClassInput): Promise<string> {
  const id = newId();
  // Ask the browser not to clear this data when storage runs low. Fine if it says no.
  navigator.storage?.persist?.().catch(() => {});
  await db.transaction("rw", db.classes, async () => {
    // Reuse the school details from the teacher's latest class, so they are typed only once.
    const latest = (await db.classes.orderBy("createdAt").reverse().toArray()).find((c) => !c.isDemo);
    const details: SchoolDetails = {};
    for (const key of SCHOOL_FIELDS) if (latest?.details[key]) details[key] = latest.details[key];
    await db.classes.add({ ...input, id, details, createdAt: new Date().toISOString() });
  });
  return id;
}

/** 'input' is complete, so a class that stops being Senior High also loses its old subject details. */
export const updateClass = (id: string, input: ClassInput) =>
  db.classes.where("id").equals(id).modify((c) => {
    Object.assign(c, input);
    if (!input.shs) delete c.shs;
  });

/** Whether changing to this grade and subject would leave recorded scores or ratings behind. */
export async function wouldLoseRecords(cls: ClassRecord, next: ClassInput): Promise<boolean> {
  const [from, to] = [planFor(cls), planFor(next)];
  const sheets = new Set(to.sheets.map((s) => s.id));
  const parts = new Set(to.components.map((c) => c.key));
  if (from.template === to.template && from.kind === "ratings") return false;
  const [rows, entries] = await Promise.all([
    db.scores.where("classId").equals(cls.id).toArray(),
    db.entries.where("classId").equals(cls.id).toArray(),
  ]);
  const lost = rows.some((row) =>
    Object.entries(row.scores).some(
      ([key, slots]) => slots.some((v) => v !== null) && (!sheets.has(row.sheet) || !parts.has(key)),
    ),
  );
  return lost || (from.kind !== to.kind && entries.some((e) => Object.keys(e.values).length > 0));
}

export const updateDetails = (id: string, changes: SchoolDetails) =>
  db.classes.where("id").equals(id).modify((c) => {
    c.details = { ...c.details, ...changes };
  });

/** An empty value goes back to the suggested one. */
export const setExtra = (id: string, field: string, value: string | number | null) =>
  db.classes.where("id").equals(id).modify((c) => {
    c.extras = { ...c.extras };
    if (value === null || value === "") delete c.extras[field];
    else c.extras[field] = value;
  });

export const deleteClass = (id: string) =>
  db.transaction("rw", db.tables, async () => {
    await db.classes.delete(id);
    for (const table of [db.students, db.terms, db.scores, db.entries, db.attendance]) {
      await table.where("classId").equals(id).delete();
    }
  });

export async function deleteDemoClasses() {
  for (const cls of await db.classes.toArray()) if (cls.isDemo) await deleteClass(cls.id);
}

// Learners

export type StudentInput = { name: string; lrn: string; sex: Sex; birthdate?: string };

export const addStudents = (classId: string, students: StudentInput[]) =>
  db.students.bulkAdd(students.map((s) => ({ ...s, id: newId(), classId })));

export const updateStudent = (id: string, input: StudentInput) => db.students.update(id, input);

export const removeStudent = (student: Student) =>
  db.transaction("rw", db.students, db.scores, db.entries, db.attendance, async () => {
    await db.students.delete(student.id);
    await db.entries.where("studentId").equals(student.id).delete();
    await db.scores.where("studentId").equals(student.id).delete();
    await db.attendance.where("classId").equals(student.classId).modify((day) => {
      delete day.marks[student.id];
    });
  });

// Gradebook

export const setScore = (
  student: Student, sheet: string, component: string, slot: number, value: number | null,
) =>
  db.transaction("rw", db.scores, async () => {
    const id = `${student.id}:${sheet}`;
    const row = (await db.scores.get(id)) ?? { id, classId: student.classId, studentId: student.id, sheet, scores: {} };
    const slots = (row.scores[component] ??= []);
    while (slots.length <= slot) slots.push(null);
    slots[slot] = value;
    await db.scores.put(row);
  });

const editHps = (classId: string, sheet: string, plan: Plan, edit: (hps: SlotSet) => void) =>
  db.transaction("rw", db.terms, async () => {
    const id = `${classId}:${sheet}`;
    const row = (await db.terms.get(id)) ?? { id, classId, sheet, hps: {} };
    row.hps = { ...emptySlots(plan.components), ...row.hps };
    edit(row.hps);
    await db.terms.put(row);
  });

export const setHps = (classId: string, sheet: string, plan: Plan, component: string, slot: number, value: number | null) =>
  editHps(classId, sheet, plan, (hps) => {
    hps[component][slot] = value;
  });

export const addColumn = (classId: string, sheet: string, plan: Plan, component: ComponentDef) =>
  editHps(classId, sheet, plan, (hps) => {
    if (hps[component.key].length < component.maxColumns) hps[component.key].push(null);
  });

/** Removes the last column, but only while it is still empty. */
export const removeLastColumn = (classId: string, sheet: string, plan: Plan, component: ComponentDef) =>
  editHps(classId, sheet, plan, (hps) => {
    const slots = hps[component.key];
    if (slots.length > 1 && slots.at(-1) === null) slots.pop();
  });

// Ratings, report card notes, days present and remarks

export const setEntry = (student: Student, grid: string, key: string, value: string | number | null) =>
  setEntries(student.classId, grid, [{ studentId: student.id, key, value }]);

export const setEntries = (
  classId: string, grid: string, changes: { studentId: string; key: string; value: string | number | null }[],
) =>
  db.transaction("rw", db.entries, async () => {
    for (const { studentId, key, value } of changes) {
      const id = `${studentId}:${grid}`;
      const row = (await db.entries.get(id)) ?? { id, classId, studentId, grid, values: {} };
      if (value === null || value === "") delete row.values[key];
      else row.values[key] = value;
      await db.entries.put(row);
    }
  });

// Attendance

export const addAttendanceDay = (classId: string, date: string) =>
  db.transaction("rw", db.attendance, async () => {
    const id = `${classId}:${date}`;
    if (!(await db.attendance.get(id))) await db.attendance.add({ id, classId, date, marks: {} });
  });

export const removeAttendanceDay = (id: string) => db.attendance.delete(id);

const NEXT_MARK: Record<Mark, Mark> = { P: "A", A: "L", L: "P" };

export const cycleMark = (dayId: string, studentId: string) =>
  db.attendance.where("id").equals(dayId).modify((day) => {
    const current = day.marks[studentId];
    day.marks[studentId] = current ? NEXT_MARK[current] : "P";
  });

export const setMarks = (dayId: string, marks: Record<string, Mark>) => db.attendance.update(dayId, { marks });

export const clearAllData = () =>
  db.transaction("rw", db.tables, async () => {
    for (const table of db.tables) await table.clear();
  });
