"use client";

import { Check, CircleAlert, FileSpreadsheet } from "lucide-react";
import { useMemo, useState } from "react";
import { updateDetails } from "@/src/lib/actions";
import { cleanWorkbook, sheetChoices, templateSheets } from "@/src/lib/clean-workbook";
import { buildExport, type FixPlace } from "@/src/lib/export-payload";
import { exportXlsx, type ExportResponse } from "@/src/lib/export-xlsx";
import { downloadFile, slug, XLSX_TYPE } from "@/src/lib/format";
import { DEFAULT_TEMPLATE, letterheadOf } from "@/src/lib/letterhead";
import { gradeName } from "@/src/lib/plan";
import { useTemplate } from "@/src/lib/use-class-data";
import { useTemplateMap } from "@/src/lib/use-template-map";
import { InfoTip } from "../info-tip";
import { Badge, Button, Card, Field, Heading, SavedInput, Segmented, SelectField } from "../ui";
import { TransferCertificate } from "./certificate";
import { MapStatus } from "./map-status";
import { notesHref } from "./notes";
import { Sf2Export } from "./sf2-export";
import { TemplateCard } from "./template-card";
import type { TabProps } from "./workspace";

export function ExportTab({ data, metrics, openTab, editClass }: TabProps) {
  const { cls } = data;
  const { map, failed, retry } = useTemplateMap(metrics.plan.template);
  const [job, setJob] = useState<"working" | "clean" | ExportResponse | null>(null);
  const [blankRows, setBlankRows] = useState<"cut" | "keep">("cut");
  const template = useTemplate();
  // Which sheets there are depends on the class, not on how they look.
  const choices = useMemo(
    () => (map && data.students.length ? sheetChoices(templateSheets(data, metrics, map, letterheadOf(DEFAULT_TEMPLATE, data.cls))) : []),
    [data, metrics, map],
  );
  if (!map || !template) return <MapStatus failed={failed} retry={retry} />;

  const { payload, checks, ready } = buildExport(data, map);
  const head = letterheadOf(template, cls);
  const filename = slug(`${cls.subject}-${gradeName(cls.gradeLevel)}-${cls.section}`);
  const toFix = checks.filter((c) => c.problems.length > 0).length;
  // The school details go on every file and page, so they come first.
  const details = checks.find((c) => c.place === "details")!;
  const locked = details.problems.length > 0;
  const noSheets = choices.length > 0 && choices.every((name) => template.skip?.includes(name));
  const scored = metrics.plan.kind === "scores";

  const fixes: Record<FixPlace, { label: string; go: () => void }> = {
    class: { label: "Edit class", go: editClass },
    details: { label: "Go to school details", go: () => [...document.querySelectorAll<HTMLInputElement>("#details-region select, #details-region input")].find((e) => !e.value && e.checkVisibility())?.focus() },
    learners: { label: "Open Learners", go: () => openTab("learners") },
    records: { label: scored ? "Open Gradebook" : "Open Ratings", go: () => openTab(scored ? "gradebook" : "ratings") },
    attendance: { label: "Open Attendance", go: () => openTab("attendance") },
    notes: { label: "Open notes", go: () => window.history.replaceState(null, "", notesHref(cls.id)) },
  };

  async function exportOfficial() {
    setJob("working");
    const response = await exportXlsx({ ...payload, keepBlankRows: blankRows === "keep" });
    if (response.ok) downloadFile(`${filename}-class-record${blankRows === "keep" ? "-all-rows" : ""}.xlsx`, new Blob([response.file], { type: XLSX_TYPE }));
    setJob(response);
  }

  function exportClean() {
    downloadFile(`${filename}-my-template.xlsx`, new Blob([cleanWorkbook(templateSheets(data, metrics, map!, head), template!.skip)], { type: XLSX_TYPE }));
    setJob("clean");
  }

  const save = (key: keyof typeof cls.details) => (value: string) => updateDetails(cls.id, { [key]: value });
  const regions = (map.fields.find((f) => f.id === "region")?.options ?? []).map(String);
  const hint = (key: keyof typeof cls.details) => (cls.details[key]?.trim() ? undefined : "Needed to export");

  return (
    // The page has less room below it here, so the card on the right can stay put until the very end.
    <div className="grid items-start gap-6 xl:-mb-20 xl:grid-cols-2">
      <div className="min-w-0 space-y-6">
        <Card>
          <div id="details-region">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <Heading flush title="School details" note="For the front page. Your next class starts with the details in your profile, or with these." />
              {locked
                ? <Badge tone="coral"><CircleAlert aria-hidden className="size-4" /> Fill in first</Badge>
                : <Badge tone="green"><Check aria-hidden className="size-4" /> Complete</Badge>}
            </div>
            <div className="grid gap-x-4 gap-y-6 sm:grid-cols-2">
              <SelectField label="Region" hint={hint("region")} value={cls.details.region} options={regions} onChange={save("region")} />
              <DetailField label="Division" hint={hint("division")} value={cls.details.division} onSave={save("division")} />
              <DetailField label="School ID" hint={hint("schoolId")} value={cls.details.schoolId} numeric onSave={save("schoolId")} />
              <DetailField label="School name" hint={hint("schoolName")} value={cls.details.schoolName} onSave={save("schoolName")} />
              <DetailField label="School head" value={cls.details.schoolHead} hint="Optional" onSave={save("schoolHead")} />
              <DetailField label="City or municipality" value={cls.details.municipality} hint={cls.gradeLevel === 1 ? hint("municipality") : "Optional"} onSave={save("municipality")} />
              <DetailField label="District" value={cls.details.district} hint={cls.gradeLevel === 1 ? hint("district") : "Optional"} onSave={save("district")} />
            </div>
          </div>
        </Card>
        {cls.gradeLevel === 1 && <TransferCertificate data={data} />}
        <TemplateCard template={template} head={head} data={data} sheets={choices} />
      </div>

      <div className="min-w-0 xl:sticky xl:top-[calc(var(--pinned)+1rem)]">
        <Card className="fade-below xl:max-h-[calc(100dvh-var(--pinned)-2rem)] xl:overflow-y-auto">
          <Heading
            title={ready ? "Ready to export" : locked ? "Export" : `${toFix} of ${checks.length} parts still need something`}
            note={`Everything the official ${gradeName(cls.gradeLevel)} file asks for.`}
          />
          {locked && <DetailsFirst missing={details.problems[0]} onGo={fixes.details.go} />}
          <ul className="banded">
            {checks.filter((c) => c.place !== "details").map((c) => {
              const fix = fixes[c.place];
              const blocked = c.problems.length > 0;
              return (
                <li key={c.place} className="flex flex-wrap items-start gap-x-4 gap-y-2 py-4 xl:py-3">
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

          <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="flex items-center gap-1">
              <h3 className="font-bold">Blank rows in the official file</h3>
              <InfoTip about="Blank rows in the official file">
                DepEd’s file has room for more learners than you have. Cut off hides the rows without a learner on every sheet, so
                they do not print. Keep all leaves every row in place. Your data is the same in both. The SF2 follows this choice too.
              </InfoTip>
            </div>
            <Segmented
              label="Blank rows in the official file" value={blankRows}
              options={[{ value: "cut", label: "Cut off" }, { value: "keep", label: "Keep all" }]}
              onChange={(next) => {
                setBlankRows(next);
                if (job !== "working") setJob(null);
              }}
            />
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button variant="primary" className="min-h-13 px-6 text-lg" disabled={!ready || job === "working"} onClick={exportOfficial}>
              <FileSpreadsheet aria-hidden className="size-5" />
              {job === "working" ? "Filling the official file…" : "Export Official DepEd .xlsx"}
            </Button>
            <div className="flex items-center gap-1">
              <Button className="min-h-13 px-4 sm:px-6 sm:text-lg" disabled={locked || data.students.length === 0 || noSheets || job === "working"} onClick={exportClean}>
                <FileSpreadsheet aria-hidden className="size-5" /> Export My Template .xlsx
              </Button>
              <InfoTip about="My Template Excel file">
                Your school’s own class record, not a DepEd form. It follows DepEd’s order and formulas, with your logos and
                heading and only the learners, columns and terms you use. You can export it any time, even with parts still missing.
              </InfoTip>
            </div>
          </div>
          {noSheets && <p className="mt-3 text-muted">Choose at least one sheet in Your template to export it.</p>}
          <div role="status" className="mt-3 empty:mt-0">
            {job === "working" ? (
              <p className="text-muted">The first export takes a little longer. Your data stays on this device.</p>
            ) : job === "clean" ? (
              <p>Saved to your downloads. This is your own copy. Submit the official file to DepEd.</p>
            ) : job?.ok ? (
              <>
                <p>Saved to your downloads. Open it in Excel to see the computed grades. {blankRows === "cut" ? "Rows without a learner are hidden. If someone joins later, export again." : "Every blank row is still there."}</p>
                {cls.gradeLevel === 1 && <p className="mt-1">For each learner’s SF9 or PACE, choose the name on that sheet, then print it from Excel.</p>}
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
          <Sf2Export data={data} filename={filename} keepBlankRows={blankRows === "keep"} locked={locked} onOpenAttendance={fixes.attendance.go} />
        </Card>
      </div>
    </div>
  );
}

function DetailsFirst({ missing, onGo }: { missing: string; onGo: () => void }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-md bg-sunken px-4 py-3">
      <p><span className="font-bold">Fill in the school details first.</span> {missing}</p>
      <Button variant="primary" onClick={onGo}>Go to school details</Button>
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
