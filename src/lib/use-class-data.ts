"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useMemo } from "react";
import { db } from "./db";
import { sortStudents, summarize, type ClassData } from "./metrics";

const byDate = (a: { date: string }, b: { date: string }) => a.date.localeCompare(b.date);

/** undefined = loading, null = no such class. Updates by itself after every write. */
export function useClassData(id: string) {
  const data = useLiveQuery(async (): Promise<ClassData | null> => {
    const cls = await db.classes.get(id);
    if (!cls) return null;
    const [students, terms, scores, days] = await Promise.all([
      db.students.where("classId").equals(id).toArray(),
      db.terms.where("classId").equals(id).toArray(),
      db.scores.where("classId").equals(id).toArray(),
      db.attendance.where("classId").equals(id).toArray(),
    ]);
    return { cls, students: sortStudents(students), terms, scores, days: days.sort(byDate) };
  }, [id]);
  const metrics = useMemo(() => (data ? summarize(data) : null), [data]);
  return { data, metrics };
}

export function useAllClasses() {
  return useLiveQuery(async () => {
    const [classes, students, terms, scores, days] = await Promise.all([
      db.classes.orderBy("createdAt").reverse().toArray(),
      db.students.toArray(),
      db.terms.toArray(),
      db.scores.toArray(),
      db.attendance.toArray(),
    ]);
    return classes.map((cls) => {
      const mine = <T extends { classId: string }>(rows: T[]) => rows.filter((r) => r.classId === cls.id);
      return {
        cls,
        metrics: summarize({
          cls,
          students: mine(students),
          terms: mine(terms),
          scores: mine(scores),
          days: mine(days).sort(byDate),
        }),
      };
    });
  });
}
