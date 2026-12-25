"use client";

import dynamic from "next/dynamic";
import { useState, type ReactNode } from "react";
import type { Term } from "@/src/lib/db";
import { plural } from "@/src/lib/format";
import { ABSENCE_LIMIT } from "@/src/lib/metrics";
import { describeNumbers } from "@/src/lib/stats";
import { ratingSections } from "@/src/lib/template-map";
import { useTemplateMap } from "@/src/lib/use-template-map";
import { GradeLine } from "../grade-line";
import { Badge, Segmented } from "../ui";
import { MapStatus } from "./map-status";
import { NoLearners, type TabProps } from "./workspace";

const chartLoading = () => <div className="h-64" />;
const TrendChart = dynamic(() => import("./charts").then((m) => m.TrendChart), { ssr: false, loading: chartLoading });
const ComponentChart = dynamic(() => import("./charts").then((m) => m.ComponentChart), { ssr: false, loading: chartLoading });

const percent = (value: number | null) => (value === null ? "–" : `${Math.round(value)}%`);

export function Overview(props: TabProps) {
  const { data, metrics, openTab } = props;
  if (data.students.length === 0) return <NoLearners openTab={openTab} purpose="your graphs will appear here" />;

  const { gradedCount, needsAttention, trend, componentAverages, students, plan } = metrics;
  const scored = plan.kind === "scores";
  const spread = describeNumbers(students.flatMap((s) => s.grade ?? []));
  const facts = [
    ...(scored
      ? [
          { label: "Class average", value: metrics.classAverage?.toFixed(1) ?? "–", note: `${gradedCount} of ${students.length} graded` },
          { label: "Standard deviation", value: spread ? spread.sd.toFixed(1) : "–", note: "how far grades spread" },
          { label: "Passing rate", value: percent(metrics.passingRate), note: "at 75 or higher" },
        ]
      : [{ label: "Learners", value: String(students.length), note: `${students.filter((s) => s.student.sex === "M").length} male, ${students.filter((s) => s.student.sex === "F").length} female` }]),
    { label: "Attendance", value: percent(metrics.attendanceRate), note: `${plural(trend.length, "day")} recorded` },
    { label: "Need attention", value: String(needsAttention.length), note: `${scored ? "below 75 or " : ""}${ABSENCE_LIMIT}+ absences` },
  ];
  const recent = trend.slice(-20);

  return (
    <div className="space-y-12">
      <dl className="flex flex-wrap gap-x-12 gap-y-6">
        {facts.map((f) => (
          <div key={f.label} className="min-w-32 max-sm:w-[calc(50%-1.5rem)]">
            <dt className="text-muted">{f.label}</dt>
            <dd className="text-3xl font-bold tabular-nums">{f.value}</dd>
            <dd className="text-sm text-muted">{f.note}</dd>
          </div>
        ))}
      </dl>

      {scored ? (
        <section>
          <Heading title="Where every learner stands" note="One dot per learner, by average grade so far. Choose a level to see names." />
          {gradedCount === 0 ? (
            <Empty>No grades yet. They appear once a learner has a score in {plan.components.map((c) => c.label.toLowerCase()).join(", ")}.</Empty>
          ) : (
            <GradeLine metrics={metrics} />
          )}
        </section>
      ) : (
        <RatingSummary {...props} />
      )}

      <div className="grid gap-x-12 gap-y-12 xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <section>
          <Heading title="Needs attention" note={`${scored ? "A grade below 75, or " : ""}${ABSENCE_LIMIT} or more absences`} />
          {needsAttention.length === 0 ? (
            <Empty>No learners are flagged right now.</Empty>
          ) : (
            <ul className="divide-y divide-line border-y border-line">
              {needsAttention.map((s) => (
                <li key={s.student.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <span className="font-semibold">{s.student.name}</span>
                  <span className="flex flex-wrap gap-1.5">
                    {s.isFailing && <Badge tone="coral">Grade {s.grade}</Badge>}
                    {s.isOftenAbsent && <Badge tone="amber">{plural(s.absences, "absence")}</Badge>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <Heading title="Attendance by day" note={trend.length > 20 ? "Last 20 recorded days" : "Learners on each recorded day"} />
          {trend.length === 0 ? (
            <Empty>Mark attendance for a date to start this graph.</Empty>
          ) : (
            <Chart summary={recent.map((d) => `${d.date}: ${d.present} present, ${d.late} late, ${d.absent} absent`).join("; ")}>
              <TrendChart data={recent} />
            </Chart>
          )}
        </section>
      </div>

      {scored && (
        <section>
          <Heading title="Which part is harder" note="Average percentage score for each component, by term" />
          {componentAverages.every((c) => c.terms.every((t) => t === null)) ? (
            <Empty>Enter scores to compare the components.</Empty>
          ) : (
            <Chart
              summary={componentAverages
                .map((c) => `${c.label}: ${c.terms.map((t, i) => (t === null ? "" : `term ${i + 1} ${t.toFixed(0)}%`)).filter(Boolean).join(", ")}`)
                .join("; ")}
            >
              <ComponentChart data={componentAverages} />
            </Chart>
          )}
        </section>
      )}
    </div>
  );
}

const SHADES = ["bg-band-1", "bg-band-2", "bg-band-3", "bg-band-4", "bg-band-5"];
/** Three-step scales (Kinder) use the same colours as the ratings table. */
const shade = (index: number, count: number) => SHADES[count === 3 ? [0, 3, 4][index] : index];

/** How the class was rated in each learning area. Kinder and Grade 1 have no number grades. */
function RatingSummary({ data, metrics }: TabProps) {
  const { map, failed, retry } = useTemplateMap(metrics.plan.template);
  const [term, setTerm] = useState<Term>(1);
  if (!map) return <MapStatus failed={failed} retry={retry} />;
  const entries = new Map(data.entries.map((row) => [row.id, row.values]));
  const sections = ratingSections(map).filter((s) => s.term === term);
  const options = sections[0]?.options ?? [];
  return (
    <section>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <Heading title="Ratings by learning area" note="Share of all ratings given, from highest to lowest" flush />
        <Segmented label="Term" options={metrics.plan.terms.map((t) => ({ value: t, label: `Term ${t}` }))} value={term} onChange={setTerm} />
      </div>
      <ul className="space-y-4">
        {sections.map((s) => {
          const counts = s.options.map((o) =>
            data.students.reduce((sum, st) => sum + s.columns.filter((c) => entries.get(`${st.id}:${s.grid}`)?.[c.key] === o).length, 0),
          );
          const done = counts.reduce((a, b) => a + b, 0);
          const all = s.columns.length * data.students.length;
          return (
            <li key={s.area} className="grid gap-x-6 gap-y-1.5 md:grid-cols-[16rem_minmax(0,1fr)] md:items-center">
              <div>
                <h3 className="font-semibold">{s.area}</h3>
                <p className="text-sm tabular-nums text-muted">{Math.floor((done / all) * 100)}% rated</p>
              </div>
              {done === 0 ? (
                <p className="h-8 rounded border border-dashed border-line-strong px-3 text-sm leading-8 text-muted">No ratings yet</p>
              ) : (
                <div className="flex h-8 gap-px overflow-hidden rounded" role="img" aria-label={s.options.map((o, i) => `${o}: ${Math.round((counts[i] / done) * 100)}%`).join(", ")}>
                  {counts.map((n, i) => n > 0 && <span key={s.options[i]} title={`${s.options[i]}: ${n}`} className={shade(i, s.options.length)} style={{ flex: n }} />)}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {options.map((o, i) => (
          <span key={o} className="flex items-center gap-2"><span aria-hidden className={`size-3 rounded-full ${shade(i, options.length)}`} />{o}</span>
        ))}
      </p>
    </section>
  );
}

function Heading({ title, note, flush }: { title: string; note: string; flush?: boolean }) {
  return (
    <div className={flush ? "" : "mb-5"}>
      <h2 className="text-xl font-bold">{title}</h2>
      <p className="mt-0.5 text-muted">{note}</p>
    </div>
  );
}

const Empty = ({ children }: { children: ReactNode }) => (
  <p className="rounded-md border border-dashed border-line-strong px-5 py-8 text-muted">{children}</p>
);

/** The chart in words for screen readers, and the drawing for everyone else. */
function Chart({ summary, children }: { summary: string; children: ReactNode }) {
  return (
    <>
      <p className="sr-only">{summary}</p>
      <div aria-hidden="true">{children}</div>
    </>
  );
}
