"use client";

import { PanelLeftClose, Plus } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { addClass } from "@/src/lib/actions";
import { gradeName, levelOf } from "@/src/lib/plan";
import { paintBrowserBar } from "@/src/lib/app-color";
import { useClassList } from "@/src/lib/use-class-data";
import { useSchoolLevel } from "@/src/lib/use-school-level";
import { ClassFormDialog } from "./class-form-dialog";
import { ClassTabs } from "./class-tabs";
import { ContextMenu } from "./context-menu";
import { HoverLabel } from "./hover-label";
import { HoverTrace } from "./hover-trace";
import { ScrollBars } from "./scroll-bars";
import { LevelSelect } from "./level-select";
import { LeaveGuard } from "./leave-guard";
import { APP_NAME, LogoMark } from "./logo";
import { LiquidMark } from "./liquid";
import { ProfilesDialog } from "./profile-dialog";
import { Ripple } from "./ripple";
import { SettingsDialog } from "./settings-dialog";
import { boardButton, showSidebar, SidebarTools, Toolbar, type NoteState } from "./toolbar";

/** The sidebar is for wide screens. When it is hidden, or there is no room for it, the toolbar has the same controls. */
export function AppShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [dialog, setDialog] = useState<"settings" | "add" | "profile" | null>(null);
  const noteState: NoteState = useState<NoteState[0]>(null);
  const add = () => setDialog("add");
  useEffect(paintBrowserBar, []);

  return (
    <div className="min-h-dvh board:grid board:grid-cols-[16rem_minmax(0,1fr)]">
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-accent px-4 py-3 font-semibold text-on-accent focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Skip to content
      </a>
      <aside aria-label="Sidebar" className="shell-board sticky top-0 z-30 hidden h-dvh flex-col bg-surface text-ink shadow-beside board:flex">
        <div className="flex h-20 shrink-0 items-center justify-between pl-4 pr-1.5">
          <Link href="/" className="flex min-h-11 min-w-11 items-center rounded-md">
            <LogoMark className="size-12" />
            <span translate="no" className="sr-only">{APP_NAME}</span>
            <span className="sr-only">, all classes</span>
          </Link>
          <button id="hide-sidebar" type="button" aria-label="Hide sidebar" data-label="Hide sidebar" onClick={() => showSidebar(false)} className={boardButton}>
            <PanelLeftClose aria-hidden className="size-5" />
          </button>
        </div>
        <Suspense>
          <ClassNav onAdd={add} />
          <SidebarTools onProfile={() => setDialog("profile")} onSettings={() => setDialog("settings")} noteState={noteState} />
        </Suspense>
      </aside>
      <div className="shell-page relative min-h-dvh min-w-0 overflow-clip">
        <Suspense fallback={<div className="h-28 bg-surface lg:h-16 board:hidden" />}>
          <Toolbar onAdd={add} onSettings={() => setDialog("settings")} noteState={noteState} />
        </Suspense>
        <Suspense><ClassTabs /></Suspense>
        <main id="main" className="mx-auto w-full min-w-0 max-w-[86rem] lg:max-w-[110rem] board:max-w-[86rem] px-4 pb-24 pt-6 sm:px-8 sm:pointer-fine:pr-4 board:pt-8">
          {children}
        </main>
      </div>
      <Suspense><LeaveGuard /></Suspense>
      <Suspense><ContextMenu onAdd={add} onSettings={() => setDialog("settings")} noteState={noteState} /></Suspense>
      <HoverLabel />
      <HoverTrace />
      <ScrollBars />
      <Ripple />
      {dialog === "settings" && <SettingsDialog onClose={() => setDialog(null)} onProfile={() => setDialog("profile")} />}
      {dialog === "profile" && <ProfilesDialog onClose={() => setDialog(null)} />}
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
    </div>
  );
}

function ClassNav({ onAdd }: { onAdd: () => void }) {
  const pathname = usePathname();
  const [level] = useSchoolLevel();
  const classes = useClassList()?.filter((c) => !level || levelOf(c.gradeLevel).id === level);
  // Keep the open class in view when the list is longer than the sidebar.
  const list = useRef<HTMLUListElement>(null);
  const ready = !!classes;
  useEffect(() => {
    const box = list.current;
    const open = box?.querySelector<HTMLElement>("[aria-current=page]");
    if (!box || !open) return;
    const [outer, inner] = [box.getBoundingClientRect(), open.getBoundingClientRect()];
    if (inner.top < outer.top) box.scrollTop -= outer.top - inner.top + 8;
    else if (inner.bottom > outer.bottom) box.scrollTop += inner.bottom - outer.bottom + 8;
  }, [pathname, ready]);
  const link = (active: boolean) =>
    `block rounded-md px-3 py-2 transition-colors duration-150 ${active ? "bg-shade text-ink" : "text-muted hover:bg-shade hover:text-ink"}`;

  return (
    <nav aria-label="Classes" className="flex min-h-0 flex-1 flex-col px-4">
      <button
        type="button"
        onClick={onAdd}
        className="mb-6 flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-md bg-accent px-3 text-lg font-bold text-on-accent shadow-raised hover:bg-accent-hover"
      >
        <Plus aria-hidden className="size-5" strokeWidth={2.75} /> Add class
      </button>
      <div className="mb-4">
        <LevelSelect id="level-board" labelClass="text-muted" className="bg-field text-ink shadow-field hover:bg-shade" />
      </div>
      <Link href="/" aria-current={pathname === "/" ? "page" : undefined} className={`${link(pathname === "/")} flex min-h-11 items-center font-semibold`}>
        All classes
      </Link>
      {/* The scrollbar stands in the side margin, so the rows have a width of their own: with or without it, they end where the buttons do. */}
      <ul ref={list} className="board-scroll cut-y [--cut-left:0.25rem] relative -ml-1 -mr-4 min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain py-2 pl-1">
        <LiquidMark as="li" active="[aria-current=page]" watch={`${pathname}:${classes?.map((c) => c.id)}`} className="rounded-md bg-shade" />
        {classes?.map((c) => {
          const active = pathname === `/class/${c.id}`;
          return (
            <li key={c.id} className="w-[13.9375rem]">
              <Link href={`/class/${c.id}`} aria-current={active ? "page" : undefined} className={`relative ${link(active)} ${active ? "bg-transparent!" : ""}`}>
                <span className="block truncate font-semibold text-ink">{c.subject}</span>
                <span className="block truncate text-sm">{gradeName(c.gradeLevel)}, {c.section}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
