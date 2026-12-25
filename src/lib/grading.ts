/**
 * DepEd grading math (DO 015, s. 2026). Pure functions, no storage and no UI.
 * Checked against Excel's own results for every official score template.
 *
 * Steps for one score sheet:
 *   1. Percentage score = points earned / highest possible points x 100, per component.
 *      Examinations are different: each exam has its own fixed share (usually 30 / 30 / 40).
 *   2. Weighted score = percentage score x component weight.
 *   3. Initial grade = sum of the weighted scores.
 *   4. Term grade = the initial grade looked up in the transmutation table.
 */

export type Slots = (number | null)[]; // one entry per column; null = blank
export type SlotSet = Record<string, Slots>; // by component key, as in the template maps

export interface ComponentDef {
  key: string;
  label: string;
  /** Column prefix, like 'WW' in 'WW1'. */
  short: string;
  /** Colour family: written works, performance tasks or exams, with darker shades for sub-parts. */
  tone: "w" | "w2" | "p" | "p2" | "p3" | "e";
  weight: number; // whole percent
  /** Columns shown at first, and the most the official file can hold. */
  columns: number;
  maxColumns: number;
  /** Examinations only: the share of each exam. 0 = this subject does not have that exam. */
  shares?: number[];
}

export const EXAMS = [
  { short: "ST1", label: "Summative Test 1" },
  { short: "ST2", label: "Summative Test 2" },
  { short: "TE", label: "Term Exam" },
];

/** In full, with the code from the class record: 'Written work 2 (WW2)'. */
export const columnName = (c: ComponentDef, slot: number) =>
  `${c.shares ? EXAMS[slot].label : `${c.label.replace(/s$/, "")} ${slot + 1}`} (${columnShort(c, slot)})`;
export const columnShort = (c: ComponentDef, slot: number) => (c.shares ? EXAMS[slot].short : `${c.short}${slot + 1}`);
export const hasColumn = (c: ComponentDef, slot: number) => !c.shares || c.shares[slot] > 0;

export const PASSING_GRADE = 75;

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

/** Highest first. 60 is the lowest grade the table can give. */
export const DESCRIPTORS = [
  { name: "Advancing", min: 90, max: 100, range: "90–100" },
  { name: "Benchmarking", min: 80, max: 89, range: "80–89" },
  { name: "Connecting", min: 75, max: 79, range: "75–79" },
  { name: "Developing", min: 65, max: 74, range: "65–74" },
  { name: "Emerging", min: 60, max: 64, range: "Below 65" },
] as const;

export type Descriptor = (typeof DESCRIPTORS)[number]["name"];

export interface SheetGrade {
  components: Record<string, { percentage: number; weighted: number } | null>;
  /** null until every component has at least one score. */
  initial: number | null;
  grade: number | null;
  /** Labels of the components that have no score yet. */
  waitingFor: string[];
  /** Blank scores in columns that already have a highest possible score. They count as zero. */
  blanks: number;
}

/** Removes floating-point noise such as 69.99999999999999. */
const clean = (value: number) => Number(value.toPrecision(12));

/** Rounds half up to 2 decimals, the way Excel's ROUND does. */
const round2 = (value: number) => Math.round(clean(value * 100)) / 100;

export function transmute(initial: number): number {
  const value = clean(initial);
  return TRANSMUTATION_TABLE.find(([min]) => value >= min)?.[1] ?? 60;
}

export const describe = (grade: number): Descriptor => DESCRIPTORS.find((d) => grade >= d.min)?.name ?? "Emerging";

function scoreComponent(def: ComponentDef, hps: Slots, scores: Slots, round: (n: number) => number) {
  const columns = hps
    .map((max, slot) => ({ max, slot, score: scores[slot] ?? null }))
    .filter((c): c is { max: number; slot: number; score: number | null } => !!c.max && hasColumn(def, c.slot));
  const blanks = columns.filter((c) => c.score === null).length;
  if (blanks === columns.length) return { percentage: null, blanks };

  const { shares } = def;
  const percentage = shares
    ? // Each exam carries a fixed share, so an exam that has not been set also counts as zero.
      columns.reduce((sum, c) => sum + round(((c.score ?? 0) / c.max) * shares[c.slot]), 0)
    : round((columns.reduce((sum, c) => sum + (c.score ?? 0), 0) / columns.reduce((sum, c) => sum + c.max, 0)) * 100);
  return { percentage, blanks };
}

/** 'roundsSteps': the Senior High School sheet rounds every step to 2 decimals. The others do not. */
export function computeSheetGrade(
  components: ComponentDef[], hps: SlotSet, scores: SlotSet, roundsSteps: boolean,
): SheetGrade {
  const round = roundsSteps ? round2 : (n: number) => n;
  const result: SheetGrade = { components: {}, initial: null, grade: null, waitingFor: [], blanks: 0 };
  let sum = 0;
  for (const def of components) {
    const { percentage, blanks } = scoreComponent(def, hps[def.key] ?? [], scores[def.key] ?? [], round);
    result.blanks += blanks;
    if (percentage === null) {
      result.components[def.key] = null;
      result.waitingFor.push(def.label.toLowerCase());
      continue;
    }
    const weighted = round((percentage * def.weight) / 100);
    result.components[def.key] = { percentage, weighted };
    sum += weighted;
  }
  if (result.waitingFor.length === 0) {
    result.initial = clean(sum);
    result.grade = transmute(result.initial);
  }
  return result;
}

/** Whole-number average of the grades available so far, rounded like the Final Grades sheet. */
export function averageGrade(grades: (number | null)[]): number | null {
  const available = grades.filter((g): g is number => g !== null);
  if (available.length === 0) return null;
  return Math.round(clean(available.reduce((a, b) => a + b, 0) / available.length));
}
