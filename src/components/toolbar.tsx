"use client";

import { Check, ChevronsUpDown, Download, Moon, PanelLeftOpen, Plus, Redo2, Save, Settings, Sun, Trash2, Undo2, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useEffectEvent } from "react";
import { paintBrowserBar } from "@/src/lib/app-color";
import { createBackup } from "@/src/lib/backup";
import { downloadJson, isoDate } from "@/src/lib/format";
import { saveDraft, travel, useDraft } from "@/src/lib/draft";
import { slideSidebar, spreadFrom } from "@/src/lib/liquid";
import { gradeName, levelOf, SCHOOL_LEVELS } from "@/src/lib/plan";
import { useProfiles } from "@/src/lib/profile";
import { useClassList, useTrashCount } from "@/src/lib/use-class-data";
import { Avatar } from "./photo";
import { closeClass } from "./leave-guard";
import { APP_NAME, LogoMark } from "./logo";

export function toggleTheme(button: Element) {
  const dark = !document.documentElement.classList.contains("dark");
  spreadFrom(button, () => {
    document.documentElement.classList.toggle("dark", dark);
    paintBrowserBar();
  });
  try {
    localStorage.setItem("theme", dark ? "dark" : "light");
  } catch {
    // Private browsing can block storage. The theme still changes for this visit.
  }
}

/** The choice is a class on 'html', set before the first paint by the script in layout.tsx. */
export function showSidebar(show: boolean) {
  slideSidebar(show, () => {
    document.documentElement.classList.toggle("no-board", !show);
    document.getElementById(show ? "hide-sidebar" : "show-sidebar")?.focus();
  });
  try {
    localStorage.setItem("sidebar", show ? "shown" : "hidden");
  } catch {
    // As above: it still changes for this visit.
  }
}

export const boardButton =
  "inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted transition-colors duration-150 hover:bg-shade hover:text-ink";
const solid = "pressable inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-md px-3.5 font-semibold shadow-raised";

type Note = { text: string; kind: "saved" | "done" | "problem" };

/** The last message, and the page it belongs to. The shell keeps it, as the toolbar and the sidebar both show it. */
export type NoteState = [(Note & { on: string }) | null, (note: (Note & { on: string }) | null) => void];

/** Saving, backing up and what they reported. Shared by the toolbar and the sidebar. */
export function useTools([note, setNote]: NoteState) {
  const pathname = usePathname();
  const classes = useClassList();
  const shown = note?.on === pathname ? note : null;
  const say = (next: Note) => setNote({ ...next, on: pathname });

  const inClass = pathname.startsWith("/class/");
  const openId = inClass ? pathname.split("/")[2] : "";
  const known = classes?.some((c) => c.id === openId);

  async function save() {
    // A rejected score stays in its cell, marked invalid, and was never written.
    // Next keeps recently visited pages in the document, hidden, so only a visible cell counts.
    const wrong = [...document.querySelectorAll<HTMLElement>("#main [aria-invalid=true]")].find((e) => e.checkVisibility());
    if (wrong) {
      say({ kind: "problem", text: "One entry is not saved. Fix the marked cell first." });
      wrong.focus();
      return;
    }
    try {
      await saveDraft(openId);
      const time = new Date().toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit" });
      say({ kind: "saved", text: `All changes saved, ${time}` });
    } catch {
      say({ kind: "problem", text: "Your browser could not save. Free up some storage, then try again." });
    }
  }

  async function step(way: "undo" | "redo") {
    try {
      const what = await travel(way);
      if (what) say({ kind: "done", text: `${way === "undo" ? "Undone" : "Redone"}: ${what}` });
    } catch {
      say({ kind: "problem", text: `Your browser could not ${way} that. Try again.` });
    }
  }

  async function backUp() {
    try {
      downloadJson(`track-n-teach-backup-${isoDate(new Date())}.json`, await createBackup());
      say({ kind: "done", text: "Backup downloaded. It has learner names, so keep it private." });
    } catch {
      say({ kind: "problem", text: "The backup was not made. Try again." });
    }
  }

  return { pathname, classes, inClass, openId, known, shown, say, save, step, backUp, dismiss: () => setNote(null) };
}
type Tools = ReturnType<typeof useTools>;

