"use client";

import { Check, CheckCheck, Clock, Minus, Trash2, X } from "lucide-react";
import { Fragment, useState } from "react";
import { addAttendanceDay, cycleMark, removeAttendanceDay, setMarks } from "@/src/lib/actions";
import type { Mark } from "@/src/lib/db";
import { dateLabel, isoDate } from "@/src/lib/format";
import { ABSENCE_LIMIT } from "@/src/lib/metrics";
import { Button, ConfirmDialog, Field, IconButton, inputClass, Segmented } from "../ui";
import { LearnerLink } from "./learner-link";
import { MonthlyDays } from "./monthly-days";
import { NoLearners, type TabProps } from "./workspace";

const MARKS = {
  P: { label: "Present", icon: Check, className: "bg-accent text-on-accent" },
  A: { label: "Absent", icon: X, className: "bg-solid-coral text-on-coral" },
  L: { label: "Late", icon: Clock, className: "bg-solid-amber text-on-amber" },
  none: { label: "Not marked", icon: Minus, className: "bg-shade text-ink" },
};

/** Grade 1 also records days present per month, on its own official sheet. */
export function Attendance(props: TabProps) {
  const [view, setView] = useState<"daily" | "monthly">("daily");
  if (props.data.cls.gradeLevel !== 1 || props.data.students.length === 0) return <DailyMarks {...props} />;
  return (
    <>
      <div className="mb-6">
        <Segmented
          label="Attendance view" value={view} onChange={setView}
          options={[{ value: "daily", label: "Daily marks" }, { value: "monthly", label: "Monthly totals" }]}
        />
      </div>
      {view === "daily" ? <DailyMarks {...props} /> : <MonthlyDays {...props} />}
    </>
  );
}

function DailyMarks({ data, metrics, openTab }: TabProps) {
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
        <p className="rounded-md border border-dashed border-line-strong px-6 py-14 text-center text-muted">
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
                className={`min-h-11 shrink-0 rounded-md px-3 font-semibold transition-colors duration-150 ${
                  d.id === day.id ? "bg-accent text-on-accent" : "bg-shade text-ink hover:bg-shade-hover"
                }`}
              >
                {dateLabel(d.date)}
              </button>
            ))}
          </div>

          <section className="overflow-hidden rounded-lg border border-rule shadow-card bg-surface">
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
                    <CheckCheck aria-hidden className="size-5" /> Mark All Present
                  </Button>
                )}
                <IconButton label={`Remove ${dateLabel(day.date)}`} onClick={() => setRemoving(true)}>
                  <Trash2 aria-hidden className="size-5" />
                </IconButton>
              </div>
            </div>
            <table className="ruled w-full text-left">
              <thead className="bg-shade">
                <tr>
                  <th scope="col" className="py-3 pl-3 pr-2 sm:px-6">Learner</th>
                  <th scope="col" className="px-1 py-3">Status</th>
                  <th scope="col" className="py-3 pl-1 pr-3 text-right sm:px-6">Absences</th>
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
                        <th scope="colgroup" colSpan={4} className="px-4 py-1.5 text-sm sm:px-6">
                          {label} ({rows.length})
                        </th>
                      </tr>
                      {rows.map(({ student, absences, lates, isOftenAbsent }) => {
                        const mark = MARKS[day.marks[student.id] ?? "none"];
                        return (
                          <tr key={student.id} className="border-t border-line">
                            <th scope="row" className="py-1.5 pl-3 pr-2 font-medium sm:px-6"><LearnerLink student={student} /></th>
                            <td className="px-1 py-1.5">
                              <button
                                type="button"
                                aria-label={`${student.name}: ${mark.label}. Change status`}
                                onClick={() => {
                                  setUndo(null);
                                  cycleMark(day.id, student.id);
                                }}
                                className={`inline-flex min-h-11 w-31 items-center sm:w-34 gap-2 rounded-md px-3 font-semibold transition-[filter] duration-150 hover:brightness-90 ${mark.className}`}
                              >
                                <mark.icon aria-hidden className="size-4 shrink-0" /> {mark.label}
                              </button>
                            </td>
                            <td className="px-3 py-1.5 text-right tabular-nums sm:px-6">
                              <span
                                title={isOftenAbsent ? `${ABSENCE_LIMIT} or more absences` : undefined}
                                className={isOftenAbsent ? "rounded bg-solid-amber px-2 py-1 font-bold text-on-amber" : ""}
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
