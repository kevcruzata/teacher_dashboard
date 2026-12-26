"use client";

import { useState } from "react";
import { setEntries, setEntry, setExtra } from "@/src/lib/actions";
import { monthlyDays } from "@/src/lib/monthly-days";
import { useTemplateMap } from "@/src/lib/use-template-map";
import { Button, Heading } from "../ui";
import { useCross } from "./cross";
import { nameCell } from "./gradebook";
import { LearnerLink } from "./learner-link";
import { MapStatus } from "./map-status";
import { ScoreInput } from "./score-input";
import type { TabProps } from "./workspace";

/** Days present per month, for the Grade 1 file's attendance summary. */
export function MonthlyDays({ data, metrics }: TabProps) {
  const { map, failed, retry } = useTemplateMap(metrics.plan.template);
  const { crossProps, crossStyle } = useCross("months");
  const [message, setMessage] = useState("");
  if (!map) return <MapStatus failed={failed} retry={retry} />;
  const { cls, students } = data;
  const { columns, classDays, typed, values, counted, recorded } = monthlyDays(data, map);
  const typedOver = students.flatMap((s) =>
    recorded.filter((c) => typed.get(s.id)?.[c.key] !== undefined).map((c) => ({ studentId: s.id, key: c.key, value: null })),
  );

  async function countFromDaily() {
    await setEntries(cls.id, "attendance", typedOver);
    setMessage("Your typed numbers are gone from those months. They follow your daily marks again.");
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
        <Heading
          flush title="Days present per month"
          note="The Grade 1 file needs the number of days each learner was present. Months with daily marks are counted for you: class days less absences, and late counts as present. Type a number to replace a count. Class days come from the official file, so change them only if your calendar differs."
        />
        {typedOver.length > 0 && <Button onClick={countFromDaily}>Count {recorded.map((c) => c.label).join(", ")} from daily marks</Button>}
      </div>
      <p role="status" className={message ? "mb-4 rounded-md bg-tint-g px-4 py-3" : ""}>{message}</p>
      {counted.length > 0 && (
        <p className="mb-4 text-muted">
          {counted.length === columns.length && counted.every((c) => c.marked >= c.of) ? "Every month is counted from your daily marks." : <>
          Counted from daily marks: {counted.map((c) => (c.marked < c.of ? `${c.label} (${c.marked} of ${c.of} class days marked)` : c.label)).join(", ")}.
          {counted.some((c) => c.marked < c.of) && " Days without marks count as present."}
          </>}
        </p>
      )}
      <div tabIndex={0} role="region" aria-label="Days present per month" className="slim-bar max-h-[75vh] overflow-auto rounded-lg border border-rule bg-surface shadow-card">
        {crossStyle}
        <table {...crossProps} className="border-separate border-spacing-0">
          <thead className="sticky top-0 z-20 bg-shade">
            <tr>
              <th scope="col" className={`${nameCell} bg-shade!`}>Learner</th>
              {columns.map((c, i) => (
                <th key={c.key} data-c={c.key} scope="col" className={`min-w-20 border-b border-r border-rule px-2 py-2 text-sm leading-tight ${i > 0 && columns[i - 1].term !== c.term ? "border-l-8 border-l-canvas" : ""}`}>
                  {c.label.replace(/ \(.*/, "")}
                  <span className="block text-xs font-medium">Term {c.term}</span>
                </th>
              ))}
            </tr>
            <tr>
              <th scope="row" className={`${nameCell} bg-shade!`}>Class days</th>
              {columns.map((c, i) => (
                <td key={c.key} data-c={c.key} className={`border-b border-r border-rule p-0 text-center ${i > 0 && columns[i - 1].term !== c.term ? "border-l-8 border-l-canvas" : ""}`}>
                  <ScoreInput
                    strong value={classDays[i].value} column={c.key} label={`Class days, ${c.label}`}
                    check={(n) => (n === null || (Number.isInteger(n) && n <= 31) ? null : "Use a whole number up to 31.")}
                    onSave={(n) => setExtra(cls.id, classDays[i].id, n)}
                  />
                </td>
              ))}
            </tr>
          </thead>
          <tbody>
            {students.map((s) => (
              <tr key={s.id}>
                <th scope="row" className={`${nameCell} font-medium`}><LearnerLink student={s} /></th>
                {columns.map((c, i) => (
                  <td key={c.key} data-c={c.key} className={`border-b border-r border-rule p-0 text-center ${i > 0 && columns[i - 1].term !== c.term ? "border-l-8 border-l-canvas" : ""}`}>
                    <ScoreInput
                      value={(values.get(s.id)?.[c.key] as number | undefined) ?? null} column={c.key} label={`${s.name}, days present in ${c.label}`}
                      check={(n) => (n === null ? null : !Number.isInteger(n) ? "Use a whole number." : n > classDays[i].value ? `There were ${classDays[i].value} class days.` : null)}
                      onSave={(n) => setEntry(s, "attendance", c.key, n)}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <div className="h-16" />
      </div>
    </div>
  );
}
