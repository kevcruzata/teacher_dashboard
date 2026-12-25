"use client";

import { useState } from "react";
import { setEntry, setExtra } from "@/src/lib/actions";
import type { Term } from "@/src/lib/db";
import { cardDefaults } from "@/src/lib/export-payload";
import { useTemplateMap } from "@/src/lib/use-template-map";
import { Field, inputClass, SavedInput, Segmented, SelectField } from "../ui";
import { MapStatus } from "./map-status";
import { NoLearners, type TabProps } from "./workspace";

const NOTES = [
  { key: "canDo", label: "What your child can do" },
  { key: "toImprove", label: "What your child is learning to improve" },
];
const HEADINGS: Record<string, string> = {
  sf9Region: "Region", sf9Division: "Schools division office", sf9District: "District",
  sf9Municipality: "City or municipality, and province", sf9School: "School name", sf9SchoolYear: "School year",
  sf9AdviserName: "Adviser’s name above the signature line", sf9SchoolHeadName: "School head’s name above the signature line",
};

/** The Grade 1 file's own inputs: notes per learner and term, and the SF9 and PACE headings. */
export function ReportCard({ data, metrics, openTab }: TabProps) {
  const { map, failed, retry } = useTemplateMap(metrics.plan.template);
  const [term, setTerm] = useState<Term>(1);
  if (data.students.length === 0) return <NoLearners openTab={openTab} purpose="write their report card notes here" />;
  if (!map) return <MapStatus failed={failed} retry={retry} />;

  const { cls, students } = data;
  const grid = `summary${term}`;
  const notes = new Map(data.entries.filter((e) => e.grid === grid).map((e) => [e.studentId, e.values]));
  const written = students.filter((s) => NOTES.every((n) => notes.get(s.id)?.[n.key])).length;
  const defaults = cardDefaults(cls, students[0].name);
  const value = (id: string) => String(cls.extras?.[id] ?? defaults[id] ?? "");

  return (
    <div className="space-y-12">
      <section>
        <h2 className="text-xl font-bold">Headings on the report card</h2>
        <p className="mb-5 mt-0.5 max-w-3xl text-muted">
          SF9 is School Form 9, the report card. PACE is the Performance and Competency Evaluation form.
          These are filled in from your school details. Change any that should read differently on the SF9. Clear a box to go back to
          the suggested text.
        </p>
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {["sf9Learner", "paceLearner"].map((id) => (
            <SelectField
              key={id} label={id === "sf9Learner" ? "Learner shown on SF9" : "Learner shown on PACE"} value={value(id)}
              hint="You can switch learners later in Excel." options={students.map((s) => s.name)} onChange={(name) => setExtra(cls.id, id, name)}
            />
          ))}
          {Object.entries(HEADINGS).map(([id, label]) => (
            <Field key={id} label={label}>
              {(p) => <SavedInput {...p} name={id} value={value(id)} onSave={(next) => setExtra(cls.id, id, next)} />}
            </Field>
          ))}
        </div>
      </section>

      <section>
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold">Notes to parents</h2>
            <p className="mt-0.5 text-muted">{written} of {students.length} learners have both notes in Term {term}.</p>
          </div>
          <Segmented label="Term" options={([1, 2, 3] as Term[]).map((t) => ({ value: t, label: `Term ${t}` }))} value={term} onChange={setTerm} />
        </div>
        <ul key={term} className="divide-y divide-line border-y border-line">
          {students.map((s) => (
            <li key={s.id} className="grid gap-x-5 gap-y-3 py-5 lg:grid-cols-[14rem_minmax(0,1fr)_minmax(0,1fr)]">
              <h3 className="font-bold">{s.name}</h3>
              {NOTES.map((n) => (
                <Field key={n.key} label={n.label}>
                  {(p) => (
                    <SavedInput
                      {...p} multiline className={`${inputClass} py-2 leading-relaxed`} value={String(notes.get(s.id)?.[n.key] ?? "")}
                      onSave={(text) => setEntry(s, grid, n.key, text)}
                    />
                  )}
                </Field>
              ))}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
