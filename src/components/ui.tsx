"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { useReverts } from "@/src/lib/draft";
import { InfoTip } from "./info-tip";
import { LiquidMark } from "./liquid";

/** Solid and borderless. Emphasis comes from the shade: green, then grey-green, then none. */
const BUTTONS = {
  primary: "bg-accent text-on-accent shadow-raised enabled:hover:bg-accent-hover",
  secondary: "bg-shade text-ink enabled:hover:bg-shade-hover",
  quiet: "text-ink enabled:hover:bg-shade",
  danger: "bg-solid-coral text-on-coral shadow-raised enabled:hover:brightness-90",
};

export function Button({
  variant = "secondary",
  className = "",
  ...props
}: ComponentProps<"button"> & { variant?: keyof typeof BUTTONS }) {
  return (
    <button
      type="button"
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 text-base font-semibold disabled:cursor-not-allowed disabled:bg-disabled disabled:text-on-disabled disabled:shadow-none ${BUTTONS[variant]} ${className}`}
      {...props}
    />
  );
}

/** 'text' is the short word shown on hover. Without it, the whole label shows. */
export function IconButton({ label, text = label, className = "", ...props }: ComponentProps<"button"> & { label: string; text?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      data-label={text}
      className={`inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted transition-colors duration-150 enabled:hover:bg-shade enabled:hover:text-ink disabled:cursor-not-allowed disabled:text-line-strong ${className}`}
      {...props}
    />
  );
}

/** For an IconButton that moves something to the trash. */
export const trashTone = "text-coral! enabled:hover:bg-solid-coral! enabled:hover:text-on-coral!";

export const inputClass =
  "min-h-11 w-full rounded-md bg-field px-3 text-base text-ink shadow-field transition-colors placeholder:text-muted hover:bg-shade focus-visible:outline-offset-0 disabled:bg-disabled disabled:shadow-none disabled:text-on-disabled";

/** A label tied to one control. The child receives the id, so clicking the label focuses it. */
export function Field({
  label,
  hint,
  error,
  className = "",
  children,
}: {
  label: string;
  hint?: ReactNode;
  error?: string;
  className?: string;
  children: (props: { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean }) => ReactNode;
}) {
  const id = useId();
  const optional = hint === "Optional"; // one word, so it stands beside the label
  const note = error ?? (optional ? undefined : hint);
  return (
    <div className={className}>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="font-semibold">{label}</label>
        {optional && <span id={`${id}-note`} className="text-sm text-muted">Optional</span>}
      </div>
      {children({ id, "aria-describedby": note || optional ? `${id}-note` : undefined, "aria-invalid": error ? true : undefined })}
      {note && (
        <p id={optional ? undefined : `${id}-note`} className={`mt-1.5 text-sm ${error ? "text-coral" : "text-muted"}`}>
          {note}
        </p>
      )}
    </div>
  );
}

/** Native modal dialog: traps focus and closes with Escape. Render it only while open. */
export function Dialog({
  title,
  onClose,
  children,
  className = "max-w-lg",
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    // A scrollbar takes its room from the right side only while there is one, and not every browser can reserve it.
    const measure = () => dialog.style.setProperty("--bar", `${dialog.offsetWidth - dialog.clientWidth}px`);
    measure();
    const resized = new ResizeObserver(measure);
    resized.observe(dialog);
    for (const child of dialog.children) resized.observe(child);
    return () => {
      resized.disconnect();
      dialog.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className={`fade-below m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] scroll-pt-20 overflow-y-auto overscroll-contain rounded-lg bg-surface p-0 text-ink shadow-float ${className}`}
    >
      {/* Stays in view, so a long dialog can be closed from anywhere. */}
      <div className="sticky top-0 z-20 flex items-center justify-between gap-4 bg-surface py-3 shadow-edge pl-6 pr-3">
        <h2 id={id} className="text-xl font-bold">
          {title}
        </h2>
        <IconButton label="Close" text="Close" onClick={onClose}>
          <X aria-hidden className="size-5" />
        </IconButton>
      </div>
      <div className="px-6 pb-6 pt-4 pr-[calc(1.5rem-var(--bar,0px))]">{children}</div>
    </dialog>
  );
}

export function ConfirmDialog({
  title,
  confirmLabel,
  onConfirm,
  onClose,
  children,
}: {
  title: string;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Dialog title={title} onClose={onClose} className="max-w-md">
      <div className="text-muted">{children}</div>
      <div className="mt-8 flex flex-wrap justify-end gap-3">
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="danger" onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </Dialog>
  );
}

const TONES = {
  amber: "bg-solid-amber text-on-amber",
  coral: "bg-solid-coral text-on-coral",
  green: "bg-part-g text-on-part", // good news stays green, whatever the color of the app is
  neutral: "bg-shade text-ink",
};

export function Badge({ tone, children }: { tone: keyof typeof TONES; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-sm font-semibold ${TONES[tone]}`}>
      {children}
    </span>
  );
}

/** How many, in a circle. 'shade' is for plain backgrounds. */
export const Count = ({ n, tone = "surface" }: { n: number; tone?: "surface" | "shade" }) => (
  <span className={`inline-flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full px-1.5 align-middle text-sm font-bold tabular-nums leading-none text-ink ${tone === "shade" ? "bg-shade" : "bg-surface"}`}>{n}</span>
);

