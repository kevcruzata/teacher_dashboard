"use client";

import { Check, Plus } from "lucide-react";
import { useState } from "react";
import { plural } from "@/src/lib/format";
import { gradeName, SCHOOL_LEVELS } from "@/src/lib/plan";
import { loadSampleClasses, sampleKey, SAMPLES } from "@/src/lib/sample-data";
import { Badge, Button, Dialog } from "./ui";

/** Adds one demo class at a time, or all that are missing. 'have' holds the 'sampleKey' of the ones already there. */
export function DemoDialog({ have, onClose }: { have: Set<string>; onClose: () => void }) {
  const [adding, setAdding] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; failed?: boolean } | null>(null);
  const missing = SAMPLES.filter((s) => !have.has(sampleKey(s)));

  async function add(sample?: (typeof SAMPLES)[number]) {
    const only = sample && sampleKey(sample);
    setAdding(only ?? "all");
    setMessage(null);
    try {
      await loadSampleClasses({ only });
      setMessage({ text: sample ? `${sample.subject}, ${gradeName(sample.gradeLevel)} added.` : `${plural(missing.length, "demo class", "demo classes")} added.` });
    } catch {
      setMessage({ text: "The demo did not load. Check your connection and try again.", failed: true });
    }
    setAdding(null);
  }

  return (
    <Dialog title="Demo classes" onClose={onClose}>
      <p className="text-muted">Each one has 20 made-up learners, with every score, rating and school day filled in.</p>
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button variant="primary" disabled={!missing.length || !!adding} onClick={() => add()}>
          {missing.length ? <Plus aria-hidden className="size-5" /> : <Check aria-hidden className="size-5" />}
          {adding === "all" ? "Adding…" : missing.length === SAMPLES.length ? `Add all ${missing.length}` : missing.length ? `Add the other ${missing.length}` : "All added"}
        </Button>
        <p role="status" className={message?.failed ? "text-coral" : "text-muted"}>{message?.text}</p>
      </div>
      {SCHOOL_LEVELS.map((level) => (
        <section key={level.id} className="mt-6">
          <h3 className="font-bold">{level.label}</h3>
          <ul className="mt-2 divide-y divide-line border-y border-line">
            {SAMPLES.filter((s) => level.grades.includes(s.gradeLevel)).map((s) => {
              const key = sampleKey(s);
              return (
                <li key={key} className="flex min-h-16 items-center justify-between gap-3 py-2">
                  <div className="min-w-0">
                    <p className="font-semibold">{s.subject}</p>
                    <p className="text-sm text-muted">{gradeName(s.gradeLevel)}{s.shs && s.shs.cluster !== "CORE" && ", elective"}</p>
                  </div>
                  {have.has(key) ? (
                    <Badge tone="green"><Check aria-hidden className="size-4" /> Added</Badge>
                  ) : (
                    <Button aria-label={`Add ${s.subject}, ${gradeName(s.gradeLevel)}`} disabled={!!adding} onClick={() => add(s)}>
                      {adding === key ? "Adding…" : "Add"}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </Dialog>
  );
}
