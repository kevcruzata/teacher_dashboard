"use client";

import dynamic from "next/dynamic";
import { useState, type CSSProperties, type ReactNode } from "react";
import type { Term } from "@/src/lib/db";
import { monthLabel, plural } from "@/src/lib/format";
import { ABSENCE_LIMIT, priorityOf, type StudentSummary } from "@/src/lib/metrics";
import { describe } from "@/src/lib/grading";
import { describeCommon, gradeColor, mixColor, ratingColor, ratingName } from "@/src/lib/ratings";
import { ratingSections } from "@/src/lib/template-map";
import { useTemplateMap } from "@/src/lib/use-template-map";
import { GradeLine } from "../grade-line";
import { Badge, Button, Card, Count, Empty, type Fact, Facts, Heading, inputClass, Segmented } from "../ui";
import { Legend, ratingItems } from "./key";
import { LearnerLink } from "./learner-link";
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
  // Rounded as it is shown, so the color never contradicts the number.
  const average = metrics.classAverage === null ? null : Number(metrics.classAverage.toFixed(1));
  const facts: Fact[] = [
    ...(scored
      ? [
          { label: "Class average", value: average?.toFixed(1) ?? "–", tone: gradeColor(average), note: `${average === null ? "" : `${describe(average)}, `}${gradedCount} of ${students.length} graded` },
          { label: "Passing rate", value: percent(metrics.passingRate), note: "at 75 or higher" },
        ]
      : [{ label: "Most common rating", value: metrics.ratings?.common.join(", ") || "–", tone: metrics.ratings ? mixColor(metrics.ratings) : undefined, note: metrics.ratings ? describeCommon(metrics.ratings) : "" }, { label: "Learners", value: String(students.length), note: `${students.filter((s) => s.student.sex === "M").length} male, ${students.filter((s) => s.student.sex === "F").length} female` }]),
    { label: "Attendance", value: percent(metrics.attendanceRate), note: `${plural(trend.length, "day")} recorded` },
    { label: "Need attention", value: String(needsAttention.length), note: `${scored ? "below 75 or " : ""}${ABSENCE_LIMIT}+ absences` },
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-6 xl:grid-cols-[14rem_minmax(0,1fr)]">
        <Facts side facts={facts} />
        <Attention list={needsAttention} scored={scored} />
      </div>

      {scored ? (
        <Card>
          <Heading title="Where every learner stands" note="One dot per learner, by average grade so far. Choose a level to see names." />
          {gradedCount === 0 ? (
            <Empty>No grades yet. They appear once a learner has a score in {plan.components.map((c) => c.label.toLowerCase()).join(", ")}.</Empty>
          ) : (
            <GradeLine metrics={metrics} />
          )}
        </Card>
      ) : (
        <RatingSummary {...props} />
      )}

      <div className={`grid gap-6 ${scored ? "xl:grid-cols-2" : ""}`}>
        <AttendanceRecord trend={trend} />

        {scored && (
          <Card>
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
        )}
      </div>
    </div>
  );
}

/** The days of one month, or every month side by side. Starts at the latest month. */
function AttendanceRecord({ trend }: { trend: TabProps["metrics"]["trend"] }) {
  const months = [...new Set(trend.map((d) => d.date.slice(0, 7)))];
  const [chosen, setChosen] = useState("");
  const month = chosen === "all" || months.includes(chosen) ? chosen : months.at(-1) ?? "";
  const total = (days: typeof trend, key: "present" | "late" | "absent") => days.reduce((sum, d) => sum + d[key], 0);
  const sums = (days: typeof trend) => ({ present: total(days, "present"), late: total(days, "late"), absent: total(days, "absent") });

  const days = month === "all" ? trend : trend.filter((d) => d.date.startsWith(month));
  const bars = month === "all" ? months.map((m) => ({ date: m, ...sums(trend.filter((d) => d.date.startsWith(m))) })) : days;
  const { present, late, absent } = sums(days);
  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <Heading flush title="Attendance record" note="Learners present, late and absent on each recorded day of the month. All months adds up the days of each month." />
        {months.length > 0 && (
          <select aria-label="Month" className={`${inputClass} sm:w-48`} value={month} onChange={(e) => setChosen(e.target.value)}>
            {months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
            <option value="all">All months</option>
          </select>
        )}
      </div>
      {trend.length === 0 ? (
        <Empty>Mark attendance for a date to start this graph.</Empty>
      ) : (
        <>
          <p className="mb-4 tabular-nums">
            <strong>{percent(((present + late) / (present + late + absent)) * 100)} attendance</strong>{" "}
            <span className="text-muted">over {plural(days.length, "day")}: {present} present, {late} late, {absent} absent</span>
          </p>
          <Chart summary={bars.map((d) => `${month === "all" ? monthLabel(d.date) : d.date}: ${d.present} present, ${d.late} late, ${d.absent} absent`).join("; ")}>
            <TrendChart data={bars} />
          </Chart>
        </>
      )}
    </Card>
  );
}

const PRIORITIES = [
  { level: 1, name: "Urgent", why: `Below 75 and ${ABSENCE_LIMIT}+ absences`, tone: "bg-solid-coral text-on-coral" },
  { level: 2, name: "High priority", why: "Below 75", tone: "bg-solid-amber text-on-amber" },
  { level: 3, name: "Watch", why: `${ABSENCE_LIMIT}+ absences`, tone: "bg-shade text-ink" },
];
const FIRST = 5;

