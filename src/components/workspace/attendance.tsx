"use client";

import { CalendarDays, Check, CheckCheck, ChevronLeft, ChevronRight, Clock, Trash2, X } from "lucide-react";
import { Fragment, useState, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import { changeMarks, removeAttendanceDay, toggleMark } from "@/src/lib/actions";
import type { Mark, Student } from "@/src/lib/db";
import { inClass, joinedLabel, leftLabel } from "@/src/lib/enrollment";
import { dateLabel, isoDate, plural } from "@/src/lib/format";
import { ABSENCE_LIMIT } from "@/src/lib/metrics";
import { Button, ConfirmDialog, Count, IconButton, Segmented, trashTone } from "../ui";
import { Calendar, isWeekend, shiftDate } from "./calendar";
import { SEX_GROUPS } from "./gradebook";
import { LearnerLink } from "./learner-link";
import { MonthlyDays } from "./monthly-days";
import { TabTools } from "./tab-tools";
import { SOLID } from "./tones";
import { NoLearners, type TabProps } from "./workspace";

const MARKS = [
  { mark: "P", label: "Present", icon: Check, on: "bg-part-g text-on-part" },
  { mark: "L", label: "Late", icon: Clock, on: "bg-solid-amber text-on-amber" },
  { mark: "A", label: "Absent", icon: X, on: "bg-solid-coral text-on-coral" },
] as const;

/** A gap before the totals of all days, which do not belong to the day on screen. */
// Half of the gap comes out of the column on each side, so those two are wider.
const overall = "border-l-24 border-l-canvas";

/** The arrow keys move between the boxes, like in the gradebook. */
function moveBetweenBoxes(event: KeyboardEvent<HTMLTableSectionElement>) {
  const [row, column] = ((event.target as HTMLElement).dataset.box ?? "").split(":").map(Number);
  const step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[event.key];
  if (!step || Number.isNaN(column)) return;
  event.preventDefault();
  // Learners who were not in class that day have no boxes, so go past them.
  const next = (n: number) => event.currentTarget.querySelector<HTMLElement>(`[data-box="${row + step[0] * n}:${column + step[1] * n}"]`);
  for (let n = 1; n <= event.currentTarget.rows.length; n++) {
    const box = next(n);
    if (box) return box.focus();
    if (step[1]) return;
  }
}

/** Grade 1 also records days present per month, on its own official sheet. */
export function Attendance(props: TabProps) {
  const [view, setView] = useState<"daily" | "monthly">("daily");
  if (props.data.cls.gradeLevel !== 1 || props.data.students.length === 0) return <DailyMarks {...props} />;
  return (
    <>
      <TabTools>
        <Segmented
          label="Attendance view" value={view} onChange={setView}
          options={[{ value: "daily", label: "Daily marks" }, { value: "monthly", label: "Monthly totals" }]}
        />
      </TabTools>
      {view === "daily" ? <DailyMarks {...props} /> : <MonthlyDays {...props} />}
    </>
  );
}

function DailyMarks({ data, metrics, openTab }: TabProps) {
  const today = isoDate(new Date());
  const { cls, days } = data;
  const recorded = new Set(days.map((d) => d.date));
  const [chosen, setChosen] = useState<string | null>(null);
  const [calendarOpen, setCalendarOpen] = useState(false); // only matters when there is no room beside the list
  // The records load in the browser, so this never runs on the server.
  const [beside, setBeside] = useState(() => {
    try {
      return localStorage.getItem("calendar") !== "hidden";
    } catch {
      return true;
    }
  });
  const [undo, setUndo] = useState<{ date: string; marks: Record<string, Mark> } | null>(null);
  const [removing, setRemoving] = useState(false);

  if (data.students.length === 0) return <NoLearners openTab={openTab} purpose="mark who is present" />;

  // Opens on today. On a weekend, on the last day that was recorded.
  const date = chosen ?? (isWeekend(today) ? (days.findLast((d) => d.date <= today)?.date ?? today) : today);
  const day = days.find((d) => d.date === date);
  const marks = day?.marks ?? {};
  // Not yet enrolled or already gone. A mark made anyway stays in view, so it can be corrected.
  const isHere = (s: Student) => inClass(s, date) || Boolean(marks[s.id]);
  const here = data.students.filter(isHere);
  const total = here.length;
  const count = (mark: Mark) => here.filter((s) => marks[s.id] === mark).length;
  const unmarked = here.filter((s) => !marks[s.id]).length;
  const fillRest = unmarked > 0 && unmarked < total;

  function choose(next: string) {
    setChosen(next);
    setUndo(null);
    setCalendarOpen(false);
  }
  function showBeside(show: boolean) {
    flushSync(() => setBeside(show));
    document.getElementById(show ? "hide-calendar" : "show-calendar")?.focus();
    try {
      localStorage.setItem("calendar", show ? "shown" : "hidden");
    } catch {
      // Private browsing can block storage. It still changes for this visit.
    }
  }
  /** The next school day in one direction. Weekends are skipped unless they were recorded. */
  function neighbor(step: 1 | -1) {
    let next = shiftDate(date, step);
    while (isWeekend(next) && !recorded.has(next)) next = shiftDate(next, step);
    return next;
  }
  const following = neighbor(1);
  const rows = SEX_GROUPS.flatMap(({ sex }) => metrics.students.filter((s) => s.student.sex === sex));

  return (
    <div className="@container">
      <div className={`grid items-start gap-6 ${beside ? "@4xl:grid-cols-[22rem_minmax(0,1fr)]" : ""}`}>
        <div className={beside ? "@4xl:sticky @4xl:top-[calc(var(--pinned)+1rem)]" : "@4xl:hidden"}>
          <Button aria-expanded={calendarOpen} onClick={() => setCalendarOpen(!calendarOpen)} className="on-sheet w-full @4xl:hidden">
            <CalendarDays aria-hidden className="size-5" /> {calendarOpen ? "Hide calendar" : "Choose a date"}
          </Button>
          <div className={calendarOpen ? "mt-3 @4xl:mt-0" : "hidden @4xl:block"}>
            <Calendar selected={date} today={today} recorded={recorded} onSelect={choose} onHide={() => showBeside(false)} />
          </div>
        </div>

        <section aria-label="Attendance for the day" className="overflow-hidden rounded-lg border border-rule bg-surface shadow-card">
          <div data-hover className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 p-4 sm:px-6">
            <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-start">
              <IconButton label="Previous school day" className="-ml-2" onClick={() => choose(neighbor(-1))}>
                <ChevronLeft aria-hidden className="size-5" />
              </IconButton>
              <div className="max-sm:text-center">
                <h2 className="text-xl font-bold">{dateLabel(date, "long")}</h2>
                <p role="status" className="mt-1 text-sm tabular-nums text-muted">
                  {unmarked === total ? "Nothing marked yet" : `${count("P")} present, ${count("L")} late, ${count("A")} absent${unmarked ? `, ${unmarked} not marked` : ""}`}
                </p>
              </div>
              <IconButton label="Next school day" className="max-sm:-mr-2" disabled={following > today && !recorded.has(following)} onClick={() => choose(following)}>
                <ChevronRight aria-hidden className="size-5" />
              </IconButton>
            </div>
            <div className="flex items-center gap-2 max-sm:w-full">
              {!beside && (
                <Button id="show-calendar" className="hidden! @4xl:inline-flex!" onClick={() => showBeside(true)}>
                  <CalendarDays aria-hidden className="size-5" /> Show calendar
                </Button>
              )}
              {undo?.date === date ? (
                <Button
                  className="max-sm:flex-1"
                  onClick={async () => {
                    await changeMarks(cls.id, date, () => undo.marks);
                    setUndo(null);
                  }}
                >
                  Undo mark all
                </Button>
              ) : (
                <Button
                  variant="primary" className="max-sm:flex-1" disabled={total === 0}
                  onClick={async () => {
                    setUndo({ date, marks });
                    const present = Object.fromEntries(here.map((s) => [s.id, "P" as const]));
                    await changeMarks(cls.id, date, (now) => (fillRest ? { ...present, ...now } : present));
                  }}
                >
                  <CheckCheck aria-hidden className="size-5" /> {fillRest ? "Mark the rest present" : "Mark all present"}
                </Button>
              )}
              {day && (
                <IconButton label={`Remove ${dateLabel(date)}`} text="Remove" className={`on-hover ${trashTone}`} onClick={() => setRemoving(true)}>
                  <Trash2 aria-hidden className="size-5" />
                </IconButton>
              )}
            </div>
          </div>
          <table className="ruled w-full text-left">
            <thead className="bg-shade">
              <tr>
                <th rowSpan={2} scope="col" className="py-2 pl-4 pr-2 align-bottom sm:pl-6">Learner</th>
                <th colSpan={3} scope="colgroup" className="px-2 py-2 text-center">This day</th>
                <th colSpan={3} scope="colgroup" className={`hidden px-4 py-2 text-center sm:table-cell ${overall} ${SOLID.g}`}>
                  Overall <span className="font-normal">in {plural(days.length, "day")}</span>
                </th>
              </tr>
              <tr className="text-sm">
                {MARKS.map((m, i) => (
                  <th key={m.mark} scope="col" className={`w-14 py-2 text-center ${i === 2 ? "sm:w-19 @6xl:w-23" : "sm:w-16 @6xl:w-20"}`}>{m.label}</th>
                ))}
                {MARKS.map((m, i) => (
                  <th key={m.mark} scope="col" className={`hidden bg-tint-g px-1 py-2 text-center sm:table-cell ${i === 0 ? `w-19 @6xl:w-23 ${overall}` : "w-16 @6xl:w-20"}`}>{m.label}</th>
                ))}
              </tr>
            </thead>
            <tbody onKeyDown={moveBetweenBoxes}>
              {rows.map(({ student, presents, absences, lates, isOftenAbsent }, row) => {
                const group = SEX_GROUPS.find((g) => g.sex === student.sex)!;
                return (
                <Fragment key={student.id}>
                  {student.sex !== rows[row - 1]?.student.sex && (
                    <tr>
                      <th scope="colgroup" colSpan={4} className={`px-4 py-2 sm:px-6 ${group.tone}`}>
                        {group.label} <Count n={rows.filter((r) => r.student.sex === student.sex).length} />
                      </th>
                      <td colSpan={3} className={`hidden sm:table-cell ${overall} ${group.tone}`} />
                    </tr>
                  )}
                  <tr>
                    <th scope="row" className="relative py-1.5 pl-4 pr-2 font-medium sm:pl-6">
                      <LearnerLink student={student} />
                      {presents + absences + lates > 0 && (
                        <span className="block text-sm font-normal text-muted sm:hidden">
                          Overall: {presents} present, {lates} late, <span className={isOftenAbsent ? "font-bold text-amber" : ""}>{absences} absent</span>
                        </span>
                      )}
                    </th>
                    {!isHere(student) ? (
                      <td colSpan={3} className="px-2 py-1.5 text-center text-sm text-muted">
                        <span className="flex min-h-11 items-center justify-center">
                          {student.joined && date < student.joined.date
                            ? `${joinedLabel(student)} on ${dateLabel(student.joined.date)}`
                            : `${leftLabel(student)}, last day ${dateLabel(student.left!.date)}`}
                        </span>
                      </td>
                    ) : MARKS.map((m, column) => {
                      const isOn = marks[student.id] === m.mark;
                      return (
                        <td key={m.mark} className="py-1.5 text-center">
                          <button
                            type="button" data-box={`${row}:${column}`} aria-pressed={isOn} aria-label={`${student.name}: ${m.label}`}
                            onClick={() => {
                              setUndo(null);
                              toggleMark(cls.id, date, student.id, m.mark);
                            }}
                            className={`inline-flex size-11 items-center justify-center rounded-md align-middle font-semibold ${
                              isOn ? `${m.on} shadow-raised` : "bg-sunken text-muted hover:bg-shade-hover hover:text-ink"
                            }`}
                          >
                            {isOn ? <m.icon aria-hidden className="size-5" strokeWidth={2.75} /> : <span aria-hidden>{m.mark}</span>}
                          </button>
                        </td>
                      );
                    })}
                    <td className={`hidden bg-tint-g px-1 py-1.5 text-center text-lg font-bold tabular-nums sm:table-cell ${overall}`}>
                      <span className={presents ? "" : "font-normal text-muted"}>{presents}</span>
                    </td>
                    <td className="hidden bg-tint-g px-1 py-1.5 text-center text-lg font-bold tabular-nums sm:table-cell">
                      <span className={lates ? "" : "font-normal text-muted"}>{lates}</span>
                    </td>
                    <td className="hidden bg-tint-g px-1 py-1.5 text-center text-lg font-bold tabular-nums sm:table-cell">
                      <span
                        title={isOftenAbsent ? `${ABSENCE_LIMIT} or more absences` : undefined}
                        className={isOftenAbsent ? "rounded bg-solid-amber px-2.5 py-1 text-on-amber" : absences ? "" : "font-normal text-muted"}
                      >
                        {absences}
                      </span>
                    </td>
                  </tr>
                </Fragment>
                );
              })}
            </tbody>
          </table>
        </section>
      </div>

      {removing && day && (
        <ConfirmDialog
          title="Remove this date?"
          confirmLabel="Remove date"
          onClose={() => setRemoving(false)}
          onConfirm={async () => {
            await removeAttendanceDay(day.id);
            setRemoving(false);
            setChosen(date);
            setUndo(null);
          }}
        >
          All attendance marks for {dateLabel(day.date, "long")} will be deleted.
        </ConfirmDialog>
      )}
    </div>
  );
}
