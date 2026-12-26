"use client";

import { useEffect } from "react";

/** The cells of one visual column, headers included. Cells that span several columns are left out. */
function columnOf(cell: HTMLTableCellElement, table: HTMLTableElement) {
  const placed: { cell: HTMLTableCellElement; at: number }[] = [];
  for (const section of [table.tHead, ...table.tBodies]) {
    const busy: number[] = []; // for each column, how many more rows a cell from above still covers
    for (const row of section?.rows ?? []) {
      let at = 0;
      const next = busy.map((n) => Math.max(0, n - 1));
      for (const c of row.cells) {
        while (busy[at] > 0) at++;
        if (c.colSpan === 1) placed.push({ cell: c, at });
        for (let i = 0; i < c.colSpan; i++) next[at + i] = c.rowSpan - 1;
        at += c.colSpan;
      }
      busy.splice(0, Infinity, ...Array.from(next, (n) => n ?? 0));
    }
  }
  const found = placed.find((p) => p.cell === cell);
  return found ? placed.filter((p) => p.at === found.at).map((p) => p.cell) : [];
}

/**
 * Traces the column under the mouse in the grading tables, the ones with 'data-cross'. Lists only show
 * the row, and so do the names in a grading table. The row is plain CSS (globals.css). It sets an
 * attribute that React does not manage, so no table redraws while the mouse moves.
 */
export function HoverTrace() {
  useEffect(() => {
    let last: Element | null = null;
    let lit: HTMLElement[] = [];
    const onOver = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const cell = (event.target as Element).closest<HTMLTableCellElement>("[data-cross] tbody :is(td, th)");
      if (cell === last) return;
      last = cell;
      const table = cell?.closest("table");
      const next = cell?.tagName === "TD" && table ? columnOf(cell, table) : [];
      for (const c of lit) if (!next.includes(c as HTMLTableCellElement)) delete c.dataset.trace;
      for (const c of next) c.dataset.trace = "";
      lit = next;
    };
    document.addEventListener("pointerover", onOver);
    return () => {
      document.removeEventListener("pointerover", onOver);
      for (const c of lit) delete c.dataset.trace;
    };
  }, []);
  return null;
}
