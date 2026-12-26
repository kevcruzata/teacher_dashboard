"use client";

import { useState, type CSSProperties } from "react";
import type { Term } from "@/src/lib/db";
import { plural } from "@/src/lib/format";
import { ABSENCE_LIMIT, priorityOf, type StudentSummary } from "@/src/lib/metrics";
import { describe } from "@/src/lib/grading";
import { describeCommon, gradeColor, mixColor, ratingColor, ratingName } from "@/src/lib/ratings";
import { ratingSections } from "@/src/lib/template-map";
import { useTemplateMap } from "@/src/lib/use-template-map";
import { GradeLine } from "../grade-line";
import { Badge, Card, Count, Empty, type Fact, Facts, Heading, Segmented } from "../ui";
import { Legend, ratingItems } from "./key";
import { AttendanceRecord } from "./class-charts";
import { LearnerLink } from "./learner-link";
import { MapStatus } from "./map-status";
import { NoLearners, type TabProps } from "./workspace";

const percent = (value: number | null) => (value === null ? "–" : `${Math.round(value)}%`);

export function Overview(props: TabProps) {
  const { data, metrics, openTab } = props;
  if (data.students.length === 0) return <NoLearners openTab={openTab} purpose="your graphs will appear here" />;

  const { gradedCount, needsAttention, trend, students, plan } = metrics;
  const scored = plan.kind === "scores";
  // Rounded as it is shown, so the color never contradicts the number.
  const average = metrics.classAverage === null ? null : Number(metrics.classAverage.toFixed(1));
  const facts: Fact[] = [
    ...(scored
      ? [
          { label: "Class average", value: average?.toFixed(1) ?? "–", tone: gradeColor(average), note: `${average === null ? "" : `${describe(average)}\n`}${gradedCount} of ${students.length} graded` },
          { label: "Passing rate", value: percent(metrics.passingRate) },
        ]
      : [{ label: "Most common rating", value: metrics.ratings?.common.join(", ") || "–", tone: metrics.ratings ? mixColor(metrics.ratings) : undefined, note: metrics.ratings ? describeCommon(metrics.ratings).replace(", ", "\n") : "" }, { label: "Learners", value: String(students.length) }]),
    { label: "Attendance", value: percent(metrics.attendanceRate) },
    { label: "Need attention", value: String(needsAttention.length) },
  ];

  return (
    <div className="space-y-4">
      <div className={`grid gap-4 ${scored ? "xl:grid-cols-[12rem_minmax(0,1fr)]" : "xl:grid-cols-[12rem_20rem_minmax(0,1fr)]"}`}>
        <Facts side facts={facts} />
        <Attention list={needsAttention} scored={scored} started={gradedCount > 0 || trend.length > 0} />
        {!scored && <RatingSummary {...props} />}
      </div>

      {scored ? (
        <Card className="flex flex-col">
          <Heading title="Where every learner stands" note="One dot per learner, by average grade so far. Choose a level to see names." />
          {gradedCount === 0 ? (
            <Empty>No grades yet. They appear once a learner has a score in {plan.components.map((c) => c.label.toLowerCase()).join(", ")}.</Empty>
          ) : (
            <div className="flex flex-1 flex-col justify-center"><GradeLine metrics={metrics} /></div>
          )}
        </Card>
      ) : (
        <AttendanceRecord trend={trend} />
      )}
    </div>
  );
}

const PRIORITIES = [
  { level: 1, name: "Urgent", tone: "bg-solid-coral text-on-coral" },
  { level: 2, name: "High priority", tone: "bg-solid-amber text-on-amber" },
  { level: 3, name: "Watch", tone: "bg-shade text-ink" },
];

