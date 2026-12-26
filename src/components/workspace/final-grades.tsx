"use client";

import { Fragment, useState } from "react";
import { setEntry } from "@/src/lib/actions";
import { describe, PASSING_GRADE } from "@/src/lib/grading";
import { Count, Heading, inputClass, SavedInput } from "../ui";
import { nameCell, SEX_GROUPS } from "./gradebook";
import { LearnerLink } from "./learner-link";
import { SOLID } from "./tones";
import { WideTable } from "./wide-table";
import type { TabProps } from "./workspace";

const cell = "border-b border-r border-rule px-3 py-1.5";
const grade = (value: number | null) => (value !== null && value < PASSING_GRADE ? "text-coral" : "");

const REMARKS = ["Passed", "Failed", "Incomplete", "Transferred out", "Dropped out"];
const OTHERS = "others";

/** The usual remarks in a list. 'Others' makes room beside it for the teacher's own words. */
function RemarkField({ name, value, onSave }: { name: string; value: string; onSave: (value: string) => void }) {
  const [writing, setWriting] = useState(false);
  const own = writing || (value !== "" && !REMARKS.includes(value));
  return (
    <div className="flex w-76 gap-2">
      <select
        aria-label={`Remark for ${name}`} value={own ? OTHERS : value}
        className={`${inputClass} ${own ? "w-29! shrink-0" : ""}`}
        onChange={(event) => {
          const isOwn = event.target.value === OTHERS;
          setWriting(isOwn);
          onSave(isOwn ? "" : event.target.value);
        }}
      >
        <option value="">No remark</option>
        {REMARKS.map((remark) => <option key={remark}>{remark}</option>)}
        <option value={OTHERS}>Others</option>
      </select>
      {own && (
        // Left empty, it goes back to the list.
        <div className="min-w-0 flex-1" onBlur={() => setWriting(false)}>
          <SavedInput aria-label={`Own remark for ${name}`} placeholder="Write a remark" autoFocus={writing} value={value} onSave={onSave} />
        </div>
      )}
    </div>
  );
}

/** The same numbers as the Final Grades sheet, plus its only input: the remark (Grades 2 to 10). */
export function FinalGrades({ data, metrics }: TabProps) {
  const { plan } = metrics;
  const hasRemarks = data.cls.gradeLevel <= 10;
  const remarks = new Map(data.entries.filter((e) => e.grid === "remarks").map((e) => [e.studentId, e.values.remark]));
  return (
    <>
      <Heading
        title="Final grades"
        note={`A final grade appears once ${plan.terms.length === 1 ? "the term has a grade" : `all ${plan.terms.length} terms have a grade`}.${hasRemarks ? " Remarks are optional and go to the Final Grades sheet." : ""}`}
      />
      <WideTable label="Final grades">
        <table data-cross="final" className="w-full border-separate border-spacing-0">
          <thead className="sticky top-0 z-20 bg-surface">
            <tr>
              <th scope="col" className={`${nameCell} bg-shade! py-3`}>Learner</th>
              {plan.terms.map((t) => <th key={t} scope="col" className={`${cell} bg-shade`}>Term {t}</th>)}
              <th scope="col" className={`${cell} border-l-8 border-l-canvas ${SOLID.g}`}>Final grade</th>
              <th scope="col" className={`${cell} text-left ${SOLID.g}`}>Descriptor</th>
              {hasRemarks && <th scope="col" className={`${cell} border-l-8 border-l-canvas bg-shade text-left`}>Remark</th>}
            </tr>
          </thead>
          <tbody>
            {SEX_GROUPS.map(({ label, sex, tone }) => {
              const rows = metrics.students.filter((s) => s.student.sex === sex);
              return rows.length === 0 ? null : (
                <Fragment key={sex}>
                  <tr>
                    <th scope="colgroup" className={`${nameCell} ${tone} py-2`}>{label} <Count n={rows.length} /></th>
                    <td colSpan={plan.terms.length + (hasRemarks ? 3 : 2)} className={`border-b border-rule ${tone}`} />
                  </tr>
                  {rows.map((s) => (
                    <tr key={s.student.id}>
                      <th scope="row" className={`${nameCell} h-14 font-medium`}><LearnerLink student={s.student} /></th>
                      {plan.terms.map((t) => (
                        <td key={t} className={`${cell} text-center tabular-nums ${grade(s.termGrades[t - 1])}`}>{s.termGrades[t - 1] ?? "–"}</td>
                      ))}
                      <td className={`${cell} border-l-8 border-l-canvas bg-tint-g text-center text-lg font-bold tabular-nums ${grade(s.final)}`}>{s.final ?? "–"}</td>
                      <td className={`${cell} bg-tint-g`}>{s.final === null ? "" : describe(s.final)}</td>
                      {hasRemarks && (
                        <td className={`${cell} border-l-8 border-l-canvas`}>
                          <RemarkField
                            name={s.student.name} value={String(remarks.get(s.student.id) ?? "")}
                            onSave={(value) => setEntry(s.student, "remarks", "remark", value)}
                          />
                        </td>
                      )}
                    </tr>
                  ))}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </WideTable>
    </>
  );
}