/** Takes the place of the sidebar when that is hidden or has no room. On a phone only its second row stays in view. */
export function Toolbar({ onAdd, onSettings, noteState }: { onAdd: () => void; onSettings: () => void; noteState: NoteState }) {
  const router = useRouter();
  const tools = useTools(noteState);
  const { pathname, classes, inClass, openId, known, save, step } = tools;
  const [note, setNote] = noteState;

  // This component stays mounted while the sidebar shows, so the shortcut always works.
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
    const key = event.key.toLowerCase();
    const run =
      key === "s" && !event.shiftKey ? save
      : key === "z" ? () => step(event.shiftKey ? "redo" : "undo")
      : key === "y" && !event.shiftKey ? () => step("redo")
      : null;
    // A dialog has fields of its own, where the browser undoes typing.
    if (!run || (key !== "s" && (!inClass || document.querySelector("dialog[open]")))) return;
    event.preventDefault();
    if (inClass && !document.querySelector("dialog[open]")) run();
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKey(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  useEffect(() => {
    if (!note || note.kind === "problem") return;
    const timer = setTimeout(() => setNote(null), 6000);
    return () => clearTimeout(timer);
  }, [note, setNote]);

  function open(id: string) {
    // Stay on the same tab. A class without that tab opens its overview.
    const tab = inClass && new URLSearchParams(window.location.search).get("tab");
    router.push(id ? `/class/${id}${tab ? `?tab=${tab}` : ""}` : "/");
  }

  return (
    <header className="shell-bar sticky -top-12.5 z-30 bg-surface text-ink max-lg:shadow-below has-[[data-first-row]_:focus-visible]:top-0 lg:top-0 board:hidden">
      <div className="flex flex-wrap items-center gap-x-2 px-4 max-[26rem]:gap-x-0 max-[26rem]:px-2.5 sm:px-8 lg:h-13 lg:flex-nowrap">
        <div data-first-row className="mr-auto flex h-14 items-center lg:mr-2">
          <button
            id="show-sidebar" type="button" aria-label="Show sidebar" data-label="Show sidebar" onClick={() => showSidebar(true)}
            className={`${boardButton} -ml-2 mr-1 max-lg:hidden`}
          >
            <PanelLeftOpen aria-hidden className="size-5" />
          </button>
          <Link href="/" className="flex min-h-11 min-w-11 items-center rounded-full">
            <LogoMark className="size-10" />
            <span translate="no" className="sr-only">{APP_NAME}</span>
            <span className="sr-only">, all classes</span>
          </Link>
        </div>

        <div className="flex min-w-0 items-center gap-2 max-lg:order-last max-lg:w-full max-lg:pb-2 lg:flex-1">
          <select
            aria-label="Open a class"
            value={pathname === "/" ? "" : known ? openId : "none"}
            onChange={(event) => open(event.target.value)}
            className="min-h-11 min-w-0 flex-1 rounded-md bg-shade px-3 font-semibold text-ink lg:max-w-sm"
          >
            <option value="none" hidden>Choose a class</option>
            <option value="">All classes</option>
            {SCHOOL_LEVELS.map((level) => {
              const list = classes?.filter((c) => levelOf(c.gradeLevel).id === level.id) ?? [];
              return list.length > 0 && (
                <optgroup key={level.id} label={level.label}>
                  {list.map((c) => <option key={c.id} value={c.id}>{c.subject}, {gradeName(c.gradeLevel)} {c.section}</option>)}
                </optgroup>
              );
            })}
          </select>
          {known && <div className="flex shrink-0"><UndoRedo tools={tools} /></div>}
          <SaveAndClose tools={tools} />
          <SavedLine className="ml-1 hidden min-w-0 truncate 2xl:block" />
        </div>

        <div data-first-row className="flex h-14 items-center gap-1 max-[26rem]:gap-0">
          <button type="button" onClick={onAdd} aria-label="Add class" data-label="Add class" className={boardButton}>
            <Plus aria-hidden className="size-6" strokeWidth={2.5} />
          </button>
          <Utilities tools={tools} onSettings={onSettings} />
        </div>
      </div>
      <Status tools={tools} className="absolute inset-x-3 top-full sm:inset-x-4" />
    </header>
  );
}

/** The same controls at the foot of the sidebar. */
export function SidebarTools({ onProfile, onSettings, noteState }: { onProfile: () => void; onSettings: () => void; noteState: NoteState }) {
  const tools = useTools(noteState);
  const profiles = useProfiles();
  const profile = profiles?.current;
  return (
    <div className="relative z-10 shrink-0 space-y-2 p-4 shadow-above">
      {tools.known && <div className="flex gap-2 *:flex-1"><UndoRedo tools={tools} words /></div>}
      {tools.pathname !== "/" && <div className="flex gap-2 *:flex-1"><SaveAndClose tools={tools} words /></div>}
      <button
        type="button" onClick={onProfile}
        className="-mx-2 flex min-h-14 w-[calc(100%+1rem)] items-center gap-3 rounded-md px-2 text-left transition-colors duration-150 hover:bg-shade"
      >
        <Avatar name={profile?.teacher ?? ""} photo={profile?.photo} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold text-ink">{profile?.teacher || "Your profile"}</span>
          <span className="block truncate text-sm text-muted">
            {!profiles ? "\u00a0" : profile?.teacher ? profile.schoolName || "Your profile" : "Add name and school"}
          </span>
        </span>
        {profile && <><ChevronsUpDown aria-hidden className="size-4 shrink-0 text-muted" /><span className="sr-only">, switch or edit profile</span></>}
      </button>
      <div className="-ml-3 flex items-center justify-between"><Utilities tools={tools} onSettings={onSettings} /></div>
      <SavedLine className="text-center" />
      <Status tools={tools} className="fixed left-64 right-0 top-3 px-4" />
    </div>
  );
}

/** Says whether there is something to save. */
function SavedLine({ className }: { className: string }) {
  const { dirty } = useDraft();
  return <p className={`text-sm ${dirty ? "font-semibold text-ink" : "text-muted"} ${className}`}>{dirty ? "Changes not saved yet" : "Offline Ready · Saved Locally"}</p>;
}

function UndoRedo({ tools: { step }, words }: { tools: Tools; words?: boolean }) {
  const { canUndo, canRedo } = useDraft();
  return ([["undo", "Undo", Undo2, canUndo], ["redo", "Redo", Redo2, canRedo]] as const).map(([way, label, Icon, can]) => (
    <button
      key={way} type="button" disabled={!can} onClick={() => step(way)} aria-label={label} data-label={words ? undefined : label}
      title={words ? (way === "undo" ? "Undo (Ctrl or Cmd + Z)" : "Redo (Ctrl or Cmd + Shift + Z)") : undefined}
      className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-2 font-semibold text-ink disabled:cursor-not-allowed disabled:text-line-strong enabled:hover:bg-shade ${words ? "rounded-md bg-sunken" : "rounded-full"}`}
    >
      <Icon aria-hidden className={words ? "size-4" : "size-5"} /> {words && label}
    </button>
  ));
}

function SaveAndClose({ tools: { known, save, openId, pathname }, words }: { tools: Tools; words?: boolean }) {
  const { dirty } = useDraft();
  const saved = !dirty;
  const word = words ? "" : "max-sm:sr-only"; // a phone has room for the icons only
  return (
    <>
      {known && (
        <button
          type="button" onClick={save} title="Save (Ctrl or Cmd + S)"
          className={`${solid} ${words ? "min-w-22" : "sm:min-w-22"} ${saved ? "bg-shade text-ink hover:bg-shade-hover" : "bg-accent text-on-accent hover:bg-accent-hover"}`}
        >
          {saved ? <Check aria-hidden className="size-4" strokeWidth={3} /> : <Save aria-hidden className="size-4" />}
          <span className={word}>{saved ? "Saved" : "Save"}</span>
        </button>
      )}
      {known ? (
        <button type="button" onClick={() => closeClass(openId)} title="Close this class" className={`${solid} bg-shade text-ink hover:bg-shade-hover`}>
          <X aria-hidden className="size-4" /> <span className={word}>Close</span>
        </button>
      ) : pathname !== "/" && (
        <Link href="/" title="Close and go to all classes" className={`${solid} bg-shade text-ink hover:bg-shade-hover`}>
          <X aria-hidden className="size-4" /> <span className={word}>Close</span>
        </Link>
      )}
    </>
  );
}

function Utilities({ tools: { backUp, pathname }, onSettings }: { tools: Tools; onSettings: () => void }) {
  const trashed = useTrashCount();
  return (
    <>
      <button type="button" onClick={backUp} aria-label="Download backup" data-label="Download backup" className={boardButton}>
        <Download aria-hidden className="size-5" />
      </button>
      <button type="button" className={boardButton} aria-label="Switch between light and dark" data-label="Light or dark" onClick={(event) => toggleTheme(event.currentTarget)}>
        <Moon aria-hidden className="size-5 dark:hidden" />
        <Sun aria-hidden className="hidden size-5 dark:block" />
      </button>
      <button type="button" className={boardButton} aria-label="Settings and backup" data-label="Settings" onClick={onSettings}>
        <Settings aria-hidden className="size-5" />
      </button>
      <Link
        href="/trash" aria-current={pathname === "/trash" ? "page" : undefined}
        className={`${solid} ml-1 min-w-11 rounded-full! ${trashed > 0 ? "" : "px-0!"} bg-solid-coral text-on-coral hover:brightness-90`} data-label="Trash"
      >
        <Trash2 aria-hidden className="size-5" /><span className="sr-only">Trash</span>
        {trashed > 0 && (
          <span className="tabular-nums">
            {trashed > 99 ? "99+" : trashed}<span className="sr-only"> {trashed === 1 ? "class" : "classes"}</span>
          </span>
        )}
      </Link>
    </>
  );
}

function Status({ tools: { shown, dismiss }, className }: { tools: Tools; className: string }) {
  return (
    <div role="status" className={`pointer-events-none z-40 flex justify-center pt-2 ${className}`}>
      {shown && (
        <p className={`pointer-events-auto flex items-center gap-2 rounded-md py-1 pl-4 font-semibold shadow-float ${shown.kind === "problem" ? "bg-solid-coral pr-1 text-on-coral" : "min-h-11 bg-ink pr-4 text-canvas"}`}>
          {shown.text}
          {shown.kind === "problem" && (
            <button type="button" aria-label="Dismiss" onClick={dismiss} className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-solid-coral hover:brightness-90">
              <X aria-hidden className="size-5" />
            </button>
          )}
        </p>
      )}
    </div>
  );
}
