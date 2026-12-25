"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";
import type { Mark, Term } from "@/src/lib/db";
import { dateLabel, plural } from "@/src/lib/format";
import { describe, PASSING_GRADE } from "@/src/lib/grading";
import { learnerComponents, scoreHistory } from "@/src/lib/learner-report";
import { ABSENCE_LIMIT, type StudentSummary } from "@/src/lib/metrics";
import { describeCommon, ratingColor, ratingMix, ratingName } from "@/src/lib/ratings";
import { ratingSections } from "@/src/lib/template-map";
import { useTemplateMap } from "@/src/lib/use-template-map";
import { Badge, Button, Card, Empty, Heading, IconButton, Kpi, Segmented, SelectField } from "../ui";
import { RatingKey, ScoreKey } from "./key";
import { learnerHref } from "./learner-link";
import { MapStatus } from "./map-status";
import { SOLID, TINT } from "./tones";
import type { TabProps } from "./workspace";

const loading = () => <div className="h-72" />;
const GradeTrend = dynamic(() => import("./charts").then((m) => m.GradeTrend), { ssr: false, loading });
const ScoreTrend = dynamic(() => import("./charts").then((m) => m.ScoreTrend), { ssr: false, loading });
const ComponentChart = dynamic(() => import("./charts").then((m) => m.ComponentChart), { ssr: false, loading });

const MARKS: Record<Mark, { label: string; className: string }> = {
  P: { label: "Present", className: "bg-accent text-on-accent" },
  L: { label: "Late", className: "bg-solid-amber text-on-amber" },
  A: { label: "Absent", className: "bg-solid-coral text-on-coral" },
};
const open = (href: string) => window.history.replaceState(null, "", href);

