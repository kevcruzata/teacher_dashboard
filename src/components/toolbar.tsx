"use client";

import { Check, Download, Moon, PanelLeftOpen, Plus, Save, Settings, Sun, Trash2, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useState } from "react";
import { confirmSaved } from "@/src/lib/actions";
import { createBackup } from "@/src/lib/backup";
import { downloadJson, isoDate } from "@/src/lib/format";
import { spreadFrom } from "@/src/lib/liquid";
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
  document.documentElement.classList.toggle("no-board", !show);
  try {
    localStorage.setItem("sidebar", show ? "shown" : "hidden");
  } catch {
    // As above: it still changes for this visit.
  }
  document.getElementById(show ? "hide-sidebar" : "show-sidebar")?.focus();
}

export const boardButton =
  "inline-flex size-11 shrink-0 items-center justify-center rounded-md text-board-muted transition-colors duration-150 hover:bg-board-raised hover:text-board-ink";
const solid = "pressable inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-md px-3.5 font-semibold shadow-raised";

type Note = { text: string; kind: "saved" | "done" | "problem" };

/** Everything needed to work without the sidebar. On a phone only its second row stays in view. */
export function Toolbar({ onAdd, onSettings }: { onAdd: () => void; onSettings: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const classes = useClassList();
  const trashed = useTrashCount();
  const [note, setNote] = useState<(Note & { on: string }) | null>(null);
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
  }, [note]);

  function open(id: string) {
    // Stay on the same tab. A class without that tab opens its overview.
    const tab = inClass && new URLSearchParams(window.location.search).get("tab");
    router.push(id ? `/class/${id}${tab ? `?tab=${tab}` : ""}` : "/");
  }

  return (
    <header className="on-board sticky -top-12.5 z-30 bg-board text-board-ink has-[[data-first-row]_:focus-visible]:top-0 lg:top-0">
      <div className="flex flex-wrap items-center gap-x-2 px-4 sm:px-8 lg:h-16 lg:flex-nowrap">
        <div data-first-row className="mr-auto flex h-14 items-center lg:mr-2 board:hidden">
          <button
            id="show-sidebar" type="button" aria-label="Show sidebar" title="Show sidebar" onClick={() => showSidebar(true)}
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
          <p className="ml-1 hidden min-w-0 truncate text-sm text-board-muted 2xl:block">Offline Ready · Saved Locally</p>
        </div>

        <div data-first-row className="flex h-14 items-center gap-1">
          <button type="button" onClick={onAdd} aria-label="Add class" title="Add class" className={`${boardButton} board:hidden`}>
            <Plus aria-hidden className="size-6" strokeWidth={2.5} />
          </button>
          <button type="button" onClick={backUp} aria-label="Download backup" title="Download backup" className={boardButton}>
            <Download aria-hidden className="size-5" />
          </button>
          <button type="button" className={boardButton} aria-label="Switch between light and dark" title="Light or dark" onClick={(event) => toggleTheme(event.currentTarget)}>
            <Moon aria-hidden className="size-5 dark:hidden" />
            <Sun aria-hidden className="hidden size-5 dark:block" />
          </button>
          <button type="button" className={boardButton} aria-label="Settings and backup" title="Settings and backup" onClick={onSettings}>
            <Settings aria-hidden className="size-5" />
          </button>
          <Link
            href="/trash" aria-current={pathname === "/trash" ? "page" : undefined}
            className={`${solid} ml-1 bg-solid-coral text-on-coral hover:brightness-90`}
          >
            <Trash2 aria-hidden className="size-4" /> Trash
            {trashed > 0 && (
              <span className="min-w-6 rounded bg-on-coral px-1.5 text-center text-sm font-bold tabular-nums text-solid-coral">
                {trashed}<span className="sr-only"> {trashed === 1 ? "class" : "classes"}</span>
              </span>
            )}
          </Link>
        </div>
      </div>
      <div aria-hidden className="board-corner pointer-events-none absolute left-0 top-full hidden size-5 board:block" />
      <div role="status" className="pointer-events-none absolute inset-x-3 top-full flex justify-center pt-2 sm:inset-x-4">
        {shown && (
          <p className={`pointer-events-auto flex items-center gap-2 rounded-md py-1 pl-4 font-semibold shadow-float ${shown.kind === "problem" ? "bg-solid-coral pr-1 text-on-coral" : "min-h-11 bg-ink pr-4 text-canvas"}`}>
            {shown.text}
            {shown.kind === "problem" && (
              <button type="button" aria-label="Dismiss" onClick={() => setNote(null)} className="inline-flex size-11 shrink-0 items-center justify-center rounded-md hover:brightness-90">
                <X aria-hidden className="size-5" />
              </button>
            )}
          </p>
        )}
      </div>
    </header>
  );
}
