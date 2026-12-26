import {
  db, emptySlots, newId, type ClassRecord, type Mark, type SchoolDetails, type Sex, type Student,
} from "./db";
import { closeDraft, immediately, resetDrafts, saveDraft } from "./draft";
import { removeTabs } from "./tabs";
import type { ComponentDef, SlotSet } from "./grading";
import { planFor, type Plan } from "./plan";
import { getProfiles, latestClass, startingDetails } from "./profile";

/** Every write to the database goes through here. */

export type ClassInput = Pick<ClassRecord, "subject" | "gradeLevel" | "section" | "schoolYear" | "teacher" | "shs">;

export async function addClass(input: ClassInput): Promise<string> {
  const id = newId();
  // Ask the browser not to clear this data when storage runs low. Fine if it says no.
  navigator.storage?.persist?.().catch(() => {});
  await immediately(() => db.transaction("rw", db.classes, db.settings, async () => {
    // The school details come from the profile or the latest class, so they are typed only once.
    const { current } = await getProfiles();
    const details = startingDetails(current, (await latestClass())?.details);
    await db.classes.add({ ...input, id, details, ...(current && { profile: current.id }), createdAt: new Date().toISOString() });
  }));
  return id;
}

/** 'input' is complete, so a class that stops being Senior High also loses its old subject details. */
const updateClass = (id: string, input: ClassInput) =>
  db.classes.where("id").equals(id).modify((c) => {
    Object.assign(c, input);
    if (!input.shs) delete c.shs;
  });

/** Whether changing to this grade and subject would leave recorded scores or ratings behind. */
async function wouldLoseRecords(cls: ClassRecord, next: ClassInput): Promise<boolean> {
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

/** Saves an edit, or returns why it cannot be saved. */
export async function editClass(cls: ClassRecord, input: ClassInput): Promise<string | void> {
  if (await wouldLoseRecords(cls, input)) {
    return "This class already has records that the new grade or subject cannot hold. Add it as a new class instead.";
  }
  await updateClass(cls.id, input);
}

const LAST = Number.MAX_SAFE_INTEGER;
export const byOrder = (a: ClassRecord, b: ClassRecord) =>
  (a.order ?? LAST) - (b.order ?? LAST) || a.createdAt.localeCompare(b.createdAt);

/** Puts a class right before or after another one. The two need not be neighbours: a filter may hide some between them. */
export const moveClass = (id: string, side: "before" | "after", otherId: string) =>
  immediately(() => db.transaction("rw", db.classes, async () => {
    const all = (await db.classes.toArray()).sort(byOrder);
    const moving = all.find((c) => c.id === id);
    const rest = all.filter((c) => c.id !== id);
    const at = rest.findIndex((c) => c.id === otherId);
    if (!moving || at < 0) return;
    rest.splice(side === "before" ? at : at + 1, 0, moving);
    await db.classes.bulkPut(rest.map((c, order) => ({ ...c, order })));
  }));

/** The class disappears from the lists but keeps every record. */
export async function trashClasses(ids: string[]) {
  for (const id of ids) {
    await saveDraft(id); // the class keeps what was typed in it
    closeDraft(id);
  }
  await immediately(() => db.classes.where("id").anyOf(ids).modify({ deletedAt: new Date().toISOString() }));
  removeTabs(ids);
}

export const restoreClasses = (ids: string[]) =>
  immediately(() => db.classes.where("id").anyOf(ids).modify((c) => {
    delete c.deletedAt;
  }));

export const deleteForever = (ids: string[]) =>
  immediately(() => db.transaction("rw", db.tables, async () => {
    await db.classes.bulkDelete(ids);
    for (const table of [db.students, db.terms, db.scores, db.entries, db.attendance]) {
      await table.where("classId").anyOf(ids).delete();
    }
  }));

// Learners

export type StudentInput = { name: string; lrn: string; sex: Sex; birthdate?: string } & Pick<Student, "photo" | "joined" | "left">;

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

/**
 * Deletes a column with its highest possible score and everyone's scores. The columns after it move one place to the left.
 * An exam keeps its place, as each exam has a share of its own.
 */
export const deleteColumn = (classId: string, sheet: string, plan: Plan, component: ComponentDef, slot: number) =>
  db.transaction("rw", db.terms, db.scores, async () => {
    const drop = (slots: (number | null)[]) => {
      if (component.shares) slots[slot] = null;
      else slots.splice(slot, 1);
    };
    await editHps(classId, sheet, plan, (hps) => {
      const slots = hps[component.key];
      drop(slots);
      while (slots.length < component.columns) slots.push(null);
    });
    await db.scores.where("classId").equals(classId).modify((row) => {
      const slots = row.scores[component.key];
      if (row.sheet === sheet && slots && slot < slots.length) drop(slots);
    });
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

export const removeAttendanceDay = (id: string) => db.attendance.delete(id);

/** The day is created with its first mark, and is gone again when no mark is left. */
export const changeMarks = (classId: string, date: string, change: (marks: Record<string, Mark>) => Record<string, Mark>) =>
  db.transaction("rw", db.attendance, async () => {
    const id = `${classId}:${date}`;
    const marks = change((await db.attendance.get(id))?.marks ?? {});
    if (Object.keys(marks).length) await db.attendance.put({ id, classId, date, marks });
    else await db.attendance.delete(id);
  });

/** Choosing the mark a learner already has takes it away. */
export const toggleMark = (classId: string, date: string, studentId: string, mark: Mark) =>
  changeMarks(classId, date, ({ [studentId]: current, ...others }) => (current === mark ? others : { ...others, [studentId]: mark }));

export async function clearAllData() {
  await immediately(() => db.transaction("rw", db.tables, async () => {
    for (const table of db.tables) await table.clear();
  }));
  await resetDrafts();
}
