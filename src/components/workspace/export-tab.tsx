"use client";

import { Check, CircleAlert, Download, FileSpreadsheet } from "lucide-react";
import { useState } from "react";
import { updateDetails } from "@/src/lib/actions";
import { buildExport, type FixPlace } from "@/src/lib/export-payload";
import { exportXlsx, type ExportResponse } from "@/src/lib/export-xlsx";
import { downloadFile, downloadJson, slug } from "@/src/lib/format";
import { gradeName } from "@/src/lib/plan";
import { useTemplateMap } from "@/src/lib/use-template-map";
import { Badge, Button, Field, SavedInput, SelectField } from "../ui";
import { MapStatus } from "./map-status";
import type { TabProps } from "./workspace";

const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export function ExportTab({ data, metrics, openTab, editClass }: TabProps) {
  const { cls } = data;
  const { map, failed, retry } = useTemplateMap(metrics.plan.template);
  const [job, setJob] = useState<"working" | ExportResponse | null>(null);
  if (!map) return <MapStatus failed={failed} retry={retry} />;

  const { payload, checks, ready } = buildExport(data, map);
  const filename = slug(`${cls.subject}-${gradeName(cls.gradeLevel)}-${cls.section}`);
  const toFix = checks.filter((c) => c.problems.length > 0).length;
  const scored = metrics.plan.kind === "scores";

  const fixes: Record<FixPlace, { label: string; go: () => void }> = {
    class: { label: "Edit class", go: editClass },
    details: { label: "Go to school details", go: () => document.getElementById("details-region")?.querySelector("select")?.focus() },
    learners: { label: "Open Learners", go: () => openTab("learners") },
    records: { label: scored ? "Open Gradebook" : "Open Ratings", go: () => openTab(scored ? "gradebook" : "ratings") },
    attendance: { label: "Open Attendance", go: () => openTab("attendance") },
    card: { label: "Open Report card", go: () => openTab("card") },
  };

  async function exportOfficial() {
    setJob("working");
    const response = await exportXlsx(payload);
    if (response.ok) downloadFile(`${filename}-class-record.xlsx`, new Blob([response.file], { type: XLSX_TYPE }));
    setJob(response);
  }

  const save = (key: keyof typeof cls.details) => (value: string) => updateDetails(cls.id, { [key]: value });
  const regions = (map.fields.find((f) => f.id === "region")?.options ?? []).map(String);
  const early = cls.gradeLevel <= 1;

  return (
    <div className="grid gap-x-14 gap-y-12 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section>
        <h2 className="text-xl font-bold">
          {ready ? "Ready to export" : `${toFix} of ${checks.length} parts still need something`}
        </h2>
        <p className="mb-5 mt-0.5 text-muted">Everything the official {gradeName(cls.gradeLevel)} file asks for.</p>
        <ul className="divide-y divide-line border-y border-line">
          {checks.map((c) => {
            const fix = fixes[c.place];
            const blocked = c.problems.length > 0;
            return (
              <li key={c.place} className="flex flex-wrap items-start gap-x-4 gap-y-2 py-4">
                <div className="min-w-0 flex-1 basis-60">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h3 className="text-lg font-bold">{c.title}</h3>
                    {blocked ? (
                      <Badge tone="coral"><CircleAlert aria-hidden className="size-4" /> Needed</Badge>
                    ) : c.notes.length > 0 ? (
                      <Badge tone="amber">Has blanks</Badge>
                    ) : (
                      <Badge tone="green"><Check aria-hidden className="size-4" /> Complete</Badge>
                    )}
                  </div>
                  {[...c.problems, ...c.notes].map((line, i) => (
                    <p key={line} className={`mt-1 ${i < c.problems.length ? "font-semibold" : "text-muted"}`}>{line}</p>
                  ))}
                </div>
                {(blocked || c.notes.length > 0) && (
                  <Button variant={blocked ? "primary" : "secondary"} onClick={fix.go}>{fix.label}</Button>
                )}
              </li>
            );
          })}
        </ul>

        <div className="mt-8 flex flex-wrap gap-3">
          <Button variant="primary" className="min-h-13 px-6 text-lg" disabled={!ready || job === "working"} onClick={exportOfficial}>
            <FileSpreadsheet aria-hidden className="size-5" />
            {job === "working" ? "Filling the official file…" : "Export Official DepEd .xlsx"}
          </Button>
          <Button className="min-h-13" disabled={!ready} onClick={() => downloadJson(`${filename}-ecr-payload.json`, payload)}>
            <Download aria-hidden className="size-5" /> Download Export Payload (.json)
          </Button>
        </div>
        <div role="status" className="mt-3">
          {job === "working" ? (
            <p className="text-muted">The first export takes a little longer. Your data stays on this device.</p>
          ) : job?.ok ? (
            <>
              <p>Saved to your downloads. Open it in Excel to see the computed grades.</p>
              {job.warnings.map((w) => <p key={w} className="mt-1 text-sm text-muted">{w}</p>)}
            </>
          ) : job ? (
            <div className="text-coral">
              <p>{job.errors.length ? "The official file was not made. Fix these first:" : "The official file could not be made. Check your connection and try again."}</p>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                {job.errors.map((e) => <li key={e}>{e}</li>)}
              </ul>
            </div>
          ) : null}
        </div>
      </section>

      <section id="details-region">
        <h2 className="text-xl font-bold">School details</h2>
        <p className="mb-5 mt-0.5 text-muted">For the front page. They save as you type and carry over to your next class.</p>
        <div className="grid gap-5 sm:grid-cols-2">
          <SelectField label="Region" value={cls.details.region} options={regions} onChange={save("region")} />
          <DetailField label="Division" value={cls.details.division} onSave={save("division")} />
          <DetailField label="School ID" value={cls.details.schoolId} numeric onSave={save("schoolId")} />
          <DetailField label="School name" value={cls.details.schoolName} onSave={save("schoolName")} />
          {cls.gradeLevel <= 10 && <DetailField label="School head" value={cls.details.schoolHead} hint="Optional" onSave={save("schoolHead")} />}
          {early && (
            <>
              <DetailField label="City or municipality" value={cls.details.municipality} hint={cls.gradeLevel === 1 ? "Needed for the SF9" : "Optional"} onSave={save("municipality")} />
              <DetailField label="District" value={cls.details.district} hint={cls.gradeLevel === 1 ? "Needed for the SF9" : "Optional"} onSave={save("district")} />
            </>
          )}
        </div>
      </section>
    </div>
  );
}

function DetailField({ label, value, hint, numeric, onSave }: { label: string; value?: string; hint?: string; numeric?: boolean; onSave: (value: string) => void }) {
  return (
    <Field label={label} hint={hint}>
      {(p) => <SavedInput {...p} inputMode={numeric ? "numeric" : undefined} value={value ?? ""} onSave={onSave} />}
    </Field>
  );
}
