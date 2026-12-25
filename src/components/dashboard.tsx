"use client";

import { Plus, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { addClass, deleteDemoClasses } from "@/src/lib/actions";
import type { ClassRecord } from "@/src/lib/db";
import { plural, schoolYearLabel } from "@/src/lib/format";
import type { ClassMetrics } from "@/src/lib/metrics";
import { gradeName, levelOf, SCHOOL_LEVELS } from "@/src/lib/plan";
import { loadSampleClasses, SAMPLE_COUNT } from "@/src/lib/sample-data";
import { useAllClasses } from "@/src/lib/use-class-data";
import { useSchoolLevel } from "@/src/lib/use-school-level";
import { ClassFormDialog } from "./class-form-dialog";
import { GradeLineMini } from "./grade-line";
import { LevelSelect } from "./level-select";
import { Badge, Button, ConfirmDialog, Loading } from "./ui";

const textButton =
  "min-h-11 text-muted underline decoration-line-strong underline-offset-4 transition-colors duration-150 hover:text-ink hover:decoration-ink";

export function Dashboard() {
  const classes = useAllClasses();
  const [level] = useSchoolLevel();
  const levelName = SCHOOL_LEVELS.find((l) => l.id === level)?.label;
  const shown = classes?.filter((c) => !level || levelOf(c.cls.gradeLevel).id === level) ?? [];
  const router = useRouter();
  const [dialog, setDialog] = useState<"add" | "removeDemo" | null>(null);
  const [sample, setSample] = useState<"idle" | "loading" | "failed">("idle");

  async function loadSamples() {
    setSample("loading");
    try {
      await loadSampleClasses();
      setSample("idle");
    } catch {
      setSample("failed");
    }
  }

  const addButton = (
    <Button variant="primary" onClick={() => setDialog("add")}>
      <Plus aria-hidden className="size-5" /> Add Subject / Class
    </Button>
  );
  const demos = classes?.filter((c) => c.cls.isDemo).length ?? 0;

  return (
    <>
      <div className="mb-6 board:hidden">
        <LevelSelect id="level-page" labelClass="text-muted" className="bg-shade! text-ink" />
      </div>
      {!classes ? (
        <Loading />
      ) : classes.length === 0 ? (
        <section className="max-w-xl pt-[12vh]">
          <h1 className="text-4xl font-extrabold sm:text-5xl">Start with your first class</h1>
          <p className="mb-8 mt-4 text-lg text-muted">
            Pick a grade level and an official DepEd subject. Teach sets up the right class record, and everything you
            enter stays on this device.
          </p>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            {addButton}
            <button type="button" disabled={sample === "loading"} onClick={loadSamples} className={textButton}>
              {sample === "loading" ? "Loading sample classes…" : "Load Sample Class (Demo)"}
            </button>
          </div>
          <p className="mt-3 text-muted">The demo has one made-up class for every grade, from Kinder to Grade 12.</p>
          <p role="status" className="mt-3 text-coral">
            {sample === "failed" && "The sample classes did not load. Check your connection and try again."}
          </p>
        </section>
      ) : (
        <>
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <h1 className="text-3xl font-extrabold">{levelName ? `${levelName} classes` : "Your classes"}</h1>
            {addButton}
          </div>
          {shown.length === 0 && (
            <p className="py-6 text-lg text-muted">
              No {levelName?.toLowerCase()} classes yet. Add one, or choose another school level to see the rest.
            </p>
          )}
          <div className={shown.length ? "overflow-hidden rounded-lg border border-line bg-surface shadow-card" : "hidden"}>
          <div
            aria-hidden
            className="hidden grid-cols-[minmax(0,5fr)_minmax(0,6fr)_5.5rem_6.5rem_11rem] gap-6 bg-shade px-4 py-2.5 font-semibold xl:grid"
          >
            <span>Class</span><span>Grades so far</span><span>Average</span><span>Attendance</span><span>Needs attention</span>
          </div>
          <ul className="divide-y divide-line">
            {shown.map(({ cls, metrics }) => (
              <li key={cls.id}><ClassRow cls={cls} metrics={metrics} /></li>
            ))}
          </ul>
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-x-5 text-muted">
            {demos > 0 && <span>Classes marked Demo use made-up learners.</span>}
            {demos < SAMPLE_COUNT && (
              <button type="button" disabled={sample === "loading"} onClick={loadSamples} className={textButton}>
                {sample === "loading" ? "Loading demo classes…" : demos ? "Add demo classes for the other grades" : "Load demo classes for every grade"}
              </button>
            )}
            {demos > 0 && (
              <button type="button" onClick={() => setDialog("removeDemo")} className={textButton}>
                Remove demo classes
              </button>
            )}
            <span role="status" className="text-coral">
              {sample === "failed" && "The demo classes did not load. Check your connection and try again."}
            </span>
          </div>
        </>
      )}
      {dialog === "add" && (
        <ClassFormDialog
          onClose={() => setDialog(null)}
          onSave={async (input) => {
            const id = await addClass(input);
            setDialog(null);
            router.push(`/class/${id}?tab=learners`);
          }}
        />
      )}
      {dialog === "removeDemo" && (
        <ConfirmDialog
          title={`Remove ${plural(demos, "demo class", "demo classes")}?`}
          confirmLabel="Remove demo classes"
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            await deleteDemoClasses();
            setDialog(null);
          }}
        >
          Anything you changed in them is deleted too. Your own classes stay.
        </ConfirmDialog>
      )}
    </>
  );
}

