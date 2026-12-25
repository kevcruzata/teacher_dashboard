"use client";

import { useState, type FocusEvent, type MouseEvent } from "react";

/**
 * Lights up the row and column being edited, like crosshairs. Put 'crossProps' on the table, 'data-c'
 * on every cell of a column, and 'crossStyle' next to the table. The row part is plain CSS (globals.css).
 * One style rule changes per move, so the rows themselves never redraw.
 */
export function useCross(name: string) {
  const [column, setColumn] = useState<string | null>(null);
  return {
    crossProps: {
      "data-cross": name,
      onFocus: (event: FocusEvent<HTMLTableElement>) =>
        setColumn((event.target as HTMLElement).closest<HTMLElement>("tbody [data-c], thead td[data-c]")?.dataset.c ?? null),
      onBlur: () => setColumn(null),
      // A row can be taller than its input: a click beside the number counts too.
      onClick: (event: MouseEvent<HTMLTableElement>) => {
        if (event.target instanceof HTMLTableCellElement) event.target.querySelector<HTMLInputElement>("input:enabled")?.focus();
      },
    },
    crossStyle: column && (
      <style>{`@layer base {
        [data-cross="${name}"] td[data-c="${column}"] { background-color: var(--cross) !important; }
        [data-cross="${name}"] th[data-c="${column}"] { background-color: var(--accent) !important; color: var(--on-accent) !important; }
      }`}</style>
    ),
  };
}
