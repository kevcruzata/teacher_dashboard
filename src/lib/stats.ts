import { PASSING_GRADE, transmute } from "./grading";
import type { StudentSummary } from "./metrics";

/** Class statistics. Pure functions, no storage and no UI. */

export interface Stats {
  count: number;
  mean: number;
  median: number;
  lowest: number;
  highest: number;
}

export function describeNumbers(values: number[]): Stats | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return {
    count: values.length,
    mean: values.reduce((a, b) => a + b, 0) / values.length,
    median: sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2,
    lowest: sorted[0],
    highest: sorted[sorted.length - 1],
  };
}

export interface QuizReport extends Stats {
  max: number;
  /** Mean percentage score: the mean as a percent of the highest possible score. */
  mps: number;
  missing: StudentSummary[];
  /** Scores that would become a grade below 75 on the DepEd table, lowest first. */
  below: { summary: StudentSummary; score: number }[];
  passing: number;
  /** Learners per tenth of the highest possible score. A perfect score is in the last one. */
  bins: number[];
  reading: string[];
}

/** One decimal at most, rounded the same way everywhere: 15.45 is 15.5. */
export const one = (n: number) => String(Math.round((n + Number.EPSILON) * 10) / 10);

/** Whether a score alone, as a percent, becomes 75 or higher on the DepEd table. */
const passes = (score: number, max: number) => transmute((score / max) * 100) >= PASSING_GRADE;

export function reportQuiz(rows: { summary: StudentSummary; score: number | null }[], max: number): QuizReport | null {
  const scored = rows.filter((r): r is { summary: StudentSummary; score: number } => r.score !== null);
  const stats = describeNumbers(scored.map((r) => r.score));
  if (!stats) return null;
  const { mean, median, count } = stats;
  const mps = (mean / max) * 100;
  const bins = Array<number>(10).fill(0);
  for (const { score } of scored) bins[Math.min(9, Math.floor((score / max) * 10))]++;
  const below = scored.filter((r) => !passes(r.score, max)).sort((a, b) => a.score - b.score);
  const passing = count - below.length;

  const reading = [
    `The average is ${one(mean)} out of ${max}, or ${Math.round(mps)}%.`,
    `${passing} of ${count} learners reached the passing level.`,
  ];
  if (count >= 5 && Math.abs(mean - median) >= max * 0.04) {
    reading.push(
      mean < median
        ? `The middle score is higher (${one(median)}), so a few low scores are pulling the average down.`
        : `The middle score is lower (${one(median)}), so a few high scores are pulling the average up.`,
    );
  }
  const share = passing / count;
  reading.push(
    share === 1
      ? "Everyone passed. The class is ready to move on."
      : share >= 0.75
        ? "Most of the class understood this. Help the learners listed below."
        : share >= 0.5
          ? "Many learners had trouble here. A short review for the class may help before moving on."
          : "More than half did not reach passing. Consider teaching this again to everyone.",
  );
  return { ...stats, max, mps, below, passing, bins, reading, missing: rows.filter((r) => r.score === null).map((r) => r.summary) };
}
