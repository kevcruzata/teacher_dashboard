"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { useDraft } from "@/src/lib/draft";
import { gradeName } from "@/src/lib/plan";
import { newTabs, openTab, tabHref, useTabs } from "@/src/lib/tabs";
import { useClassList } from "@/src/lib/use-class-data";
import { closeClass } from "./leave-guard";

/** Every class that was opened, side by side. Each keeps its section, its undo steps and its unsaved changes until it is closed. */
export function ClassTabs() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const classes = useClassList();
  const tabs = useTabs();
  const { unsaved } = useDraft();
  const strip = useRef<HTMLUListElement>(null);

  const openId = pathname.startsWith("/class/") ? pathname.split("/")[2] : "";
  const known = classes?.some((c) => c.id === openId);
  useEffect(() => {
    if (known) openTab(openId, search ? `?${search}` : "");
  }, [known, openId, search]);

  const shown = tabs.flatMap((tab) => {
    const cls = classes?.find((c) => c.id === tab.id);
    return cls ? [{ tab, cls }] : [];
  });

  // Keep the open one in view when there are more than fit.
  const count = shown.length;
  useEffect(() => {
    const box = strip.current;
    const open = box?.querySelector<HTMLElement>("[data-open]");
    if (!box || !open) return;
    const [outer, inner] = [box.getBoundingClientRect(), open.getBoundingClientRect()];
    if (inner.left < outer.left) box.scrollLeft -= outer.left - inner.left + 16;
    else if (inner.right > outer.right) box.scrollLeft += inner.right - outer.right + 16;
  }, [openId, count]);

  if (count === 0) return null;
  return (
    <nav aria-label="Open classes" className="class-tabs relative z-26 bg-surface shadow-below">
      <span aria-hidden className="inner-corner hidden board:block" />
      <ul ref={strip} className="board-scroll cut-x [--cut-gap:0.5rem] [--cut-height:3.5rem] [--cut-side:0.5rem] [--cut-top:0.5rem] flex gap-2 overflow-x-auto px-4 py-2 sm:px-8 sm:pointer-fine:pr-4">
        {shown.map(({ tab, cls }) => {
          const isOpen = tab.id === openId;
          const name = `${cls.subject}, ${gradeName(cls.gradeLevel)} ${cls.section}`;
          const isUnsaved = unsaved.includes(tab.id);
          return (
            <li
              key={tab.id} data-tab={tab.id} data-new={newTabs.has(tab.id) || undefined} data-open={isOpen || undefined}
              onAuxClick={(event) => {
                if (event.button !== 1) return;
                event.preventDefault(); // the middle button closes a tab, as in a browser
                closeClass(tab.id);
              }}
              className={`relative flex min-w-40 max-w-60 flex-1 items-center rounded-md transition-colors duration-150 ${
                isOpen ? "bg-shade text-ink shadow-raised" : "bg-sunken text-muted hover:bg-field hover:text-ink"
              }`}
            >
              <Link
                href={tabHref(tab)} prefetch={false} aria-current={isOpen ? "page" : undefined}
                className="min-w-0 flex-1 rounded-md py-1.5 pl-3 focus-visible:-outline-offset-2"
              >
                <span className="flex items-center gap-2 font-semibold">
                  <span className="truncate">{cls.subject}</span>
                  {isUnsaved && <span title="Changes not saved yet" className="size-2 shrink-0 rounded-full bg-solid-amber"><span className="sr-only">, not saved</span></span>}
                </span>
                <span className="block truncate text-sm">{gradeName(cls.gradeLevel)}, {cls.section}</span>
              </Link>
              <button
                type="button" aria-label={`Close ${name}`} data-label="Close tab" onClick={() => closeClass(tab.id)}
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-md hover:text-coral focus-visible:-outline-offset-2"
              >
                <X aria-hidden className="size-4" />
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
