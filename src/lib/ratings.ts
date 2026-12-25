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
  "bg-band-1 text-on-accent", "bg-band-2 text-white dark:text-on-part", "bg-band-3 text-on-amber",
  "bg-band-4 text-on-amber", "bg-band-5 text-on-coral",
];
/** Highest rating green, lowest coral. Three-step scales skip the in-between colours. */
export const ratingColor = (index: number, count: number) => FILLS[count === 3 ? [0, 3, 4][index] : index];
