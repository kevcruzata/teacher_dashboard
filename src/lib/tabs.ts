import { useSyncExternalStore } from "react";

/** The classes that are open side by side, each with the section it was left on. Every browser window has its own list. */
export interface ClassTab { id: string; search: string }

const KEY = "open-classes";
const NONE: ClassTab[] = [];
const listeners = new Set<() => void>();
let tabs: ClassTab[] | null = null;
/** Opened since the page loaded. Only these slide up, so a reload does not move every tab. */
export const newTabs = new Set<string>();
/** Sliding down. They leave the list when they are out of sight. */
const closing = new Set<string>();

function read(): ClassTab[] {
  if (tabs) return tabs;
  try {
    const kept: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? "[]");
    tabs = Array.isArray(kept) ? kept.filter((t): t is ClassTab => typeof t?.id === "string" && typeof t?.search === "string") : [];
  } catch {
    tabs = [];
  }
  return tabs;
}

function write(next: ClassTab[]) {
  tabs = next;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private browsing can block storage. The tabs still work until the page is reloaded.
  }
  listeners.forEach((tell) => tell());
}

const subscribe = (tell: () => void) => {
  listeners.add(tell);
  return () => void listeners.delete(tell);
};
export const useTabs = () => useSyncExternalStore(subscribe, read, () => NONE);
export const openTabs = () => read().filter((t) => !closing.has(t.id));
export const tabHref = (tab: ClassTab) => `/class/${tab.id}${tab.search}`;

/** Adds a class at the end. One that is already open stays where it is, and 'search' is where it comes back to. */
export function openTab(id: string, search?: string) {
  closing.delete(id); // opened again while it was on its way out
  const now = read().find((t) => t.id === id);
  if (!now) newTabs.add(id);
  if (now && (search === undefined || now.search === search)) return;
  write(now ? read().map((t) => (t === now ? { id, search: search! } : t)) : [...read(), { id, search: search ?? "" }]);
}

/**
 * Takes a tab off the list once it had the time to slide down, while the others move up beside it.
 * The slide is only for show: the tab also goes when the browser cannot play it, and a second click removes it at once.
 */
export function slideTabOut(id: string) {
  const tab = document.querySelector<HTMLElement>(`[data-tab="${id}"]`);
  if (closing.has(id) || !tab || matchMedia("(prefers-reduced-motion: reduce)").matches) {
    closing.delete(id);
    removeTabs([id]);
    return;
  }
  closing.add(id);
  const played: Animation[] = [];
  try {
    const width = `${tab.offsetWidth}px`;
    played.push(
      tab.animate({ translate: ["0 0", "0 120%"] }, { duration: 200, easing: "ease-in", fill: "forwards" }),
      tab.animate(
        [{ minWidth: width, maxWidth: width, marginRight: "0" }, { minWidth: "0", maxWidth: "0", marginRight: "-0.5rem" }],
        { delay: 140, duration: 180, easing: "ease-out", fill: "both" },
      ),
    );
  } catch {
    // Without the slide the tab just disappears.
  }
  setTimeout(() => {
    if (closing.delete(id)) removeTabs([id]);
    else played.forEach((a) => a.cancel()); // opened again in the meantime
  }, 320);
}

export const removeTabs = (ids: string[]) => {
  ids.forEach((id) => newTabs.delete(id));
  if (read().some((t) => ids.includes(t.id))) write(read().filter((t) => !ids.includes(t.id)));
};
