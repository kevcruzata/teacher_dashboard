import type { AttendanceDay, ClassRecord, EntryRow, HpsRow, ScoreRow, Student, Term } from "./db";
import {
  averageGrade, computeSheetGrade, describe, DESCRIPTORS, PASSING_GRADE, type SheetGrade, type SlotSet,
} from "./grading";
import { planFor, type Plan } from "./plan";
import { ratingMix } from "./ratings";

export const ABSENCE_LIMIT = 3;
export const ALL_TERMS: Term[] = [1, 2, 3];

export interface ClassData {
  cls: ClassRecord;
  students: Student[]; // sorted: male then female, A to Z
  hps: HpsRow[];
  scores: ScoreRow[];
  entries: EntryRow[];
  days: AttendanceDay[]; // sorted by date
}

export interface StudentSummary {
  student: Student;
  sheets: Record<string, SheetGrade>;
  /** Index 0 = Term 1. MAPEH averages its two sheets, as Final Grades does. */
  termGrades: (number | null)[];
  /** Average of the terms graded so far. */
  grade: number | null;
  /** The official final grade. null until every term taught has a grade. */
  final: number | null;
  /** Marked present. Late learners are in 'lates'. */
  presents: number;
  absences: number;
  lates: number;
  isFailing: boolean;
  isOftenAbsent: boolean;
}

/** Who needs help first: 1 = low grade and often absent, 2 = low grade, 3 = often absent. */
export const priorityOf = (s: StudentSummary) => (s.isFailing ? (s.isOftenAbsent ? 1 : 2) : 3);

/** Within a priority: the lowest grade first, then the most absences. */
const byUrgency = (a: StudentSummary, b: StudentSummary) =>
  priorityOf(a) - priorityOf(b) || (a.isFailing ? a.grade! - b.grade! : 0) || b.absences - a.absences;

export const sortStudents = (students: Student[]) =>
  [...students].sort((a, b) => (a.sex === b.sex ? a.name.localeCompare(b.name, "fil") : a.sex === "M" ? -1 : 1));

const average = (values: number[]) =>
  values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;

const NONE: SlotSet = {};

export function summarize(data: ClassData, plan: Plan = planFor(data.cls)) {
  const { students, days } = data;
  const scores = new Map(data.scores.map((row) => [row.id, row.scores]));
  const hps = new Map(data.hps.map((row) => [row.sheet, row.hps]));

  const summaries: StudentSummary[] = students.map((student) => {
    const sheets = Object.fromEntries(
      plan.sheets.map(({ id }) => [
        id,
        computeSheetGrade(plan.components, hps.get(id) ?? NONE, scores.get(`${student.id}:${id}`) ?? NONE, plan.roundsSteps),
      ]),
    );
    const termGrades = ALL_TERMS.map((term) =>
      averageGrade(plan.sheets.filter((s) => s.term === term).map((s) => sheets[s.id].grade)),
    );
    const taught = plan.kind === "scores" ? plan.terms.map((t) => termGrades[t - 1]) : [];
    const grade = averageGrade(taught);
    const absences = days.filter((d) => d.marks[student.id] === "A").length;
    return {
      student, sheets, termGrades, grade, absences,
      final: taught.length > 0 && taught.every((g) => g !== null) ? grade : null,
      presents: days.filter((d) => d.marks[student.id] === "P").length,
      lates: days.filter((d) => d.marks[student.id] === "L").length,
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
      return { date: day.date, present, late, absent: marks.length - present - late, attended: present + late, marked: marks.length };
    })
    .filter((d) => d.marked > 0);
  const marked = trend.reduce((sum, d) => sum + d.marked, 0);

  return {
    plan,
    students: summaries,
    gradedCount: grades.length,
    classAverage: average(grades),
    /** Kinder and Grade 1 have no number average, so they show the most common rating instead. */
    ratings: ratingMix(data.cls.gradeLevel, data.entries),
    passingRate: grades.length ? (grades.filter((g) => g >= PASSING_GRADE).length / grades.length) * 100 : null,
    /** Late learners still attended. Unmarked learners are left out. */
    attendanceRate: marked ? (trend.reduce((sum, d) => sum + d.attended, 0) / marked) * 100 : null,
    /** The most urgent first. Learners who left the class are not listed. */
    needsAttention: summaries.filter((s) => (s.isFailing || s.isOftenAbsent) && !s.student.left).sort(byUrgency),
    distribution: DESCRIPTORS.map((d) => ({
      ...d,
      learners: summaries.filter((s) => s.grade !== null && describe(s.grade) === d.name),
    })),
    trend,
    /** Average percentage score per component, one value per term. */
    componentAverages: plan.components.map(({ key, label, tone }) => ({
      key,
      label,
      tone,
      terms: ALL_TERMS.map((term) =>
        average(
          summaries.flatMap((s) =>
            plan.sheets.filter((x) => x.term === term).flatMap((x) => s.sheets[x.id].components[key]?.percentage ?? []),
          ),
        ),
      ),
    })),
  };
}

export type ClassMetrics = ReturnType<typeof summarize>;
