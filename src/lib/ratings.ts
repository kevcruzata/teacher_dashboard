import type { EntryRow } from "./db";
import { DESCRIPTORS, describe } from "./grading";

/**
 * What each rating code stands for. A to E are spelled out in the Grade 1 file. The Kinder file never
 * explains its codes: these names follow the DepEd Order 15, s. 2026 training slides.
 */
const NAMES: Record<string, string> = {
  A: "Advancing", B: "Benchmarking", C: "Connecting", D: "Developing", E: "Emerging",
  CO: "Consistent", DV: "Developing", BG: "Beginning",
};
export const ratingName = (code: string) => NAMES[code] ?? code;

const FILLS = [
  "bg-band-1 text-white dark:text-on-part", "bg-band-2 text-white dark:text-on-part", "bg-band-3 text-white dark:text-on-part",
  "bg-band-4 text-white dark:text-on-part", "bg-band-5 text-on-coral",
];
/** Highest rating green, lowest coral. Three-step scales skip the in-between colours. */
export const ratingColor = (index: number, count: number) => FILLS[count === 3 ? [0, 3, 4][index] : index];

/** The color of a number grade, or of an average: the one of its band. None while there is no grade. */
export const gradeColor = (grade: number | null) =>
  grade === null ? undefined : FILLS[DESCRIPTORS.findIndex((d) => d.name === describe(grade))];

/** Highest first, by grade level: Kinder and Grade 1. */
const SCALES: Record<number, string[]> = { 0: ["CO", "DV", "BG"], 1: ["A", "B", "C", "D", "E"] };
/** These grids hold notes and day counts, not ratings. */
const NOT_RATED = /^(summary\d|attendance|remarks)$/;

export interface RatingMix {
  options: string[];
  counts: number[];
  total: number;
  /** The rating given most often. More than one when they tie, none when nothing is rated yet. */
  common: string[];
}

/** The color of the most common rating, the higher one when two tie. None while nothing is rated. */
export const mixColor = (mix: RatingMix) =>
  mix.common.length ? ratingColor(mix.options.indexOf(mix.common[0]), mix.options.length) : undefined;

/** How often each rating was given. null for the grades that have number grades. */
export function ratingMix(gradeLevel: number, entries: EntryRow[]): RatingMix | null {
  const options = SCALES[gradeLevel];
  if (!options) return null;
  const tally = new Map(options.map((o) => [o, 0]));
  for (const row of entries) {
    if (NOT_RATED.test(row.grid)) continue;
    for (const value of Object.values(row.values)) {
      const count = tally.get(value as string);
      if (count !== undefined) tally.set(value as string, count + 1);
    }
  }
  const counts = options.map((o) => tally.get(o)!);
  const most = Math.max(...counts);
  return { options, counts, total: counts.reduce((a, b) => a + b, 0), common: most ? options.filter((_, i) => counts[i] === most) : [] };
}

/** 'Consistent, 48% of ratings' */
export function describeCommon(mix: RatingMix): string {
  if (mix.common.length === 0) return "Nothing rated yet";
  const share = Math.round((mix.counts[mix.options.indexOf(mix.common[0])] / mix.total) * 100);
  return `${mix.common.map(ratingName).join(" and ")}, ${share}% of ratings${mix.common.length > 1 ? " each" : ""}`;
}
