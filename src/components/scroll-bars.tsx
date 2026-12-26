"use client";

import { useEffect } from "react";

const STAYS = 900; // milliseconds after the last movement

/** Marks a list while it scrolls. The styles show the scrollbar of a '.cut-y' list only then. */
export function ScrollBars() {
  useEffect(() => {
    const timers = new Map<HTMLElement, number>();
    const mark = ({ target }: Event) => {
      if (!(target instanceof HTMLElement) || !target.classList.contains("cut-y")) return;
      target.dataset.scrolling = "";
      clearTimeout(timers.get(target));
      timers.set(target, window.setTimeout(() => {
        delete target.dataset.scrolling;
        timers.delete(target);
      }, STAYS));
    };
    document.addEventListener("scroll", mark, { capture: true, passive: true });
    return () => {
      document.removeEventListener("scroll", mark, { capture: true });
      for (const [list, timer] of timers) {
        clearTimeout(timer);
        delete list.dataset.scrolling;
      }
    };
  }, []);
  return null;
}
