"use client";

import { ChevronLeft, ChevronRight, Pencil, X } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";
import type { Mark, Term } from "@/src/lib/db";
import { enrollmentNotes } from "@/src/lib/enrollment";
import { dateLabel, plural } from "@/src/lib/format";
import { describe, PASSING_GRADE } from "@/src/lib/grading";
import { learnerComponents, scoreHistory } from "@/src/lib/learner-report";
import { ABSENCE_LIMIT, type StudentSummary } from "@/src/lib/metrics";
import { describeCommon, gradeColor, mixColor, ratingColor, ratingMix, ratingName } from "@/src/lib/ratings";
import { ratingSections } from "@/src/lib/template-map";
import { useTemplateMap } from "@/src/lib/use-template-map";
import { Avatar } from "../photo";
import { Badge, Button, Card, Empty, Heading, Facts, IconButton, Segmented, SelectField } from "../ui";
import { Legend, ratingItems, scoreItems, swatch } from "./key";
import { learnerHref } from "./learner-link";
import { MapStatus } from "./map-status";
import { COLOR, SOLID, TINT } from "./tones";
import type { TabProps } from "./workspace";

const loading = () => <div className="h-72" />;
const GradeTrend = dynamic(() => import("./charts").then((m) => m.GradeTrend), { ssr: false, loading });
const ScoreTrend = dynamic(() => import("./charts").then((m) => m.ScoreTrend), { ssr: false, loading });
const ComponentChart = dynamic(() => import("./charts").then((m) => m.ComponentChart), { ssr: false, loading });

/** The colors of the attendance graph on the overview. */
const MARKS: Record<Mark, { label: string; color: string }> = {
  P: { label: "Present", color: "var(--chart-1)" },
  L: { label: "Late", color: "var(--chart-4)" },
  A: { label: "Absent", color: "var(--chart-5)" },
};
const open = (href: string) => window.history.replaceState(null, "", href);

