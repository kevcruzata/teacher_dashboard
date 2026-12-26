import { useSyncExternalStore } from "react";
import { COLORS, type ColorId } from "./colors";

/** The color of the app. 'data-color' on 'html' picks a set in themes.css. Hunter green is the plain one. */
const KEY = "color";
const listeners = new Set<() => void>();

const current = (): ColorId => COLORS.find((c) => c.id === document.documentElement.dataset.color)?.id ?? "green";

/** The browser's own bar, on phones, takes the color of the toolbar. */
export function paintBrowserBar() {
  const color = getComputedStyle(document.documentElement).getPropertyValue("--surface").trim();
  for (const meta of document.querySelectorAll("meta[name=theme-color]")) meta.setAttribute("content", color);
}

export function setAppColor(id: ColorId) {
  if (id === "green") delete document.documentElement.dataset.color;
  else document.documentElement.dataset.color = id;
  paintBrowserBar();
  try {
    if (id === "green") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, id);
  } catch {
    // Private browsing can block storage. The color still changes for this visit.
  }
  listeners.forEach((tell) => tell());
}

const subscribe = (tell: () => void) => {
  listeners.add(tell);
  return () => void listeners.delete(tell);
};
export const useAppColor = () => useSyncExternalStore(subscribe, current, () => "green" as const);
