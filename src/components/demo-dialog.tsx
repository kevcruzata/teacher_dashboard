"use client";

import { Check, Plus } from "lucide-react";
import { useState } from "react";
import { plural } from "@/src/lib/format";
import { gradeName, SCHOOL_LEVELS, type SchoolLevel } from "@/src/lib/plan";
import { loadSampleClasses, sampleKey, SAMPLES } from "@/src/lib/sample-data";
import { Button, Dialog } from "./ui";

type Sample = (typeof SAMPLES)[number];

/** Each school level has its own color, so the groups are easy to tell apart while scrolling. */
const LEVEL_TINT: Record<SchoolLevel, string> = { kinder: "bg-tint-p", elementary: "bg-tint-w", junior: "bg-tint-g", senior: "bg-tint-e" };
const LEVELS = SCHOOL_LEVELS.map((level) => ({ ...level, samples: SAMPLES.filter((s) => level.grades.includes(s.gradeLevel)) }));

/** Adds one demo class, one school level, or all that are missing. 'have' holds the 'sampleKey' of the ones already there. */
export function DemoDialog({ have, onClose }: { have: Set<string>; onClose: () => void }) {
  /** What is being added: a 'sampleKey', a school level or 'all'. */
  const [adding, setAdding] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; failed?: boolean } | null>(null);
  const without = (samples: Sample[]) => samples.filter((s) => !have.has(sampleKey(s)));
  const missing = without(SAMPLES);

  async function add(id: string, samples: Sample[], done: string) {
    if (adding || !samples.length) return;
    setAdding(id);
    setMessage(null);
    try {
      await loadSampleClasses({ only: samples.map(sampleKey) });
      setMessage({ text: done });
    } catch {
      setMessage({ text: "The demo did not load. Check your connection and try again.", failed: true });
    }
    setAdding(null);
  }
  const demos = (n: number) => plural(n, "demo class", "demo classes");

  return (
    <Dialog title="Add demo classes" onClose={onClose} className="max-w-3xl">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-64">
          <p>Each one has 20 made-up learners, with every score, rating and school day filled in.</p>
          <p role="status" className={`mt-1 font-semibold ${message?.failed ? "text-coral" : "text-muted"}`}>
            {message?.text ?? `${SAMPLES.length - missing.length} of ${SAMPLES.length} added`}
          </p>
        </div>
        <Button variant="primary" className="max-sm:w-full" disabled={!missing.length} aria-disabled={!!adding} onClick={() => add("all", missing, `${demos(missing.length)} added.`)}>
          {missing.length ? <Plus aria-hidden className="size-5" /> : <Check aria-hidden className="size-5" />}
          {adding === "all" ? "Adding…" : missing.length === SAMPLES.length ? `Add all ${missing.length}` : missing.length ? `Add the other ${missing.length}` : "All added"}
        </Button>
      </div>

      <div className="mt-5 space-y-4">
        {LEVELS.map(({ id, label, samples }) => {
          const left = without(samples);
          return (
            <section key={id} aria-label={label} className="overflow-hidden rounded-lg border border-line bg-surface shadow-card">
              <div className={`flex min-h-14 items-center justify-between gap-x-4 px-4 py-1.5 ${LEVEL_TINT[id]}`}>
                <div className="min-w-0">
                  <h3 className="text-lg font-bold leading-snug">{label}</h3>
                  <p className="text-sm tabular-nums">{samples.length - left.length} of {samples.length} added</p>
                </div>
                {samples.length > 1 && left.length > 0 && (
                  <Button variant="quiet" className="shrink-0 bg-surface" aria-disabled={!!adding} aria-label={`Add ${left.length === samples.length ? "all" : "other"} ${left.length} ${label} demo classes`} onClick={() => add(id, left, `${label}: ${demos(left.length)} added.`)}>
                    <Plus aria-hidden className={`size-4 ${adding === id ? "motion-safe:animate-pulse" : ""}`} /> {left.length === samples.length ? "All" : "Other"} {left.length}
                  </Button>
                )}
              </div>
              {/* The lines come from the gaps, so an odd last class leaves no stray border. */}
              <ul className="grid gap-px bg-line sm:grid-cols-2">
                {samples.map((s, i) => {
                  const key = sampleKey(s);
                  const added = have.has(key);
                  const name = `${s.subject}, ${gradeName(s.gradeLevel)}`;
                  return (
                    <li
                      key={key}
                      className={`flex min-h-17 items-center justify-between gap-3 bg-surface px-4 py-2.5 ${i === samples.length - 1 && i % 2 === 0 ? "sm:col-span-2" : ""}`}
                    >
                      <div className="min-w-0">
                        <p className="font-semibold leading-snug">{s.subject}</p>
                        <p className="text-sm text-muted">{gradeName(s.gradeLevel)}{s.shs && s.shs.cluster !== "CORE" && ", elective"}</p>
                      </div>
                      {/* The same button stays after adding, so the keyboard focus is not lost. */}
                      <Button
                        aria-label={added ? `${name}: added` : `Add ${name}`} aria-disabled={added || !!adding}
                        data-label={added ? "Added" : "Add"}
                        className={`size-11 shrink-0 px-0! ${added ? "cursor-default bg-transparent! text-accent!" : ""}`}
                        onClick={() => !added && add(key, [s], `${name} added.`)}
                      >
                        {added ? <Check aria-hidden className="size-5" /> : <Plus aria-hidden className={`size-5 ${adding === key ? "motion-safe:animate-pulse" : ""}`} />}
                      </Button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </Dialog>
  );
}
