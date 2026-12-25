"use client";

import { useState } from "react";
import { setEntries, setEntry, setExtra } from "@/src/lib/actions";
import { useTemplateMap } from "@/src/lib/use-template-map";
import { Button, Heading } from "../ui";
import { useCross } from "./cross";
import { nameCell } from "./gradebook";
import { LearnerLink } from "./learner-link";
import { MapStatus } from "./map-status";
import { ScoreInput } from "./score-input";
import type { TabProps } from "./workspace";

const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

/** The file has two September columns. Term 1 ends mid-month, so the 1st to 15th counts as Term 1. */
function columnFor(date: string, keys: string[]) {
  const [, month, day] = date.split("-").map(Number);
  const name = Object.keys(MONTHS).find((k) => MONTHS[k] === month);
  const matches = keys.filter((k) => name && k.startsWith(name));
  return matches.length > 1 ? matches[day <= 15 ? 0 : 1] : matches[0];
}

/** Days present per month, for the Grade 1 file's attendance summary. */
export function MonthlyDays({ data, metrics }: TabProps) {
  const { map, failed, retry } = useTemplateMap(metrics.plan.template);
  const { crossProps, crossStyle } = useCross("months");
  const [message, setMessage] = useState("");
  if (!map) return <MapStatus failed={failed} retry={retry} />;
  const { cls, students, days } = data;
  const columns = map.grids.find((g) => g.id === "attendance")?.columns ?? [];
  const classDays = columns.map((c) => {
    const field = map.fields.find((f) => f.cell === c.classDaysCell && f.prefilled !== undefined);
    return { id: field?.id ?? c.key, value: Number(cls.extras?.[field?.id ?? ""] ?? field?.prefilled ?? 0) };
  });
  const values = new Map(data.entries.filter((e) => e.grid === "attendance").map((e) => [e.studentId, e.values]));

  async function fillFromDaily() {
    const keys = columns.map((c) => c.key);
    const recorded = new Set(days.map((d) => columnFor(d.date, keys)).filter(Boolean));
    const changes = students.flatMap((s) =>
      [...recorded].map((key) => ({
        studentId: s.id,
        key: key!,
        value: days.filter((d) => columnFor(d.date, keys) === key && (d.marks[s.id] === "P" || d.marks[s.id] === "L")).length,
      })),
    );
    await setEntries(cls.id, "attendance", changes);
    const names = columns.filter((c) => recorded.has(c.key)).map((c) => c.label);
    setMessage(`Filled ${names.join(", ")} from your daily marks. Late counts as present.`);
  }

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <Heading
          flush title="Days present per month"
          note="The Grade 1 file needs the number of days each learner was present. Class days come from the official file, so change them only if your calendar differs."
        />
        <Button disabled={days.length === 0} onClick={fillFromDaily}>Fill from daily marks</Button>
      </div>
      <p role="status" className={message ? "mb-4 rounded-md bg-tint-g px-4 py-3" : ""}>{message}</p>
      <div tabIndex={0} role="region" aria-label="Days present per month" className="max-h-[75vh] overflow-auto rounded-lg border border-rule bg-surface shadow-card">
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
