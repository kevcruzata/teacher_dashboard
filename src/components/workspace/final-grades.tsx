"use client";

import { Fragment } from "react";
import { setEntry } from "@/src/lib/actions";
import { describe, PASSING_GRADE } from "@/src/lib/grading";
import { inputClass, SavedInput } from "../ui";
import { nameCell, SEX_GROUPS } from "./gradebook";
import { LearnerLink } from "./learner-link";
import { SOLID } from "./tones";
import type { TabProps } from "./workspace";

const cell = "border-b border-r border-rule px-3 py-1.5";
const grade = (value: number | null) => (value !== null && value < PASSING_GRADE ? "text-coral" : "");

/** The same numbers as the Final Grades sheet, plus its only input: the remark (Grades 2 to 10). */
export function FinalGrades({ data, metrics }: TabProps) {
  const { plan } = metrics;
  const hasRemarks = data.cls.gradeLevel <= 10;
  const remarks = new Map(data.entries.filter((e) => e.grid === "remarks").map((e) => [e.studentId, e.values.remark]));
  return (
    <>
      <p className="mb-5 max-w-3xl text-muted">
        A final grade appears once {plan.terms.length === 1 ? "the term has a grade" : `all ${plan.terms.length} terms have a grade`}.
        {hasRemarks && " Remarks are optional and go to the Final Grades sheet."}
      </p>
      <div tabIndex={0} role="region" aria-label="Final grades" className="max-h-[80vh] overflow-auto rounded-lg border border-rule bg-surface shadow-card">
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
            {SEX_GROUPS.map(({ label, sex }) => {
              const rows = metrics.students.filter((s) => s.student.sex === sex);
              return rows.length === 0 ? null : (
                <Fragment key={sex}>
                  <tr>
                    <th scope="colgroup" className={`${nameCell} bg-sunken! py-2 text-sm`}>{label} ({rows.length})</th>
                    <td colSpan={plan.terms.length + (hasRemarks ? 3 : 2)} className="border-b border-line bg-sunken" />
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
                          <SavedInput
                            aria-label={`Remark for ${s.student.name}`}
                            className={`${inputClass} min-w-52`}
                            value={String(remarks.get(s.student.id) ?? "")}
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
      </div>
    </>
  );
}
