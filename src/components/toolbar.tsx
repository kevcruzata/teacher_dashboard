"use client";

import { Check, Download, Moon, PanelLeftOpen, Plus, Save, Settings, Sun, Trash2, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useEffectEvent } from "react";
import { confirmSaved } from "@/src/lib/actions";
import { createBackup } from "@/src/lib/backup";
import { downloadJson, isoDate } from "@/src/lib/format";
import { slideSidebar, spreadFrom } from "@/src/lib/liquid";
import { gradeName, levelOf, SCHOOL_LEVELS } from "@/src/lib/plan";
import { useClassList, useTrashCount } from "@/src/lib/use-class-data";
import { APP_NAME, LogoMark } from "./logo";

function toggleTheme(button: Element) {
  const dark = !document.documentElement.classList.contains("dark");
  spreadFrom(button, () => document.documentElement.classList.toggle("dark", dark));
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
  "inline-flex size-11 shrink-0 items-center justify-center rounded-md text-board-muted transition-colors duration-150 hover:bg-board-raised hover:text-board-ink";
const solid = "pressable inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-md px-3.5 font-semibold shadow-raised";

type Note = { text: string; kind: "saved" | "done" | "problem" };

/** The last message, and the page it belongs to. The shell keeps it, as the toolbar and the sidebar both show it. */
export type NoteState = [(Note & { on: string }) | null, (note: (Note & { on: string }) | null) => void];

/** Saving, backing up and what they reported. Shared by the toolbar and the sidebar. */
function useTools([note, setNote]: NoteState) {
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
      await confirmSaved();
      const time = new Date().toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit" });
      say({ kind: "saved", text: `All changes saved, ${time}` });
    } catch {
      say({ kind: "problem", text: "Your browser could not save. Free up some storage, then try again." });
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

  return { pathname, classes, inClass, openId, known, shown, save, backUp, dismiss: () => setNote(null) };
}
type Tools = ReturnType<typeof useTools>;

/** Takes the place of the sidebar when that is hidden or has no room. On a phone only its second row stays in view. */
export function Toolbar({ onAdd, onSettings, noteState }: { onAdd: () => void; onSettings: () => void; noteState: NoteState }) {
  const router = useRouter();
  const tools = useTools(noteState);
  const { pathname, classes, inClass, openId, known, save } = tools;
  const [note, setNote] = noteState;

  // This component stays mounted while the sidebar shows, so the shortcut always works.
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (!(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey || event.key.toLowerCase() !== "s") return;
    event.preventDefault();
    if (inClass && !document.querySelector("dialog[open]")) save();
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
    <header className="shell-bar on-board sticky -top-12.5 z-30 bg-board text-board-ink has-[[data-first-row]_:focus-visible]:top-0 lg:top-0 board:hidden">
      <div className="flex flex-wrap items-center gap-x-2 px-4 max-[26rem]:gap-x-0 max-[26rem]:px-2.5 sm:px-8 lg:h-16 lg:flex-nowrap">
        <div data-first-row className="mr-auto flex h-14 items-center lg:mr-2">
          <button
            id="show-sidebar" type="button" aria-label="Show sidebar" data-label="Show sidebar" onClick={() => showSidebar(true)}
            className={`${boardButton} -ml-2 mr-1 max-lg:hidden`}
          >
            <PanelLeftOpen aria-hidden className="size-5" />
          </button>
          <Link href="/" className="flex min-h-11 items-center gap-2.5 rounded-md">
            <LogoMark />
            <span translate="no" className="whitespace-nowrap text-xl font-extrabold tracking-tight max-sm:sr-only">{APP_NAME}</span>
            <span className="sr-only">, all classes</span>
          </Link>
        </div>

        <div className="flex min-w-0 items-center gap-2 max-lg:order-last max-lg:w-full max-lg:pb-2 lg:flex-1">
          <select
            aria-label="Open a class"
            value={pathname === "/" ? "" : known ? openId : "none"}
            onChange={(event) => open(event.target.value)}
            className="min-h-11 min-w-0 flex-1 rounded-md bg-board-raised px-3 font-semibold text-board-ink lg:max-w-sm"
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
          <SaveAndClose tools={tools} />
          <p className="ml-1 hidden min-w-0 truncate text-sm text-board-muted 2xl:block">Offline Ready · Saved Locally</p>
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
export function SidebarTools({ onSettings, noteState }: { onSettings: () => void; noteState: NoteState }) {
  const tools = useTools(noteState);
  return (
    <div className="shrink-0 space-y-2 border-t border-board-line p-3">
      {tools.pathname !== "/" && <div className="flex gap-2 *:flex-1"><SaveAndClose tools={tools} /></div>}
      <div className="flex items-center justify-between"><Utilities tools={tools} onSettings={onSettings} /></div>
      <p className="text-center text-sm text-board-muted">Offline Ready · Saved Locally</p>
      <Status tools={tools} className="fixed left-64 right-0 top-3 px-4" />
    </div>
  );
}

function SaveAndClose({ tools: { known, shown, save, pathname } }: { tools: Tools }) {
  return (
    <>
      {known && (
        <button type="button" onClick={save} title="Save (Ctrl or Cmd + S)" className={`${solid} min-w-22 bg-board-ink text-board hover:bg-board-muted`}>
          {shown?.kind === "saved" ? <Check aria-hidden className="size-4" strokeWidth={3} /> : <Save aria-hidden className="size-4" />}
          {shown?.kind === "saved" ? "Saved" : "Save"}
        </button>
      )}
      {pathname !== "/" && (
        <Link href="/" title="Close and go to all classes" className={`${solid} bg-board-raised text-board-ink hover:bg-board-line`}>
          <X aria-hidden className="size-4" /> <span className="max-sm:sr-only">Close</span>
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
        className={`${solid} relative ml-1 bg-solid-coral text-on-coral hover:brightness-90`}
      >
        <Trash2 aria-hidden className="size-4" /> <span className="max-[21.5rem]:sr-only">Trash</span>
        {trashed > 0 && (
          // On the corner, so the button keeps its width whatever the count is.
          <span className="absolute -right-2 -top-2.5 inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-board-ink px-1.5 text-xs font-bold tabular-nums text-board shadow-raised">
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
            <button type="button" aria-label="Dismiss" onClick={dismiss} className="inline-flex size-11 shrink-0 items-center justify-center rounded-md hover:brightness-90">
              <X aria-hidden className="size-5" />
            </button>
          )}
        </p>
      )}
    </div>
  );
}
