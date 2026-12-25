import {
  db, emptyScoreRow, emptyTermSheet, newId, TERMS,
  type ClassRecord, type ExportDetails, type Mark, type Sex, type Student, type Term,
} from "./db";
import type { Component } from "./grading";

/** Every write to the database goes through here. */

export type ClassInput = Pick<ClassRecord, "subject" | "gradeLevel" | "section" | "schoolYear" | "teacher" | "weights">;

const SCHOOL_FIELDS = ["region", "division", "schoolId", "schoolName", "schoolHead"] as const;

export async function addClass(input: ClassInput): Promise<string> {
  const id = newId();
  // Ask the browser not to clear this data when storage runs low. Fine if it says no.
  navigator.storage?.persist?.().catch(() => {});
  await db.transaction("rw", db.classes, db.terms, async () => {
    // Reuse the school details from the teacher's latest class, so they are typed only once.
    const latest = (await db.classes.orderBy("createdAt").reverse().toArray()).find((c) => !c.isDemo);
    const details: ExportDetails = {};
    for (const key of SCHOOL_FIELDS) if (latest?.details[key]) details[key] = latest.details[key];
    await db.classes.add({ ...input, id, details, createdAt: new Date().toISOString() });
    await db.terms.bulkAdd(TERMS.map((term) => emptyTermSheet(id, term)));
  });
  return id;
}

export const updateClass = (id: string, changes: Partial<ClassInput>) => db.classes.update(id, changes);

export const updateDetails = (id: string, changes: ExportDetails) =>
  db.classes.where("id").equals(id).modify((c) => {
    c.details = { ...c.details, ...changes };
  });

export const deleteClass = (id: string) =>
  db.transaction("rw", db.classes, db.students, db.terms, db.scores, db.attendance, async () => {
    await db.classes.delete(id);
    for (const table of [db.students, db.terms, db.scores, db.attendance]) {
      await table.where("classId").equals(id).delete();
    }
  });

// Learners

export type StudentInput = { name: string; lrn: string; sex: Sex };

export const addStudents = (classId: string, students: StudentInput[]) =>
  db.students.bulkAdd(students.map((s) => ({ ...s, id: newId(), classId })));

export const updateStudent = (id: string, input: StudentInput) => db.students.update(id, input);

export const removeStudent = (student: Student) =>
  db.transaction("rw", db.students, db.scores, db.attendance, async () => {
    await db.students.delete(student.id);
    await db.scores.where("studentId").equals(student.id).delete();
    await db.attendance.where("classId").equals(student.classId).modify((day) => {
      delete day.marks[student.id];
    });
  });

// Gradebook

export const setScore = (
  classId: string, studentId: string, term: Term, component: Component, slot: number, value: number | null,
) =>
  db.transaction("rw", db.scores, async () => {
    const row = (await db.scores.get(`${studentId}:${term}`)) ?? emptyScoreRow(classId, studentId, term);
    const slots = row.scores[component];
    while (slots.length <= slot) slots.push(null);
    slots[slot] = value;
    await db.scores.put(row);
  });

const editTerm = (classId: string, term: Term, edit: (hps: ReturnType<typeof emptyTermSheet>["hps"]) => void) =>
  db.transaction("rw", db.terms, async () => {
    const sheet = (await db.terms.get(`${classId}:${term}`)) ?? emptyTermSheet(classId, term);
    edit(sheet.hps);
    await db.terms.put(sheet);
  });

export const setHps = (classId: string, term: Term, component: Component, slot: number, value: number | null) =>
  editTerm(classId, term, (hps) => {
    hps[component][slot] = value;
  });

export const MAX_COLUMNS = 10;

export const addColumn = (classId: string, term: Term, component: Component) =>
  editTerm(classId, term, (hps) => {
    if (hps[component].length < MAX_COLUMNS) hps[component].push(null);
  });

/** Removes the last column, but only while it is still empty. */
export const removeLastColumn = (classId: string, term: Term, component: Component) =>
  editTerm(classId, term, (hps) => {
    if (hps[component].length > 1 && hps[component].at(-1) === null) hps[component].pop();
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