function ClassRow({ cls, metrics }: { cls: ClassRecord; metrics: ClassMetrics }) {
  const flagged = metrics.needsAttention.length;
  const rated = metrics.plan.kind === "ratings";
  return (
    <Link
      href={`/class/${cls.id}`}
      className="grid grid-cols-2 items-center gap-x-6 gap-y-4 px-4 py-5 transition-colors duration-150 hover:bg-sunken sm:px-4 xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)_5.5rem_6.5rem_11rem]"
    >
      <div className="col-span-2 min-w-0 xl:col-span-1">
        <h2 className="flex flex-wrap items-center gap-x-2 text-xl font-bold">
          <span className="min-w-0 break-words">{cls.subject}</span>
          {cls.isDemo && <Badge tone="neutral">Demo</Badge>}
        </h2>
        <p className="mt-0.5 text-muted">
          {gradeName(cls.gradeLevel)}, {cls.section}
          <span className="block text-sm">
            {plural(metrics.students.length, "learner")}, SY&nbsp;{schoolYearLabel(cls.schoolYear)}
          </span>
        </p>
      </div>
      <div className="col-span-2 min-w-0 xl:col-span-1">
        {metrics.gradedCount > 0 ? (
          <GradeLineMini metrics={metrics} />
        ) : (
          <p className="text-sm text-muted">
            {metrics.students.length === 0
              ? "Add learners to begin."
              : rated
                ? "Rated item by item, so there are no number grades."
                : "Grades appear once every component has a score."}
          </p>
        )}
      </div>
      <Figure label="Average" value={metrics.classAverage?.toFixed(1) ?? "–"} />
      <Figure label="Attendance" value={metrics.attendanceRate === null ? "–" : `${Math.round(metrics.attendanceRate)}%`} />
      <div className="col-span-2 xl:col-span-1">
        {flagged > 0 ? (
          <Badge tone="amber">
            <TriangleAlert aria-hidden className="size-4" /> {plural(flagged, "learner")}
            <span className="sr-only"> needing attention</span>
          </Badge>
        ) : (
          <span className="text-muted">None</span>
        )}
      </div>
    </Link>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <p className="text-2xl font-bold tabular-nums">
      <span className="block text-sm font-normal text-muted xl:sr-only">{label} </span>
      {value}
    </p>
  );
}
