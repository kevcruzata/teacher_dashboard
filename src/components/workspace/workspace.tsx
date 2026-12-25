"use client";

import { Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type KeyboardEvent } from "react";
import { deleteClass, updateClass } from "@/src/lib/actions";
import { schoolYearLabel } from "@/src/lib/format";
import { useClassData } from "@/src/lib/use-class-data";
import { ClassFormDialog } from "../class-form-dialog";
import { Badge, ConfirmDialog, IconButton, Loading } from "../ui";
import { Attendance } from "./attendance";
import { ExportPanel } from "./export-panel";
import { Gradebook } from "./gradebook";
import { Overview } from "./overview";
import { Roster } from "./roster";

const TABS = [
  { id: "overview", label: "Overview & Live Graphs", short: "Overview" },
  { id: "gradebook", label: "Gradebook", short: "Gradebook" },
  { id: "attendance", label: "Attendance", short: "Attendance" },
  { id: "roster", label: "Roster & Export", short: "Roster" },
] as const;
export type TabId = (typeof TABS)[number]["id"];

export function Workspace() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const requested = useSearchParams().get("tab");
  const tab: TabId = TABS.find((t) => t.id === requested)?.id ?? "overview";
  const { data, metrics } = useClassData(id);
  const [dialog, setDialog] = useState<"edit" | "delete" | null>(null);

  const title = data ? `${data.cls.subject}, ${data.cls.section} | Teach` : null;
  useEffect(() => {
    if (title) document.title = title;
  }, [title]);

  const openTab = (next: TabId) => window.history.replaceState(null, "", `/class/${id}?tab=${next}`);

  function onTabKey(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = TABS[(TABS.findIndex((t) => t.id === tab) + step + TABS.length) % TABS.length].id;
    openTab(next);
    document.getElementById(`tab-${next}`)?.focus();
  }

  if (data === undefined) return <Loading />;
  if (data === null || !metrics) {
    return (
      <div className="py-24 text-center">
        <h1 className="text-2xl font-bold">This class is not on this device</h1>
        <p className="mb-4 mt-2 text-muted">It may have been deleted, or it was saved in another browser.</p>
        <BackLink />
      </div>
    );
  }

  const { cls } = data;
  return (
    <>
      <BackLink />
      <div className="mt-2 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="flex flex-wrap items-center gap-x-3 gap-y-1 break-words text-3xl font-bold">
            {cls.subject}
            {cls.isDemo && <Badge tone="neutral">Demo</Badge>}
          </h1>
          <p className="mt-1.5 text-muted">
            Grade {cls.gradeLevel} – {cls.section}
            <span className="block">
              SY {schoolYearLabel(cls.schoolYear)}, {cls.teacher}
            </span>
          </p>
        </div>
        <div className="flex">
          <IconButton label="Edit class" onClick={() => setDialog("edit")}>
            <Pencil className="size-5" />
          </IconButton>
          <IconButton label="Delete class" onClick={() => setDialog("delete")}>
            <Trash2 className="size-5" />
          </IconButton>
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Class sections"
        onKeyDown={onTabKey}
        className="mb-8 mt-6 flex overflow-x-auto border-b border-line sm:gap-2"
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            id={`tab-${t.id}`}
            type="button"
            role="tab"
            aria-selected={t.id === tab}
            aria-controls="tab-panel"
            tabIndex={t.id === tab ? 0 : -1}
            onClick={() => openTab(t.id)}
            className={`min-h-12 flex-1 whitespace-nowrap border-b-2 px-1.5 text-sm font-semibold transition-colors duration-150 focus-visible:-outline-offset-2 sm:flex-none sm:px-4 sm:text-base ${
              t.id === tab ? "border-accent text-accent" : "border-transparent text-muted hover:text-ink"
            }`}
          >
            <span className="sm:hidden">{t.short}</span>
            <span className="hidden sm:inline">{t.label}</span>
          </button>
        ))}
      </div>

      <div id="tab-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === "overview" && <Overview data={data} metrics={metrics} openTab={openTab} />}
        {tab === "gradebook" && <Gradebook data={data} metrics={metrics} openTab={openTab} />}
        {tab === "attendance" && <Attendance data={data} metrics={metrics} openTab={openTab} />}
        {tab === "roster" && (
          <div className="space-y-12">
            <Roster data={data} />
            <ExportPanel data={data} />
          </div>
        )}
      </div>

      {dialog === "edit" && (
        <ClassFormDialog
          initial={cls}
          onClose={() => setDialog(null)}
          onSave={async (input) => {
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
          {cls.subject}, {cls.section} and all its learners, scores and attendance will be deleted from this device.
          This cannot be undone.
        </ConfirmDialog>
      )}
    </>
  );
}

function BackLink() {
  return (
    <Link
      href="/"
      className="inline-flex min-h-11 items-center text-[15px] text-muted underline decoration-transparent underline-offset-4 transition-colors hover:text-ink hover:decoration-ink"
    >
      Back to Dashboard
    </Link>
  );
}

/** Shown on tabs that have nothing to work with until learners are added. */
export function NoLearners({ openTab, purpose }: { openTab: (tab: TabId) => void; purpose: string }) {
  return (
    <div className="rounded-xl border border-dashed border-line-strong px-6 py-14 text-center">
      <h2 className="text-xl font-bold">No learners yet</h2>
      <p className="mb-5 mt-2 text-muted">Add your class list first, then {purpose}.</p>
      <button
        type="button"
        onClick={() => openTab("roster")}
        className="min-h-11 rounded-lg bg-accent px-4 text-[15px] font-semibold text-on-accent transition-colors hover:bg-accent-hover"
      >
        Add learners
      </button>
    </div>
  );
}
