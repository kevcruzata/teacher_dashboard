"use client";

import { GripVertical, Layers, Pencil, Plus, Trash2, TriangleAlert, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { addClass, editClass, moveClass, restoreClasses, trashClasses } from "@/src/lib/actions";
import type { ClassRecord } from "@/src/lib/db";
import { plural, schoolYearLabel } from "@/src/lib/format";
import { DESCRIPTORS } from "@/src/lib/grading";
import type { ClassMetrics } from "@/src/lib/metrics";
import { gradeName, KINDER, levelOf, SCHOOL_LEVELS } from "@/src/lib/plan";
import { describeCommon, ratingColor, ratingName, type RatingMix } from "@/src/lib/ratings";
import { useProfiles } from "@/src/lib/profile";
import { sampleKey, SAMPLES } from "@/src/lib/sample-data";
import { useAllClasses } from "@/src/lib/use-class-data";
import { useDragOrder } from "@/src/lib/use-drag-order";
import { useSchoolLevel } from "@/src/lib/use-school-level";
import { ClassFormDialog } from "./class-form-dialog";
import { DemoDialog } from "./demo-dialog";
import { GradeLineMini } from "./grade-line";
import { LevelSelect } from "./level-select";
import { LogoMark } from "./logo";
import { InfoTip } from "./info-tip";
import { Avatar } from "./photo";
import { Badge, Button, Count, IconButton, Loading, trashTone } from "./ui";
import { LegendGroups, ratingItems, swatch, type LegendGroup } from "./workspace/key";

/** One grid for the header and every row. The last column has room for the buttons that slide in, so they cover nothing. */
const COLUMNS = "xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1.5fr)_minmax(6rem,0.75fr)_minmax(6rem,0.75fr)_minmax(15.5rem,1fr)] xl:gap-x-8";

const textButton =
  "min-h-11 text-muted underline decoration-line-strong underline-offset-4 transition-colors duration-150 hover:text-ink hover:decoration-ink";

/** The scales the classes on screen use: Kinder and Grade 1 have ratings, the others have grades. */
function scalesOf(classes: { cls: ClassRecord; metrics: ClassMetrics }[]): LegendGroup[] {
  const ratings = [KINDER, 1].flatMap((grade): LegendGroup[] => {
    const options = classes.find((c) => c.cls.gradeLevel === grade && c.metrics.ratings?.total)?.metrics.ratings?.options;
    return options ? [{ title: gradeName(grade), items: ratingItems(options).map(([code, name]) => ({ code, name })) }] : [];
  });
  if (!classes.some((c) => c.metrics.gradedCount > 0)) return ratings;
  const bands = DESCRIPTORS.map((d, i) => ({ code: swatch(`var(--band-${i + 1})`, "", "dot")[0], name: d.name, detail: d.range }));
  return [...ratings, { title: "Grades 2 to 12", items: [...bands, { code: swatch("var(--ink)", "", "line")[0], name: "Passing", detail: "75" }] }];
}

export function Dashboard() {
  const classes = useAllClasses();
  const [level] = useSchoolLevel();
  const profiles = useProfiles();
  const levelName = SCHOOL_LEVELS.find((l) => l.id === level)?.label;
  const shown = classes?.filter((c) => !level || levelOf(c.cls.gradeLevel).id === level) ?? [];
  const router = useRouter();
  const [dialog, setDialog] = useState<"add" | "demo" | ClassRecord | null>(null);
  const [trashed, setTrashed] = useState<{ ids: string[]; text: string } | null>(null);
  const [moved, setMoved] = useState("");

  async function toTrash(list: ClassRecord[]) {
    const ids = list.map((c) => c.id);
    await trashClasses(ids);
    setTrashed({ ids, text: list.length === 1 ? `${list[0].subject}, ${list[0].section} moved to trash.` : `${plural(list.length, "class", "classes")} moved to trash.` });
  }

  const demoClasses = (classes ?? []).flatMap((c) => (c.cls.isDemo ? [c.cls] : []));
  const demos = demoClasses.length;
  const manyYears = new Set(classes?.map((c) => c.cls.schoolYear)).size > 1; // else every row would repeat the same one
  const haveDemos = new Set(demoClasses.map(sampleKey));
  const demosLeft = SAMPLES.some((s) => !haveDemos.has(sampleKey(s)));

  /** Adding a class comes first. The demo stays right below it until every demo class is there. */
  const addButtons = (
    <div className="grid w-full gap-2 sm:w-fit">
      <Button variant="primary" className="min-h-13 text-lg" onClick={() => setDialog("add")}>
        <Plus aria-hidden className="size-5" /> Add Subject / Class
      </Button>
      {demosLeft && (
        <Button onClick={() => setDialog("demo")}>
          <Layers aria-hidden className="size-4" /> Add demo classes
        </Button>
      )}
    </div>
  );

  return (
    <>
      {/* The logo behind the page, over the very corner of the window. */}
      <div aria-hidden className="watermark pointer-events-none fixed -bottom-[17vmin] -right-[17vmin] -z-1 -rotate-14 opacity-12">
        <LogoMark className="size-[84vmin]" />
      </div>
      {profiles?.current && profiles.all.length > 1 && (
        <p className="mb-4 flex min-w-0 items-center gap-3 font-semibold board:hidden">
          <Avatar name={profiles.current.teacher} photo={profiles.current.photo} />
          <span className="min-w-0 truncate"><span className="sr-only">Profile: </span>{profiles.current.teacher || "No name yet"}</span>
        </p>
      )}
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
          {addButtons}
          <p className="mt-4 text-muted">The demo has a made-up class for every grade, from Kinder to Grade 12.</p>
        </section>
      ) : (
        <>
          <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
            <div className="flex min-h-13 items-center gap-1">
              <h1 className="text-3xl font-extrabold">{levelName ? `${levelName} classes` : "Your classes"}</h1>
              <InfoTip about="Your classes">
                Choose a class to open it. Drag the dots to change the order within a school level. For Kinder and Grade 1, the average is the most common rating. A class you move to the trash can be restored.
              </InfoTip>
            </div>
            {addButtons}
          </div>
          {shown.length === 0 && (
            <p className="py-6 text-lg text-muted">
              No {levelName} classes yet. Add one, or choose another school level to see the rest.
            </p>
          )}
          <div className="space-y-6">
            {SCHOOL_LEVELS.map((l) => {
              const rows = shown.filter((c) => levelOf(c.cls.gradeLevel).id === l.id);
              return rows.length > 0 && (
                <LevelGroup key={l.id} label={l.label} classes={rows} withYear={manyYears} onEdit={setDialog} onTrash={(cls) => toTrash([cls])} onMoved={setMoved} />
              );
            })}
          </div>
          <LegendGroups className="mt-6" groups={scalesOf(shown)} />
          <div className="mt-6 flex flex-wrap items-center gap-x-6 text-muted">
            {demos > 0 && <span>Classes marked Demo use made-up learners.</span>}
            {demos > 0 && (
              <button type="button" onClick={() => toTrash(demoClasses)} className={textButton}>
                Move demo classes to trash
              </button>
            )}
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
      {dialog === "demo" && <DemoDialog have={haveDemos} onClose={() => setDialog(null)} />}
      {dialog && typeof dialog === "object" && (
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
          <div className="flex items-center gap-2 rounded-lg bg-ink py-2 pl-4 pr-2 text-canvas shadow-float">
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

/** The classes of one school level. They are put in order among themselves. */
function LevelGroup({ label, classes, withYear, onEdit, onTrash, onMoved }: {
  label: string;
  classes: { cls: ClassRecord; metrics: ClassMetrics }[];
  withYear: boolean;
  onEdit: (cls: ClassRecord) => void;
  onTrash: (cls: ClassRecord) => void;
  onMoved: (text: string) => void;
}) {
  const handleProps = useDragOrder(classes.map((c) => c.cls.id), async (from, to) => {
    const { cls } = classes[from];
    await moveClass(cls.id, to < from ? "before" : "after", classes[to].cls.id);
    onMoved(`${cls.subject}, ${cls.section} is now number ${to + 1} of ${classes.length} in ${label}.`);
  });

  return (
    <section aria-label={label} className="overflow-clip rounded-lg border border-line bg-surface shadow-card">
      <div className="bg-shade font-semibold">
        <div className={`px-4 py-2.5 xl:grid xl:items-center xl:px-6 ${COLUMNS}`}>
          <h2 className="flex items-center gap-2.5 text-lg font-bold">
            {label} <Count n={classes.length} /><span className="sr-only">{classes.length === 1 ? "class" : "classes"}</span>
          </h2>
          {["Grades so far", "Average", "Attendance", "Needs attention"].map((name) => <span key={name} aria-hidden className="hidden xl:block">{name}</span>)}
        </div>
      </div>
      <ul className="divide-y divide-line">
        {classes.map(({ cls, metrics }, i) => {
          const name = `${cls.subject}, ${cls.section}`;
          return (
            <li key={cls.id} data-row className="drag-row trace-row relative bg-surface">
              <ClassRow cls={cls} metrics={metrics} withYear={withYear} />
              <div className="row-tools absolute bottom-2 right-2 flex xl:inset-y-0 xl:right-4 xl:items-center">
                <IconButton
                  label={`Move ${name}. Drag, or press the up and down arrow keys.`} text="Drag to reorder"
                  className="cursor-grab! touch-none active:cursor-grabbing!" {...handleProps(i, cls.id)}
                >
                  <GripVertical aria-hidden className="size-5" />
                </IconButton>
                <IconButton label={`Edit ${name}`} text="Edit" onClick={() => onEdit(cls)}>
                  <Pencil aria-hidden className="size-4" />
                </IconButton>
                <IconButton label={`Move ${name} to trash`} text="Move to trash" className={trashTone} onClick={() => onTrash(cls)}>
                  <Trash2 aria-hidden className="size-4" />
                </IconButton>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function ClassRow({ cls, metrics, withYear }: { cls: ClassRecord; metrics: ClassMetrics; withYear: boolean }) {
  const flagged = metrics.needsAttention.length;
  const rated = metrics.plan.kind === "ratings";
  return (
    <Link
      href={`/class/${cls.id}`}
      className={`grid min-w-0 grid-cols-2 items-center gap-x-6 gap-y-4 px-4 py-4 xl:px-6 ${COLUMNS}`}
    >
      <div className="col-span-2 min-w-0 xl:col-span-1">
        <h3 className="flex flex-wrap items-center gap-x-2 text-xl font-bold">
          <span className="min-w-0 break-words">{cls.subject}</span>
          {cls.isDemo && <Badge tone="neutral">Demo</Badge>}
        </h3>
        <p className="mt-0.5 text-muted">
          {gradeName(cls.gradeLevel)}, {cls.section}
          <span className="block text-sm">
            {plural(metrics.students.length, "learner")}{withYear && <>, SY&nbsp;{schoolYearLabel(cls.schoolYear)}</>}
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
          <p className="sr-only">Most common rating</p>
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