/** One learner from attendance to grades, with how they changed over the year. A page of its own, or a 'panel' beside the list. */
export function LearnerProfile({ summary, panel, ...props }: TabProps & { summary: StudentSummary; panel?: { close: () => void; edit: () => void } }) {
  const { data, metrics, openTab } = props;
  const { student } = summary;
  const scored = metrics.plan.kind === "scores";
  const at = metrics.students.indexOf(summary);
  const go = (step: number) => open(learnerHref(metrics.students[at + step].student));

  const days = data.days.flatMap((d) => (d.marks[student.id] ? [{ date: d.date, mark: d.marks[student.id] }] : []));
  const attended = days.filter((d) => d.mark !== "A").length;
  // One absence is never shown as 100%.
  const rate = days.length ? Math.min(attended < days.length ? 99 : 100, Math.round((attended / days.length) * 100)) : null;
  const graded = metrics.plan.terms.filter((t) => summary.termGrades[t - 1] !== null);
  const last = graded.at(-1);
  const previous = graded.at(-2);
  const mix = ratingMix(data.cls.gradeLevel, data.entries.filter((e) => e.studentId === student.id));
  const change = last && previous ? summary.termGrades[last - 1]! - summary.termGrades[previous - 1]! : null;

  return (
    <div className={`@container ${panel ? "space-y-4" : "space-y-6"}`}>
      {!panel && <div className="on-sheet flex flex-wrap items-end justify-between gap-4">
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
      </div>}

      <div data-hover className={`flex items-start gap-4 ${panel ? "pl-1" : ""}`}>
        <Avatar name={student.name} photo={student.photo} className="size-16 text-xl" />
        <div className="min-w-0 flex-1">
        <h2 className="flex flex-wrap items-center gap-x-3 gap-y-2 text-2xl font-extrabold">
          {student.name}
          {summary.isFailing && <Badge tone="coral">Below 75</Badge>}
          {summary.isOftenAbsent && <Badge tone="amber">{plural(summary.absences, "absence")}</Badge>}
        </h2>
        <p className="mt-1 text-muted">
          {student.sex === "M" ? "Male" : "Female"}{student.lrn && <>, LRN <span className="tabular-nums">{student.lrn}</span></>}
        </p>
        {enrollmentNotes(student).map((note) => <p key={note} className="mt-1 font-semibold">{note}</p>)}
        </div>
        {panel && (
          <div className="flex shrink-0">
            <IconButton label={`Edit ${student.name}`} text="Edit" className="on-hover text-ink! enabled:hover:bg-shade-hover!" onClick={panel.edit}><Pencil aria-hidden className="size-4" /></IconButton>
            <IconButton label="Close progress" text="Close" className="text-ink! enabled:hover:bg-shade-hover!" onClick={panel.close}><X aria-hidden className="size-5" /></IconButton>
          </div>
        )}
      </div>

      <Facts
        facts={[
          ...(scored
            ? [
                {
                  label: summary.final === null ? "Average so far" : "Final grade", value: summary.grade === null ? "–" : String(summary.grade),
                  note: summary.grade === null ? "No complete term yet" : describe(summary.grade), tone: gradeColor(summary.grade),
                },
                {
                  label: previous ? `Term ${previous} to Term ${last}` : "Change between terms",
                  value: change === null ? "–" : change > 0 ? `+${change}` : change < 0 ? `−${-change}` : "0",
                  note: change === null ? "Needs two graded terms" : change > 0 ? "Grade went up" : change < 0 ? "Grade went down" : "Grade stayed the same",
                },
              ]
            : []),
          ...(mix ? [{ label: "Most common rating", value: mix.common.join(", ") || "–", note: describeCommon(mix), tone: mixColor(mix) }] : []),
          { label: "Attendance", value: rate === null ? "–" : `${rate}%`, note: `${attended} of ${plural(days.length, "day")}` },
          { label: "Absences", value: String(summary.absences), note: `${plural(summary.lates, "late")}. Flagged at ${ABSENCE_LIMIT} absences.` },
        ]}
      />

      {scored ? <Progress {...props} summary={summary} /> : <RatingProgress {...props} summary={summary} />}

      <Card>
        <Heading title="Attendance" note="A dot marks each recorded day. Hover over a day to see its mark.">{days.length === 0 && "No days recorded yet"}</Heading>
        {days.length > 0 && (
          <>
            <div className="grid gap-x-8 gap-y-6 @xl:grid-cols-2 @4xl:grid-cols-3">
              {[...new Set(days.map((d) => d.date.slice(0, 7)))].map((month) => (
                <MarkedMonth key={month} month={month} marks={new Map(days.map((d) => [d.date, d.mark]))} />
              ))}
            </div>
            <Legend items={Object.values(MARKS).map((m) => swatch(m.color, m.label, "dot"))} />
          </>
        )}
      </Card>
    </div>
  );
}

