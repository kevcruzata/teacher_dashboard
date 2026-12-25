"use client";

import { Download, FileSpreadsheet } from "lucide-react";
import { useEffect, useState } from "react";
import { updateDetails } from "@/src/lib/actions";
import type { ExportDetails } from "@/src/lib/db";
import {
  buildExport, findOffering, learningAreaOf, LEARNING_AREAS, loadTemplateMap, templateFor, TERM_BLOCKS, type TemplateMap,
} from "@/src/lib/export-payload";
import { exportXlsx, type ExportResponse } from "@/src/lib/export-xlsx";
import { downloadFile, downloadJson, slug } from "@/src/lib/format";
import type { ClassData } from "@/src/lib/metrics";
import { Button, Field, inputClass } from "../ui";

const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export function ExportPanel({ data }: { data: ClassData }) {
  const { cls } = data;
  const isShs = cls.gradeLevel >= 11;
  const template = templateFor(cls);
  const [loaded, setLoaded] = useState<{ template: string; map: TemplateMap } | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [job, setJob] = useState<"working" | ExportResponse | null>(null);

  // Region choices are the same in every file, so any map will do until a subject is picked.
  const wanted = template ?? "ecr_2to10_v26_core";
  useEffect(() => {
    let current = true;
    loadTemplateMap(wanted).then(
      (map) => {
        if (!current) return;
        setLoaded({ template: wanted, map });
        setFailed(false);
      },
      () => current && setFailed(true),
    );
    return () => {
      current = false;
    };
  }, [wanted, attempt]);

  const map = loaded?.template === wanted ? loaded.map : null;
  const save = (changes: ExportDetails) => updateDetails(cls.id, changes);
  const result = map && template ? buildExport(data, template, map) : null;
  const area = learningAreaOf(cls);
  const unsupported = !isShs && area && LEARNING_AREAS[area] === null;
  const problems = unsupported
    ? [`${area} is not supported yet. Its official sheets split scores in more ways than this gradebook does.`]
    : !isShs && !area
      ? ["Choose the official learning area."]
      : (result?.problems ?? []);
  const ready = !!result && problems.length === 0;
  const filename = slug(`${cls.subject}-g${cls.gradeLevel}-${cls.section}`);

  async function exportOfficial() {
    if (!result) return;
    setJob("working");
    const response = await exportXlsx(result.payload);
    if (response.ok) downloadFile(`${filename}-class-record.xlsx`, new Blob([response.file], { type: XLSX_TYPE }));
    setJob(response);
  }

  const regions = map?.fields.find((f) => f.id === "region")?.options ?? [];

  return (
    <section className="rounded-xl border border-line bg-surface p-4 sm:p-8">
      <h2 className="text-2xl font-bold">Export for the DepEd class record</h2>
      <p className="mt-1 text-muted">These details go on the front page of the official file. They save as you type.</p>

      <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <SelectField label="Region" value={cls.details.region} options={regions.map(String)} onChange={(region) => save({ region })} />
        <SavedField label="Division" value={cls.details.division} onSave={(division) => save({ division })} />
        <SavedField label="School ID" value={cls.details.schoolId} numeric onSave={(schoolId) => save({ schoolId })} />
        <SavedField label="School name" value={cls.details.schoolName} onSave={(schoolName) => save({ schoolName })} />
        {isShs ? (
          <ShsFields data={data} map={map} save={save} />
        ) : (
          <>
            <SavedField label="School head" value={cls.details.schoolHead} hint="Optional" onSave={(schoolHead) => save({ schoolHead })} />
            <SelectField label="Learning area" value={area} options={Object.keys(LEARNING_AREAS)} onChange={(learningArea) => save({ learningArea })} />
          </>
        )}
      </div>

      <div role="status" className="mt-6 space-y-3">
        {failed && !map ? (
          <div className="flex flex-wrap items-center gap-3 rounded-lg bg-coral-soft px-4 py-3 text-coral">
            The official file’s layout did not load.
            <Button onClick={() => setAttempt(attempt + 1)}>Try again</Button>
          </div>
        ) : problems.length > 0 ? (
          <div className="rounded-lg bg-amber-soft px-4 py-3 text-amber">
            <p className="font-semibold">Before you can export</p>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              {problems.map((p) => <li key={p}>{p}</li>)}
            </ul>
          </div>
        ) : null}
        {result?.notes.map((n) => <p key={n} className="text-sm text-muted">{n}</p>)}
      </div>

      <div className="mt-6 flex flex-wrap gap-3">
        <Button variant="primary" disabled={!ready || job === "working"} onClick={exportOfficial}>
          <FileSpreadsheet className="size-5" />
          {job === "working" ? "Filling the official file…" : "Export Official DepEd .xlsx"}
        </Button>
        <Button disabled={!ready} onClick={() => result && downloadJson(`${filename}-ecr-payload.json`, result.payload)}>
          <Download className="size-5" /> Download Export Payload (.json)
        </Button>
      </div>
      <div role="status" className="mt-3 text-sm text-muted">
        {job === "working" ? (
          <p>The first export takes a little longer. Your data stays on this device.</p>
        ) : job?.ok ? (
          <>
            <p>Saved to your downloads. Open it in Excel to see the computed grades.</p>
            {job.warnings.map((w) => <p key={w} className="mt-1">{w}</p>)}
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
  );
}

/** Keeps what is typed locally, so a slow save never moves the cursor. */
function SavedField({
  label, value, hint, numeric, onSave,
}: {
  label: string;
  value?: string;
  hint?: string;
  numeric?: boolean;
  onSave: (value: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <Field label={label} hint={hint}>
      {(p) => (
        <input
          {...p}
          inputMode={numeric ? "numeric" : undefined}
          className={inputClass}
          value={draft ?? value ?? ""}
          onChange={(e) => {
            setDraft(e.target.value);
            onSave(e.target.value);
          }}
          onBlur={() => setDraft(null)}
        />
      )}
    </Field>
  );
}

function SelectField({
  label, value, options, disabled, onChange,
}: {
  label: string;
  value?: string;
  options: string[];
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <Field label={label}>
      {(p) => (
        <select {...p} disabled={disabled} className={inputClass} value={value && options.includes(value) ? value : ""} onChange={(e) => onChange(e.target.value)}>
          <option value="" disabled>Choose</option>
          {options.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      )}
    </Field>
  );
}

function ShsFields({ data, map, save }: { data: ClassData; map: TemplateMap | null; save: (changes: ExportDetails) => void }) {
  const { cls } = data;
  const { category, cluster, shsSubject, termBlock } = cls.details;
  const offered = (map?.subjectCatalog ?? []).filter((s) => s.offerings.some((o) => o.gradeLevel === cls.gradeLevel));
  const inCategory = offered.filter((s) => s.category === category);
  const inCluster = inCategory.filter((s) => s.cluster === cluster);
  const unique = (values: string[]) => [...new Set(values)];
  const offering = map ? findOffering(cls, map).offering : undefined;

  return (
    <>
      <SelectField
        label="Subject category"
        value={category}
        options={unique(offered.map((s) => s.category))}
        onChange={(next) => save({ category: next, cluster: undefined, shsSubject: undefined, termBlock: undefined })}
      />
      <SelectField
        label="Cluster"
        value={cluster}
        disabled={!category}
        options={unique(inCategory.map((s) => s.cluster))}
        onChange={(next) => save({ cluster: next, shsSubject: undefined, termBlock: undefined })}
      />
      <SelectField
        label="Official subject"
        value={shsSubject}
        disabled={!cluster}
        options={unique(inCluster.map((s) => s.subject))}
        onChange={(next) => save({ shsSubject: next, termBlock: undefined })}
      />
      {offering && offering.terms < 3 && (
        <SelectField
          label={offering.terms === 1 ? "Term taught" : "First term taught"}
          value={termBlock}
          options={TERM_BLOCKS.slice(0, 4 - offering.terms)}
          onChange={(next) => save({ termBlock: next })}
        />
      )}
    </>
  );
}
