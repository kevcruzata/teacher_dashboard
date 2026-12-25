import type { ComponentDef } from "@/src/lib/grading";

/** One colour per component, the same in tables and graphs. 'g' is for grades. */
type Tone = ComponentDef["tone"] | "g";

export const SOLID: Record<Tone, string> = {
  w: "bg-part-w text-on-part", w2: "bg-part-w2 text-on-part",
  p: "bg-part-p text-on-part", p2: "bg-part-p2 text-on-part", p3: "bg-part-p3 text-on-part",
  e: "bg-part-e text-on-part", g: "bg-part-g text-on-part",
};
export const TINT: Record<Tone, string> = {
  w: "bg-tint-w", w2: "bg-tint-w", p: "bg-tint-p", p2: "bg-tint-p", p3: "bg-tint-p", e: "bg-tint-e", g: "bg-tint-g",
};
export const COLOR: Record<Tone, string> = {
  w: "var(--part-w)", w2: "var(--part-w2)", p: "var(--part-p)", p2: "var(--part-p2)", p3: "var(--part-p3)", e: "var(--part-e)", g: "var(--part-g)",
};
