"use client";

import { Eye, EyeOff } from "lucide-react";
import { useId, type ReactNode } from "react";
import { EXAMS, type ComponentDef } from "@/src/lib/grading";
import { ratingColor, ratingName } from "@/src/lib/ratings";
import { useLegend } from "@/src/lib/use-legend";
import { IconButton } from "../ui";
import { SOLID } from "./tones";

export type KeyItem = [code: ReactNode, meaning: string];

/** What the codes and colors of a section stand for. It goes last in the section. Each 'id' remembers if it was hidden. */
export function Legend({ id, items, className = "mt-5 border-t border-line pt-4" }: { id: string; items: KeyItem[]; className?: string }) {
  const [shown, show] = useLegend(id);
  const list = useId();
  if (items.length === 0) return null;
  const Icon = shown ? EyeOff : Eye;
  return (
    <div data-legend={id} className={`flex items-center gap-4 ${className}`}>
      <IconButton
        label={shown ? "Hide legend" : "Show legend"} aria-expanded={shown} aria-controls={list} onClick={() => show(!shown)}
        className="bg-shade text-ink! enabled:hover:bg-shade-hover!"
      >
        <Icon aria-hidden className="size-4" />
      </IconButton>
      <dl id={list} hidden={!shown} className={shown ? "flex min-w-0 flex-1 flex-wrap items-center gap-x-5 gap-y-2 text-sm" : ""}>
        {items.map(([code, meaning], i) => (
          <div key={i} className="flex items-center gap-2">
            <dt>{code}</dt>
            <dd>{meaning}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

const SHAPES = { square: "size-3.5 rounded-xs", dot: "size-3 rounded-full", line: "h-1 w-6 rounded-full" };

/** A color without a code. 'color' is a CSS color, like 'var(--accent)'. */
export const swatch = (color: string, meaning: string, shape: keyof typeof SHAPES | "dashed" = "square"): KeyItem => [
  shape === "dashed"
    ? <span aria-hidden className="block w-6 border-t-2 border-dashed" style={{ borderColor: color }} />
    : <span aria-hidden className={`block ${SHAPES[shape]}`} style={{ background: color }} />,
  meaning,
];

export const circle = (code: string, className: string) => (
  <span className={`flex size-9 items-center justify-center rounded-full text-xs font-bold shadow-raised ${className}`}>{code}</span>
);

export const ratingItems = (options: string[]): KeyItem[] =>
  options.map((o, i) => [circle(o, ratingColor(i, options.length)), ratingName(o)]);

/** Each code has the color of its columns in the table. */
export const scoreItems = (parts: ComponentDef[]): KeyItem[] =>
  parts.flatMap((c) =>
    (c.shares ? EXAMS.filter((_, i) => c.shares![i] > 0) : [c]).map((e): KeyItem => [circle(e.short, SOLID[c.tone]), e.label]),
  );

export const WEIGHTED: KeyItem = [circle("WS", SOLID.g), "Weighted score"];
