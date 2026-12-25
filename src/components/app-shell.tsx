"use client";

import { Moon, Plus, Settings, Sun } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useState, type ReactNode } from "react";
import { addClass } from "@/src/lib/actions";
import { gradeName, levelOf } from "@/src/lib/plan";
import { useClassList } from "@/src/lib/use-class-data";
import { useSchoolLevel } from "@/src/lib/use-school-level";
import { ClassFormDialog } from "./class-form-dialog";
import { LevelSelect } from "./level-select";
import { LogoMark } from "./logo";
import { SettingsDialog } from "./settings-dialog";

function toggleTheme() {
  const dark = document.documentElement.classList.toggle("dark");
  try {
    localStorage.setItem("theme", dark ? "dark" : "light");
  } catch {
    // Private browsing can block storage. The theme still changes for this visit.
  }
}

const boardButton =
  "inline-flex size-11 shrink-0 items-center justify-center rounded-md text-board-muted transition-colors duration-150 hover:bg-board-raised hover:text-board-ink";

/** The chalkboard: every class is one click away on a wide screen. On a phone it is a slim bar. */
export function AppShell({ children }: { children: ReactNode }) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const tools = (
    <div className="flex">
      <button type="button" className={boardButton} aria-label="Switch between light and dark" title="Light or dark" onClick={toggleTheme}>
        <Moon aria-hidden className="size-5 dark:hidden" />
        <Sun aria-hidden className="hidden size-5 dark:block" />
      </button>
      <button type="button" className={boardButton} aria-label="Settings and backup" title="Settings and backup" onClick={() => setSettingsOpen(true)}>
        <Settings aria-hidden className="size-5" />
      </button>
    </div>
  );

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-accent px-4 py-3 font-semibold text-on-accent focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Skip to content
      </a>
      <header className="on-board flex flex-col bg-board text-board-ink lg:sticky lg:top-0 lg:h-dvh lg:border-r lg:border-board-line">
        <div className="flex h-16 shrink-0 items-center justify-between pl-4 pr-2 lg:h-20 lg:pl-5">
          <Link href="/" className="flex min-h-11 items-center gap-2.5 rounded-md">
            <LogoMark />
            <span translate="no" className="text-2xl font-extrabold tracking-tight">Teach</span>
            <span className="sr-only">, all classes</span>
          </Link>
          <div className="flex items-center gap-1 lg:hidden">
            <SavedStatus short />
            {tools}
          </div>
        </div>
        <Suspense fallback={<div className="hidden flex-1 lg:block" />}>
          <ClassNav />
        </Suspense>
        <div className="hidden items-center justify-between border-t border-board-line py-2 pl-5 pr-2 lg:flex">
          <SavedStatus />
          {tools}
        </div>
      </header>
      <main id="main" className="mx-auto w-full min-w-0 max-w-[86rem] px-4 pb-24 pt-6 sm:px-8 lg:pt-8">
        {children}
      </main>
      {settingsOpen && <SettingsDialog onClose={() => setSettingsOpen(false)} />}
    </div>
  );
}

function SavedStatus({ short }: { short?: boolean }) {
  return (
    <p className="flex items-center gap-2 text-sm leading-tight text-board-muted">
      <span aria-hidden className="size-2 shrink-0 rounded-full bg-board-ink" />
      {short ? "Saved Locally" : <span>Offline Ready · <br />Saved Locally</span>}
    </p>
  );
}

function ClassNav() {
  const pathname = usePathname();
  const router = useRouter();
  const [level] = useSchoolLevel();
  const classes = useClassList()?.filter((c) => !level || levelOf(c.gradeLevel).id === level);
  const [adding, setAdding] = useState(false);
  const link = (active: boolean) =>
    `block rounded-md px-3 py-2 transition-colors duration-150 ${active ? "bg-board-raised text-board-ink" : "text-board-muted hover:bg-board-raised hover:text-board-ink"}`;

  return (
    <nav aria-label="Classes" className="hidden min-h-0 flex-1 flex-col px-2 lg:flex">
      <div className="mb-3 px-1">
        <LevelSelect id="level-board" labelClass="text-board-muted" className="bg-board-raised text-board-ink" />
      </div>
      <Link href="/" aria-current={pathname === "/" ? "page" : undefined} className={`${link(pathname === "/")} flex min-h-11 items-center font-semibold`}>
        All classes
      </Link>
      <ul className="mt-2 min-h-0 flex-1 space-y-0.5 overflow-y-auto overscroll-contain border-t border-board-line p-0.5 pt-2">
        {classes?.map((c) => {
          const active = pathname === `/class/${c.id}`;
          return (
            <li key={c.id}>
              <Link href={`/class/${c.id}`} aria-current={active ? "page" : undefined} className={link(active)}>
                <span className="block truncate font-semibold text-board-ink">{c.subject}</span>
                <span className="block truncate text-sm">{gradeName(c.gradeLevel)}, {c.section}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        onClick={() => setAdding(true)}
        className="my-3 flex min-h-11 items-center gap-2 rounded-md px-3 font-semibold text-board-ink transition-colors duration-150 hover:bg-board-raised"
      >
        <Plus aria-hidden className="size-5" /> Add class
      </button>
      {adding && (
        <ClassFormDialog
          onClose={() => setAdding(false)}
          onSave={async (input) => {
            const id = await addClass(input);
            setAdding(false);
            router.push(`/class/${id}?tab=learners`);
          }}
        />
      )}
    </nav>
  );
}
