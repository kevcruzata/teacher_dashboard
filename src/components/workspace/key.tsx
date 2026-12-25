import type { ReactNode } from "react";
import { EXAMS, type ComponentDef } from "@/src/lib/grading";
import { ratingColor, ratingName } from "@/src/lib/ratings";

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

export function ScoreKey({ parts, weighted }: { parts: ComponentDef[]; weighted?: boolean }) {
  const items: [string, string][] = parts.flatMap((c): [string, string][] =>
    c.shares ? EXAMS.filter((_, i) => c.shares![i] > 0).map((e) => [e.short, e.label]) : [[c.short, c.label]],
  );
  if (weighted) items.push(["WS", "Weighted score"]);
  return <Key items={items.map(([code, meaning]) => [<strong key={code}>{code}</strong>, meaning])} />;
}
