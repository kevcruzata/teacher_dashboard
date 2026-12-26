"use client";

import { Eye, EyeOff, GripVertical, ImagePlus, Plus, X } from "lucide-react";
import { useRef, useState } from "react";
import { newId, type SchoolDetails } from "@/src/lib/db";
import {
  changeTemplate, isBuiltIn, LINE_LABELS, lineDefault, LOGO_TYPES, MAX_LINES, MAX_LOGOS, readLogo,
  type HeadLine, type Letterhead, type SchoolTemplate, type Side,
} from "@/src/lib/letterhead";
import type { ClassData } from "@/src/lib/metrics";
import { useDragOrder } from "@/src/lib/use-drag-order";
import { ColorChoice } from "../color-choice";
import { Button, Card, Field, Heading, IconButton, inputClass, SavedInput } from "../ui";
import { SchoolSheet } from "./school-head";

function moved<T>(list: T[], from: number, to: number) {
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}
const grip = "cursor-grab! touch-none active:cursor-grabbing!";

/** The school's own look for the Excel copy, with a preview that follows every change. */
export function TemplateCard({ template, head, data, sheets }: {
  template: SchoolTemplate; head: Letterhead; data: ClassData; /** What this class can have in the file. */ sheets: string[];
}) {
  const skip = template.skip ?? [];
  const include = (name: string, on: boolean) =>
    changeTemplate((t) => ({ ...t, skip: on ? t.skip?.filter((n) => n !== name) : [...new Set([...(t.skip ?? []), name])] }));
  const everySheet = !sheets.some((name) => skip.includes(name));
  /** Only the sheets of this class. A choice made for another grade stays. */
  const includeAll = (on: boolean) =>
    changeTemplate((t) => {
      const others = (t.skip ?? []).filter((name) => !sheets.includes(name));
      return { ...t, skip: on ? others : [...others, ...sheets] };
    });
  return (
    <Card>
      <Heading title="Your template" note="What your own Excel file looks like and which sheets it has. Set it once for all your classes. Every profile has its own. It stays on this device and is part of your backup. The official DepEd file keeps DepEd’s own look." />

      <div role="img" aria-label={`Preview: ${head.title}, with ${head.left.length} logos on the left and ${head.right.length} on the right`} className="sheet-preview">
        <SchoolSheet head={head} students={data.students} />
      </div>

      <h3 className="mt-6 text-lg font-bold">Logos</h3>
      <p className="text-muted">Up to {MAX_LOGOS} on each side, as SVG, PNG or JPG. Use only logos your school may use.</p>
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        <LogoSide side="left" template={template} />
        <LogoSide side="right" template={template} />
      </div>

      <HeadingLines template={template} details={data.cls.details} />

      <div className="mt-6 grid items-start gap-x-4 gap-y-6 sm:grid-cols-2">
        <Field label="Document title">
          {(p) => <SavedInput {...p} maxLength={80} value={template.title} onSave={(title) => changeTemplate((t) => ({ ...t, title }))} />}
        </Field>
        <ColorChoice label="Color" value={template.color} onChange={(color) => changeTemplate((t) => ({ ...t, color }))} />
      </div>
      <label className="mt-4 flex min-h-11 cursor-pointer items-center gap-3">
        <input type="checkbox" className="size-5 shrink-0 accent-accent" checked={template.signatures} onChange={(e) => { const signatures = e.target.checked; changeTemplate((t) => ({ ...t, signatures })); }} />
        <span>Add lines to sign: <strong>Prepared by</strong> the teacher, <strong>Checked by</strong> the school head</span>
      </label>

      {sheets.length > 0 && (
        <fieldset className="mt-6">
          <legend className="text-lg font-bold">Sheets in the file</legend>
          <p className="text-muted">Grades that come from a sheet you leave out stay, as plain numbers instead of formulas.</p>
          <Button className="mt-3" onClick={() => includeAll(!everySheet)}>{everySheet ? "Unselect all" : "Select all"}</Button>
          <div className="mt-2 grid gap-x-4 sm:grid-cols-2">
            {sheets.map((name) => (
              <label key={name} className="flex min-h-11 cursor-pointer items-center gap-3">
                <input type="checkbox" className="size-5 shrink-0 accent-accent" checked={!skip.includes(name)} onChange={(e) => { include(name, e.target.checked); }} />
                {name}
              </label>
            ))}
          </div>
        </fieldset>
      )}
    </Card>
  );
}

