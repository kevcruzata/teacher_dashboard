"use client";

import { useState } from "react";
import type { Term } from "@/src/lib/db";
import { columnName, columnShort, hasColumn, PASSING_GRADE, type ComponentDef } from "@/src/lib/grading";
import { describeNumbers, one, reportQuiz, type QuizReport, type Spread } from "@/src/lib/stats";
import { Badge, Segmented } from "../ui";
import { SOLID, TINT } from "./tones";
import { NoLearners, type TabProps } from "./workspace";

const SPREAD_TONE: Record<Spread, "green" | "neutral" | "amber"> = {
  "Close together": "green", "Some spread": "neutral", "Wide spread": "amber",
};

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
    <div className="space-y-12">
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
            <div role="group" aria-label="Quiz, task or exam" className="mb-8 flex flex-wrap gap-x-6 gap-y-3">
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
        <section>
          <h2 className="text-xl font-bold">Every score column in Term {term}{sheet.area ? `, ${sheet.area}` : ""}</h2>
          <p className="mb-4 mt-0.5 text-muted">Compare the averages and spreads. A low average with a small spread means the whole class found it hard.</p>
          <div tabIndex={0} role="region" aria-label="Score columns compared" className="overflow-x-auto rounded-md border border-line bg-surface">
            <table className="w-full min-w-[46rem] text-left tabular-nums">
              <thead>
                <tr className="bg-shade">
                  {["Column", "Scored", "Mean", "Mean %", "Median", "Std. deviation", "Lowest", "Highest", "Spread"].map((h, i) => (
                    <th key={h} scope="col" className={`px-3 py-2.5 ${i > 0 && i < 8 ? "text-right" : ""}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              {plan.components.map((part) => {
                const mine = quizzes.filter((q) => q.part.key === part.key);
                return mine.length === 0 ? null : (
                  <tbody key={part.key}>
                    <tr>
                      <th scope="colgroup" colSpan={9} className={`px-3 py-1.5 text-sm ${SOLID[part.tone]}`}>{part.label}</th>
                    </tr>
                    {mine.map(({ id, slot, report: r }) => (
                      <tr key={id} className="border-t border-line">
                        <th scope="row" className={`px-3 py-2.5 ${TINT[part.tone]}`}>{columnName(part, slot)}</th>
                        <td className="px-3 text-right">{r.count} of {r.count + r.missing.length}</td>
                        <td className="px-3 text-right">{one(r.mean)} / {r.max}</td>
                        <td className="px-3 text-right text-lg font-bold">{Math.round(r.mps)}%</td>
                        <td className="px-3 text-right">{r.median}</td>
                        <td className="px-3 text-right text-lg font-bold">{one(r.sd)}</td>
                        <td className="px-3 text-right">{r.lowest}</td>
                        <td className="px-3 text-right">{r.highest}</td>
                        <td className="whitespace-nowrap px-3"><Badge tone={SPREAD_TONE[r.spread]}>{r.spread}</Badge></td>
                      </tr>
                    ))}
                  </tbody>
                );
              })}
            </table>
          </div>
        </section>
      )}

      <GradeStatistics {...props} />

      <p className="max-w-3xl text-sm text-muted">
        How the spread is labeled: the standard deviation is under 10% of the highest possible score (close together), 10
        to 19% (some spread), or 20% and up (wide). This is a guide from Teach, not a DepEd rule. Blank scores are left out here.
      </p>
    </div>
  );
}

function QuizDetail({ part, slot, report: r }: { part: ComponentDef; slot: number; report: QuizReport }) {
  const place = (score: number) => `${(Math.min(r.max, Math.max(0, score)) / r.max) * 100}%`;
  const tallest = Math.max(...r.bins);
  const facts = [
    ["Median", String(r.median)], ["Lowest", String(r.lowest)], ["Highest", String(r.highest)],
    ["Scored", `${r.count} of ${r.count + r.missing.length}`],
  ];
  const range = (i: number) => {
    const low = Math.ceil((i * r.max) / 10);
    const high = i === 9 ? r.max : Math.ceil(((i + 1) * r.max) / 10) - 1;
    return high <= low ? String(low) : `${low}–${high}`;
  };
  return (
    <div className="grid gap-x-12 gap-y-10 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="min-w-0">
        <h2 className="text-2xl font-extrabold">
          {columnName(part, slot)}
          {part.tone !== "e" && <span className="font-medium text-muted"> ({part.label.toLowerCase()})</span>}
        </h2>
        <dl className="mt-4 flex flex-wrap items-end gap-x-8 gap-y-4">
          <div>
            <dt className="text-muted">Mean</dt>
            <dd className="text-4xl font-extrabold tabular-nums">
              {one(r.mean)}<span className="text-xl font-semibold text-muted"> / {r.max}</span>
            </dd>
          </div>
          <div>
            <dt className="text-muted">Standard deviation</dt>
            <dd className="text-4xl font-extrabold tabular-nums">{one(r.sd)}</dd>
          </div>
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt className="text-sm text-muted">{label}</dt>
              <dd className="text-xl font-bold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>

        <p className="sr-only">
          Learners per score range: {r.bins.map((n, i) => `${range(i)}: ${n}`).join("; ")}
        </p>
        <div aria-hidden="true" className="mt-8">
          <div className="relative h-52 pt-8">
            <span className="absolute inset-y-0 rounded-t bg-shade" style={{ left: place(r.mean - r.sd), width: `calc(${place(r.mean + r.sd)} - ${place(r.mean - r.sd)})` }} />
            <div className="relative flex h-full items-end gap-1">
              {r.bins.map((n, i) => (
                <div key={i} className="flex h-full flex-1 flex-col items-center justify-end">
                  {n > 0 && <span className="text-sm font-bold tabular-nums">{n}</span>}
                  <span className={`w-full rounded-t-sm ${SOLID[part.tone]}`} style={{ height: `${(n / tallest) * 82}%` }} />
                </div>
              ))}
            </div>
            <span className="absolute inset-y-0 w-0.5 bg-ink" style={{ left: place(r.mean) }} />
            <span
              className={`absolute top-1 whitespace-nowrap px-2 text-sm font-bold ${r.mean / r.max > 0.6 ? "-translate-x-full" : ""}`}
              style={{ left: place(r.mean) }}
            >
              Mean {one(r.mean)}
            </span>
          </div>
          <div className="flex gap-1 border-t-2 border-ink pt-1.5 text-center text-xs tabular-nums text-muted sm:text-sm">
            {r.bins.map((_, i) => <span key={i} className="flex-1">{range(i)}</span>)}
          </div>
          <p className="mt-3 flex flex-wrap gap-x-5 text-sm text-muted">
            <span className="flex items-center gap-2"><span className={`size-3 rounded-sm ${SOLID[part.tone]}`} />Learners per score range</span>
            <span className="flex items-center gap-2"><span className="size-3 rounded-sm bg-shade" />Within one standard deviation</span>
          </p>
        </div>
      </div>

      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-3">
          <h3 className="text-xl font-bold">What this means</h3>
          <Badge tone={SPREAD_TONE[r.spread]}>{r.spread}</Badge>
        </div>
        <ul className="mt-3 space-y-2.5">
          {r.reading.map((line, i) => (
            <li key={line} className={i === r.reading.length - 1 ? "rounded-md bg-tint-g px-4 py-3 font-semibold" : ""}>{line}</li>
          ))}
        </ul>
        <NameList title="More than one deviation below" rows={r.farBelow} tone="coral" />
        <NameList title="More than one deviation above" rows={r.farAbove} tone="green" />
        {r.missing.length > 0 && (
          <div className="mt-6">
            <h4 className="font-bold">No score yet</h4>
            <p className="mt-1 text-muted">{r.missing.map((s) => s.student.name).join("; ")}</p>
          </div>
        )}
      </div>
    </div>
  );
}

function NameList({ title, rows, tone }: { title: string; rows: QuizReport["farBelow"]; tone: "coral" | "green" }) {
  return rows.length === 0 ? null : (
    <div className="mt-6">
      <h4 className="font-bold">{title}</h4>
      <ul className="mt-1 divide-y divide-line">
        {rows.map(({ summary, score }) => (
          <li key={summary.student.id} className="flex items-center justify-between gap-3 py-1.5">
            {summary.student.name}
            <Badge tone={tone}>{score}</Badge>
          </li>
        ))}
      </ul>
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
    <section>
      <h2 className="text-xl font-bold">Grades</h2>
      <p className="mb-4 mt-0.5 text-muted">Transmuted grades, from 60 to 100. A standard deviation of 5 means most grades are within about 5 points of the mean.</p>
      <div tabIndex={0} role="region" aria-label="Grade statistics" className="overflow-x-auto rounded-md border border-line bg-surface">
        <table className="w-full min-w-[42rem] text-left tabular-nums">
          <thead>
            <tr className="bg-shade">
              {["Group", "Graded", "Mean", "Median", "Std. deviation", "Lowest", "Highest", "Passing"].map((h, i) => (
                <th key={h} scope="col" className={`px-3 py-2.5 ${i ? "text-right" : ""}`}>{h}</th>
              ))}
            </tr>
          </thead>
          {sets.map(({ label, of }) => {
            const rows = groups.map((g) => ({ label: g.label, grades: g.list.map(of).filter((v): v is number => v !== null) }));
            if (rows[0].grades.length === 0) return null;
            return (
              <tbody key={label}>
                <tr><th scope="colgroup" colSpan={8} className={`px-3 py-1.5 text-sm ${SOLID.g}`}>{label}</th></tr>
                {rows.map((row, i) => {
                  const s = describeNumbers(row.grades);
                  if (!s) return null;
                  const passing = row.grades.filter((g) => g >= PASSING_GRADE).length;
                  return (
                    <tr key={row.label} className={`border-t border-line ${i === 0 ? "font-bold" : ""}`}>
                      <th scope="row" className={`px-3 py-2.5 ${TINT.g} ${i ? "pl-6 font-medium" : ""}`}>{row.label}</th>
                      <td className="px-3 text-right">{s.count}</td>
                      <td className="px-3 text-right text-lg">{one(s.mean)}</td>
                      <td className="px-3 text-right">{s.median}</td>
                      <td className="px-3 text-right text-lg">{one(s.sd)}</td>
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
    </section>
  );
}
