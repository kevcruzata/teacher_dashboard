"use client";

import { useEffect, useLayoutEffect, useRef, type KeyboardEvent, type PointerEvent } from "react";

interface Drag {
  index: number;
  target: number;
  rows: HTMLElement[];
  tops: number[];
  height: number;
  startY: number;
  y: number;
  frame: number;
}

/**
 * Drag to reorder a list, with a mouse, a pen or a finger. Give each row 'data-row' and spread
 * 'handleProps(index, id)' on its handle. The other rows step aside through styles, without redrawing.
 * On the keyboard, the up and down arrows on a handle move its row.
 */
export function useDragOrder(ids: string[], onMove: (from: number, to: number) => Promise<void>) {
  const drag = useRef<Drag | null>(null);
  const settling = useRef<HTMLElement[]>([]);
  const refocus = useRef<string | null>(null);
  const order = ids.join();

  // The new order is on screen, so the styles that showed it in advance can go.
  useLayoutEffect(() => {
    for (const row of settling.current) row.removeAttribute("style");
    settling.current = [];
    if (refocus.current) document.querySelector<HTMLElement>(`[data-handle="${refocus.current}"]`)?.focus();
    refocus.current = null;
  }, [order]);

  function paint() {
    const d = drag.current;
    if (!d) return;
    const offset = d.y + window.scrollY - d.startY;
    const first = d.tops[0] - d.tops[d.index];
    const last = d.tops[d.tops.length - 1] - d.tops[d.index];
    const moved = Math.max(first - 12, Math.min(last + 12, offset));
    // The place whose top is closest to where the row is held.
    const top = d.tops[d.index] + moved;
    d.target = d.tops.reduce((best, t, i) => (Math.abs(t - top) < Math.abs(d.tops[best] - top) ? i : best), 0);
    d.rows.forEach((row, i) => {
      const aside = i > d.index && i <= d.target ? -d.height : i < d.index && i >= d.target ? d.height : 0;
      row.style.translate = `0 ${i === d.index ? moved : aside}px`;
    });
  }

  function scrollNearEdge() {
    const d = drag.current;
    if (!d) return;
    const edge = 90;
    const speed = d.y < edge + 60 ? d.y - edge - 60 : d.y > innerHeight - edge ? d.y - innerHeight + edge : 0;
    if (speed) {
      window.scrollBy(0, Math.max(-14, Math.min(14, speed / 5)));
      paint();
    }
    d.frame = requestAnimationFrame(scrollNearEdge);
  }

  async function finish(keep: boolean) {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    cancelAnimationFrame(d.frame);
    const row = d.rows[d.index];
    const target = keep ? d.target : d.index;
    row.style.transition = ""; // glide into place
    row.style.translate = `0 ${d.tops[target] - d.tops[d.index] + (target > d.index ? d.rows[target].offsetHeight - d.height : 0)}px`;
    delete row.dataset.dragging;
    if (target === d.index) {
      for (const other of d.rows) other.style.translate = "";
      return;
    }
    await new Promise((done) => setTimeout(done, 180));
    for (const other of d.rows) other.style.transition = "none";
    settling.current = d.rows;
    await onMove(d.index, target);
  }

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => event.key === "Escape" && finish(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (index: number, id: string) => ({
    "data-handle": id,
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      const row = event.currentTarget.closest<HTMLElement>("[data-row]");
      if (event.button !== 0 || !row?.parentElement || drag.current || settling.current.length) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      const rows = [...row.parentElement.querySelectorAll<HTMLElement>(":scope > [data-row]")];
      drag.current = {
        index, target: index, rows, tops: rows.map((r) => r.offsetTop), height: row.offsetHeight,
        startY: event.clientY + window.scrollY, y: event.clientY, frame: requestAnimationFrame(scrollNearEdge),
      };
      row.dataset.dragging = "";
      row.style.transition = "none";
    },
    onPointerMove: (event: PointerEvent) => {
      if (!drag.current) return;
      drag.current.y = event.clientY;
      paint();
    },
    onPointerUp: () => finish(true),
    onPointerCancel: () => finish(false),
    onKeyDown: (event: KeyboardEvent) => {
      const step = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
      if (!step) return;
      event.preventDefault();
      if (!ids[index + step] || drag.current) return;
      refocus.current = id; // the row moves in the page, which can drop the focus
      onMove(index, index + step);
    },
  });
}
