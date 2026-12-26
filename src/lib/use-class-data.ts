"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useMemo } from "react";
import { byOrder } from "./actions";
import { db } from "./db";
import { DEFAULT_TEMPLATE } from "./letterhead";
import { myClasses } from "./profile";
import { sortStudents, summarize, type ClassData } from "./metrics";

const byDate = (a: { date: string }, b: { date: string }) => a.date.localeCompare(b.date);

/** undefined = loading, null = no such class. Updates by itself after every write. */
export function useClassData(id: string) {
  const data = useLiveQuery(async (): Promise<ClassData | null> => {
    const cls = await db.classes.get(id);
    if (!cls) return null;
    const [students, hps, scores, entries, days] = await Promise.all([
      db.students.where("classId").equals(id).toArray(),
      db.terms.where("classId").equals(id).toArray(),
      db.scores.where("classId").equals(id).toArray(),
      db.entries.where("classId").equals(id).toArray(),
      db.attendance.where("classId").equals(id).toArray(),
    ]);
    return { cls, students: sortStudents(students), hps, scores, entries, days: days.sort(byDate) };
  }, [id]);
  const metrics = useMemo(() => (data ? summarize(data) : null), [data]);
  return { data, metrics };
}

/** The school's template. undefined = loading. */
export const useTemplate = () => useLiveQuery(async () => (await db.settings.get("template")) ?? DEFAULT_TEMPLATE, []);

/** Only those of the profile in use, like every list here. */
const activeClasses = async () => (await myClasses()).filter((c) => !c.deletedAt).sort(byOrder);

/** Names only, for the sidebar. */
export const useClassList = () => useLiveQuery(activeClasses);

/** Latest first. */
export const useTrash = () =>
  useLiveQuery(async () => {
    const classes = (await myClasses()).filter((c) => c.deletedAt);
    classes.sort((a, b) => b.deletedAt!.localeCompare(a.deletedAt!) || byOrder(a, b));
    return Promise.all(classes.map(async (cls) => ({ cls, learners: await db.students.where("classId").equals(cls.id).count() })));
  });
export const useTrashCount = () => useLiveQuery(async () => (await myClasses()).filter((c) => c.deletedAt).length) ?? 0;

export function useAllClasses() {
  return useLiveQuery(async () => {
    const [classes, students, hps, scores, entries, days] = await Promise.all([
      activeClasses(),
      db.students.toArray(),
      db.terms.toArray(),
      db.scores.toArray(),
      db.entries.toArray(),
      db.attendance.toArray(),
    ]);
    return classes.map((cls) => {
      const mine = <T extends { classId: string }>(rows: T[]) => rows.filter((r) => r.classId === cls.id);
      return {
        cls,
        metrics: summarize({
          cls, students: sortStudents(mine(students)), hps: mine(hps), scores: mine(scores), entries: mine(entries),
          days: mine(days).sort(byDate),
        }),
      };
    });
  });
}
