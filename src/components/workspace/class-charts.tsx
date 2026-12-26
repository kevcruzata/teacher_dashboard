"use client";

import dynamic from "next/dynamic";
import { useState, type ReactNode } from "react";
import { monthLabel, plural } from "@/src/lib/format";
import { Card, Empty, Heading, inputClass } from "../ui";
import type { TabProps } from "./workspace";

const chartLoading = () => <div className="min-h-44 flex-1" />;
const TrendChart = dynamic(() => import("./charts").then((m) => m.TrendChart), { ssr: false, loading: chartLoading });
const ComponentChart = dynamic(() => import("./charts").then((m) => m.ComponentChart), { ssr: false, loading: chartLoading });

const percent = (value: number) => `${Math.round(value)}%`;

/** The days of one month, or every month side by side. Starts at the latest month. */
export function AttendanceRecord({ trend }: { trend: TabProps["metrics"]["trend"] }) {
  const months = [...new Set(trend.map((d) => d.date.slice(0, 7)))];
  const [chosen, setChosen] = useState("");
  const month = chosen === "all" || months.includes(chosen) ? chosen : months.at(-1) ?? "";
  const total = (days: typeof trend, key: "present" | "late" | "absent") => days.reduce((sum, d) => sum + d[key], 0);
  const sums = (days: typeof trend) => ({ present: total(days, "present"), late: total(days, "late"), absent: total(days, "absent") });

  const days = month === "all" ? trend : trend.filter((d) => d.date.startsWith(month));
  const bars = month === "all" ? months.map((m) => ({ date: m, ...sums(trend.filter((d) => d.date.startsWith(m))) })) : days;
  const { present, late, absent } = sums(days);
  return (
    <Card className="flex flex-col">
      <div className="@container mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <Heading flush title="Attendance record" note="Learners present, late and absent on each recorded day of the month. All months adds up the days of each month." />
        {months.length > 0 && (
          <select aria-label="Month" className={`${inputClass} sm:w-44`} value={month} onChange={(e) => setChosen(e.target.value)}>
            {months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
            <option value="all">All months</option>
          </select>
        )}
        {trend.length > 0 && (
          <p className="basis-full tabular-nums @3xl:order-1 @3xl:flex-1 @3xl:basis-0">
            <strong>{percent(((present + late) / (present + late + absent)) * 100)} attendance</strong>{" "}
            <span className="text-muted">over {plural(days.length, "day")}: {present} present, {late} late, {absent} absent</span>
          </p>
        )}
      </div>
      {trend.length === 0 ? (
        <Empty>Mark attendance for a date to start this graph.</Empty>
      ) : (
          <Chart summary={bars.map((d) => `${month === "all" ? monthLabel(d.date) : d.date}: ${d.present} present, ${d.late} late, ${d.absent} absent`).join("; ")}>
            <TrendChart data={bars} />
          </Chart>
      )}
    </Card>
  );
}

/** Written works, performance tasks and exams beside each other, in every term. */
export function PartsCompared({ componentAverages }: { componentAverages: TabProps["metrics"]["componentAverages"] }) {
  return (
    <Card className="flex flex-col">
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
    </Card>
  );
}

/** The chart in words for screen readers. The drawing hides itself from them. */
function Chart({ summary, children }: { summary: string; children: ReactNode }) {
  return (
    <>
      <p className="sr-only">{summary}</p>
      {children}
    </>
  );
}
