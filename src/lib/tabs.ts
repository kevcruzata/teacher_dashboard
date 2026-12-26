import { useSyncExternalStore } from "react";

/** The classes that are open side by side, each with the section it was left on. Every browser window has its own list. */
export interface ClassTab { id: string; search: string }

const KEY = "open-classes";
const NONE: ClassTab[] = [];
const listeners = new Set<() => void>();
let tabs: ClassTab[] | null = null;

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
export const openTabs = read;
export const tabHref = (tab: ClassTab) => `/class/${tab.id}${tab.search}`;

/** Adds a class at the end. One that is already open stays where it is, and 'search' is where it comes back to. */
export function openTab(id: string, search?: string) {
  const now = read().find((t) => t.id === id);
  if (now && (search === undefined || now.search === search)) return;
  write(now ? read().map((t) => (t === now ? { id, search: search! } : t)) : [...read(), { id, search: search ?? "" }]);
}

export const removeTabs = (ids: string[]) => {
  if (read().some((t) => ids.includes(t.id))) write(read().filter((t) => !ids.includes(t.id)));
};