function LogoSide({ side, template }: { side: Side; template: SchoolTemplate }) {
  const logos = template[side];
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState("");
  const full = logos.length >= MAX_LOGOS;
  const handleProps = useDragOrder(logos.map((l) => l.id), (from, to) => changeTemplate((t) => ({ ...t, [side]: moved(t[side], from, to) })));

  async function add(files: File[]) {
    const room = MAX_LOGOS - logos.length;
    const problems = files.length > room ? [`Only ${MAX_LOGOS} logos fit on each side, so the rest were left out.`] : [];
    for (const file of files.slice(0, room)) {
      try {
        const logo = await readLogo(file);
        await changeTemplate((t) => ({ ...t, [side]: [...t[side], logo].slice(0, MAX_LOGOS) }));
      } catch (error) {
        problems.push(error instanceof Error ? error.message : `“${file.name}” could not be saved.`);
      }
    }
    setProblem(problems.join(" "));
  }

  return (
    <div role="group" aria-label={`Logos on the ${side}`} className="min-w-0">
      <h4 className="mb-1.5 font-semibold">{side === "left" ? "Left" : "Right"}</h4>
      {logos.length > 0 && (
        <ul className="mb-2 space-y-1">
          {logos.map((logo, i) => (
            <li key={logo.id} data-row className="drag-row flex items-center gap-1 rounded-md bg-sunken py-1">
              <IconButton label={`Move ${logo.name}. Drag, or press the up and down arrow keys.`} text="Drag to reorder" className={grip} {...handleProps(i, logo.id)}>
                <GripVertical aria-hidden className="size-5" />
              </IconButton>
              {/* eslint-disable-next-line @next/next/no-img-element -- a small picture kept in the browser */}
              <img src={logo.src} alt="" draggable={false} className="size-10 shrink-0 rounded bg-white object-contain p-0.5" />
              <span className="min-w-0 flex-1 truncate pl-1">{logo.name}</span>
              <IconButton label={`Remove ${logo.name}`} text="Remove" onClick={() => { setProblem(""); changeTemplate((t) => ({ ...t, [side]: t[side].filter((l) => l.id !== logo.id) })); }}>
                <X aria-hidden className="size-5" />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
      <input
        ref={input} type="file" accept={LOGO_TYPES.join()} multiple hidden aria-label={`Logo files for the ${side}`}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = ""; // the same file can be chosen again
          add(files);
        }}
      />
      <Button className="w-full" aria-label={full ? undefined : `Add logo on the ${side}`} disabled={full} onClick={() => input.current?.click()}>
        <ImagePlus aria-hidden className="size-5" /> {full ? "All 3 added" : "Add logo"}
      </Button>
      <p role="status" className="mt-1.5 text-sm text-coral empty:hidden">{problem}</p>
    </div>
  );
}

function HeadingLines({ template, details }: { template: SchoolTemplate; details: SchoolDetails }) {
  const { lines } = template;
  const change = (id: string, next: Partial<HeadLine>) =>
    changeTemplate((t) => ({ ...t, lines: t.lines.map((l) => (l.id === id ? { ...l, ...next } : l)) }));
  const handleProps = useDragOrder(lines.map((l) => l.id), (from, to) => changeTemplate((t) => ({ ...t, lines: moved(t.lines, from, to) })));
  return (
    <>
      <h3 className="mt-6 text-lg font-bold">Heading</h3>
      <p className="text-muted">The region, division and school follow the school details until you type something else.</p>
      <ul className="mt-3">
        {lines.map((l, i) => {
          const name = LINE_LABELS[l.id] ?? "Your line";
          const usual = lineDefault(l, details);
          return (
            <li key={l.id} data-row className="drag-row flex items-center gap-1 rounded-md bg-surface py-1">
              <IconButton label={`Move ${name}. Drag, or press the up and down arrow keys.`} text="Drag to reorder" className={grip} {...handleProps(i, l.id)}>
                <GripVertical aria-hidden className="size-5" />
              </IconButton>
              <SavedInput
                aria-label={`Heading line: ${name}`} placeholder={name} maxLength={120} disabled={Boolean(l.hidden)} className={`${inputClass} min-w-0 flex-1 ${l.bold ? "font-bold" : ""}`}
                value={l.text || usual} onSave={(text) => change(l.id, { text: text === usual ? "" : text })}
              />
              {isBuiltIn(l) ? (
                <IconButton label={`${l.hidden ? "Show" : "Hide"} ${name}`} text={l.hidden ? "Show" : "Hide"} onClick={() => change(l.id, { hidden: !l.hidden })}>
                  {l.hidden ? <EyeOff aria-hidden className="size-5" /> : <Eye aria-hidden className="size-5" />}
                </IconButton>
              ) : (
                <IconButton label={`Remove ${l.text || name}`} text="Remove" onClick={() => changeTemplate((t) => ({ ...t, lines: t.lines.filter((x) => x.id !== l.id) }))}>
                  <X aria-hidden className="size-5" />
                </IconButton>
              )}
            </li>
          );
        })}
      </ul>
      <Button className="mt-2" disabled={lines.length >= MAX_LINES} onClick={() => changeTemplate((t) => ({ ...t, lines: [...t.lines, { id: newId(), text: "" }] }))}>
        <Plus aria-hidden className="size-5" /> {lines.length >= MAX_LINES ? `${MAX_LINES} lines at most` : "Add line"}
      </Button>
    </>
  );
}
