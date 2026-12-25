"use client";

import { useSyncExternalStore } from "react";
import { SCHOOL_LEVELS, type SchoolLevel } from "./plan";

const KEY = "school-level";
const listeners = new Set<() => void>();
let memory: string | null = null; // used when the browser blocks storage

function read(): SchoolLevel | null {
  let saved = memory;
  try {
    saved = localStorage.getItem(KEY) ?? memory;
  } catch {}
  return SCHOOL_LEVELS.some((l) => l.id === saved) ? (saved as SchoolLevel) : null;
}

function save(next: SchoolLevel | null) {
  memory = next;
  try {
    if (next) localStorage.setItem(KEY, next);
    else localStorage.removeItem(KEY);
  } catch {}
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** The school level chosen for the whole app. Null means every level. */
export const useSchoolLevel = () => [useSyncExternalStore(subscribe, read, () => null), save] as const;