/** The learners to help first, most urgent at the top. A long list scrolls, so it never makes its row taller. */
function Attention({ list, scored, started }: { list: StudentSummary[]; scored: boolean; started: boolean }) {
  const groups = PRIORITIES.map((p) => ({ ...p, rows: list.filter((s) => priorityOf(s) === p.level) })).filter((g) => g.rows.length > 0);
  return (
    <Card className="flex flex-col xl:px-4 xl:pb-4">
      <div className="mb-3">
        <Heading
          flush title="Who needs attention first"
          note={scored
            ? `Urgent: below 75 with ${ABSENCE_LIMIT} or more absences. High priority: below 75. Watch: ${ABSENCE_LIMIT} or more absences. The lowest grade is at the top.`
            : `Learners with ${ABSENCE_LIMIT} or more absences. The most absences are at the top.`}
        />
      </div>
      {groups.length === 0 ? (
        <div className="flex flex-1 flex-col justify-center rounded-md bg-sunken px-6 py-8">
          <p className="text-lg font-bold">{started ? "Everyone is on track" : "Nothing recorded yet"}</p>
          <p className="mt-1 text-muted">
            {started
              ? `No learner ${scored ? "is below 75 or " : ""}has ${ABSENCE_LIMIT} or more absences.`
              : `Learners ${scored ? "below 75 or " : ""}with ${ABSENCE_LIMIT} or more absences will be listed here.`}
          </p>
        </div>
      ) : (
        <div className="relative @container xl:min-h-80 xl:flex-1">
          {/* Across the page there is always room for three, so one or two tables keep the same size. */}
          <div className="cut-y grid max-h-112 items-start gap-3 overflow-y-auto @md:grid-cols-2 @2xl:grid-cols-3 xl:absolute xl:inset-y-0 xl:left-0 xl:right-0 xl:max-h-none xl:content-start">
            {groups.map((g) => (
              <section key={g.level} aria-label={g.name} className="min-w-0 overflow-clip rounded-md border border-rule">
                <h3 className={`flex items-center gap-2 px-4 py-2.5 ${g.tone}`}>
                  <span className="min-w-0 flex-1 font-bold">{g.name}</span>
                  <Count n={g.rows.length} />
                </h3>
                <ol className="divide-y divide-line">
                  {g.rows.map((s) => (
                    <li key={s.student.id} className="trace-row relative flex px-4 py-2">
                      <LearnerLink student={s.student} className="font-semibold">
                        <span className="fade-end flex gap-1.5 overflow-hidden *:shrink-0">
                          {s.isFailing && <Badge tone="coral">Grade {s.grade}</Badge>}
                          {s.isOftenAbsent && <Badge tone="amber">{plural(s.absences, "absence")}</Badge>}
                        </span>
                      </LearnerLink>
                    </li>
                  ))}
                </ol>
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
  const columns = side ? "@[22rem]:grid-cols-[repeat(var(--terms),minmax(0,1fr))] @lg:grid-cols-[8.5rem_repeat(var(--terms),minmax(0,1fr))]" : "@xl:grid-cols-[16rem_minmax(0,1fr)]";
  return (
    <Card className="flex flex-col">
      <div className="@container flex flex-1 flex-col" style={{ "--terms": terms.length } as CSSProperties}>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <Heading title="Ratings by learning area" note="Share of all ratings given, from highest to lowest. While a learning area is unfinished, the share rated so far is under its bar." flush />
          {side && (
            <div className="@[22rem]:hidden">
              <Segmented label="Term" options={terms.map((t) => ({ value: t, label: `Term ${t}` }))} value={term} onChange={setTerm} />
            </div>
          )}
        </div>
        {side && (
          <div aria-hidden className={`mb-2 hidden gap-x-3 font-semibold @[22rem]:grid ${columns}`}>
            <span className="hidden @lg:block" />
            {terms.map((t) => <span key={t}>Term {t}</span>)}
          </div>
        )}
        <ul className="flex flex-1 flex-col justify-between gap-3">
          {[...new Set(sections.map((s) => s.area))].map((area) => (
            <li key={area} className={`grid items-center gap-x-3 gap-y-1 ${columns}`}>
              <h3 className={`text-sm font-semibold ${side ? "col-span-full @lg:col-span-1" : ""}`}>{area}</h3>
              {terms.map((t) => {
                const s = sections.find((x) => x.area === area && x.term === t);
                const counts = (s?.options ?? []).map((o) =>
                  data.students.reduce((sum, st) => sum + s!.columns.filter((c) => entries.get(`${st.id}:${s!.grid}`)?.[c.key] === o).length, 0),
                );
                const done = counts.reduce((a, b) => a + b, 0);
                const all = (s?.columns.length ?? 0) * data.students.length;
                return (
                  <div key={t} className={side && t !== term ? "hidden @[22rem]:block" : ""}>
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
                    {s && done > 0 && done < all && <p className="mt-1 text-sm tabular-nums text-muted">{Math.floor((done / all) * 100)}% rated</p>}
                  </div>
                );
              })}
            </li>
          ))}
        </ul>
        <Legend items={ratingItems(options)} className="mt-4" />
      </div>
    </Card>
  );
}

