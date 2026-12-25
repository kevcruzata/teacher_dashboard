"use client";

import { useState, type FormEvent } from "react";
import type { ClassInput } from "@/src/lib/actions";
import { SCHOOL_YEARS, schoolYearLabel } from "@/src/lib/format";
import { COMPONENT_LABELS, COMPONENTS, DEFAULT_WEIGHTS, type Weights } from "@/src/lib/grading";
import { Button, Dialog, Field, inputClass } from "./ui";

const PRESETS: { label: string; weights: Weights }[] = [
  { label: "Most subjects: 20 / 50 / 30", weights: DEFAULT_WEIGHTS },
  { label: "TLE and MAPEH: 20 / 60 / 20", weights: { ww: 20, pt: 60, ex: 20 } },
];

/** Two short steps: what the class is, then how it is graded. Used for adding and editing. */
export function ClassFormDialog({
  initial,
  onSave,
  onClose,
}: {
  initial?: ClassInput;
  onSave: (input: ClassInput) => Promise<unknown>;
  onClose: () => void;
}) {
  const [step, setStep] = useState<1 | 2>(1);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    subject: initial?.subject ?? "",
    gradeLevel: String(initial?.gradeLevel ?? ""),
    section: initial?.section ?? "",
    schoolYear: initial?.schoolYear ?? SCHOOL_YEARS[0],
    teacher: initial?.teacher ?? "",
  });
  const [weights, setWeights] = useState<Record<string, string>>(() =>
    Object.fromEntries(COMPONENTS.map((c) => [c, String((initial?.weights ?? DEFAULT_WEIGHTS)[c])])),
  );

  const set = (key: keyof typeof form) => (event: { target: { value: string } }) =>
    setForm({ ...form, [key]: event.target.value });
  const need = (key: keyof typeof form, message: string) => (tried && !form[key].trim() ? message : undefined);

  const numbers = COMPONENTS.map((c) => (/^\d{1,3}$/.test(weights[c].trim()) ? Number(weights[c]) : NaN));
  const total = numbers.reduce((a, b) => a + b, 0);
  const weightsOk = total === 100;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (step === 1) {
      const complete = Object.values(form).every((v) => v.trim());
      setTried(!complete);
      if (complete) setStep(2);
      return;
    }
    if (!weightsOk || saving) return;
    setSaving(true);
    await onSave({
      subject: form.subject.trim(),
      gradeLevel: Number(form.gradeLevel),
      section: form.section.trim(),
      schoolYear: form.schoolYear,
      teacher: form.teacher.trim(),
      weights: { ww: numbers[0], pt: numbers[1], ex: numbers[2] },
    });
  }

  return (
    <Dialog title={initial ? "Edit class" : "Add subject / class"} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <p className="mb-5 text-sm font-semibold text-muted">
          Step {step} of 2: {step === 1 ? "Class details" : "Grading weights"}
        </p>

        {step === 1 ? (
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Subject name" error={need("subject", "Enter the subject.")} className="sm:col-span-2">
              {(p) => <input {...p} autoFocus className={inputClass} placeholder="Science" value={form.subject} onChange={set("subject")} />}
            </Field>
            <Field label="Grade level" error={need("gradeLevel", "Choose a grade level.")}>
              {(p) => (
                <select {...p} className={inputClass} value={form.gradeLevel} onChange={set("gradeLevel")}>
                  <option value="" disabled>Choose</option>
                  {[7, 8, 9, 10, 11, 12].map((g) => (
                    <option key={g} value={g}>Grade {g}</option>
                  ))}
                </select>
              )}
            </Field>
            <Field label="Section" error={need("section", "Enter the section.")}>
              {(p) => <input {...p} className={inputClass} placeholder="Sampaguita" value={form.section} onChange={set("section")} />}
            </Field>
            <Field label="School year">
              {(p) => (
                <select {...p} className={inputClass} value={form.schoolYear} onChange={set("schoolYear")}>
                  {SCHOOL_YEARS.map((y) => (
                    <option key={y} value={y}>{schoolYearLabel(y)}</option>
                  ))}
                </select>
              )}
            </Field>
            <Field label="Teacher name" error={need("teacher", "Enter your name.")}>
              {(p) => <input {...p} className={inputClass} placeholder="Last, First Middle" value={form.teacher} onChange={set("teacher")} />}
            </Field>
          </div>
        ) : (
          <div>
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((preset) => (
                <Button
                  key={preset.label}
                  className="text-sm"
                  onClick={() => setWeights(Object.fromEntries(COMPONENTS.map((c) => [c, String(preset.weights[c])])))}
                >
                  {preset.label}
                </Button>
              ))}
            </div>
            <div className="mt-5 space-y-4">
              {COMPONENTS.map((c) => (
                <Field key={c} label={COMPONENT_LABELS[c]}>
                  {(p) => (
                    <div className="flex items-center gap-2">
                      <input
                        {...p}
                        inputMode="numeric"
                        className={`${inputClass} max-w-28 tabular-nums`}
                        value={weights[c]}
                        onChange={(event) => setWeights({ ...weights, [c]: event.target.value })}
                      />
                      <span className="text-muted">%</span>
                    </div>
                  )}
                </Field>
              ))}
            </div>
            <p
              role="status"
              className={`mt-5 rounded-lg px-4 py-3 font-semibold ${weightsOk ? "bg-accent-soft text-accent" : "bg-amber-soft text-amber"}`}
            >
              {weightsOk
                ? "Total: 100%"
                : Number.isNaN(total)
                  ? "Use whole numbers from 0 to 100."
                  : `Total: ${total}%. ${total < 100 ? `Add ${100 - total}` : `Remove ${total - 100}`} to reach 100%.`}
            </p>
          </div>
        )}

        <div className="mt-8 flex justify-end gap-3">
          {step === 2 && <Button onClick={() => setStep(1)}>Back</Button>}
          <Button key={step} type="submit" variant="primary" disabled={step === 2 && (!weightsOk || saving)}>
            {step === 1 ? "Next: grading weights" : initial ? "Save changes" : "Add class"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
