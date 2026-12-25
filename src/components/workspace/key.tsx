import type { ReactNode } from "react";
import { EXAMS, type ComponentDef } from "@/src/lib/grading";
import { ratingColor, ratingName } from "@/src/lib/ratings";
import { SOLID } from "./tones";

/** What the short codes on this screen stand for. */
function Key({ items }: { items: [code: ReactNode, meaning: string][] }) {
  return (
    <dl aria-label="What the codes mean" className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
      {items.map(([code, meaning]) => (
        <div key={meaning} className="flex items-center gap-2">
          <dt>{code}</dt>
          <dd>{meaning}</dd>
        </div>
      ))}
    </dl>
  );
}

export const RatingKey = ({ options }: { options: string[] }) => (
  <Key
    items={options.map((o, i) => [
      <span key={o} className={`inline-block min-w-8 rounded px-2 py-0.5 text-center font-bold ${ratingColor(i, options.length)}`}>{o}</span>,
      ratingName(o),
    ])}
  />
);

/** Each code has the color of its columns in the table. */
export function ScoreKey({ parts, weighted }: { parts: ComponentDef[]; weighted?: boolean }) {
  const items: { code: string; meaning: string; tone: keyof typeof SOLID }[] = parts.flatMap((c) =>
    (c.shares ? EXAMS.filter((_, i) => c.shares![i] > 0) : [c]).map((e) => ({ code: e.short, meaning: e.label, tone: c.tone })),
  );
  if (weighted) items.push({ code: "WS", meaning: "Weighted score", tone: "g" });
  return (
    <Key
      items={items.map(({ code, meaning, tone }) => [
        <span key={code} className={`flex size-9 items-center justify-center rounded-full text-xs font-bold shadow-raised ${SOLID[tone]}`}>{code}</span>,
        meaning,
      ])}
    />
  );
}
