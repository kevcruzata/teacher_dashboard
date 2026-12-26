"use client";

import { CalendarDays } from "lucide-react";
import { useState } from "react";
import { exportXlsx, type ExportResponse } from "@/src/lib/export-xlsx";
import { downloadFile, plural, XLSX_TYPE } from "@/src/lib/format";
import type { ClassData } from "@/src/lib/metrics";
import { buildSf2 } from "@/src/lib/sf2";
import { InfoTip } from "../info-tip";
import { Button } from "../ui";

const monthName = (month: string) =>
  new Date(`${month}-01T00:00:00`).toLocaleDateString("en-PH", { month: "long", year: "numeric" });

/** School Form 2, DepEd's monthly attendance report, with a sheet for each month. */
export function Sf2Export({ data, filename, keepBlankRows, locked, onOpenAttendance }: {
  data: ClassData; filename: string; keepBlankRows: boolean; locked: boolean; onOpenAttendance: () => void;
}) {
  const [job, setJob] = useState<"working" | ExportResponse | null>(null);
  const { months, payload } = buildSf2(data);
  const none = months.length === 0;

  async function run() {
    setJob("working");
    const response = await exportXlsx({ ...payload, keepBlankRows });
    if (response.ok) downloadFile(`${filename}-sf2-attendance.xlsx`, new Blob([response.file], { type: XLSX_TYPE }));
    setJob(response);
  }

  return (
    <section aria-labelledby="sf2-heading" className="mt-8 border-t border-line pt-6">
      <div className="flex items-center gap-1">
        <h3 id="sf2-heading" className="text-lg font-bold">Monthly attendance, School Form 2 (SF2)</h3>
        <InfoTip about="School Form 2">
          One sheet for each month with recorded attendance. An x is absent and a half-shaded box is late. Late enrollment,
          drop outs and transfers in are not kept in this app, so type those on the sheet. The totals update by themselves.
        </InfoTip>
      </div>
      <p className="mt-1 text-muted">
        {none
          ? "No attendance recorded yet. Mark at least one day to make this file."
          : `${plural(months.length, "month", "months")}, ${plural(payload.days.length, "class day", "class days")}: ${
            months.length > 1 ? `${monthName(months[0])} to ${monthName(months.at(-1)!)}` : monthName(months[0])}.`}
      </p>
      <div className="mt-4">
        {none ? (
          <Button onClick={onOpenAttendance}>Open Attendance</Button>
        ) : (
          <Button className="min-h-13 px-6 text-lg" disabled={locked || job === "working"} onClick={run}>
            <CalendarDays aria-hidden className="size-5" />
            {job === "working" ? "Filling the SF2…" : "Export SF2 .xlsx"}
          </Button>
        )}
      </div>
      <div role="status" className="mt-3">
        {job === "working" ? (
          <p className="text-muted">The first export takes a little longer. Your data stays on this device.</p>
        ) : job?.ok ? (
          <>
            <p>Saved to your downloads, with a sheet for each month.</p>
            {job.warnings.map((w) => <p key={w} className="mt-1 text-sm text-muted">{w}</p>)}
          </>
        ) : job ? (
          <div className="text-coral">
            <p>{job.errors.length ? "The SF2 was not made. Fix these first:" : "The SF2 could not be made. Check your connection and try again."}</p>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              {job.errors.map((e) => <li key={e}>{e}</li>)}
            </ul>
          </div>
        ) : null}
      </div>
    </section>
  );
}
