"use client";

import { useState } from "react";
import { setExtra } from "@/src/lib/actions";
import { CERTIFICATE, transferKey } from "@/src/lib/export-payload";
import { plural } from "@/src/lib/format";
import type { ClassData } from "@/src/lib/metrics";
import { Card, Field, Heading, inputClass, SavedInput, SelectField } from "../ui";

/** The certificate of transfer at the end of the Grade 1 report card (SF9). Every line may stay blank. */
export function TransferCertificate({ data: { cls, students } }: { data: ClassData }) {
  const [chosen, setChosen] = useState("");
  const answer = (id: string) => String(cls.extras?.[id] ?? "");
  const moved = students.filter((s) => (["school", "date", "schoolHead"] as const).some((part) => answer(transferKey(s.id, part))));
  const learner = students.find((s) => s.id === chosen);
  // DepEd’s lines have room for about 45 letters.
  const input = (id: string, label: string, hint?: string) => (
    <Field label={label} hint={hint}>
      {(p) => <SavedInput {...p} key={id} maxLength={45} value={answer(id)} onSave={(v) => setExtra(cls.id, id, v.trim())} />}
    </Field>
  );

  return (
    <Card>
      <Heading
        title="Transfer certificate"
        note="For the end of the report card (SF9). You can leave any line blank and write it by hand. The adviser and school head come from the class and the school details."
      >
        Optional
      </Heading>
      <div className="grid gap-5 sm:grid-cols-2">
        {input(CERTIFICATE.admittedTo, "Admitted to grade", "On every learner’s card")}
        {input(CERTIFICATE.eligibleFor, "Eligible for admission to grade", "On every learner’s card")}
      </div>
      <h3 className="mt-6 border-t border-line pt-5 text-lg font-bold">Cancellation of eligibility to transfer</h3>
      <p className="mt-1 text-muted">
        Only for a learner who was admitted in another school. It shows on that learner’s card alone.
        {moved.length > 0 && ` Filled in for ${plural(moved.length, "learner")}: ${moved.map((s) => s.name).join("; ")}.`}
      </p>
      <div className="mt-4 grid gap-5 sm:grid-cols-2">
        <SelectField
          label="Learner" className="sm:col-span-2" value={learner?.id ?? ""} onChange={setChosen} disabled={students.length === 0}
          options={students.map((s) => ({ value: s.id, label: s.name }))}
        />
        {learner && (
          <>
            {input(transferKey(learner.id, "school"), "Admitted in")}
            <Field label="Date">
              {(p) => (
                <input
                  {...p} type="date" className={inputClass} value={answer(transferKey(learner.id, "date"))}
                  onChange={(e) => setExtra(cls.id, transferKey(learner.id, "date"), e.target.value)}
                />
              )}
            </Field>
            {input(transferKey(learner.id, "schoolHead"), "School head of that school")}
          </>
        )}
      </div>
    </Card>
  );
}
