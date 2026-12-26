"use client";

import { Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { editClass, restoreClasses, trashClasses } from "@/src/lib/actions";
import { schoolYearLabel } from "@/src/lib/format";
import type { ClassData, ClassMetrics } from "@/src/lib/metrics";
import { gradeName } from "@/src/lib/plan";
import { ownerOf, switchProfile, useProfiles } from "@/src/lib/profile";
import { useClassData } from "@/src/lib/use-class-data";
import { ClassFormDialog } from "../class-form-dialog";
import { APP_NAME } from "../logo";
import { LiquidMark } from "../liquid";
import { Badge, Button, ConfirmDialog, IconButton, Loading, trashTone } from "../ui";
import { Attendance } from "./attendance";
import { ExportTab } from "./export-tab";
import { Gradebook } from "./gradebook";
import { LearnerProfile } from "./learner-profile";
import { Learners, useRoomForPanel } from "./learners";
import { Overview } from "./overview";
import { Ratings } from "./ratings";
import { sheetEdge } from "./sheet-edge";
import { Statistics } from "./statistics";
import { TabToolsPlace } from "./tab-tools";

const TAB_LABELS = {
  overview: "Overview",
  gradebook: "Gradebook",
  statistics: "Statistics",
  ratings: "Ratings",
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
    : ["overview", "ratings", "attendance", "learners", "export"];

export function Workspace() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const params = useSearchParams();
  const requested = params.get("tab");
  const { data, metrics } = useClassData(id);
  const profiles = useProfiles();
  const hasRoom = useRoomForPanel();
  const [dialog, setDialog] = useState<"edit" | "delete" | null>(null);
  const [beside, setBeside] = useState<HTMLElement | null>(null);
  const [below, setBelow] = useState<HTMLElement | null>(null);
  const places = useMemo(() => ({ beside, below }), [beside, below]);

  const title = data ? `${data.cls.subject}, ${data.cls.section} | ${APP_NAME}` : null;
  useEffect(() => {
    if (title) document.title = title;
  }, [title]);

  // On a phone the tabs scroll sideways: keep the open one in view.
  const tabStrip = useRef<HTMLDivElement>(null);
  const titleRow = useRef<HTMLDivElement>(null);
  const ready = !!data;
  useEffect(() => {
    const strip = tabStrip.current;
    const open = strip?.querySelector<HTMLElement>("[aria-selected=true]");
    if (open && strip) strip.scrollLeft = open.offsetLeft - strip.offsetLeft - (strip.clientWidth - open.offsetWidth) / 2;
  }, [requested, ready]);

  if (data === undefined || !profiles) return <Loading />;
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

  if (data.cls.deletedAt) {
    return (
      <div className="max-w-xl pt-[12vh]">
        <h1 className="text-3xl font-extrabold">{data.cls.subject}, {data.cls.section} is in the trash</h1>
        <p className="mb-6 mt-3 text-lg text-muted">Restore it to see its learners and records again.</p>
        <Button variant="primary" onClick={() => restoreClasses([id])}>Restore class</Button>
      </div>
    );
  }

  const owner = ownerOf(data.cls, profiles);
  if (owner && owner.id !== profiles.current?.id) {
    return (
      <div className="max-w-xl pt-[12vh]">
        <h1 className="text-3xl font-extrabold">{data.cls.subject}, {data.cls.section} is in another profile</h1>
        <p className="mb-6 mt-3 text-lg text-muted">Switch to {owner.teacher || "that profile"} to open it.</p>
        <Button variant="primary" onClick={() => switchProfile(owner.id)}>Switch profile</Button>
      </div>
    );
  }

  const { cls } = data;
  const tabs = tabsFor(cls.gradeLevel);
  const tab = tabs.find((t) => t === requested) ?? "overview";
  const openTab = (next: TabId) => {
    window.history.replaceState(null, "", `/class/${id}?tab=${next}`);
    // Another section starts at its top: scroll back to where the tabs just reach the top of the window.
    const [title, strip] = [titleRow.current, tabStrip.current];
    if (!title || !strip) return;
    const past = strip.getBoundingClientRect().top - title.getBoundingClientRect().bottom - 20;
    if (past > 1) window.scrollBy(0, -past);
  };

  function onTabKey(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = tabs[(tabs.indexOf(tab) + step + tabs.length) % tabs.length];
    openTab(next);
    event.currentTarget.querySelector<HTMLElement>(`#tab-${next}`)?.focus();
  }

  const learner = tab === "learners" && metrics.students.find((s) => s.student.id === params.get("learner"));
  const props: TabProps = { data, metrics, openTab, editClass: () => setDialog("edit") };
  return (
    <>
      <div ref={titleRow} data-hover className="flex items-center justify-between gap-4 max-sm:items-start">
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
          <h1 className="flex flex-wrap items-center gap-x-3 gap-y-1 text-3xl font-extrabold">
            <span className="min-w-0 break-words">{cls.subject}</span>
            {cls.isDemo && <Badge tone="neutral">Demo</Badge>}
          </h1>
          <p className="text-sm text-muted">
            <span className="font-semibold text-ink">{gradeName(cls.gradeLevel)}, {cls.section}</span>
            <span className="block">{cls.teacher}, SY&nbsp;{schoolYearLabel(cls.schoolYear)}</span>
          </p>
        </div>
        <div className="flex">
          <IconButton label="Edit class" text="Edit class" className="on-hover" onClick={() => setDialog("edit")}>
            <Pencil aria-hidden className="size-5" />
          </IconButton>
          <IconButton label="Move class to trash" text="Move to trash" className={`on-hover ${trashTone}`} onClick={() => setDialog("delete")}>
            <Trash2 aria-hidden className="size-5" />
          </IconButton>
        </div>
      </div>

      {/* On a phone only the section tabs stay in view, and what they hold scrolls away. */}
      <div className="section-tabs mb-3 mt-3 flex flex-wrap items-start gap-x-6 gap-y-3 bg-canvas pb-1.5 pt-2 max-sm:contents sm:-mx-4 sm:px-4">
        <div ref={tabStrip} className="cut-x -mb-1 h-14 overflow-y-hidden max-sm:h-16 [--cut-height:3rem] [--cut-side:0rem] [--cut-top:0rem] max-sm:[--cut-side:0.5rem] max-sm:[--cut-top:0.5rem] min-w-0 flex-auto overflow-x-auto max-sm:-mx-4 max-sm:mb-3 max-sm:mt-3 max-sm:bg-canvas max-sm:pt-2">
          <div
            role="tablist"
            aria-label="Class sections"
            onKeyDown={onTabKey}
            className="relative flex w-max min-w-full gap-1.5 px-4 pb-1 sm:px-0"
          >
            <LiquidMark active="[aria-selected=true]" watch={`${cls.id}:${tab}`} className="rounded-md bg-accent shadow-raised" />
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
                className={`relative min-h-12 whitespace-nowrap rounded-md px-4 font-semibold focus-visible:-outline-offset-2 ${
                  t === tab ? "text-on-accent" : "bg-field text-muted shadow-raised hover:bg-shade hover:text-ink"
                }`}
              >
                {TAB_LABELS[t]}
              </button>
            ))}
          </div>
        </div>
        {/* The open section puts its own tabs here. They go below the section tabs where there is no room. */}
        <div ref={setBeside} className="ml-auto flex max-w-full max-sm:mb-4 flex-wrap items-center justify-end gap-3 empty:hidden" />
        <div ref={setBelow} className="flex min-w-0 basis-full justify-end gap-x-6 gap-y-3 max-sm:mb-4 max-sm:flex-wrap empty:hidden" />
      </div>

      <TabToolsPlace value={places}>
      <div id="tab-panel" ref={sheetEdge} className="blanket" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === "overview" && <Overview {...props} />}
        {tab === "gradebook" && <Gradebook {...props} />}
        {tab === "statistics" && <Statistics {...props} />}
        {tab === "ratings" && <Ratings {...props} />}
        {tab === "attendance" && <Attendance {...props} />}
        {learner && !hasRoom && <LearnerProfile key={learner.student.id} summary={learner} {...props} />}
        {tab === "learners" && (hasRoom || !learner) && <Learners {...props} summary={learner || undefined} />}
        {tab === "export" && <ExportTab {...props} />}
      </div>
      </TabToolsPlace>

      {dialog === "edit" && (
        <ClassFormDialog
          initial={cls}
          onClose={() => setDialog(null)}
          onSave={async (input) => {
            const problem = await editClass(cls, input);
            if (!problem) setDialog(null);
            return problem;
          }}
        />
      )}
      {dialog === "delete" && (
        <ConfirmDialog
          title="Move this class to the trash?"
          confirmLabel="Move to trash"
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            setDialog(null);
            await trashClasses([cls.id]);
            router.push("/");
          }}
        >
          {cls.subject}, {cls.section} keeps all its learners and records there. You can restore it from Trash at any time.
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
