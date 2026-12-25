"use client";

import { Check, CheckCheck, Clock, Minus, Trash2, X } from "lucide-react";
import { Fragment, useState } from "react";
import { addAttendanceDay, cycleMark, removeAttendanceDay, setMarks } from "@/src/lib/actions";
import type { Mark } from "@/src/lib/db";
import { dateLabel, isoDate } from "@/src/lib/format";
import { ABSENCE_LIMIT, type ClassData, type ClassMetrics } from "@/src/lib/metrics";
import { Button, ConfirmDialog, Field, IconButton, inputClass } from "../ui";
import { NoLearners, type TabId } from "./workspace";

const MARKS = {
  P: { label: "Present", icon: Check, className: "bg-accent-soft text-accent border-accent/30" },
  A: { label: "Absent", icon: X, className: "bg-coral-soft text-coral border-coral/30" },
  L: { label: "Late", icon: Clock, className: "bg-amber-soft text-amber border-amber/30" },
  none: { label: "Not marked", icon: Minus, className: "bg-canvas text-muted border-line-strong border-dashed" },
};

export function Attendance({
  data,
  metrics,
  openTab,
}: {
  data: ClassData;
  metrics: ClassMetrics;
  openTab: (tab: TabId) => void;
}) {
  const today = isoDate(new Date());
  const [newDate, setNewDate] = useState(today);
  const [chosen, setChosen] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ dayId: string; marks: Record<string, Mark> } | null>(null);
  const [removing, setRemoving] = useState(false);

  if (data.students.length === 0) return <NoLearners openTab={openTab} purpose="mark who is present" />;

  const { cls, days } = data;
  const day = days.find((d) => d.date === chosen) ?? days.at(-1);
  const count = (mark: Mark) => data.students.filter((s) => day?.marks[s.id] === mark).length;
  const unmarked = data.students.filter((s) => !day?.marks[s.id]).length;
  const dateOk = /^\d{4}-\d{2}-\d{2}$/.test(newDate) && newDate <= today;

  return (
    <div>
      <form
        className="mb-6 flex flex-wrap items-end gap-3"
        onSubmit={async (event) => {
          event.preventDefault();
          if (!dateOk) return;
          await addAttendanceDay(cls.id, newDate);
          setChosen(newDate);
          setUndo(null);
        }}
      >
        <Field label="Date" className="w-48">
          {(p) => (
            <input {...p} type="date" max={today} className={inputClass} value={newDate} onChange={(e) => setNewDate(e.target.value)} />
          )}
        </Field>
        <Button type="submit" variant={day ? "secondary" : "primary"} disabled={!dateOk}>
          Add Date
        </Button>
      </form>

      {!day ? (
        <p className="rounded-xl border border-dashed border-line-strong px-6 py-14 text-center text-muted">
          No attendance yet. Add a date to start.
        </p>
      ) : (
        <>
          <div role="group" aria-label="Recorded dates, newest first" className="mb-6 flex gap-2 overflow-x-auto p-1">
            {[...days].reverse().map((d) => (
              <button
                key={d.id}
                type="button"
                aria-pressed={d.id === day.id}
                onClick={() => {
                  setChosen(d.date);
                  setUndo(null);
                }}
                className={`min-h-11 shrink-0 rounded-lg border px-3 text-[15px] font-semibold transition-colors duration-150 ${
                  d.id === day.id ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink"
                }`}
              >
                {dateLabel(d.date)}
              </button>
            ))}
          </div>

          <section className="overflow-hidden rounded-xl border border-line bg-surface">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line p-4 sm:px-6">
              <div>
                <h2 className="text-xl font-bold">{dateLabel(day.date, "long")}</h2>
                <p role="status" className="mt-1 text-sm tabular-nums text-muted">
                  {count("P")} present, {count("A")} absent, {count("L")} late{unmarked > 0 && `, ${unmarked} not marked`}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {undo?.dayId === day.id ? (
                  <Button
                    onClick={async () => {
                      await setMarks(undo.dayId, undo.marks);
                      setUndo(null);
                    }}
                  >
                    Undo mark all
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    onClick={async () => {
                      setUndo({ dayId: day.id, marks: day.marks });
                      await setMarks(day.id, Object.fromEntries(data.students.map((s) => [s.id, "P" as const])));
                    }}
                  >
                    <CheckCheck className="size-5" /> Mark All Present
                  </Button>
                )}
                <IconButton label={`Remove ${dateLabel(day.date)}`} onClick={() => setRemoving(true)}>
                  <Trash2 className="size-5" />
                </IconButton>
              </div>
            </div>
            <table className="w-full text-left">
              <thead className="text-sm text-muted">
                <tr>
                  <th scope="col" className="px-4 py-3 sm:px-6">Learner</th>
                  <th scope="col" className="px-1 py-3">Status</th>
                  <th scope="col" className="px-1 py-3 text-right sm:px-6">Absences</th>
                  <th scope="col" className="hidden px-6 py-3 text-right sm:table-cell">Lates</th>
                </tr>
              </thead>
              <tbody>
                {([["Male", "M"], ["Female", "F"]] as const).map(([label, sex]) => {
                  const rows = metrics.students.filter((s) => s.student.sex === sex);
                  if (rows.length === 0) return null;
                  return (
                    <Fragment key={sex}>
                      <tr className="bg-sunken">
                        <th scope="colgroup" colSpan={4} className="px-4 py-2 text-sm text-muted sm:px-6">
                          {label} ({rows.length})
                        </th>
                      </tr>
                      {rows.map(({ student, absences, lates, isOftenAbsent }) => {
                        const mark = MARKS[day.marks[student.id] ?? "none"];
                        return (
                          <tr key={student.id} className="border-t border-line">
                            <th scope="row" className="px-4 py-1.5 font-medium sm:px-6">{student.name}</th>
                            <td className="px-1 py-1.5">
                              <button
                                type="button"
                                aria-label={`${student.name}: ${mark.label}. Change status`}
                                onClick={() => {
                                  setUndo(null);
                                  cycleMark(day.id, student.id);
                                }}
                                className={`inline-flex min-h-11 w-32 items-center gap-2 rounded-lg border px-3 text-[15px] font-semibold transition-colors duration-150 hover:border-current ${mark.className}`}
                              >
                                <mark.icon className="size-4 shrink-0" /> {mark.label}
                              </button>
                            </td>
                            <td className="px-3 py-1.5 text-right tabular-nums sm:px-6">
                              <span
                                title={isOftenAbsent ? `${ABSENCE_LIMIT} or more absences` : undefined}
                                className={isOftenAbsent ? "rounded-md bg-amber-soft px-2 py-1 font-bold text-amber" : ""}
                              >
                                {absences}
                              </span>
                            </td>
                            <td className="hidden px-6 py-1.5 text-right tabular-nums sm:table-cell">{lates}</td>
                          </tr>
                        );
                      })}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </section>
        </>
      )}

      {removing && day && (
        <ConfirmDialog
          title="Remove this date?"
          confirmLabel="Remove date"
          onClose={() => setRemoving(false)}
          onConfirm={async () => {
            await removeAttendanceDay(day.id);
            setRemoving(false);
            setChosen(null);
          }}
        >
          All attendance marks for {dateLabel(day.date, "long")} will be deleted.
        </ConfirmDialog>
      )}
    </div>
  );
}
