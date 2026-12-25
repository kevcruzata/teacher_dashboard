"use client";

import type { ReactNode } from "react";
import { setEntry } from "@/src/lib/actions";
import type { Term } from "@/src/lib/db";
import type { TemplateMap } from "@/src/lib/template-map";
import { Count, Field, Heading, inputClass, SavedInput, Segmented } from "../ui";
import { SEX_GROUPS } from "./gradebook";
import { LearnerLink } from "./learner-link";
import type { TabProps } from "./workspace";

export const notesHref = (classId: string) => `/class/${classId}?tab=ratings&view=notes`;

const COLUMNS = "lg:grid lg:grid-cols-[15rem_minmax(0,1fr)_minmax(0,1fr)] lg:gap-x-5";
const NOTES = [
  { key: "canDo", label: "What your child can do", filipino: "Mga nagagawa" },
  { key: "toImprove", label: "What your child is learning to improve", filipino: "Dapat linangin" },
];

/** The two notes per learner on the Term Summary sheets, which the SF9 prints. */
export function Notes({ data, metrics, map, view, term, onTerm }: TabProps & {
  map: TemplateMap;
  view: ReactNode;
  term: Term;
  onTerm: (term: Term) => void;
}) {
  const grid = map.grids.find((g) => g.kind === "text" && g.term === term)!.id;
  const notes = new Map(data.entries.filter((e) => e.grid === grid).map((e) => [e.studentId, e.values]));
  const written = data.students.filter((s) => NOTES.every((n) => notes.get(s.id)?.[n.key])).length;

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end gap-x-5 gap-y-4">
        {view}
        <Segmented label="Term" options={metrics.plan.terms.map((t) => ({ value: t, label: `Term ${t}` }))} value={term} onChange={onTerm} />
      </div>
      <div className="mb-4">
        <Heading
          flush title={`${written} of ${data.students.length} learners have both notes`}
          note="These go to the Term Summary sheets and to each learner’s SF9. They save as you type."
        />
      </div>
      <div key={term} className="overflow-hidden rounded-lg border border-rule bg-surface shadow-card">
        <div aria-hidden className={`hidden bg-shade px-4 py-2.5 font-semibold ${COLUMNS}`}>
          <span>Learner</span>
          {NOTES.map((n) => <span key={n.key}>{n.label} <span className="font-normal text-muted">({n.filipino})</span></span>)}
        </div>
        {SEX_GROUPS.map(({ label, sex, tone }) => {
          const rows = data.students.filter((s) => s.sex === sex);
          return rows.length > 0 && (
            <section key={sex} aria-label={label}>
              <h3 className={`px-4 py-2 font-semibold ${tone}`}>{label} <Count n={rows.length} /></h3>
              <ul className="divide-y divide-line">
                {rows.map((s) => (
                  <li key={s.id} className={`trace-row space-y-3 px-4 py-3 lg:space-y-0 ${COLUMNS}`}>
                    <div className="relative flex min-h-11 items-center self-start font-semibold"><LearnerLink student={s} /></div>
                    {NOTES.map((n) => (
                      <Field key={n.key} label={n.label} className="lg:[&>label]:sr-only">
                        {(p) => (
                          <SavedInput
                            {...p} multiline aria-label={`${n.label}, ${s.name}`} className={`${inputClass} min-h-16 py-2 leading-relaxed`}
                            value={String(notes.get(s.id)?.[n.key] ?? "")} onSave={(text) => setEntry(s, grid, n.key, text)}
                          />
                        )}
                      </Field>
                    ))}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