/** One month to look at, not to edit. Days without a record have no dot. */
function MarkedMonth({ month, marks }: { month: string; marks: Map<string, Mark> }) {
  const [year, m] = month.split("-").map(Number);
  const first = new Date(year, m - 1, 1);
  const length = new Date(year, m, 0).getDate();
  return (
    <section className="max-w-sm">
      <h3 className="mb-2 font-bold">{first.toLocaleDateString("en-PH", { month: "long", year: "numeric" })}</h3>
      <div aria-hidden className="grid grid-cols-7 text-center text-sm font-semibold text-muted">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <span key={d} className="py-1">{d}</span>)}
      </div>
      <ol className="grid grid-cols-7 text-center tabular-nums">
        {Array.from({ length }, (_, i) => {
          const date = `${month}-${String(i + 1).padStart(2, "0")}`;
          const mark = marks.get(date);
          return (
            <li
              key={date} data-label={mark && `${dateLabel(date)}: ${MARKS[mark].label}`}
              style={i === 0 ? { gridColumnStart: first.getDay() + 1 } : undefined}
              className={`flex h-11 flex-col items-center justify-center gap-1 rounded leading-none ${mark ? "font-semibold hover:bg-shade" : "text-muted"}`}
            >
              {i + 1}
              {mark && <span className="sr-only">, {MARKS[mark].label}</span>}
              <span aria-hidden className="size-2.5 rounded-full" style={{ background: mark && MARKS[mark].color }} />
            </li>
          );
        })}
      </ol>
    </section>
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
      <div className="rounded-lg bg-tint-g px-6 py-4 text-lg">
        {ranked.length === 1 ? (
          <>Averages {best.value}% of the points so far.</>
        ) : best.value - weakest.value < 5 ? (
          <>Does about the same in every part, from {weakest.value}% to {best.value}%.</>
        ) : (
          <>Strongest in <strong>{best.label.toLowerCase()}</strong> ({best.value}%), lowest in <strong>{weakest.label.toLowerCase()}</strong> ({weakest.value}%).</>
        )}
        {blanks > 0 && <> {plural(blanks, "score")} still blank.</>}
      </div>

      <div className="grid gap-4 @3xl:grid-cols-2 @3xl:gap-6">
        <Card>
          <Heading title="Grade by term" note={`Compared with the class average. ${PASSING_GRADE} is passing.`} />
          <p className="sr-only">{terms.map((t) => `${t.name}: ${t.learner ?? "no grade"}, class ${t.class ?? "no grade"}`).join("; ")}</p>
          <GradeTrend data={terms} />
        </Card>
        <Card>
          <Heading title="Each part by term" note="Average percentage score" />
          <p className="sr-only">{parts.map((c) => `${c.label}: ${c.terms.map((t, i) => (t === null ? "" : `term ${i + 1} ${Math.round(t)}%`)).filter(Boolean).join(", ")}`).join("; ")}</p>
          <ComponentChart data={parts} />
        </Card>
      </div>

      <Card>
        <Heading title="Progress from score to score" note="Percent of the highest possible score, in the order of the class record" />
        <div className="mb-4">
          <Segmented label="Component" options={plan.components.map((c) => ({ value: c.key, label: c.label }))} value={part.key} onChange={setChosen} />
        </div>
        {line.length === 0 ? (
          <Empty>No {part.label.toLowerCase()} yet.</Empty>
        ) : (
          <>
            <p className="sr-only">{line.map((h) => `Term ${h.term} ${h.area ?? ""} ${h.name}: ${h.percent === null ? "blank" : `${Math.round(h.percent)}%`}`).join("; ")}</p>
              <ScoreTrend
                tone={part.tone}
                data={line.map((h) => ({
                  term: h.term, name: h.short, full: `Term ${h.term}, ${h.area ? `${h.area}, ` : ""}${h.name}`,
                  learner: h.percent === null ? null : Math.round(h.percent), class: h.classPercent === null ? null : Math.round(h.classPercent),
                }))}
              />
              <Legend items={[swatch(COLOR[part.tone], "This learner", "line"), swatch("var(--muted)", "Class average", "dashed"), ...scoreItems([part])]} />
          </>
        )}
      </Card>

      <Card>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
          <Heading flush title="All scores" note="Beside the class average for the same quiz, task or exam" />
          <Segmented label="Term" options={plan.terms.map((t) => ({ value: t, label: `Term ${t}` }))} value={term} onChange={setTerm} />
        </div>
        {shown.length === 0 ? (
          <Empty>No scores in Term {term} yet.</Empty>
        ) : (
          <div tabIndex={0} role="region" aria-label={`Scores in Term ${term}`} className="slim-bar overflow-x-auto rounded-md border border-rule">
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
      <ul className="banded">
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
      <Legend items={ratingItems(options)} />
    </Card>
  );
}
