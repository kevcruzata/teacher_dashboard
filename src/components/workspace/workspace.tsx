"use client";

import { Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type KeyboardEvent } from "react";
import { deleteClass, updateClass, wouldLoseRecords } from "@/src/lib/actions";
import { schoolYearLabel } from "@/src/lib/format";
import type { ClassData, ClassMetrics } from "@/src/lib/metrics";
import { gradeName } from "@/src/lib/plan";
import { useClassData } from "@/src/lib/use-class-data";
import { ClassFormDialog } from "../class-form-dialog";
import { Badge, Button, ConfirmDialog, IconButton, Loading } from "../ui";
import { Attendance } from "./attendance";
import { ExportTab } from "./export-tab";
import { Gradebook } from "./gradebook";
import { LearnerProfile } from "./learner-profile";
import { Learners } from "./learners";
import { Overview } from "./overview";
import { Ratings } from "./ratings";
import { ReportCard } from "./report-card";
import { Statistics } from "./statistics";

const TAB_LABELS = {
  overview: "Overview",
  gradebook: "Gradebook",
  statistics: "Statistics",
  ratings: "Ratings",
  card: "Report card",
  attendance: "Attendance",
  learners: "Learners",
  export: "Export",
};
export type TabId = keyof typeof TAB_LABELS;
export interface TabProps {
  data: ClassData;
  metrics: ClassMetrics;
  openTab: (tab: TabId) => void;
  editClass: () => void;
}

const tabsFor = (level: number): TabId[] =>
  level > 1
    ? ["overview", "gradebook", "statistics", "attendance", "learners", "export"]
    : level === 1
      ? ["overview", "ratings", "card", "attendance", "learners", "export"]
      : ["overview", "ratings", "attendance", "learners", "export"];

export function Workspace() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const params = useSearchParams();
  const requested = params.get("tab");
  const { data, metrics } = useClassData(id);
  const [dialog, setDialog] = useState<"edit" | "delete" | null>(null);

  const title = data ? `${data.cls.subject}, ${data.cls.section} | Teach` : null;
  useEffect(() => {
    if (title) document.title = title;
  }, [title]);

  // On a phone the tabs scroll sideways: keep the open one in view.
  const ready = !!data;
  useEffect(() => {
    const open = document.querySelector<HTMLElement>("[role=tab][aria-selected=true]");
    const strip = open?.parentElement;
    if (open && strip) strip.scrollLeft = open.offsetLeft - strip.offsetLeft - (strip.clientWidth - open.offsetWidth) / 2;
  }, [requested, ready]);

  if (data === undefined) return <Loading />;
  if (data === null || !metrics) {
    return (
      <div className="max-w-xl pt-[12vh]">
        <h1 className="text-3xl font-extrabold">This class is not on this device</h1>
        <p className="mb-4 mt-3 text-lg text-muted">It may have been deleted, or it was saved in another browser.</p>
        <Link href="/" className="inline-flex min-h-11 items-center font-semibold text-accent underline underline-offset-4">
          See all classes
        </Link>
      </div>
    );
  }

  const { cls } = data;
  const tabs = tabsFor(cls.gradeLevel);
  const tab = tabs.find((t) => t === requested) ?? "overview";
  const openTab = (next: TabId) => window.history.replaceState(null, "", `/class/${id}?tab=${next}`);

  function onTabKey(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = tabs[(tabs.indexOf(tab) + step + tabs.length) % tabs.length];
    openTab(next);
    document.getElementById(`tab-${next}`)?.focus();
  }

  const learner = tab === "learners" && metrics.students.find((s) => s.student.id === params.get("learner"));
  const props: TabProps = { data, metrics, openTab, editClass: () => setDialog("edit") };
  return (
    <>
      <Link
        href="/"
        className="-mt-2 mb-1 inline-flex min-h-11 items-center text-muted underline decoration-transparent underline-offset-4 transition-colors duration-150 hover:text-ink hover:decoration-ink board:hidden"
      >
        All classes
      </Link>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="flex flex-wrap items-center gap-x-3 gap-y-1 text-3xl font-extrabold">
            <span className="min-w-0 break-words">{cls.subject}</span>
            {cls.isDemo && <Badge tone="neutral">Demo</Badge>}
          </h1>
          <p className="mt-1 text-muted">
            {gradeName(cls.gradeLevel)}, {cls.section}
            <span className="block text-sm">{cls.teacher}, SY&nbsp;{schoolYearLabel(cls.schoolYear)}</span>
          </p>
        </div>
        <div className="flex">
          <IconButton label="Edit class" onClick={() => setDialog("edit")}>
            <Pencil aria-hidden className="size-5" />
          </IconButton>
          <IconButton label="Delete class" onClick={() => setDialog("delete")}>
            <Trash2 aria-hidden className="size-5" />
          </IconButton>
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Class sections"
        onKeyDown={onTabKey}
        className="-mx-4 mb-8 mt-5 flex overflow-x-auto border-b-2 border-accent px-4 sm:mx-0 sm:gap-1 sm:px-0"
      >
        {tabs.map((t) => (
          <button
            key={t}
            id={`tab-${t}`}
            type="button"
            role="tab"
            aria-selected={t === tab}
            aria-controls="tab-panel"
            tabIndex={t === tab ? 0 : -1}
            onClick={() => openTab(t)}
            className={`min-h-12 whitespace-nowrap px-4 font-semibold transition-colors duration-150 focus-visible:-outline-offset-2 ${
              t === tab ? "rounded-t-md bg-accent text-on-accent" : "rounded-t-md text-muted hover:bg-shade hover:text-ink"
            }`}
          >
            {TAB_LABELS[t]}
          </button>
        ))}
      </div>

      <div id="tab-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === "overview" && <Overview {...props} />}
        {tab === "gradebook" && <Gradebook {...props} />}
        {tab === "statistics" && <Statistics {...props} />}
        {tab === "ratings" && <Ratings {...props} />}
        {tab === "card" && <ReportCard {...props} />}
        {tab === "attendance" && <Attendance {...props} />}
        {learner && <LearnerProfile key={learner.student.id} summary={learner} {...props} />}
        {tab === "learners" && !learner && <Learners data={data} plan={metrics.plan} />}
        {tab === "export" && <ExportTab {...props} />}
      </div>

      {dialog === "edit" && (
        <ClassFormDialog
          initial={cls}
          onClose={() => setDialog(null)}
          onSave={async (input) => {
            if (await wouldLoseRecords(cls, input)) {
              return "This class already has records that the new grade or subject cannot hold. Add it as a new class instead.";
            }
            await updateClass(cls.id, input);
            setDialog(null);
          }}
        />
      )}
      {dialog === "delete" && (
        <ConfirmDialog
          title="Delete this class?"
          confirmLabel="Delete class"
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            setDialog(null);
            await deleteClass(cls.id);
            router.push("/");
          }}
        >
          {cls.subject}, {cls.section} and all its learners, records and attendance will be deleted from this device.
          This cannot be undone.
        </ConfirmDialog>
      )}
    </>
  );
}

/** Shown on tabs that have nothing to work with until learners are added. */
export function NoLearners({ openTab, purpose }: { openTab: (tab: TabId) => void; purpose: string }) {
  return (
    <div className="max-w-lg py-10">
      <h2 className="text-2xl font-bold">No learners yet</h2>
      <p className="mb-6 mt-2 text-lg text-muted">Add your class list first, then {purpose}.</p>
      <Button variant="primary" onClick={() => openTab("learners")}>Add learners</Button>
    </div>
  );
}