/** A native dropdown. Keeps an unknown saved value visible as 'Choose…' so it is not lost silently. */
export function SelectField({
  label, value, options, hint, error, disabled, className, onChange,
}: {
  label: string;
  value?: string;
  options: (string | { value: string; label: string })[];
  hint?: ReactNode;
  error?: string;
  disabled?: boolean;
  className?: string;
  onChange: (value: string) => void;
}) {
  const items = options.map((o) => (typeof o === "string" ? { value: o, label: o } : o));
  return (
    <Field label={label} hint={hint} error={error} className={className}>
      {(p) => (
        <select
          {...p}
          disabled={disabled}
          className={inputClass}
          value={items.some((o) => o.value === value) ? value : ""}
          onChange={(e) => onChange(e.target.value)}
        >
          <option value="" disabled>Choose…</option>
          {items.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      )}
    </Field>
  );
}

/** Passes on every keystroke. Keeps what is typed locally, so a slow save never moves the cursor. */
export function SavedInput({
  value, onSave, multiline, className = inputClass, ...props
}: {
  value: string;
  onSave: (value: string) => void;
  multiline?: boolean;
  className?: string;
} & Omit<ComponentProps<"input">, "value" | "onChange" | "onBlur" | "className">) {
  const [draft, setDraft] = useState<string | null>(null);
  const reverts = useReverts();
  const [seen, setSeen] = useState(reverts);
  if (seen !== reverts) {
    setSeen(reverts);
    setDraft(null);
  }
  const shared = {
    autoComplete: "off",
    className,
    value: draft ?? value,
    onChange: (e: { target: { value: string } }) => {
      setDraft(e.target.value);
      onSave(e.target.value);
    },
    onBlur: () => setDraft(null),
  };
  return multiline ? <textarea rows={2} {...(props as ComponentProps<"textarea">)} {...shared} /> : <input {...props} {...shared} />;
}

export function Loading() {
  return (
    <p role="status" className="py-24 text-center text-muted">
      Opening your records…
    </p>
  );
}

/** Pill-style single choice, used for terms and learner sex. */
export function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="relative inline-flex max-w-full flex-wrap gap-1 rounded-md bg-shade p-1">
      <LiquidMark active="[aria-pressed=true]" watch={value} className="rounded bg-accent shadow-raised" />
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={`relative min-h-10 rounded px-4 max-sm:px-3 text-base font-semibold ${
            option.value === value ? "text-on-accent" : "text-ink hover:bg-shade-hover"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** A panel that groups one topic. */
export const Card = ({ children, className = "" }: { children: ReactNode; className?: string }) => (
  <section className={`min-w-0 rounded-lg bg-surface px-4 pb-4 pt-2 shadow-card sm:px-6 sm:pb-6 sm:pt-4 ${className}`}>{children}</section>
);

export interface Fact {
  label: string;
  value: string;
  note?: string;
  /** The color of the grade or rating it shows. Only for the main one. */
  tone?: string;
}

/**
 * The figures of a page or a learner. The first is the one that matters most, so it is wider and larger, and the others
 * stay quiet beside it. With 'side' they stand in one narrow column on a wide screen, as tall as what is beside them.
 */
export function Facts({ facts: [main, ...others], side }: { facts: Fact[]; side?: boolean }) {
  return (
    <div className="@container">
      <dl className={`${side ? "xl:flex xl:h-full xl:flex-col" : ""} grid grid-cols-2 gap-3 ${others.length === 3 ? "@2xl:grid-cols-[1.75fr_1fr_1fr_1fr]" : "@2xl:grid-cols-[1.75fr_1fr_1fr]"}`}>
        <div className={`col-span-2 rounded-lg px-4 py-4 shadow-card sm:px-6 @2xl:col-span-1 ${side ? "xl:px-4 xl:py-3" : ""} ${main.tone ?? "bg-surface"}`}>
          <dt className="font-semibold">{main.label}</dt>
          <dd className="mt-1 text-5xl font-extrabold tabular-nums">{main.value}</dd>
          <dd className={`mt-1.5 whitespace-pre-line text-sm ${main.tone ? "" : "text-muted"}`}>{main.note}</dd>
        </div>
        {others.map(({ label, value, note }) => (
          <div key={label} className={`${side ? "xl:max-h-32 xl:flex-1" : ""} flex flex-col justify-center rounded-lg bg-sunken px-4 py-2.5 ${others.length === 3 ? "last:col-span-2 @2xl:last:col-span-1" : ""}`}>
            <dt className="text-sm font-semibold text-muted">{label}</dt>
            <dd className="mt-0.5 text-2xl font-bold tabular-nums">{value}</dd>
            {note && <dd className="mt-0.5 text-sm text-muted">{note}</dd>}
          </div>
        ))}
      </dl>
    </div>
  );
}

/** A section title. The note explains it and sits behind an 'i'. Children are facts that stay in view. */
export function Heading({ title, note, flush, children }: { title: string; note: ReactNode; flush?: boolean; children?: ReactNode }) {
  return (
    <div className={flush ? "" : "mb-4"}>
      {/* As tall as a button, so a title lines up with one beside it and with the title of the next card. */}
      <div className="flex min-h-11 items-center gap-0.5">
        <h2 className="text-xl font-bold">{title}</h2>
        <InfoTip about={title}>{note}</InfoTip>
      </div>
      {children && <p className="-mt-1 text-muted">{children}</p>}
    </div>
  );
}

export const Empty = ({ children }: { children: ReactNode }) => (
  <p className="rounded-md bg-sunken px-6 py-8 text-muted">{children}</p>
);
