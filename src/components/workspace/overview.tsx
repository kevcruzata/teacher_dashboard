"use client";

import dynamic from "next/dynamic";
import type { ReactNode } from "react";
import { plural } from "@/src/lib/format";
import { ABSENCE_LIMIT, type ClassData, type ClassMetrics } from "@/src/lib/metrics";
import { Badge } from "../ui";
import { NoLearners, type TabId } from "./workspace";

const chartLoading = () => <div className="h-64" />;
const DistributionChart = dynamic(() => import("./charts").then((m) => m.DistributionChart), { ssr: false, loading: chartLoading });
const TrendChart = dynamic(() => import("./charts").then((m) => m.TrendChart), { ssr: false, loading: chartLoading });
const ComponentChart = dynamic(() => import("./charts").then((m) => m.ComponentChart), { ssr: false, loading: chartLoading });

const percent = (value: number | null) => (value === null ? "–" : `${Math.round(value)}%`);

export function Overview({
  data,
  metrics,
  openTab,
}: {
  data: ClassData;
  metrics: ClassMetrics;
  openTab: (tab: TabId) => void;
}) {
  if (data.students.length === 0) return <NoLearners openTab={openTab} purpose="your graphs will appear here" />;

  const { gradedCount, needsAttention, distribution, trend, componentAverages, students } = metrics;
  const kpis = [
    { label: "Class average", value: metrics.classAverage?.toFixed(1) ?? "–", note: `${gradedCount} of ${plural(students.length, "learner")} graded` },
    { label: "Passing rate", value: percent(metrics.passingRate), note: "Grade of 75 or higher" },
    { label: "Overall attendance", value: percent(metrics.attendanceRate), note: `${plural(trend.length, "day")} recorded` },
    { label: "Students needing attention", value: String(needsAttention.length), note: `Below 75, or ${ABSENCE_LIMIT}+ absences`, alert: needsAttention.length > 0 },
  ];

  return (
    <div className="space-y-6">
      <dl className="grid grid-cols-2 divide-line overflow-hidden rounded-xl border border-line bg-surface max-lg:[&>*:nth-child(-n+2)]:border-b max-lg:[&>*:nth-child(odd)]:border-r lg:grid-cols-4 lg:divide-x">
        {kpis.map((k) => (
          <div key={k.label} className="border-line p-4 sm:p-6">
            <dt className="text-[15px] font-semibold text-muted">{k.label}</dt>
            <dd className={`mt-2 text-4xl font-bold tracking-tight tabular-nums ${k.alert ? "text-amber" : ""}`}>{k.value}</dd>
            <dd className="mt-1 text-sm text-muted">{k.note}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-6 lg:grid-cols-5">
        <Panel
          title="Grade distribution"
          note="Learners per DepEd descriptor"
          className="lg:col-span-3"
          empty={gradedCount === 0 && "Enter scores in the gradebook to see how grades are spread."}
          summary={distribution.map((d) => `${d.name}: ${d.count}`).join(", ")}
        >
          <DistributionChart data={distribution} />
        </Panel>

        <Panel title="Needs attention" note={`Grade below 75, or ${ABSENCE_LIMIT} or more absences`} className="lg:col-span-2">
          {needsAttention.length === 0 ? (
            <p className="py-6 text-muted">No learners are flagged right now.</p>
          ) : (
            <ul tabIndex={0} aria-label="Learners needing attention" className="max-h-64 divide-y divide-line overflow-y-auto">
              {needsAttention.map((s) => (
                <li key={s.student.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 pr-2">
                  <span className="font-semibold">{s.student.name}</span>
                  <span className="flex flex-wrap gap-1.5">
                    {s.isFailing && <Badge tone="coral">Grade {s.grade}</Badge>}
                    {s.isOftenAbsent && <Badge tone="amber">{plural(s.absences, "absence")}</Badge>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          title="Attendance trend"
          note={trend.length > 20 ? "Last 20 recorded days" : "Learners per recorded day"}
          className="lg:col-span-3"
          empty={trend.length === 0 && "Mark attendance for a date to start this graph."}
          summary={trend.slice(-20).map((d) => `${d.date}: ${d.present} present, ${d.absentOrLate} absent or late`).join("; ")}
        >
          <TrendChart data={trend.slice(-20)} />
        </Panel>

        <Panel
          title="Performance by component"
          note="Average percentage score, by term"
          className="lg:col-span-2"
          empty={componentAverages.every((c) => c.terms.every((t) => t === null)) && "Enter scores to compare written works, performance tasks and exams."}
          summary={componentAverages
            .map((c) => `${c.component}: ${c.terms.map((t, i) => (t === null ? "" : `term ${i + 1} ${t.toFixed(0)}%`)).filter(Boolean).join(", ")}`)
            .join("; ")}
        >
          <ComponentChart data={componentAverages} />
        </Panel>
      </div>
    </div>
  );
}

function Panel({
  title,
  note,
  empty,
  summary,
  className = "",
  children,
}: {
  title: string;
  note: string;
  empty?: string | false;
  /** The chart in words, for screen readers. */
  summary?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`min-w-0 rounded-xl border border-line bg-surface p-4 sm:p-6 ${className}`}>
      <h2 className="text-lg font-bold">{title}</h2>
      <p className="mb-5 text-sm text-muted">{note}</p>
      {empty ? (
        <p className="flex h-64 items-center justify-center px-6 text-center text-muted">{empty}</p>
      ) : summary ? (
        <>
          <p className="sr-only">{summary}</p>
          <div aria-hidden="true">{children}</div>
        </>
      ) : (
        children
      )}
    </section>
  );
}
