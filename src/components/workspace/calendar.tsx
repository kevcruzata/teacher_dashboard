"use client";

import { ChevronLeft, ChevronRight, PanelLeftClose } from "lucide-react";
import { useState, type KeyboardEvent } from "react";
import { dateLabel, isoDate } from "@/src/lib/format";
import { Button, IconButton } from "../ui";
import { Legend, swatch } from "./key";

const toDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};
export const isWeekend = (iso: string) => [0, 6].includes(toDate(iso).getDay());

export function shiftDate(iso: string, by: number): string {
  const date = toDate(iso);
  date.setDate(date.getDate() + by);
  return isoDate(date);
}

const shiftMonth = (month: string, by: number) => {
  const [y, m] = month.split("-").map(Number);
  return isoDate(new Date(y, m - 1 + by, 1)).slice(0, 7);
};
const KEYS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

/** One month at a time. A dot marks the days that have attendance. Days after today cannot be chosen, unless they have it. */
export function Calendar({ selected, today, recorded, onSelect, onHide }: {
  selected: string;
  today: string;
  recorded: Set<string>;
  onSelect: (date: string) => void;
  /** For the button that only shows when the calendar is beside the list. */
  onHide: () => void;
}) {
  const [view, setView] = useState({ month: selected.slice(0, 7), of: selected });
  // Another day was chosen outside the calendar, so follow it.
  if (view.of !== selected) setView({ month: selected.slice(0, 7), of: selected });
  const { month } = view;
  const turn = (by: number) => setView({ month: shiftMonth(month, by), of: selected });

  const last = [...recorded].reduce((a, b) => (a > b ? a : b), today);
  const first = toDate(`${month}-01`);
  const length = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const days = Array.from({ length }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
  // Tab reaches one day, then the arrow keys move between days.
  const entry = days.includes(selected) ? selected : days[0];

  function onKey(event: KeyboardEvent<HTMLDivElement>) {
    const by = KEYS[event.key];
    const from = (event.target as HTMLElement).dataset.date;
    if (!by || !from) return;
    event.preventDefault();
    event.currentTarget.querySelector<HTMLElement>(`[data-date="${shiftDate(from, by)}"]:enabled`)?.focus();
  }

  return (
    <section aria-label="Calendar" className="rounded-lg border border-line bg-surface p-4 shadow-card">
      <div className="mb-2 flex items-center justify-between">
        <h2 aria-live="polite" className="pl-2 text-lg font-bold">{first.toLocaleDateString("en-PH", { month: "long", year: "numeric" })}</h2>
        <div className="flex">
          <IconButton label="Previous month" onClick={() => turn(-1)}><ChevronLeft aria-hidden className="size-5" /></IconButton>
          <IconButton label="Next month" disabled={month >= last.slice(0, 7)} onClick={() => turn(1)}><ChevronRight aria-hidden className="size-5" /></IconButton>
          <IconButton id="hide-calendar" label="Hide calendar" className="hidden! @4xl:inline-flex!" onClick={onHide}><PanelLeftClose aria-hidden className="size-5" /></IconButton>
        </div>
      </div>
      <div aria-hidden className="grid grid-cols-7 text-center text-sm font-semibold text-muted">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <span key={d} className="py-1.5">{d}</span>)}
      </div>
      <div role="group" aria-label="Days" onKeyDown={onKey} className="grid grid-cols-7 gap-y-1">
        {days.map((date, i) => {
          const has = recorded.has(date);
          const isSelected = date === selected;
          return (
            <button
              key={date} type="button" data-date={date} disabled={date > today && !has}
              tabIndex={date === entry ? 0 : -1}
              aria-pressed={isSelected}
              aria-current={date === today ? "date" : undefined}
              aria-label={`${dateLabel(date, "long")}${has ? ", recorded" : ""}`}
              onClick={() => onSelect(date)}
              style={i === 0 ? { gridColumnStart: first.getDay() + 1 } : undefined}
              className={`relative mx-auto flex h-11 w-full max-w-11 items-center justify-center rounded-md tabular-nums transition-colors duration-150 disabled:cursor-not-allowed disabled:text-line-strong ${
                isSelected
                  ? "bg-accent font-bold text-on-accent shadow-raised"
                  : `enabled:hover:bg-shade ${has ? "font-bold" : ""} ${date === today ? "bg-shade font-bold" : ""} ${isWeekend(date) && !has ? "text-muted" : ""}`
              }`}
            >
              {i + 1}
              {has && <span aria-hidden className={`absolute bottom-1.5 size-1.5 rounded-full ${isSelected ? "bg-on-accent" : "bg-accent"}`} />}
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex min-h-11 items-center justify-between gap-3 border-t border-line pl-2 pt-3">
        <Legend className="" items={[swatch("var(--accent)", "Attendance recorded", "dot")]} />
        <Button disabled={selected === today} onClick={() => onSelect(today)}>Today</Button>
      </div>
    </section>
  );
}
