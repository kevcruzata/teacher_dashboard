import type { ReactNode } from "react";
import { EXAMS, type ComponentDef } from "@/src/lib/grading";
import { ratingColor, ratingName } from "@/src/lib/ratings";
import { SOLID } from "./tones";

export type KeyItem = [code: ReactNode, meaning: string];

/** What the codes and colors of a section stand for. It goes last in the section. */
export function Legend({ items, className = "mt-5 border-t border-line pt-4" }: { items: KeyItem[]; className?: string }) {
  if (items.length === 0) return null;
  return (
    <dl data-legend className={`flex flex-wrap items-center gap-x-5 gap-y-2 text-sm ${className}`}>
      {items.map(([code, meaning], i) => (
        <div key={i} className="flex items-center gap-2">
          <dt>{code}</dt>
          <dd>{meaning}</dd>
        </div>
      ))}
    </dl>
  );
}

export interface LegendGroup {
  title: string;
  items: { code: ReactNode; name: string; detail?: string }[];
}

/** For a page with several scales: one titled row for each, with the markers lined up in columns. */
export function LegendGroups({ groups, className = "" }: { groups: LegendGroup[]; className?: string }) {
  if (groups.length === 0) return null;
  return (
    <div data-legend className={`divide-y divide-line rounded-lg border border-line bg-surface px-4 shadow-card xl:px-5 ${className}`}>
      {groups.map(({ title, items }) => (
        <div key={title} className="py-4 lg:grid lg:grid-cols-[7.5rem_minmax(0,1fr)] lg:items-center lg:gap-x-4">
          <h3 className="font-bold max-lg:mb-3">{title}</h3>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-3 lg:grid-cols-6">
            {items.map(({ code, name, detail }) => (
              <div key={name} className="flex items-center gap-2.5">
                <dt className="flex w-9 shrink-0 justify-center">{code}</dt>
                <dd className="min-w-0 leading-snug">
                  <span className="font-medium">{name}</span>
                  {detail && <span className="block tabular-nums text-muted">{detail}</span>}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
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
