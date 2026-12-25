import { useSyncExternalStore } from "react";

const PREFIX = "legend:";
const listeners = new Set<() => void>();
/** What was chosen on this visit. Also covers browsers that block storage. */
const chosen = new Map<string, boolean>();

function isShown(id: string) {
  const now = chosen.get(id);
  if (now !== undefined) return now;
  try {
    return localStorage.getItem(PREFIX + id) !== "hidden";
  } catch {
    return true;
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Each legend remembers on this device whether it is hidden. */
export function useLegend(id: string) {
  const shown = useSyncExternalStore(subscribe, () => isShown(id), () => true);
  const show = (next: boolean) => {
    chosen.set(id, next);
    try {
      if (next) localStorage.removeItem(PREFIX + id);
      else localStorage.setItem(PREFIX + id, "hidden");
    } catch {
      // Private browsing can block storage. It still changes for this visit.
    }
    listeners.forEach((l) => l());
  };
  return [shown, show] as const;
}

/** Back to how a first visit looks. */
export function showAllLegends() {
  chosen.clear();
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith(PREFIX)) localStorage.removeItem(key);
  } catch {
    // Nothing was stored, so there is nothing to clear.
  }
  listeners.forEach((l) => l());
}