/** One learner from attendance to grades, with how they changed over the year. */
export function LearnerProfile({ summary, ...props }: TabProps & { summary: StudentSummary }) {
  const { data, metrics, openTab } = props;
  const { student } = summary;
  const scored = metrics.plan.kind === "scores";
  const at = metrics.students.indexOf(summary);
  const go = (step: number) => open(learnerHref(metrics.students[at + step].student));

  const days = data.days.flatMap((d) => (d.marks[student.id] ? [{ date: d.date, mark: d.marks[student.id] }] : []));
  const attended = days.filter((d) => d.mark !== "A").length;
  const rate = days.length ? Math.round((attended / days.length) * 100) : null;
  const graded = metrics.plan.terms.filter((t) => summary.termGrades[t - 1] !== null);
  const last = graded.at(-1);
  const previous = graded.at(-2);
  const mix = ratingMix(data.cls.gradeLevel, data.entries.filter((e) => e.studentId === student.id));
  const change = last && previous ? summary.termGrades[last - 1]! - summary.termGrades[previous - 1]! : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <Button onClick={() => openTab("learners")}>All learners</Button>
        <div className="flex items-end gap-1 max-sm:w-full">
          <IconButton label="Previous learner" disabled={at === 0} onClick={() => go(-1)}><ChevronLeft aria-hidden className="size-5" /></IconButton>
          <SelectField
            label="Learner" className="min-w-0 flex-1 sm:w-72" value={student.id}
            options={metrics.students.map((s) => ({ value: s.student.id, label: s.student.name }))}
            onChange={(id) => open(learnerHref(metrics.students.find((s) => s.student.id === id)!.student))}
          />
          <IconButton label="Next learner" disabled={at === metrics.students.length - 1} onClick={() => go(1)}><ChevronRight aria-hidden className="size-5" /></IconButton>
        </div>
      </div>

      <div>
        <h2 className="flex flex-wrap items-center gap-x-3 gap-y-2 text-2xl font-extrabold">
          {student.name}
          {summary.isFailing && <Badge tone="coral">Below 75</Badge>}
          {summary.isOftenAbsent && <Badge tone="amber">{plural(summary.absences, "absence")}</Badge>}
        </h2>
        <p className="mt-1 text-muted">
          {student.sex === "M" ? "Male" : "Female"}{student.lrn && <>, LRN <span className="tabular-nums">{student.lrn}</span></>}
        </p>
      </div>

      <dl className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {scored && (
          <>
            <Kpi
              main label={summary.final === null ? "Average so far" : "Final grade"} value={summary.grade === null ? "–" : String(summary.grade)}
              note={summary.grade === null ? "No complete term yet" : describe(summary.grade)}
            />
            <Kpi
              label={previous ? `Term ${previous} to Term ${last}` : "Change between terms"}
              value={change === null ? "–" : change > 0 ? `+${change}` : change < 0 ? `−${-change}` : "0"}
              note={change === null ? "Needs two graded terms" : change > 0 ? "Grade went up" : change < 0 ? "Grade went down" : "Grade stayed the same"}
            />
          </>
        )}
        {mix && <Kpi main label="Most common rating" value={mix.common.join(", ") || "–"} note={describeCommon(mix)} />}
        <Kpi label="Attendance" value={rate === null ? "–" : `${rate}%`} note={`${attended} of ${plural(days.length, "day")}`} />
        <Kpi label="Absences" value={String(summary.absences)} note={`${plural(summary.lates, "late")}. Flagged at ${ABSENCE_LIMIT} absences.`} />
      </dl>

      {scored ? <Progress {...props} summary={summary} /> : <RatingProgress {...props} summary={summary} />}

      <Card>
        <Heading title="Attendance" note="Every recorded day, oldest first">{days.length === 0 && "No days recorded yet"}</Heading>
        {days.length > 0 && (
          <>
            <ul className="flex flex-wrap gap-1.5">
              {days.map((d) => (
                <li key={d.date} className={`w-16 rounded py-1.5 text-center text-sm ${MARKS[d.mark].className}`} title={`${dateLabel(d.date, "long")}: ${MARKS[d.mark].label}`}>
                  <span className="block font-bold">{MARKS[d.mark].label.slice(0, 1)}<span className="sr-only">{MARKS[d.mark].label.slice(1)}</span></span>
                  {dateLabel(d.date)}
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm text-muted">P is present, L is late, A is absent.</p>
          </>
        )}
      </Card>
    </div>
  );
}

function Progress({ data, metrics, summary }: TabProps & { summary: StudentSummary }) {
  const { plan } = metrics;
  const [chosen, setChosen] = useState(plan.components[0].key);
  const [chosenTerm, setTerm] = useState<Term | null>(null);
  const history = scoreHistory(data, metrics, summary.student.id);
  const parts = learnerComponents(metrics, summary.student.id);
  const taken = history.filter((h) => h.percent !== null);
  if (taken.length === 0) return <Empty>No scores yet. Progress graphs appear after the first score in the gradebook.</Empty>;

  const term = chosenTerm ?? taken.at(-1)!.term;
  const part = plan.components.find((c) => c.key === chosen) ?? plan.components[0];
  const line = history.filter((h) => h.part.key === part.key);
  const terms = plan.terms.map((t) => {
    const all = metrics.students.flatMap((s) => s.termGrades[t - 1] ?? []);
    return {
      name: `Term ${t}`, learner: summary.termGrades[t - 1],
      class: all.length ? Math.round((all.reduce((a, b) => a + b, 0) / all.length) * 10) / 10 : null,
    };
  });
  const ranked = parts
    .flatMap((c) => {
      const values = c.terms.filter((t): t is number => t !== null);
      return values.length ? [{ label: c.label, value: Math.round(values.reduce((a, b) => a + b, 0) / values.length) }] : [];
    })
    .sort((a, b) => b.value - a.value);
  const blanks = history.length - taken.length;
  const best = ranked[0];
  const weakest = ranked.at(-1)!;
  const shown = history.filter((h) => h.term === term);

  return (
    <>
      <div className="rounded-lg bg-tint-g px-5 py-4 text-lg">
        {ranked.length === 1 ? (
          <>Averages {best.value}% of the points so far.</>
        ) : best.value - weakest.value < 5 ? (
          <>Does about the same in every part, from {weakest.value}% to {best.value}%.</>
        ) : (
          <>Strongest in <strong>{best.label.toLowerCase()}</strong> ({best.value}%), lowest in <strong>{weakest.label.toLowerCase()}</strong> ({weakest.value}%).</>
        )}
        {blanks > 0 && <> {plural(blanks, "score")} still blank.</>}
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <Heading title="Grade by term" note={`Compared with the class average. ${PASSING_GRADE} is passing.`} />
          <p className="sr-only">{terms.map((t) => `${t.name}: ${t.learner ?? "no grade"}, class ${t.class ?? "no grade"}`).join("; ")}</p>
          <div aria-hidden="true"><GradeTrend data={terms} /></div>
        </Card>
        <Card>
          <Heading title="Each part by term" note="Average percentage score" />
          <p className="sr-only">{parts.map((c) => `${c.label}: ${c.terms.map((t, i) => (t === null ? "" : `term ${i + 1} ${Math.round(t)}%`)).filter(Boolean).join(", ")}`).join("; ")}</p>
          <div aria-hidden="true"><ComponentChart data={parts} /></div>
        </Card>
      </div>

      <Card>
        <Heading title="Progress from score to score" note="Percent of the highest possible score, in the order of the class record" />
        <div className="mb-5">
          <Segmented label="Component" options={plan.components.map((c) => ({ value: c.key, label: c.label }))} value={part.key} onChange={setChosen} />
        </div>
        {line.length === 0 ? (
          <Empty>No {part.label.toLowerCase()} yet.</Empty>
        ) : (
          <>
            <p className="sr-only">{line.map((h) => `Term ${h.term} ${h.area ?? ""} ${h.name}: ${h.percent === null ? "blank" : `${Math.round(h.percent)}%`}`).join("; ")}</p>
            <div aria-hidden="true">
              <ScoreTrend
                tone={part.tone}
                data={line.map((h) => ({
                  id: h.id, name: `T${h.term} ${h.short}`, full: `Term ${h.term}, ${h.area ? `${h.area}, ` : ""}${h.name}`,
                  learner: h.percent === null ? null : Math.round(h.percent), class: h.classPercent === null ? null : Math.round(h.classPercent),
                }))}
              />
            </div>
            <div className="mt-3 text-muted"><ScoreKey parts={[part]} /></div>
          </>
        )}
      </Card>

      <Card>
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
          <Heading flush title="All scores" note="Beside the class average for the same quiz, task or exam" />
          <Segmented label="Term" options={plan.terms.map((t) => ({ value: t, label: `Term ${t}` }))} value={term} onChange={setTerm} />
        </div>
        {shown.length === 0 ? (
          <Empty>No scores in Term {term} yet.</Empty>
        ) : (
          <div tabIndex={0} role="region" aria-label={`Scores in Term ${term}`} className="overflow-x-auto rounded-md border border-rule">
            <table className="ruled w-full min-w-[30rem] text-left tabular-nums">
              <thead>
                <tr className="bg-shade">
                  <th scope="col" className="px-4 py-2.5">Quiz, task or exam</th>
                  <th scope="col" className="px-4 text-right">Score</th>
                  <th scope="col" className="px-4 text-right">Percent</th>
                  <th scope="col" className="px-4 text-right">Class average</th>
                </tr>
              </thead>
              {plan.components.map((c) => {
                const mine = shown.filter((h) => h.part.key === c.key);
                return mine.length === 0 ? null : (
                  <tbody key={c.key}>
                    <tr><th scope="colgroup" colSpan={4} className={`px-4 py-1.5 text-sm ${SOLID[c.tone]}`}>{c.label}</th></tr>
                    {mine.map((h) => (
                      <tr key={h.id}>
                        <th scope="row" className={`px-4 py-2.5 ${TINT[c.tone]}`}>{h.name}{h.area && <span className="font-medium">, {h.area}</span>}</th>
                        <td className="px-4 text-right">{h.score === null ? <Badge tone="amber">Blank</Badge> : `${h.score} / ${h.max}`}</td>
                        <td className="px-4 text-right text-lg font-bold">{h.percent === null ? "–" : `${Math.round(h.percent)}%`}</td>
                        <td className="px-4 text-right">{h.classPercent === null ? "–" : `${Math.round(h.classPercent)}%`}</td>
                      </tr>
                    ))}
                  </tbody>
                );
              })}
            </table>
          </div>
        )}
      </Card>
    </>
  );
}

/** Kinder and Grade 1: the mix of ratings in each learning area, term by term. */
function RatingProgress({ data, metrics, summary }: TabProps & { summary: StudentSummary }) {
  const { map, failed, retry } = useTemplateMap(metrics.plan.template);
  if (!map) return <MapStatus failed={failed} retry={retry} />;
  const entries = new Map(data.entries.map((row) => [row.id, row.values]));
  const sections = ratingSections(map);
  const areas = [...new Set(sections.map((s) => s.area))];
  const options = sections[0]?.options ?? [];
  return (
    <Card>
      <Heading title="Ratings by term" note="How many skills got each rating, from highest to lowest" />
      <ul className="divide-y divide-line">
        {areas.map((area) => (
          <li key={area} className="grid gap-x-6 gap-y-2 py-4 md:grid-cols-[14rem_minmax(0,1fr)]">
            <h3 className="font-bold">{area}</h3>
            <ul className="space-y-1.5">
              {sections.filter((s) => s.area === area).map((s) => {
                const values = entries.get(`${summary.student.id}:${s.grid}`) ?? {};
                const counts = s.options.map((o) => s.columns.filter((c) => values[c.key] === o).length);
                const done = counts.reduce((a, b) => a + b, 0);
                return (
                  <li key={s.term} className="flex items-center gap-3">
                    <span className="w-14 shrink-0 text-sm text-muted">Term {s.term}</span>
                    {done === 0 ? (
                      <span className="flex h-8 flex-1 items-center rounded bg-sunken px-3 text-sm text-muted">Not rated yet</span>
                    ) : (
                      <span className="flex h-8 flex-1 gap-px overflow-hidden rounded text-sm font-bold" role="img" aria-label={s.options.map((o, i) => `${ratingName(o)}: ${counts[i]}`).join(", ")}>
                        {counts.map((n, i) => n > 0 && (
                          <span key={s.options[i]} title={`${ratingName(s.options[i])}: ${n}`} className={`flex min-w-0 items-center justify-center overflow-hidden ${ratingColor(i, s.options.length)}`} style={{ flex: n }}>{n}</span>
                        ))}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ul>
      <div className="mt-4"><RatingKey options={options} /></div>
    </Card>
  );
}
