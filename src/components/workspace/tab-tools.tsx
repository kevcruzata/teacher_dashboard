"use client";

import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";

/** The place to the right of the section tabs. The workspace provides it. */
export const TabToolsPlace = createContext<HTMLElement | null>(null);

/** Shows a section's own tabs, such as its terms, on the right of the section tabs. The section keeps their state. */
export function TabTools({ children }: { children: ReactNode }) {
  const place = useContext(TabToolsPlace);
  return place && createPortal(children, place);
}
