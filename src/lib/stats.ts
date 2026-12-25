import type { StudentSummary } from "./metrics";

/** Class statistics. Pure functions, no storage and no UI. */

export interface Stats {
  count: number;
  mean: number;
  median: number;
  /** Population standard deviation (Excel's STDEV.P), because the class is the whole group, not a sample. */
  sd: number;
  lowest: number;
  highest: number;
}

export function describeNumbers(values: number[]): Stats | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const middle = Math.floor(sorted.length / 2);
  return {
    count: values.length,
    mean,
    median: sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2,
    sd: Math.sqrt(values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length),
    lowest: sorted[0],
    highest: sorted[sorted.length - 1],
  };
}

export type Spread = "Close together" | "Some spread" | "Wide spread";

/** Our own rule of thumb, not a DepEd scale: the deviation as a share of the highest possible score. */
export function spreadOf(sd: number, max: number): Spread {
  const share = (sd / max) * 100;
  return share < 10 ? "Close together" : share < 20 ? "Some spread" : "Wide spread";
}

export interface QuizReport extends Stats {
  max: number;
  /** Mean percentage score: the mean as a percent of the highest possible score. */
  mps: number;
  spread: Spread;
  missing: StudentSummary[];
  /** More than one standard deviation from the mean, lowest or highest first. */
  farBelow: { summary: StudentSummary; score: number }[];
  farAbove: { summary: StudentSummary; score: number }[];
  /** Learners per tenth of the highest possible score. A perfect score is in the last one. */
  bins: number[];
  within: number;
  reading: string[];
}

/** One decimal at most, rounded the same way everywhere: 15.45 is 15.5. */
export const one = (n: number) => String(Math.round((n + Number.EPSILON) * 10) / 10);

export function reportQuiz(rows: { summary: StudentSummary; score: number | null }[], max: number): QuizReport | null {
  const scored = rows.filter((r): r is { summary: StudentSummary; score: number } => r.score !== null);
  const stats = describeNumbers(scored.map((r) => r.score));
  if (!stats) return null;
  const { mean, median, sd, count } = stats;
  const mps = (mean / max) * 100;
  const spread = spreadOf(sd, max);
  const bins = Array<number>(10).fill(0);
  for (const { score } of scored) bins[Math.min(9, Math.floor((score / max) * 10))]++;
  const within = scored.filter((r) => Math.abs(r.score - mean) <= sd).length;

  const reading = [
    `The average is ${one(mean)} out of ${max}, or ${Math.round(mps)}%.`,
    `The standard deviation is ${one(sd)}: ${within} of ${count} scores are within ${one(sd)} points of the average, from ${one(Math.max(0, mean - sd))} to ${one(Math.min(max, mean + sd))}.`,
  ];
  if (count < 5) {
    reading.push("With fewer than 5 scores, the spread does not say much yet.");
    return { ...stats, max, mps, spread, missing: missingFrom(rows), farBelow: [], farAbove: [], bins, within, reading };
  }
  if (sd > 0 && Math.abs(mean - median) > sd * 0.25) {
    reading.push(
      mean < median
        ? `The middle score is higher (${one(median)}), so a few low scores are pulling the average down.`
        : `The middle score is lower (${one(median)}), so a few high scores are pulling the average up.`,
    );
  }
  const high = mps >= 75;
  if (spread === "Close together") {
    reading.push(
      high
        ? "Scores are close together and high. Most of the class understood this at a similar level."
        : "Scores are close together but below 75%. Most of the class found this hard, so consider teaching it again to everyone.",
    );
  } else if (spread === "Some spread") {
    reading.push(
      high
        ? "The class did well overall, with some differences between learners. Check the lowest scores below."
        : "The average is below 75% and learners differ. A short review for the class, then help for the lowest scores, may work best.",
    );
  } else {
    reading.push("Scores are far apart. Some learners understood this well and others did not, so small groups may help more than one lesson for everyone.");
  }
  return {
    ...stats, max, mps, spread, bins, within, reading, missing: missingFrom(rows),
    farBelow: scored.filter((r) => r.score < mean - sd).sort((a, b) => a.score - b.score),
    farAbove: scored.filter((r) => r.score > mean + sd).sort((a, b) => b.score - a.score),
  };
}

const missingFrom = (rows: { summary: StudentSummary; score: number | null }[]) =>
  rows.filter((r) => r.score === null).map((r) => r.summary);
