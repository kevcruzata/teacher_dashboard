"use client";

import { GripVertical, Pencil, Plus, Trash2, TriangleAlert, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { addClass, editClass, moveClass, restoreClasses, trashClasses } from "@/src/lib/actions";
import type { ClassRecord } from "@/src/lib/db";
import { plural, schoolYearLabel } from "@/src/lib/format";
import { DESCRIPTORS } from "@/src/lib/grading";
import type { ClassMetrics } from "@/src/lib/metrics";
import { gradeName, levelOf, SCHOOL_LEVELS } from "@/src/lib/plan";
import { describeCommon, ratingColor, ratingName, type RatingMix } from "@/src/lib/ratings";
import { loadSampleClasses, SAMPLE_COUNT } from "@/src/lib/sample-data";
import { useAllClasses } from "@/src/lib/use-class-data";
import { useDragOrder } from "@/src/lib/use-drag-order";
import { useSchoolLevel } from "@/src/lib/use-school-level";
import { ClassFormDialog } from "./class-form-dialog";
import { GradeLineMini } from "./grade-line";
import { LevelSelect } from "./level-select";
import { InfoTip } from "./info-tip";
import { Badge, Button, IconButton, Loading, trashTone } from "./ui";
import { Legend, ratingItems, swatch } from "./workspace/key";

/** One grid for the header and every row. The last column holds the row's buttons. */
const COLUMNS = "xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1.5fr)_minmax(6rem,0.75fr)_minmax(6rem,0.75fr)_minmax(8rem,1fr)] xl:gap-x-8";

const textButton =
  "min-h-11 text-muted underline decoration-line-strong underline-offset-4 transition-colors duration-150 hover:text-ink hover:decoration-ink";

export function Dashboard() {
  const classes = useAllClasses();
  const [level] = useSchoolLevel();
  const levelName = SCHOOL_LEVELS.find((l) => l.id === level)?.label;
  const shown = classes?.filter((c) => !level || levelOf(c.cls.gradeLevel).id === level) ?? [];
  const router = useRouter();
  const [dialog, setDialog] = useState<"add" | ClassRecord | null>(null);
  const [trashed, setTrashed] = useState<{ ids: string[]; text: string } | null>(null);
  const [moved, setMoved] = useState("");
  const [sample, setSample] = useState<"idle" | "loading" | "failed">("idle");

  const handleProps = useDragOrder(shown.map((c) => c.cls.id), async (from, to) => {
    const { cls } = shown[from];
    await moveClass(cls.id, to < from ? "before" : "after", shown[to].cls.id);
    setMoved(`${cls.subject}, ${cls.section} is now number ${to + 1} of ${shown.length}.`);
  });

  async function toTrash(list: ClassRecord[]) {
    const ids = list.map((c) => c.id);
    await trashClasses(ids);
    setTrashed({ ids, text: list.length === 1 ? `${list[0].subject}, ${list[0].section} moved to trash.` : `${plural(list.length, "class", "classes")} moved to trash.` });
  }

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
  const demoClasses = (classes ?? []).flatMap((c) => (c.cls.isDemo ? [c.cls] : []));
  const demos = demoClasses.length;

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
            Pick a grade level and an official DepEd subject. Track N Teach sets up the right class record, and everything you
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
            <div className="flex items-center gap-1">
              <h1 className="text-3xl font-extrabold">{levelName ? `${levelName} classes` : "Your classes"}</h1>
              <InfoTip about="Your classes">
                Choose a class to open it. Drag the dots to change the order. A class you move to the trash can be restored.
              </InfoTip>
            </div>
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
            className="hidden bg-shade font-semibold xl:flex"
          >
            <div className={`grid flex-1 px-5 py-2.5 ${COLUMNS}`}>
              <span>Class</span><span>Grades so far</span><span>Average</span><span>Attendance</span><span>Needs attention</span>
            </div>
            <span className="w-38 py-2.5 text-center">Manage</span>
          </div>
          <ul className="divide-y divide-line">
            {shown.map(({ cls, metrics }, i) => {
              const name = `${cls.subject}, ${cls.section}`;
              return (
                <li key={cls.id} data-row className="drag-row trace-row bg-surface xl:flex">
                  <ClassRow cls={cls} metrics={metrics} />
                  <div className="flex shrink-0 gap-1 px-2 pb-3 xl:w-38 xl:items-center xl:justify-center xl:gap-0 xl:border-l xl:border-line xl:px-0 xl:py-2">
                    <IconButton
                      label={`Move ${name}. Drag, or press the up and down arrow keys.`} text="Drag to reorder"
                      className="cursor-grab! touch-none active:cursor-grabbing!" {...handleProps(i, cls.id)}
                    >
                      <GripVertical aria-hidden className="size-5" />
                    </IconButton>
                    <IconButton label={`Edit ${name}`} text="Edit" onClick={() => setDialog(cls)}>
                      <Pencil aria-hidden className="size-4" />
                    </IconButton>
                    <IconButton label={`Move ${name} to trash`} text="Move to trash" className={trashTone} onClick={() => toTrash([cls])}>
                      <Trash2 aria-hidden className="size-4" />
                    </IconButton>
                  </div>
                </li>
              );
            })}
          </ul>
          </div>
          <Legend
            id="classes" className="mt-4"
            items={[
              ...(shown.some((c) => c.metrics.gradedCount > 0)
                ? [...DESCRIPTORS.map((d, i) => swatch(`var(--chart-${i + 1})`, `${d.name}, ${d.range.toLowerCase()}`, "dot")), swatch("var(--ink)", "75, passing", "line")]
                : []),
              ...[...new Map(shown.flatMap((c) => (c.metrics.ratings?.total ? [[c.metrics.ratings.options.join(), c.metrics.ratings.options] as const] : []))).values()]
                .flatMap(ratingItems),
            ]}
          />
          <div className="mt-6 flex flex-wrap items-center gap-x-5 text-muted">
            {demos > 0 && <span>Classes marked Demo use made-up learners.</span>}
            {demos < SAMPLE_COUNT && (
              <button type="button" disabled={sample === "loading"} onClick={loadSamples} className={textButton}>
                {sample === "loading" ? "Loading demo classes…" : demos ? "Add demo classes for the other grades" : "Load demo classes for every grade"}
              </button>
            )}
            {demos > 0 && (
              <button type="button" onClick={() => toTrash(demoClasses)} className={textButton}>
                Move demo classes to trash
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
      {dialog && dialog !== "add" && (
        <ClassFormDialog
          initial={dialog}
          onClose={() => setDialog(null)}
          onSave={async (input) => {
            const problem = await editClass(dialog, input);
            if (!problem) setDialog(null);
            return problem;
          }}
        />
      )}
      <p role="status" className="sr-only">{moved}</p>
      <div role="status" className="fixed inset-x-4 bottom-4 z-40 mx-auto w-fit max-w-[calc(100%-2rem)]">
        {trashed && (
          <div className="flex items-center gap-2 rounded-lg bg-ink py-2 pl-5 pr-2 text-canvas shadow-float">
            <span className="min-w-0 font-semibold">{trashed.text}</span>
            <Button
              variant="primary" className="ml-3"
              onClick={async () => {
                await restoreClasses(trashed.ids);
                setTrashed(null);
              }}
            >
              Undo
            </Button>
            <IconButton label="Dismiss" text="Dismiss" className="text-canvas! enabled:hover:text-ink!" onClick={() => setTrashed(null)}><X aria-hidden className="size-5" /></IconButton>
          </div>
        )}
      </div>
    </>
  );
}

function ClassRow({ cls, metrics }: { cls: ClassRecord; metrics: ClassMetrics }) {
  const flagged = metrics.needsAttention.length;
  const rated = metrics.plan.kind === "ratings";
  return (
    <Link
      href={`/class/${cls.id}`}
      className={`grid min-w-0 flex-1 grid-cols-2 items-center gap-x-6 gap-y-4 px-4 py-5 xl:px-5 ${COLUMNS}`}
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
        ) : metrics.ratings && metrics.ratings.total > 0 ? (
          <RatingBar mix={metrics.ratings} />
        ) : (
          <p className="text-sm text-muted">
            {metrics.students.length === 0
              ? "Add learners to begin."
              : rated
                ? "Nothing rated yet."
                : "Grades appear once every component has a score."}
          </p>
        )}
      </div>
      {metrics.ratings ? (
        <div>
          <p className="text-sm text-muted">Most common</p>
          <p className="text-2xl font-bold">{metrics.ratings.common.join(", ") || "–"}</p>
          <p className="text-sm">{metrics.ratings.common.map(ratingName).join(", ")}</p>
        </div>
      ) : (
        <Figure label="Average" value={metrics.classAverage?.toFixed(1) ?? "–"} />
      )}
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

/** The mix of ratings, where other classes have their grade line. */
function RatingBar({ mix }: { mix: RatingMix }) {
  return (
    <div role="img" aria-label={`${describeCommon(mix)}. ${mix.options.map((o, i) => `${ratingName(o)}: ${mix.counts[i]}`).join(", ")}`}>
      <div className="flex h-7 gap-px overflow-hidden rounded text-sm font-bold">
        {mix.counts.map((n, i) => n > 0 && (
          <span
            key={mix.options[i]} title={`${ratingName(mix.options[i])}: ${n}`} style={{ flex: n }}
            className={`flex min-w-0 items-center justify-center overflow-hidden ${ratingColor(i, mix.options.length)}`}
          >
            {n / mix.total >= 0.1 && mix.options[i]}
          </span>
        ))}
      </div>
      <p className="mt-1.5 text-sm text-muted">{describeCommon(mix)}</p>
    </div>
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
