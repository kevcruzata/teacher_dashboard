"use client";

import { useState } from "react";
import { plural } from "@/src/lib/format";
import { DESCRIPTORS, PASSING_GRADE } from "@/src/lib/grading";
import type { ClassMetrics, StudentSummary } from "@/src/lib/metrics";

/** Grades run from 60 to 100, so the line has 41 places. */
const PLACES = 41;
const left = (grade: number) => `${((grade - 60) / PLACES) * 100}%`;
const BANDS = [...DESCRIPTORS].reverse(); // lowest first, left to right
const FILL: Record<string, string> = {
  Advancing: "bg-band-1", Benchmarking: "bg-band-2", Connecting: "bg-band-3", Developing: "bg-band-4", Emerging: "bg-band-5",
};
const bandOf = (grade: number) => DESCRIPTORS.find((d) => grade >= d.min)?.name ?? "Emerging";

/** With 'falling' the dots drop into place one by one, lowest grade first. However many there are, the last one starts within a second. */
function Dots({ students, size, gap, dim, falling }: { students: StudentSummary[]; size: string; gap: number; dim?: string | null; falling?: boolean }) {
  const stack: Record<number, number> = {};
  const shown = falling ? [...students].sort((a, b) => (a.grade ?? 0) - (b.grade ?? 0)) : students;
  const step = Math.min(50, 1000 / Math.max(1, students.length));
  return shown.flatMap((s, i) => {
    if (s.grade === null) return [];
    const level = (stack[s.grade] = (stack[s.grade] ?? -1) + 1);
    const band = bandOf(s.grade);
    return [
      <span
        key={s.student.id}
        title={`${s.student.name}: ${s.grade}`}
        className={`absolute rounded-full ${falling ? "dot-fall" : ""} transition-colors duration-150 ${dim && dim !== band ? "bg-shade" : FILL[band]}`}
        style={{
          width: size, height: size, left: `calc(${left(s.grade + 0.5)} - ${size} / 2)`, animationDelay: falling ? `${Math.round(i * step)}ms` : undefined,
          bottom: `calc(${level} * (${size} + ${gap}px))`,
        }}
      />,
    ];
  });
}

const tallest = (students: StudentSummary[]) => {
  const counts: Record<number, number> = {};
  for (const { grade } of students) if (grade !== null) counts[grade] = (counts[grade] ?? 0) + 1;
  return Math.max(1, ...Object.values(counts));
};

/** One dot per learner on the 60 to 100 scale, with the passing mark. */
export function GradeLineMini({ metrics }: { metrics: ClassMetrics }) {
  const passing = metrics.students.filter((s) => (s.grade ?? 0) >= PASSING_GRADE).length;
  return (
    <div className="w-full" role="img" aria-label={`${passing} of ${metrics.gradedCount} graded learners are at 75 or higher`}>
      <div className="relative" style={{ height: Math.max(20, tallest(metrics.students) * 7) }}>
        <Dots students={metrics.students} size="6px" gap={1} />
        <span className="absolute -bottom-1 top-0 w-px bg-ink" style={{ left: left(PASSING_GRADE) }} />
      </div>
      <div className="mt-1 h-px bg-line-strong" />
      <div aria-hidden className="relative mt-1 h-4 text-xs tabular-nums text-muted">
        <span className="absolute left-0">60</span>
        <span className="absolute -translate-x-1/2 text-ink" style={{ left: left(PASSING_GRADE) }}>75</span>
        <span className="absolute right-0">100</span>
      </div>
    </div>
  );
}

export function GradeLine({ metrics }: { metrics: ClassMetrics }) {
  const [open, setOpen] = useState<string | null>(null);
  const size = "min(18px, calc(100cqw / 41 - 1px))";
  const chosen = metrics.distribution.find((d) => d.name === open);
  return (
    <div>
      <div className="@container" aria-hidden="true">
        <div className="relative pt-7" style={{ height: `calc(${tallest(metrics.students)} * (${size} + 2px) + 44px)` }}>
          <div className="absolute inset-x-0 bottom-0 top-7">
            <Dots students={metrics.students} size={size} gap={2} dim={open} falling />
          </div>
          <span className="absolute bottom-0 top-0 w-0.5 bg-ink" style={{ left: left(PASSING_GRADE) }} />
          <span className="absolute top-0 whitespace-nowrap pl-2 text-sm font-semibold leading-none" style={{ left: left(PASSING_GRADE) }}>
            75 to pass
          </span>
        </div>
        <div className="mt-1 flex h-1.5 gap-px">
          {BANDS.map((b) => (
            <span key={b.name} className={FILL[b.name]} style={{ flex: b.max - b.min + 1 }} />
          ))}
        </div>
        <div className="relative mt-1.5 h-5 text-sm tabular-nums text-muted">
          {[60, 65, 75, 80, 90].map((g) => <span key={g} className="absolute" style={{ left: left(g) }}>{g}</span>)}
          <span className="absolute right-0">100</span>
        </div>
      </div>

      <div className="@container mt-6">
        <div className="grid gap-2 @xs:grid-cols-2 @md:grid-cols-3 @3xl:grid-cols-5">
          {BANDS.map((b) => {
            const count = metrics.distribution.find((d) => d.name === b.name)!.learners.length;
            return (
              <button
                key={b.name}
                type="button"
                aria-pressed={open === b.name}
                disabled={count === 0}
                onClick={() => setOpen(open === b.name ? null : b.name)}
                className="flex min-h-11 items-center gap-3 rounded-md px-3 py-2 text-left transition-colors duration-150 enabled:not-aria-pressed:hover:bg-shade aria-pressed:bg-accent aria-pressed:text-on-accent @xs:items-start"
              >
                <span aria-hidden className={`size-3 shrink-0 rounded-full @xs:mt-1.5 ${count ? FILL[b.name] : "bg-shade"}`} />
                <span className="flex flex-1 items-baseline justify-between gap-2 @xs:block">
                  <span className="block font-semibold">{b.name}</span>
                  <span className="block text-sm tabular-nums">
                    {plural(count, "learner")}<span className="@md:hidden">, </span>
                    <span className="whitespace-nowrap @md:block">{b.range.toLowerCase()}</span>
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <div role="status">
        {chosen && (
          <p className="mt-3 rounded-md bg-sunken px-4 py-3">
            {[...chosen.learners].sort((a, b) => a.grade! - b.grade!).map((s) => `${s.student.name} (${s.grade})`).join("; ")}
          </p>
        )}
      </div>
    </div>
  );
}
