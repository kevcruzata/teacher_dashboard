"use client";

import { useState, type ReactNode } from "react";
import type { Term } from "@/src/lib/db";
import { columnName, hasColumn, PASSING_GRADE, type ComponentDef } from "@/src/lib/grading";
import type { StudentSummary } from "@/src/lib/metrics";
import { describeNumbers, one, reportQuiz, type QuizReport } from "@/src/lib/stats";
import { InfoTip } from "../info-tip";
import { Badge, Card, Count, Heading, inputClass, Segmented } from "../ui";
import { AttendanceRecord, PartsCompared } from "./class-charts";
import { LearnerLink } from "./learner-link";
import { TabTools } from "./tab-tools";
import { SOLID, TINT } from "./tones";
import { NoLearners, type TabProps } from "./workspace";

export function Statistics(props: TabProps) {
  const { data, metrics, openTab } = props;
  const { plan } = metrics;
  const [chosenTerm, setTerm] = useState<Term | "final">(plan.terms[0]);
  const [chosenArea, setArea] = useState<string | null>(null);
  const [chosenQuiz, setQuiz] = useState<string | null>(null);
  if (data.students.length === 0) return <NoLearners openTab={openTab} purpose="the numbers behind their scores appear here" />;

  const view = chosenTerm === "final" || plan.terms.includes(chosenTerm) ? chosenTerm : plan.terms[0];
  const terms = (
    <Segmented<Term | "final">
      label="Term" value={view} onChange={setTerm}
      options={[...plan.terms.map((t) => ({ value: t, label: `Term ${t}` })), { value: "final" as const, label: "Final" }]}
    />
  );
  // About the whole year, so they are the same in every term.
  const year = (
    <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
      <AttendanceRecord trend={metrics.trend} />
      <PartsCompared componentAverages={metrics.componentAverages} />
    </div>
  );
  if (view === "final") {
    return (
      <div className="space-y-6">
        <TabTools>{terms}</TabTools>
        <FinalDetail {...props} />
        {year}
        <GradeStatistics {...props} />
      </div>
    );
  }
  const term = view;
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

  const picker = quiz && (
    <select
      aria-label="Quiz, task or exam" className={`${inputClass} font-bold sm:w-72 sm:text-lg`}
      value={quiz.id} onChange={(e) => setQuiz(e.target.value)}
    >
      {/* Every column of the class record. The ones without scores stay visible but cannot be chosen. */}
      {plan.components.map((part) => (
        <optgroup key={part.key} label={part.label}>
          {Array.from({ length: Math.max(part.shares?.length ?? part.columns, hps[part.key]?.length ?? 0) }, (_, i) => i)
            .filter((slot) => hasColumn(part, slot))
            .map((slot) => {
              const id = `${part.key}${slot}`;
              const used = quizzes.some((q) => q.id === id);
              return <option key={id} value={id} disabled={!used}>{columnName(part, slot)}{used ? "" : ", no scores yet"}</option>;
            })}
        </optgroup>
      ))}
    </select>
  );

  return (
    <div className="space-y-6">
      <section>
        <TabTools>
          {terms}
          {sheet.area && (
            <Segmented label="Sheet" options={areas.map((s) => ({ value: s.area!, label: s.area! }))} value={sheet.area} onChange={setArea} />
          )}
        </TabTools>
        {!quiz ? (
          <div className="max-w-lg py-4">
            <h2 className="text-2xl font-bold">No scores in Term {term} yet</h2>
            <p className="mt-2 text-lg text-muted">Enter one quiz in the gradebook to see its average, spread and what they mean.</p>
          </div>
        ) : (
          <QuizDetail picker={picker} part={quiz.part} slot={quiz.slot} report={quiz.report} />
        )}
      </section>

      {year}

      {quizzes.length > 0 && (
        <Card>
          <Heading
            title={`Every score column in Term ${term}${sheet.area ? `, ${sheet.area}` : ""}`}
            note="Compare the averages to see which quiz, task or exam was hardest"
          />
          <div tabIndex={0} role="region" aria-label="Score columns compared" className="slim-bar overflow-x-auto rounded-md border border-rule bg-surface">
            <table className="ruled w-full min-w-[46rem] text-left tabular-nums">
              <thead>
                <tr className="bg-shade">
                  {["Column", "Scored", "Mean", "Mean %", "Median", "Lowest", "Highest", "Passing"].map((h, i) => (
                    <th key={h} scope="col" className={`px-3 py-1.5 ${i > 0 ? "text-right" : ""}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              {plan.components.map((part) => {
                const mine = quizzes.filter((q) => q.part.key === part.key);
                return mine.length === 0 ? null : (
                  <tbody key={part.key}>
                    <tr>
                      <th scope="colgroup" colSpan={8} className={`px-3 py-1 text-sm ${SOLID[part.tone]}`}>{part.label}</th>
                    </tr>
                    {mine.map(({ id, slot, report: r }) => (
                      <tr key={id}>
                        <th scope="row" className={`px-3 py-1.5 ${TINT[part.tone]}`}>{columnName(part, slot)}</th>
                        <td className="px-3 text-right">{r.count} of {r.count + r.missing.length}</td>
                        <td className="px-3 text-right">{one(r.mean)} / {r.max}</td>
                        <td className="px-3 text-right font-bold">{Math.round(r.mps)}%</td>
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

      <GradeStatistics {...props} term={term} />
    </div>
  );
}

function QuizDetail({ picker, part, slot, report: r }: { picker: ReactNode; part: ComponentDef; slot: number; report: QuizReport }) {
  const range = (i: number) => {
    const low = Math.ceil((i * r.max) / 10);
    const high = i === 9 ? r.max : Math.ceil(((i + 1) * r.max) / 10) - 1;
    return high <= low ? String(low) : `${low}–${high}`;
  };
  return (
    <Spread
      title={columnName(part, slot)} picker={picker}
      note="The bars count the learners in each score range. Half the class scored above the middle score, half below. A score passes when its percent becomes 75 or higher on the DepEd table. Blank scores are left out."
      reading={r.reading.slice(2).join(" ")} // the first two lines repeat the figures below
      figures={[
        { label: "Average", value: `${Math.round(r.mps)}%`, note: `${one(r.mean)} out of ${r.max}` },
        { label: "Passing", value: `${r.passing} of ${r.count}`, note: `${Math.round((r.passing / r.count) * 100)}%` },
        { label: "Middle score", value: one(r.median) },
        { label: "Lowest to highest", value: `${r.lowest}–${r.highest}` },
      ]}
      bars={r.bins.map((n, i) => ({ range: range(i), n }))} barsLabel="Learners per score range" color={SOLID[part.tone]}
      mean={r.mean} meanAt={r.mps}
      below={r.below.map(({ summary, score }) => ({ summary, value: score }))} allPassed="Everyone with a score passed."
      missing={r.missing} missingLabel="No score yet"
    />
  );
}

/** The final grades of the class, once every term has a grade. */
function FinalDetail({ metrics }: TabProps) {
  const { plan, students } = metrics;
  const graded = students.flatMap((s) => (s.final === null ? [] : [{ summary: s, value: s.final }]));
  const stats = describeNumbers(graded.map((g) => g.value));
  if (!stats) {
    return (
      <div className="max-w-lg py-4">
        <h2 className="text-2xl font-bold">No final grades yet</h2>
        <p className="mt-2 text-lg text-muted">
          A final grade appears once {plan.terms.length === 1 ? "the term has a grade" : `all ${plan.terms.length} terms have a grade`}.
        </p>
      </div>
    );
  }
  const below = graded.filter((g) => g.value < PASSING_GRADE).sort((a, b) => a.value - b.value);
  const passing = stats.count - below.length;
  // Grades run from 60 to 100, in steps of 5.
  const bars = Array.from({ length: 8 }, (_, i) => {
    const low = 60 + i * 5;
    const high = i === 7 ? 100 : low + 4;
    return { range: `${low}–${high}`, n: graded.filter((g) => g.value >= low && g.value <= high).length };
  });
  const termMean = (t: Term) => describeNumbers(students.flatMap((s) => s.termGrades[t - 1] ?? []))?.mean;
  const [first, last] = [plan.terms[0], plan.terms.at(-1)!];
  const [from, to] = [one(termMean(first) ?? 0), one(termMean(last) ?? 0)];
  const reading = first === last ? ""
    : from === to ? `The class average is ${to} in both Term ${first} and Term ${last}.`
      : `The class average went ${Number(to) > Number(from) ? "up" : "down"} from ${from} in Term ${first} to ${to} in Term ${last}.`;
  return (
    <Spread
      title="Final grades"
      note="The bars count the learners in each grade range. A final grade is the average of every term taught, and 75 or higher passes. Learners without a grade in every term are left out."
      reading={reading}
      figures={[
        { label: "Average", value: one(stats.mean), note: "final grade" },
        { label: "Passing", value: `${passing} of ${stats.count}`, note: `${Math.round((passing / stats.count) * 100)}% of those graded` },
        { label: "Middle grade", value: one(stats.median), note: "half above, half below" },
        { label: "Lowest to highest", value: `${stats.lowest}–${stats.highest}`, note: "from 60 to 100" },
      ]}
      bars={bars} barsLabel="Learners per grade range" color={SOLID.g}
      mean={stats.mean} meanAt={Math.max(0, ((stats.mean - 60) / 40) * 100)}
      below={below} allPassed="Everyone with a final grade passed."
      missing={students.filter((s) => s.final === null)} missingLabel="No final grade yet"
    />
  );
}

/** How a set of scores or grades is spread over the class. */
function Spread({ title, picker, note, reading, figures, bars, barsLabel, color, mean, meanAt, below, allPassed, missing, missingLabel }: {
  title: string; note: string; reading: string;
  /** A dropdown that shows the title and changes it. */
  picker?: ReactNode;
  figures: { label: string; value: string; note?: string }[];
  bars: { range: string; n: number }[]; barsLabel: string; color: string;
  mean: number;
  /** Where the average is on the graph, from 0 to 100. */
  meanAt: number;
  below: { summary: StudentSummary; value: number }[]; allPassed: string;
  missing: StudentSummary[]; missingLabel: string;
}) {
  const tallest = Math.max(...bars.map((b) => b.n));
  return (
    <Card className={picker ? "sm:pt-6" : ""}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
        {picker ? (
          <div className="flex items-center gap-0.5 max-sm:w-full">
            <h2 className="sr-only">{title}</h2>
            {picker}
            <InfoTip about={title}>{note}</InfoTip>
          </div>
        ) : <Heading flush title={title} note={note} />}
        {reading && <p className="rounded-md bg-tint-g px-4 py-2 font-semibold">{reading}</p>}
      </div>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 rounded-md bg-sunken px-4 py-3 lg:grid-cols-4">
        {figures.map((f) => (
          <div key={f.label}>
            <dt className="text-sm font-semibold text-muted">{f.label}</dt>
            <dd className="flex flex-wrap items-baseline gap-x-2 text-2xl font-extrabold tabular-nums">
              {f.value} <span className="text-sm font-normal text-muted">{f.note}</span>
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-4 grid gap-x-8 gap-y-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div>
          <p className="sr-only">{barsLabel}: {bars.map((b) => `${b.range}: ${b.n}`).join("; ")}</p>
          <div aria-hidden="true">
            <div className="relative h-40 pt-7">
              <div className="flex h-full items-end gap-1">
                {bars.map(({ range, n }) => (
                  <div key={range} className="flex h-full flex-1 flex-col items-center justify-end">
                    {n > 0 && <span className="relative z-10 bg-surface px-1 text-sm font-bold leading-5 tabular-nums">{n}</span>}
                    <span className={`w-full rounded-t-sm ${color}`} style={{ height: `${(n / tallest) * 80}%` }} />
                  </div>
                ))}
              </div>
              <span className="absolute inset-y-0 w-0.5 bg-ink" style={{ left: `${meanAt}%` }} />
              <span
                className={`absolute top-0 whitespace-nowrap px-2 text-sm font-bold ${meanAt > 60 ? "-translate-x-full" : ""}`}
                style={{ left: `${meanAt}%` }}
              >
                Average {one(mean)}
              </span>
            </div>
            <div className="flex gap-1 border-t-2 border-ink pt-1.5 text-center text-xs tabular-nums text-muted sm:text-sm">
              {bars.map(({ range }) => <span key={range} className="flex-1">{range}</span>)}
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <h3 className="font-bold">Below passing{below.length > 0 && <> <Count n={below.length} tone="shade" /></>}</h3>
            {below.length === 0 ? (
              <p className="mt-1 text-muted">{allPassed}</p>
            ) : (
              <ul className="mt-1 banded cut-y max-h-44 overflow-y-auto">
                {below.map(({ summary, value }) => (
                  <li key={summary.student.id} className="trace-row relative flex items-center justify-between gap-3 py-0.5">
                    <LearnerLink student={summary.student} />
                    <Badge tone="coral">{value}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {missing.length > 0 && (
            <div>
              <h3 className="font-bold">{missingLabel} <Count n={missing.length} tone="shade" /></h3>
              <p className="mt-1 text-sm text-muted">{missing.map((s) => s.student.name).join("; ")}</p>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}

/** One term, or every term and the final grades. */
function GradeStatistics({ metrics, term }: TabProps & { term?: Term }) {
  const { plan, students } = metrics;
  const sets = [
    ...plan.terms.filter((t) => !term || t === term).map((t) => ({ label: `Term ${t}`, of: (s: (typeof students)[number]) => s.termGrades[t - 1] })),
    ...(term ? [] : [students.every((s) => s.final === null)
      ? { label: "Average so far", of: (s: (typeof students)[number]) => s.grade }
      : { label: "Final grade", of: (s: (typeof students)[number]) => s.final }]),
  ];
  const groups = [
    { label: "Whole class", list: students },
    { label: "Male", list: students.filter((s) => s.student.sex === "M") },
    { label: "Female", list: students.filter((s) => s.student.sex === "F") },
  ];
  if (!students.some((s) => sets.some(({ of }) => of(s) !== null))) return null;
  return (
    <Card>
      <Heading title={term ? `Grades in Term ${term}` : "Grades by term"} note="Transmuted grades, from 60 to 100, for the class and by sex" />
      <div tabIndex={0} role="region" aria-label="Grade statistics" className="slim-bar overflow-x-auto rounded-md border border-rule bg-surface">
        <table className="ruled w-full min-w-[42rem] text-left tabular-nums">
          <thead>
            <tr className="bg-shade">
              {["Group", "Graded", "Mean", "Median", "Lowest", "Highest", "Passing"].map((h, i) => (
                <th key={h} scope="col" className={`px-3 py-1.5 ${i ? "text-right" : ""}`}>{h}</th>
              ))}
            </tr>
          </thead>
          {sets.map(({ label, of }) => {
            const rows = groups.map((g) => ({ label: g.label, grades: g.list.map(of).filter((v): v is number => v !== null) }));
            if (rows[0].grades.length === 0) return null;
            return (
              <tbody key={label}>
                <tr><th scope="colgroup" colSpan={7} className={`px-3 py-1 text-sm ${SOLID.g}`}>{label}</th></tr>
                {rows.map((row, i) => {
                  const s = describeNumbers(row.grades);
                  if (!s) return null;
                  const passing = row.grades.filter((g) => g >= PASSING_GRADE).length;
                  return (
                    <tr key={row.label} className={i === 0 ? "font-bold" : ""}>
                      <th scope="row" className={`px-3 py-1.5 ${TINT.g} ${i ? "pl-6 font-medium" : ""}`}>{row.label}</th>
                      <td className="px-3 text-right">{s.count}</td>
                      <td className="px-3 text-right font-bold">{one(s.mean)}</td>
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
