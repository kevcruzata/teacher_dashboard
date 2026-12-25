"use client";

import { Plus, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { addClass } from "@/src/lib/actions";
import type { ClassRecord } from "@/src/lib/db";
import { plural, schoolYearLabel } from "@/src/lib/format";
import type { ClassMetrics } from "@/src/lib/metrics";
import { loadSampleClass } from "@/src/lib/sample-data";
import { useAllClasses } from "@/src/lib/use-class-data";
import { ClassFormDialog } from "./class-form-dialog";
import { LogoMark } from "./logo";
import { Badge, Button, Loading } from "./ui";

export function Dashboard() {
  const classes = useAllClasses();
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);

  const addButton = (
    <Button variant="primary" onClick={() => setAdding(true)}>
      <Plus className="size-5" /> Add Subject / Class
    </Button>
  );

  return (
    <>
      {!classes ? (
        <Loading />
      ) : classes.length === 0 ? (
        <section className="mx-auto flex max-w-md flex-col items-center pt-[14vh] text-center">
          <LogoMark className="size-16" />
          <h1 className="mt-6 text-3xl font-bold">Start with your first class</h1>
          <p className="mb-8 mt-3 text-muted">
            Add a subject, then keep its scores and attendance here. Everything stays on this device.
          </p>
          {addButton}
          <button
            type="button"
            disabled={loadingSample}
            onClick={async () => {
              setLoadingSample(true);
              await loadSampleClass();
              setLoadingSample(false);
            }}
            className="mt-3 min-h-11 px-3 text-[15px] text-muted underline decoration-line-strong underline-offset-4 transition-colors hover:text-ink hover:decoration-ink"
          >
            Load Sample Class (Demo)
          </button>
        </section>
      ) : (
        <>
          <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
            <h1 className="text-3xl font-bold">Your classes</h1>
            {addButton}
          </div>
          <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {classes.map(({ cls, metrics }) => (
              <li key={cls.id}>
                <ClassCard cls={cls} metrics={metrics} />
              </li>
            ))}
          </ul>
        </>
      )}
      {adding && (
        <ClassFormDialog
          onClose={() => setAdding(false)}
          onSave={async (input) => {
            const id = await addClass(input);
            setAdding(false);
            router.push(`/class/${id}?tab=roster`);
          }}
        />
      )}
    </>
  );
}

function ClassCard({ cls, metrics }: { cls: ClassRecord; metrics: ClassMetrics }) {
  const flagged = metrics.needsAttention.length;
  const stats = [
    { label: "Learners", value: String(metrics.students.length) },
    { label: "Class average", value: metrics.classAverage?.toFixed(1) ?? "–" },
    { label: "Attendance", value: metrics.attendanceRate === null ? "–" : `${Math.round(metrics.attendanceRate)}%` },
  ];
  return (
    <Link
      href={`/class/${cls.id}`}
      className="flex h-full flex-col rounded-xl border border-line bg-surface p-6 transition-colors duration-150 hover:border-accent"
    >
      <div className="flex items-start justify-between gap-3">
        <h2 className="min-w-0 break-words text-xl font-bold">{cls.subject}</h2>
        {cls.isDemo && <Badge tone="neutral">Demo</Badge>}
      </div>
      <p className="mt-1 text-muted">
        Grade {cls.gradeLevel} – {cls.section}
      </p>
      <p className="text-sm text-muted">SY {schoolYearLabel(cls.schoolYear)}</p>
      <dl className="mb-5 mt-6 grid grid-cols-3 gap-3">
        {stats.map((s) => (
          <div key={s.label} className="flex flex-col-reverse justify-end">
            <dt className="text-sm text-muted">{s.label}</dt>
            <dd className="text-2xl font-bold tabular-nums">{s.value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-auto border-t border-line pt-4 text-sm">
        {flagged > 0 ? (
          <Badge tone="amber">
            <TriangleAlert className="size-4" /> {plural(flagged, "learner needs", "learners need")} attention
          </Badge>
        ) : (
          <span className="inline-block py-1 text-muted">
            {metrics.students.length === 0 ? "Add learners to begin" : "No learners flagged"}
          </span>
        )}
      </div>
    </Link>
  );
}
