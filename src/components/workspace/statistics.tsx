"use client";

import { useState } from "react";
import type { Term } from "@/src/lib/db";
import { plural } from "@/src/lib/format";
import { columnName, columnShort, hasColumn, PASSING_GRADE, type ComponentDef } from "@/src/lib/grading";
import { describeNumbers, one, reportQuiz, type QuizReport } from "@/src/lib/stats";
import { Badge, Card, Heading, Kpi, Segmented } from "../ui";
import { LearnerLink } from "./learner-link";
import { SOLID, TINT } from "./tones";
import { NoLearners, type TabProps } from "./workspace";


export function Statistics(props: TabProps) {
  const { data, metrics, openTab } = props;
  const { plan } = metrics;
  const [chosenTerm, setTerm] = useState<Term>(plan.terms[0]);
  const [chosenArea, setArea] = useState<string | null>(null);
  const [chosenQuiz, setQuiz] = useState<string | null>(null);
  if (data.students.length === 0) return <NoLearners openTab={openTab} purpose="the numbers behind their scores appear here" />;

  const term = plan.terms.includes(chosenTerm) ? chosenTerm : plan.terms[0];
  const areas = plan.sheets.filter((s) => s.term === term);
  const sheet = areas.find((s) => s.area === chosenArea) ?? areas[0];
  const hps = data.hps.find((row) => row.sheet === sheet.id)?.hps ?? {};
  const scores = new Map(data.scores.map((row) => [row.id, row.scores]));

  const quizzes = plan.components.flatMap((part) =>
    (hps[part.key] ?? []).flatMap((max, slot) => {
      if (!max || !hasColumn(part, slot)) return [];
      const report = reportQuiz(
        metrics.students.map((summary) => ({
          summary, score: scores.get(`${summary.student.id}:${sheet.id}`)?.[part.key]?.[slot] ?? null,
        })),
        max,
      );
      return report ? [{ id: `${part.key}${slot}`, part, slot, report }] : [];
    }),
  );
  const quiz = quizzes.find((q) => q.id === chosenQuiz) ?? quizzes[0];

  return (
    <div className="space-y-6">
      <section>
        <div className="mb-6 flex flex-wrap gap-3">
          <Segmented label="Term" options={plan.terms.map((t) => ({ value: t, label: `Term ${t}` }))} value={term} onChange={setTerm} />
          {sheet.area && (
            <Segmented label="Sheet" options={areas.map((s) => ({ value: s.area!, label: s.area! }))} value={sheet.area} onChange={setArea} />
          )}
        </div>
        {!quiz ? (
          <div className="max-w-lg py-4">
            <h2 className="text-2xl font-bold">No scores in Term {term} yet</h2>
            <p className="mt-2 text-lg text-muted">Enter one quiz in the gradebook to see its average, spread and what they mean.</p>
          </div>
        ) : (
          <>
            <div role="group" aria-label="Quiz, task or exam" className="mb-6 flex flex-wrap gap-x-6 gap-y-3">
              {plan.components.map((part) => {
                const mine = quizzes.filter((q) => q.part.key === part.key);
                return mine.length === 0 ? null : (
                  <div key={part.key}>
                    <p className="mb-1.5 text-sm font-semibold text-muted">{part.label}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {mine.map((q) => (
                        <button
                          key={q.id}
                          type="button"
                          aria-pressed={q.id === quiz.id}
                          title={columnName(part, q.slot)}
                          onClick={() => setQuiz(q.id)}
                          className={`min-h-11 min-w-14 rounded-md px-3 font-semibold transition-colors duration-150 ${
                            q.id === quiz.id ? "bg-accent text-on-accent" : "bg-shade text-ink hover:bg-shade-hover"
                          }`}
                        >
                          {columnShort(part, q.slot)}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
            <QuizDetail part={quiz.part} slot={quiz.slot} report={quiz.report} />
          </>
        )}
      </section>

      {quizzes.length > 0 && (
        <Card>
          <Heading
            title={`Every score column in Term ${term}${sheet.area ? `, ${sheet.area}` : ""}`}
            note="Compare the averages to see which quiz, task or exam was hardest"
          />
          <div tabIndex={0} role="region" aria-label="Score columns compared" className="overflow-x-auto rounded-md border border-rule bg-surface">
            <table className="ruled w-full min-w-[46rem] text-left tabular-nums">
              <thead>
                <tr className="bg-shade">
                  {["Column", "Scored", "Mean", "Mean %", "Median", "Lowest", "Highest", "Passing"].map((h, i) => (
                    <th key={h} scope="col" className={`px-3 py-2.5 ${i > 0 ? "text-right" : ""}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              {plan.components.map((part) => {
                const mine = quizzes.filter((q) => q.part.key === part.key);
                return mine.length === 0 ? null : (
                  <tbody key={part.key}>
                    <tr>
                      <th scope="colgroup" colSpan={8} className={`px-3 py-1.5 text-sm ${SOLID[part.tone]}`}>{part.label}</th>
                    </tr>
                    {mine.map(({ id, slot, report: r }) => (
                      <tr key={id}>
                        <th scope="row" className={`px-3 py-2.5 ${TINT[part.tone]}`}>{columnName(part, slot)}</th>
                        <td className="px-3 text-right">{r.count} of {r.count + r.missing.length}</td>
                        <td className="px-3 text-right">{one(r.mean)} / {r.max}</td>
                        <td className="px-3 text-right text-lg font-bold">{Math.round(r.mps)}%</td>
                        <td className="px-3 text-right">{r.median}</td>
                        <td className="px-3 text-right">{r.lowest}</td>
                        <td className="px-3 text-right">{r.highest}</td>
                        <td className="px-3 text-right">{r.passing} ({Math.round((r.passing / r.count) * 100)}%)</td>
                      </tr>
                    ))}
                  </tbody>
                );
              })}
            </table>
          </div>
        </Card>
      )}

      <GradeStatistics {...props} />

      <p className="max-w-3xl text-sm text-muted">
        A score counts as passing when its percent becomes 75 or higher on the DepEd table. Blank scores are left out here.
      </p>
    </div>
  );
}

function QuizDetail({ part, slot, report: r }: { part: ComponentDef; slot: number; report: QuizReport }) {
  const meanAt = `${(r.mean / r.max) * 100}%`;
  const tallest = Math.max(...r.bins);
  const range = (i: number) => {
    const low = Math.ceil((i * r.max) / 10);
    const high = i === 9 ? r.max : Math.ceil(((i + 1) * r.max) / 10) - 1;
    return high <= low ? String(low) : `${low}–${high}`;
  };
  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-extrabold">
        {columnName(part, slot)}
      </h2>
      <dl className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Kpi main label="Average" value={`${Math.round(r.mps)}%`} note={`${one(r.mean)} out of ${r.max}`} />
        <Kpi label="Passing" value={`${r.passing} of ${r.count}`} note={r.missing.length ? `${plural(r.missing.length, "learner")} without a score` : "Everyone has a score"} />
        <Kpi label="Middle score" value={one(r.median)} note="Half scored higher, half lower" />
        <Kpi label="Lowest to highest" value={`${r.lowest}–${r.highest}`} note={`Out of ${r.max}`} />
      </dl>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card>
          <Heading title="How the scores fall" note="Number of learners in each score range" />
          <p className="sr-only">Learners per score range: {r.bins.map((n, i) => `${range(i)}: ${n}`).join("; ")}</p>
          <div aria-hidden="true">
            <div className="relative h-56 pt-8">
              <div className="flex h-full items-end gap-1">
                {r.bins.map((n, i) => (
                  <div key={i} className="flex h-full flex-1 flex-col items-center justify-end">
                    {n > 0 && <span className="text-sm font-bold tabular-nums">{n}</span>}
                    <span className={`w-full rounded-t-sm ${SOLID[part.tone]}`} style={{ height: `${(n / tallest) * 82}%` }} />
                  </div>
                ))}
              </div>
              <span className="absolute inset-y-0 w-0.5 bg-ink" style={{ left: meanAt }} />
              <span
                className={`absolute top-1 whitespace-nowrap px-2 text-sm font-bold ${r.mps > 60 ? "-translate-x-full" : ""}`}
                style={{ left: meanAt }}
              >
                Average {one(r.mean)}
              </span>
            </div>
            <div className="flex gap-1 border-t-2 border-ink pt-1.5 text-center text-xs tabular-nums text-muted sm:text-sm">
              {r.bins.map((_, i) => <span key={i} className="flex-1">{range(i)}</span>)}
            </div>
          </div>
        </Card>

        <Card>
          <h2 className="text-xl font-bold">What this means</h2>
          <ul className="mt-3 space-y-2.5">
            {r.reading.map((line, i) => (
              <li key={line} className={i === r.reading.length - 1 ? "rounded-md bg-tint-g px-4 py-3 font-semibold" : ""}>{line}</li>
            ))}
          </ul>
          {r.below.length > 0 && (
            <div className="mt-6">
              <h3 className="font-bold">Below passing</h3>
              <ul className="mt-1 divide-y divide-line">
                {r.below.map(({ summary, score }) => (
                  <li key={summary.student.id} className="flex items-center justify-between gap-3 py-1.5">
                    <LearnerLink student={summary.student} />
                    <Badge tone="coral">{score}</Badge>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {r.missing.length > 0 && (
            <div className="mt-6">
              <h3 className="font-bold">No score yet</h3>
              <p className="mt-1 text-muted">{r.missing.map((s) => s.student.name).join("; ")}</p>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

function GradeStatistics({ metrics }: TabProps) {
  const { plan, students } = metrics;
  const sets = [
    ...plan.terms.map((t) => ({ label: `Term ${t}`, of: (s: (typeof students)[number]) => s.termGrades[t - 1] })),
    { label: "Average so far", of: (s: (typeof students)[number]) => s.grade },
  ];
  const groups = [
    { label: "Whole class", list: students },
    { label: "Male", list: students.filter((s) => s.student.sex === "M") },
    { label: "Female", list: students.filter((s) => s.student.sex === "F") },
  ];
  if (metrics.gradedCount === 0) return null;
  return (
    <Card>
      <Heading title="Grades" note="Transmuted grades, from 60 to 100, for the class and by sex" />
      <div tabIndex={0} role="region" aria-label="Grade statistics" className="overflow-x-auto rounded-md border border-rule bg-surface">
        <table className="ruled w-full min-w-[42rem] text-left tabular-nums">
          <thead>
            <tr className="bg-shade">
              {["Group", "Graded", "Mean", "Median", "Lowest", "Highest", "Passing"].map((h, i) => (
                <th key={h} scope="col" className={`px-3 py-2.5 ${i ? "text-right" : ""}`}>{h}</th>
              ))}
            </tr>
          </thead>
          {sets.map(({ label, of }) => {
            const rows = groups.map((g) => ({ label: g.label, grades: g.list.map(of).filter((v): v is number => v !== null) }));
            if (rows[0].grades.length === 0) return null;
            return (
              <tbody key={label}>
                <tr><th scope="colgroup" colSpan={7} className={`px-3 py-1.5 text-sm ${SOLID.g}`}>{label}</th></tr>
                {rows.map((row, i) => {
                  const s = describeNumbers(row.grades);
                  if (!s) return null;
                  const passing = row.grades.filter((g) => g >= PASSING_GRADE).length;
                  return (
                    <tr key={row.label} className={i === 0 ? "font-bold" : ""}>
                      <th scope="row" className={`px-3 py-2.5 ${TINT.g} ${i ? "pl-6 font-medium" : ""}`}>{row.label}</th>
                      <td className="px-3 text-right">{s.count}</td>
                      <td className="px-3 text-right text-lg">{one(s.mean)}</td>
                      <td className="px-3 text-right">{s.median}</td>
                      <td className="px-3 text-right">{s.lowest}</td>
                      <td className="px-3 text-right">{s.highest}</td>
                      <td className="px-3 text-right">{passing} ({Math.round((passing / s.count) * 100)}%)</td>
                    </tr>
                  );
                })}
              </tbody>
            );
          })}
        </table>
      </div>
    </Card>
  );
}
