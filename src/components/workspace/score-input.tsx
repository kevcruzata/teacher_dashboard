"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";
import { useReverts } from "@/src/lib/draft";

/** Enter and the up/down arrows move through a column, like a spreadsheet. */
function moveInColumn(event: KeyboardEvent<HTMLInputElement>) {
  const step = event.key === "ArrowDown" || event.key === "Enter" ? 1 : event.key === "ArrowUp" ? -1 : 0;
  if (!step) return;
  event.preventDefault();
  const input = event.currentTarget;
  const column = [
    ...(input.closest("table")?.querySelectorAll<HTMLInputElement>(`input[data-col="${input.dataset.col}"]:enabled`) ?? []),
  ];
  const next = column[column.indexOf(input) + step];
  next?.focus();
  next?.select();
}

/**
 * Takes over every valid keystroke. An invalid entry stays visible with a warning and is never
 * saved: the cell keeps the value it had before, so typing '55' over 50 does not leave a '5' behind.
 */
export function ScoreInput({
  value,
  check,
  onSave,
  label,
  column,
  disabled,
  strong,
}: {
  value: number | null;
  /** Returns a warning, or null when the number is fine. null = the cell was emptied. */
  check: (next: number | null) => string | null;
  onSave: (next: number | null) => void;
  label: string;
  column: string;
  disabled?: boolean;
  strong?: boolean;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  /** Just clicked or reached: the whole cell is highlighted, and typing replaces what is in it. */
  const [fresh, setFresh] = useState(false);
  const before = useRef(value);
  const id = useId();
  const reverts = useReverts();
  const [seen, setSeen] = useState(reverts);
  if (seen !== reverts) {
    setSeen(reverts);
    setDraft(null);
  }

  const parse = (text: string) => (text.trim() === "" ? null : Number(text));
  const warn = (text: string) => {
    const next = parse(text);
    if (next !== null && Number.isNaN(next)) return "Numbers only.";
    if (next !== null && next < 0) return "Scores cannot be negative.";
    return check(next);
  };
  const warning = draft === null ? null : warn(draft);

  // The saved value caught up with what was typed, so show the saved one again.
  if (draft !== null && !focused && !warning && parse(draft) === value) setDraft(null);

  return (
    <div className="relative">
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        aria-label={label}
        aria-invalid={warning ? true : undefined}
        aria-describedby={warning ? id : undefined}
        data-col={column}
        disabled={disabled}
        value={draft ?? value ?? ""}
        onFocus={(event) => {
          before.current = value;
          setFocused(true);
          setFresh(true);
          event.target.select();
        }}
        onBlur={() => {
          setFocused(false);
          setFresh(false);
          // An emptied cell shows what is saved. That can be a number counted elsewhere, like days present.
          if (draft?.trim() === "") setDraft(null);
        }}
        onClick={(event) => {
          // The browser moves the cursor after this event, which would drop the mark. The left and right keys place the cursor.
          const input = event.currentTarget;
          const text = input.value;
          setFresh(true);
          // Not when a key was faster: the next digit would replace the first.
          setTimeout(() => document.activeElement === input && input.value === text && input.select());
        }}
        onKeyDown={(event) => {
          if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) setFresh(false);
          moveInColumn(event);
        }}
        data-fresh={fresh || undefined}
        onChange={(event) => {
          const text = event.target.value;
          if (draft === null) before.current = value;
          setDraft(text);
          setFresh(false);
          onSave(warn(text) ? before.current : parse(text));
        }}
        className={`block h-11 w-full min-w-14 scroll-mb-20 scroll-ml-40 bg-transparent text-center text-base tabular-nums sm:scroll-mx-76 focus-visible:outline-none disabled:cursor-not-allowed ${
          strong ? "font-bold" : ""
        } ${warning ? "bg-coral-soft! text-coral" : disabled ? "bg-sunken" : value === null && draft === null ? (strong ? "bg-surface" : "bg-amber-soft hover:bg-shade") : "hover:bg-shade"}`}
      />
      {warning && (
        <p
          id={id}
          role="alert"
          className={`absolute left-1/2 top-full z-20 mt-1 w-44 -translate-x-1/2 rounded-md border border-coral bg-surface px-3 py-2 text-left text-sm font-medium text-coral shadow-float ${focused ? "" : "sr-only"}`}
        >
          {warning} Not saved.
        </p>
      )}
    </div>
  );
}
