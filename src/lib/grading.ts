/**
 * DepEd grading math (DepEd Order No. 015, s. 2026).
 *
 * Pure functions only: no React, no database. The steps mirror the official E-Class Record sheets:
 *
 *   1. Percentage score (PS) = learner's total / highest possible total x 100
 *   2. Weighted score (WS)   = PS x component weight
 *   3. Initial grade         = sum of the weighted scores
 *   4. Term grade            = initial grade looked up in the transmutation table
 */

export type Component = "ww" | "pt" | "ex";
export type Weights = Record<Component, number>; // whole percents, total 100
export type Slots = (number | null)[]; // one entry per column; null = blank
export type SlotSet = Record<Component, Slots>;

export const COMPONENTS: Component[] = ["ww", "pt", "ex"];
export const COMPONENT_LABELS: Record<Component, string> = {
  ww: "Written works",
  pt: "Performance tasks",
  ex: "Examinations",
};

export const DEFAULT_WEIGHTS: Weights = { ww: 20, pt: 50, ex: 30 };
export const PASSING_GRADE = 75;

/** Share of each exam in the examinations component: ST1, ST2, Term Exam. */
export const EXAM_SHARES = [30, 30, 40];

/** [lowest initial grade, transmuted grade], copied from the official templates. */
export const TRANSMUTATION_TABLE: readonly (readonly [number, number])[] = [
  [99.5, 100], [98.32, 99], [97.14, 98], [95.96, 97], [94.78, 96], [93.6, 95],
  [92.42, 94], [91.24, 93], [90.06, 92], [88.88, 91], [87.7, 90], [86.52, 89],
  [85.34, 88], [84.16, 87], [82.98, 86], [81.8, 85], [80.62, 84], [79.44, 83],
  [78.26, 82], [77.08, 81], [75.9, 80], [74.72, 79], [73.54, 78], [72.36, 77],
  [71.18, 76], [70, 75], [65.34, 74], [60.67, 73], [56.01, 72], [51.34, 71],
  [46.67, 70], [42.01, 69], [37.34, 68], [32.68, 67], [28.01, 66], [23.35, 65],
  [18.68, 64], [14.01, 63], [9.35, 62], [4.68, 61], [0, 60],
];

export const DESCRIPTORS = [
  { name: "Advancing", min: 90, range: "90–100" },
  { name: "Benchmarking", min: 80, range: "80–89" },
  { name: "Connecting", min: 75, range: "75–79" },
  { name: "Developing", min: 65, range: "65–74" },
  { name: "Emerging", min: 0, range: "Below 65" },
] as const;

export type Descriptor = (typeof DESCRIPTORS)[number]["name"];

export interface ComponentResult {
  total: number;
  percentage: number;
  weighted: number;
}

export interface TermGrade {
  components: Record<Component, ComponentResult | null>;
  /** null until every weighted component has at least one score. */
  initial: number | null;
  grade: number | null;
  descriptor: Descriptor | null;
  /** Weighted components that have no score yet. */
  waitingFor: Component[];
  /** Blank scores in columns that already have a highest possible score. They count as zero. */
  blanks: number;
}

/** Removes floating-point noise such as 69.99999999999999. */
const clean = (value: number) => Number(value.toPrecision(12));

/** Rounds half up to 2 decimals, the way Excel's ROUND does. */
export const round2 = (value: number) => Math.round(clean(value * 100)) / 100;

export function transmute(initial: number): number {
  const value = clean(initial);
  return TRANSMUTATION_TABLE.find(([min]) => value >= min)?.[1] ?? 60;
}

export function describe(grade: number): Descriptor {
  return DESCRIPTORS.find((d) => grade >= d.min)!.name;
}

/** The Senior High School sheet rounds every step to 2 decimals. The Grades 2 to 10 sheets do not. */
export const roundsEachStep = (gradeLevel: number) => gradeLevel >= 11;

function scoreComponent(key: Component, hps: Slots, scores: Slots, round: (n: number) => number) {
  const columns = hps
    .map((max, slot) => ({ max, slot, score: scores[slot] ?? null }))
    .filter((c): c is { max: number; slot: number; score: number | null } => c.max !== null && c.max > 0);
  const blanks = columns.filter((c) => c.score === null).length;
  if (blanks === columns.length) return { result: null, blanks };

  const total = columns.reduce((sum, c) => sum + (c.score ?? 0), 0);
  const percentage =
    key === "ex"
      ? // Each exam carries a fixed share, so an exam that has not been set also counts as zero.
        columns.reduce((sum, c) => sum + round(((c.score ?? 0) / c.max) * EXAM_SHARES[c.slot]), 0)
      : round((total / columns.reduce((sum, c) => sum + c.max, 0)) * 100);
  return { result: { total, percentage }, blanks };
}

export function computeTermGrade(input: {
  hps: SlotSet;
  scores: SlotSet;
  weights: Weights;
  gradeLevel: number;
}): TermGrade {
  const round = roundsEachStep(input.gradeLevel) ? round2 : (n: number) => n;
  const components: TermGrade["components"] = { ww: null, pt: null, ex: null };
  const waitingFor: Component[] = [];
  let sum = 0;
  let blanks = 0;

  for (const key of COMPONENTS) {
    const scored = scoreComponent(key, input.hps[key], input.scores[key], round);
    blanks += scored.blanks;
    if (scored.result) {
      const weighted = round((scored.result.percentage * input.weights[key]) / 100);
      components[key] = { ...scored.result, weighted };
      sum += weighted;
    } else if (input.weights[key] > 0) {
      waitingFor.push(key);
    }
  }

  if (waitingFor.length > 0) {
    return { components, initial: null, grade: null, descriptor: null, waitingFor, blanks };
  }
  const initial = clean(sum);
  const grade = transmute(initial);
  return { components, initial, grade, descriptor: describe(grade), waitingFor, blanks };
}

/** Average of the term grades available so far, rounded like the Final Grades sheet. */
export function runningGrade(termGrades: (number | null)[]): number | null {
  const available = termGrades.filter((g): g is number => g !== null);
  if (available.length === 0) return null;
  return Math.round(clean(available.reduce((a, b) => a + b, 0) / available.length));
}
