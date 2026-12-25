import { TERMS, type AttendanceDay, type ClassRecord, type ScoreRow, type Student, type TermSheet } from "./db";
import {
  COMPONENTS, computeTermGrade, describe, DESCRIPTORS, PASSING_GRADE, runningGrade,
  type Component, type TermGrade,
} from "./grading";

export const ABSENCE_LIMIT = 3;

export interface ClassData {
  cls: ClassRecord;
  students: Student[]; // sorted: male then female, A to Z
  terms: TermSheet[];
  scores: ScoreRow[];
  days: AttendanceDay[]; // sorted by date
}

export interface StudentSummary {
  student: Student;
  termGrades: (TermGrade | null)[];
  grade: number | null;
  absences: number;
  lates: number;
  isFailing: boolean;
  isOftenAbsent: boolean;
}

export const sortStudents = (students: Student[]) =>
  [...students].sort((a, b) => (a.sex === b.sex ? a.name.localeCompare(b.name, "fil") : a.sex === "M" ? -1 : 1));

const average = (values: number[]) =>
  values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;

const EMPTY = { ww: [], pt: [], ex: [] };

export function summarize(data: ClassData) {
  const { cls, students, terms, scores, days } = data;
  const scoresById = new Map(scores.map((row) => [row.id, row.scores]));
  const termsByNumber = new Map(terms.map((sheet) => [sheet.term, sheet]));

  const summaries: StudentSummary[] = students.map((student) => {
    const termGrades = TERMS.map((term) => {
      const sheet = termsByNumber.get(term);
      if (!sheet) return null;
      return computeTermGrade({
        hps: sheet.hps,
        scores: scoresById.get(`${student.id}:${term}`) ?? EMPTY,
        weights: cls.weights,
        gradeLevel: cls.gradeLevel,
      });
    });
    const grade = runningGrade(termGrades.map((t) => t?.grade ?? null));
    const absences = days.filter((d) => d.marks[student.id] === "A").length;
    const lates = days.filter((d) => d.marks[student.id] === "L").length;
    return {
      student, termGrades, grade, absences, lates,
      isFailing: grade !== null && grade < PASSING_GRADE,
      isOftenAbsent: absences >= ABSENCE_LIMIT,
    };
  });

  const grades = summaries.flatMap((s) => (s.grade === null ? [] : [s.grade]));

  const trend = days
    .map((day) => {
      const marks = students.flatMap((s) => day.marks[s.id] ?? []);
      const present = marks.filter((m) => m === "P").length;
      const late = marks.filter((m) => m === "L").length;
      return { date: day.date, present, absentOrLate: marks.length - present, attended: present + late, marked: marks.length };
    })
    .filter((d) => d.marked > 0);
  const marked = trend.reduce((sum, d) => sum + d.marked, 0);

  return {
    students: summaries,
    gradedCount: grades.length,
    classAverage: average(grades),
    passingRate: grades.length ? (grades.filter((g) => g >= PASSING_GRADE).length / grades.length) * 100 : null,
    /** Late learners still attended. Unmarked learners are left out. */
    attendanceRate: marked ? (trend.reduce((sum, d) => sum + d.attended, 0) / marked) * 100 : null,
    needsAttention: summaries.filter((s) => s.isFailing || s.isOftenAbsent),
    distribution: DESCRIPTORS.map((d) => ({
      name: d.name,
      range: d.range,
      count: grades.filter((g) => describe(g) === d.name).length,
    })),
    trend,
    /** Average percentage score per component, one value per term. */
    componentAverages: COMPONENTS.map((component: Component) => ({
      component,
      terms: TERMS.map((_, i) =>
        average(summaries.flatMap((s) => s.termGrades[i]?.components[component]?.percentage ?? [])),
      ),
    })),
  };
}

export type ClassMetrics = ReturnType<typeof summarize>;