/** The learners to help first, most urgent on the left and at the top. */
function Attention({ list, scored }: { list: StudentSummary[]; scored: boolean }) {
  const [all, setAll] = useState(false);
  const groups = PRIORITIES.map((p) => ({ ...p, rows: list.filter((s) => priorityOf(s) === p.level) })).filter((g) => g.rows.length > 0);
  const longest = Math.max(0, ...groups.map((g) => g.rows.length));
  return (
    <Card>
      <div className="mb-4 flex min-h-11 flex-wrap items-center justify-between gap-3">
        <Heading
          flush title="Who needs attention first"
          note={scored
            ? `Learners below 75 who also have ${ABSENCE_LIMIT} or more absences come first, then the other grades below 75, then absences alone. The lowest grade is at the top.`
            : `Learners with ${ABSENCE_LIMIT} or more absences. The most absences are at the top.`}
        />
        {longest > FIRST && <Button aria-expanded={all} onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${list.length}`}</Button>}
      </div>
      {groups.length === 0 ? (
        <Empty>No learners are flagged right now.</Empty>
      ) : (
        <div className="@container">
          {/* Always room for three, so one or two tables keep the same size. */}
          <div className="grid items-start gap-4 @xl:grid-cols-2 @3xl:grid-cols-3">
            {groups.map((g) => (
              <section key={g.level} aria-label={g.name} className="min-w-0 overflow-hidden rounded-md border border-rule">
                <h3 className={`flex items-center gap-2 px-4 py-2.5 @3xl:min-h-15 @4xl:min-h-0 ${g.tone}`}>
                  <span className="font-bold">{g.name}</span>
                  <span className="min-w-0 flex-1 text-sm">{g.why}</span>
                  <Count n={g.rows.length} />
                </h3>
                <ol className="divide-y divide-line">
                  {(all ? g.rows : g.rows.slice(0, FIRST)).map((s) => (
                    <li key={s.student.id} className="trace-row relative flex px-4 py-3">
                      <LearnerLink student={s.student} className="font-semibold">
                        <span className="flex gap-1.5 overflow-hidden *:shrink-0">
                          {s.isFailing && <Badge tone="coral">Grade {s.grade}</Badge>}
                          {s.isOftenAbsent && <Badge tone="amber">{plural(s.absences, "absence")}</Badge>}
                        </span>
                      </LearnerLink>
                    </li>
                  ))}
                </ol>
                {!all && g.rows.length > FIRST && <p className="border-t border-line px-4 py-2 text-sm text-muted">{g.rows.length - FIRST} more</p>}
              </section>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}

/** How the class was rated in each learning area. Kinder and Grade 1 have no number grades. */
function RatingSummary({ data, metrics }: TabProps) {
  const { map, failed, retry } = useTemplateMap(metrics.plan.template);
  const [term, setTerm] = useState<Term>(1);
  if (!map) return <MapStatus failed={failed} retry={retry} />;
  const { terms } = metrics.plan;
  const entries = new Map(data.entries.map((row) => [row.id, row.values]));
  const sections = ratingSections(map);
  const options = sections[0]?.options ?? [];
  // Every term side by side where the card is wide enough. Otherwise only the chosen one shows.
  const side = terms.length > 1;
  const columns = side ? "@3xl:grid-cols-[13rem_repeat(var(--terms),minmax(0,1fr))]" : "@xl:grid-cols-[16rem_minmax(0,1fr)]";
  return (
    <Card>
      <div className="@container" style={{ "--terms": terms.length } as CSSProperties}>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
          <Heading title="Ratings by learning area" note="Share of all ratings given, from highest to lowest" flush />
          {side && (
            <div className="@3xl:hidden">
              <Segmented label="Term" options={terms.map((t) => ({ value: t, label: `Term ${t}` }))} value={term} onChange={setTerm} />
            </div>
          )}
        </div>
        {side && (
          <div aria-hidden className={`mb-3 hidden gap-x-6 font-semibold @3xl:grid ${columns}`}>
            <span />
            {terms.map((t) => <span key={t}>Term {t}</span>)}
          </div>
        )}
        <ul className="space-y-4">
          {[...new Set(sections.map((s) => s.area))].map((area) => (
            <li key={area} className={`grid gap-x-6 gap-y-1.5 ${columns}`}>
              <h3 className="font-semibold @xl:leading-8">{area}</h3>
              {terms.map((t) => {
                const s = sections.find((x) => x.area === area && x.term === t);
                const counts = (s?.options ?? []).map((o) =>
                  data.students.reduce((sum, st) => sum + s!.columns.filter((c) => entries.get(`${st.id}:${s!.grid}`)?.[c.key] === o).length, 0),
                );
                const done = counts.reduce((a, b) => a + b, 0);
                const all = (s?.columns.length ?? 0) * data.students.length;
                return (
                  <div key={t} className={side && t !== term ? "hidden @3xl:block" : ""}>
                    {!s || done === 0 ? (
                      <p className="h-8 rounded bg-sunken px-3 text-sm leading-8 text-muted">{s ? "No ratings yet" : "Not taught"}</p>
                    ) : (
                      <div
                        className="flex h-8 gap-px overflow-hidden rounded" role="img"
                        aria-label={`Term ${t}. ${s.options.map((o, i) => `${ratingName(o)}: ${Math.round((counts[i] / done) * 100)}%`).join(", ")}`}
                      >
                        {counts.map((n, i) => n > 0 && <span key={s.options[i]} title={`${ratingName(s.options[i])}: ${n}`} className={ratingColor(i, s.options.length)} style={{ flex: n }} />)}
                      </div>
                    )}
                    {s && <p className="mt-1 text-sm tabular-nums text-muted">{Math.floor((done / all) * 100)}% rated</p>}
                  </div>
                );
              })}
            </li>
          ))}
        </ul>
        <Legend items={ratingItems(options)} />
      </div>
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
