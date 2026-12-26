"use client";

import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";

/** The places to the right of the section tabs and in a row under them. The workspace provides both. */
export const TabToolsPlace = createContext<{ beside: HTMLElement | null; below: HTMLElement | null }>({ beside: null, below: null });

/** Shows a section's own tabs, such as its terms, on the right of the section tabs, or 'below' them. The section keeps their state. */
export function TabTools({ below, children }: { below?: boolean; children: ReactNode }) {
  const places = useContext(TabToolsPlace);
  const place = below ? places.below : places.beside;
  return place && createPortal(children, place);
}
