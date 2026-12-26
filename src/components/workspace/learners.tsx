"use client";

import { ClipboardPaste, Pencil, Plus, Trash2 } from "lucide-react";
import { useLayoutEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { addStudents, removeStudent, updateStudent, type StudentInput } from "@/src/lib/actions";
import type { Sex, Student } from "@/src/lib/db";
import { DROP_REASONS, joinedLabel, leftLabel } from "@/src/lib/enrollment";
import { plural } from "@/src/lib/format";
import type { StudentSummary } from "@/src/lib/metrics";
import type { Plan } from "@/src/lib/plan";
import { Avatar, PhotoField } from "../photo";
import { Badge, Button, ConfirmDialog, Count, Dialog, Field, Heading, IconButton, inputClass, Segmented, SelectField } from "../ui";
import { SEX_GROUPS } from "./gradebook";
import { learnerHref } from "./learner-link";
import { LearnerProfile } from "./learner-profile";
import type { TabProps } from "./workspace";

const SEXES: { value: Sex; label: string }[] = [
  { value: "M", label: "Male" },
  { value: "F", label: "Female" },
];

type Open = { kind: "add" } | { kind: "paste" } | { kind: "edit"; student: Student } | { kind: "remove"; student: Student };

const birthLabel = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" });
};

/** Room for a learner's progress beside the list. On smaller screens it takes the whole page. */
const WIDE = "(min-width: 80rem)";
const watchWidth = (listener: () => void) => {
  const query = matchMedia(WIDE);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
};

export const useRoomForPanel = () => useSyncExternalStore(watchWidth, () => matchMedia(WIDE).matches, () => true);

/** 'summary' is the learner whose progress is open beside the list. */
export function Learners({ summary, ...props }: TabProps & { summary?: StudentSummary }) {
  const { data, metrics, openTab } = props;
  const { plan } = metrics;
  const { cls, students } = data;
  const [open, setOpen] = useState<Open | null>(null);
  const close = () => setOpen(null);
  const chosen = summary?.student.id;
  const table = useRef<HTMLTableElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const clicked = useRef<{ id: string; top: number } | null>(null);
  const nameOf = (id: string) => table.current?.querySelector<HTMLElement>(`[data-learner="${id}"]`);

  /** Remembers where a row is on screen, so it stays there when the list changes shape. */
  function hold(id: string) {
    const top = nameOf(id)?.getBoundingClientRect().top;
    clicked.current = top === undefined ? null : { id, top };
  }

  useLayoutEffect(() => {
    const box = list.current;
    const held = clicked.current;
    clicked.current = null;
    if (!box) return;
    const row = nameOf(held?.id ?? chosen ?? "");
    if (!row) return;
    if (!chosen) {
      if (held) window.scrollBy({ top: row.getBoundingClientRect().top - held.top, behavior: "instant" });
      return;
    }
    // The page scrolls the progress, so each learner starts from the top of it.
    const above = box.parentElement!.getBoundingClientRect().top - parseFloat(getComputedStyle(box).top);
    if (above < 0) window.scrollBy({ top: above, behavior: "instant" });
    const frame = box.getBoundingClientRect();
    const target = Math.min(Math.max(held?.top ?? frame.top + frame.height / 2, frame.top + 48), Math.min(frame.bottom, innerHeight) - 96);
    box.scrollTop += row.getBoundingClientRect().top - target;
  }, [chosen]);

  function closePanel() {
    if (chosen) {
      nameOf(chosen)?.focus({ preventScroll: true });
      hold(chosen);
    }
    openTab("learners");
  }
  const males = students.filter((s) => s.sex === "M").length;
  const missing = (value: string | undefined, required: boolean, label: string) =>
    value || (required ? <Badge tone="amber">Add {label}</Badge> : <span className="text-muted">None</span>);

  return (
    <section>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <Heading
            flush title={plural(students.length, "learner")}
            note={`Click a row to see how that learner is doing. The official file holds ${plan.capacityPerSex} male and ${plan.capacityPerSex} female learners.`}
          >
            {males} male, {students.length - males} female
          </Heading>
        </div>
        <div className="on-sheet flex flex-wrap gap-3">
          <Button variant={students.length ? "secondary" : "primary"} onClick={() => setOpen({ kind: "paste" })}>
            <ClipboardPaste aria-hidden className="size-4" /> Paste a list
          </Button>
          <Button variant={students.length ? "primary" : "secondary"} onClick={() => setOpen({ kind: "add" })}>
            <Plus aria-hidden className="size-5" /> Add learner
          </Button>
        </div>
      </div>

      {students.length === 0 ? (
        <p className="rounded-md bg-sunken px-6 py-12 text-lg text-muted">
          Paste your class list to add everyone at once{plan.needsBirthdate ? ", with LRNs and birthdates on the same lines" : plan.needsLrn ? ", with LRNs on the same lines" : ""}.
        </p>
      ) : (
        <div
          data-panel={summary ? "" : undefined}
          className={`group/list grid items-start gap-6 ${summary ? "grid-cols-[21rem_minmax(0,1fr)]" : "max-w-[64rem]"}`}
          onKeyDown={(event) => {
            if (event.key === "Escape" && summary && !open) closePanel();
          }}
        >
        <div
          ref={list}
          className={`rounded-lg border border-rule shadow-card bg-surface ${summary ? "sticky top-[calc(var(--pinned)+1rem)] max-h-[calc(100dvh-var(--pinned)-2rem)] overflow-y-auto" : "overflow-clip"}`}
        >
          {/* Cuts off the buttons that wait beside their row, so the list never scrolls sideways. */}
          <div className="overflow-clip">
            <table ref={table} className="ruled w-full text-left">
              <thead className="bg-shade">
                <tr>
                  <th scope="col" className="px-4 py-2.5">Full name</th>
                  <th scope="col" className="hidden px-4 py-2.5 md:table-cell group-data-panel/list:hidden"><span className={plan.needsBirthdate ? "" : "block min-w-76"}><abbr title="Learner Reference Number" className="no-underline">LRN</abbr></span></th>
                  {plan.needsBirthdate && <th scope="col" className="hidden px-4 py-2.5 md:table-cell group-data-panel/list:hidden"><span className="block min-w-76">Birthdate</span></th>}
                </tr>
              </thead>
              {SEX_GROUPS.map(({ label, sex, tone }) => {
                const rows = students.filter((s) => s.sex === sex);
                return rows.length === 0 ? null : (
                  <tbody key={sex}>
                    <tr><th scope="colgroup" colSpan={3} className={`px-4 py-2 ${tone}`}>{label} <Count n={rows.length} /></th></tr>
                    {rows.map((s) => {
                      const lrn = missing(s.lrn, plan.needsLrn, "LRN");
                      const born = plan.needsBirthdate && missing(s.birthdate && birthLabel(s.birthdate), true, "birthdate");
                      return (
                        <tr
                          key={s.id} data-open={s.id === chosen || undefined}
                          className="relative cursor-pointer border-t border-line [--row:var(--surface)] data-open:bg-accent-soft data-open:[--row:var(--accent-soft)]"
                          onClick={(event) => {
                            // Not for the edit and remove buttons, or while copying an LRN.
                            if ((event.target as HTMLElement).closest("[data-actions]") || getSelection()?.toString()) return;
                            event.currentTarget.querySelector<HTMLElement>("[data-learner]")?.focus({ preventScroll: true });
                            hold(s.id);
                            if (s.id === chosen) openTab("learners");
                            else window.history.replaceState(null, "", learnerHref(s));
                          }}
                        >
                          <th scope="row" className="px-4 py-1.5 font-semibold max-md:touch-room group-data-panel/list:touch-room">
                            <div className="flex items-center gap-3">
                              <Avatar name={s.name} photo={s.photo} />
                              <div className="min-w-0">
                                {/* The click goes up to the row. */}
                                <button
                                  type="button" data-learner={s.id} aria-expanded={s.id === chosen} aria-controls={s.id === chosen ? "learner-panel" : undefined}
                                  className="min-h-11 text-left font-semibold"
                                >
                                  {s.name}
                                </button>
                                {(s.joined || s.left) && (
                                  <span className="mb-1 flex flex-wrap gap-1.5">
                                    {s.joined && <Badge tone="green">{joinedLabel(s)}</Badge>}
                                    {s.left && <Badge tone="amber">{leftLabel(s)}</Badge>}
                                  </span>
                                )}
                                <span className="mt-0.5 flex flex-col items-start gap-1 text-sm font-normal tabular-nums text-muted md:hidden group-data-panel/list:flex">{lrn}{born && <span>{born}</span>}</span>
                              </div>
                            </div>
                            <div className="row-tools row-cover absolute inset-y-0 right-0 flex items-center gap-1 pl-10 pr-2">
                              {/* For the mouse only: the name is the same button, and the click goes up to the row. */}
                              <span aria-hidden className="mr-1 hidden h-8 items-center whitespace-nowrap rounded-md bg-accent px-2.5 text-sm text-on-accent sm:pointer-fine:flex group-data-panel/list:hidden!">
                                See progress
                              </span>
                              <span data-actions className="flex cursor-default">
                                <IconButton label={`Edit ${s.name}`} text="Edit" onClick={() => setOpen({ kind: "edit", student: s })}>
                                  <Pencil aria-hidden className="size-4" />
                                </IconButton>
                                <IconButton label={`Remove ${s.name}`} text="Remove" onClick={() => setOpen({ kind: "remove", student: s })}>
                                  <Trash2 aria-hidden className="size-4" />
                                </IconButton>
                              </span>
                            </div>
                          </th>
                          <td className="hidden px-4 py-1.5 tabular-nums md:table-cell group-data-panel/list:hidden">{lrn}</td>
                          {plan.needsBirthdate && <td className="hidden px-4 py-1.5 tabular-nums md:table-cell group-data-panel/list:hidden">{born}</td>}
                        </tr>
                      );
                    })}
                  </tbody>
                );
              })}
            </table>
          </div>
        </div>
        {summary && (
          <aside
            id="learner-panel" key={chosen} aria-label={`Progress of ${summary.student.name}`}
            className="rounded-lg bg-shade p-4"
          >
            <LearnerProfile {...props} summary={summary} panel={{ close: closePanel, edit: () => setOpen({ kind: "edit", student: summary.student }) }} />
          </aside>
        )}
        </div>
      )}

      {(open?.kind === "add" || open?.kind === "edit") && (
        <LearnerDialog classId={cls.id} plan={plan} students={students} student={open.kind === "edit" ? open.student : undefined} onClose={close} />
      )}
      {open?.kind === "paste" && <PasteDialog classId={cls.id} plan={plan} students={students} onClose={close} />}
      {open?.kind === "remove" && (
        <ConfirmDialog
          title={`Remove ${open.student.name}?`}
          confirmLabel="Remove learner"
          onClose={close}
          onConfirm={async () => {
            await removeStudent(open.student);
            close();
          }}
        >
          Their records and attendance in this class will be deleted too. You can undo this until you close the class.
        </ConfirmDialog>
      )}
    </section>
  );
}

function LearnerDialog({
  classId, plan, students, student, onClose,
}: {
  classId: string;
  plan: Plan;
  students: Student[];
  student?: Student;
  onClose: () => void;
}) {
  const [form, setForm] = useState({
    name: student?.name ?? "", lrn: student?.lrn ?? "", sex: student?.sex ?? ("M" as Sex), birthdate: student?.birthdate ?? "", photo: student?.photo,
    joined: { how: student?.joined?.how ?? ("" as const), date: student?.joined?.date ?? "", school: student?.joined?.school ?? "" },
    left: { how: student?.left?.how ?? ("" as const), date: student?.left?.date ?? "", school: student?.left?.school ?? "", reason: student?.left?.reason ?? "" },
  });
  const { joined, left } = form;
  const setJoined = (change: Partial<typeof joined>) => setForm({ ...form, joined: { ...joined, ...change } });
  const setLeft = (change: Partial<typeof left>) => setForm({ ...form, left: { ...left, ...change } });
  const joinedError = joined.how && !joined.date ? "Enter the first day in class." : undefined;
  const leftError = !left.how ? undefined : !left.date ? "Enter the last day in class."
    : joined.how && joined.date > left.date ? "This is before the first day in class." : undefined;
  const [tried, setTried] = useState(false);

  const lrn = form.lrn.replace(/[\s-]/g, "");
  const twin = lrn && students.find((s) => s.lrn === lrn && s.id !== student?.id);
  const nameError = form.name.trim() ? undefined : "Enter the learner’s name.";
  const lrnError = lrn && !/^\d{12}$/.test(lrn) ? "An LRN has 12 digits." : twin ? `${twin.name} already has this LRN.` : undefined;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setTried(true);
    if (nameError || lrnError || joinedError || leftError) return;
    const input: StudentInput = {
      name: form.name.trim(), lrn, sex: form.sex, birthdate: form.birthdate || undefined, photo: form.photo,
      joined: joined.how ? { how: joined.how, date: joined.date, ...(joined.how === "transfer" && joined.school.trim() && { school: joined.school.trim() }) } : undefined,
      left: !left.how ? undefined : {
        how: left.how, date: left.date,
        ...(left.how === "transfer" && left.school.trim() && { school: left.school.trim() }),
        ...(left.how === "dropped" && left.reason && { reason: left.reason }),
      },
    };
    if (student) await updateStudent(student.id, input);
    else await addStudents(classId, [input]);
    onClose();
  }

  return (
    <Dialog title={student ? "Edit learner" : "Add learner"} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-6">
        <PhotoField name={form.name} photo={form.photo} onChange={(photo) => setForm((now) => ({ ...now, photo }))} />
        <Field label="Full name" hint="Last name first, like Dela Cruz, Juan Santos" error={tried ? nameError : undefined}>
          {(p) => <input {...p} autoFocus autoComplete="off" className={inputClass} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />}
        </Field>
        <Field label="LRN (Learner Reference Number)" hint={plan.needsLrn ? "12 digits. The official file needs it, but you can add it later." : "12 digits. Optional: this class record has no LRN column."} error={tried ? lrnError : undefined}>
          {(p) => <input {...p} inputMode="numeric" autoComplete="off" spellCheck={false} className={`${inputClass} tabular-nums`} value={form.lrn} onChange={(e) => setForm({ ...form, lrn: e.target.value })} />}
        </Field>
        {plan.needsBirthdate && (
          <Field label="Birthdate" hint="The official file works out ages from this.">
            {(p) => <input {...p} type="date" className={inputClass} value={form.birthdate} onChange={(e) => setForm({ ...form, birthdate: e.target.value })} />}
          </Field>
        )}
        <div>
          <p className="mb-1.5 font-semibold">Sex</p>
          <Segmented label="Sex" options={SEXES} value={form.sex} onChange={(sex) => setForm({ ...form, sex })} />
        </div>
        <fieldset className="grid gap-x-4 gap-y-6 pt-2 sm:grid-cols-2">
          <legend className="sr-only">Enrollment</legend>
          <SelectField
            label="Joined the class" className={joined.how ? "" : "sm:col-span-2"} value={joined.how || "start"}
            hint={joined.how ? undefined : "For the monthly attendance form (SF2)"}
            options={[{ value: "start", label: "From the start" }, { value: "late", label: "Late enrollment" }, { value: "transfer", label: "Transferred in" }]}
            onChange={(how) => setJoined({ how: how === "start" ? "" : (how as "late" | "transfer") })}
          />
          {joined.how && (
            <Field label="First day in class" error={tried ? joinedError : undefined}>
              {(p) => <input {...p} type="date" className={inputClass} value={joined.date} onChange={(e) => setJoined({ date: e.target.value })} />}
            </Field>
          )}
          {joined.how === "transfer" && (
            <Field label="School they came from" hint="Optional" className="sm:col-span-2">
              {(p) => <input {...p} autoComplete="off" className={inputClass} value={joined.school} onChange={(e) => setJoined({ school: e.target.value })} />}
            </Field>
          )}
          <SelectField
            label="Left the class" className={left.how ? "" : "sm:col-span-2"} value={left.how || "here"}
            options={[{ value: "here", label: "Still in class" }, { value: "dropped", label: "Dropped out" }, { value: "transfer", label: "Transferred out" }]}
            onChange={(how) => setLeft({ how: how === "here" ? "" : (how as "dropped" | "transfer") })}
          />
          {left.how && (
            <Field label="Last day in class" error={tried ? leftError : undefined}>
              {(p) => <input {...p} type="date" className={inputClass} value={left.date} onChange={(e) => setLeft({ date: e.target.value })} />}
            </Field>
          )}
          {left.how === "dropped" && (
            <SelectField
              label="Reason" hint="Numbered as on the SF2" className="sm:col-span-2" value={left.reason} options={DROP_REASONS}
              onChange={(reason) => setLeft({ reason })}
            />
          )}
          {left.how === "transfer" && (
            <Field label="School they moved to" hint="Optional" className="sm:col-span-2">
              {(p) => <input {...p} autoComplete="off" className={inputClass} value={left.school} onChange={(e) => setLeft({ school: e.target.value })} />}
            </Field>
          )}
        </fieldset>
        <div className="flex justify-end gap-3 pt-3">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary">{student ? "Save changes" : "Add learner"}</Button>
        </div>
      </form>
    </Dialog>
  );
}

/** Reads 2020-05-31 or 5/31/2020 (month first). Returns the ISO date and the text it came from. */
function findDate(line: string): { iso: string; text: string } | null {
  const iso = line.match(/(?<!\d)(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/);
  const us = line.match(/(?<!\d)(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?!\d)/);
  const parts = iso ? [iso[1], iso[2], iso[3]] : us ? [us[3], us[1], us[2]] : null;
  if (!parts) return null;
  const [y, m, d] = parts.map(Number);
  const date = new Date(y, m - 1, d);
  if (date.getMonth() !== m - 1 || date.getDate() !== d) return null;
  return { iso: `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`, text: (iso ?? us)![0] };
}

/** One learner per line. A 12-digit number in the line becomes the LRN, and a date the birthdate. */
export function parseLines(text: string, students: Student[]) {
  const key = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const known = new Map(students.map((s) => [key(s.name), s]));
  const seen = new Set<string>();
  const lrns = new Set(students.map((s) => s.lrn).filter(Boolean));
  const fresh: { name: string; lrn: string; birthdate?: string }[] = [];
  const updates: { student: Student; lrn: string; birthdate?: string }[] = [];
  let skipped = 0;
  for (const line of text.split(/\r?\n/)) {
    const lrn = line.match(/(?<!\d)\d{12}(?!\d)/)?.[0] ?? "";
    const born = findDate(line);
    const name = line
      .replace(lrn, "")
      .replace(born?.text ?? "", "")
      .replace(/^\s*\d{1,3}[.)\s]\s*/, "") // list numbers like "12. "
      .replace(/\s+/g, " ")
      .replace(/^[\s,;]+|[\s,;]+$/g, "");
    if (!name) continue;
    const id = key(name);
    const existing = known.get(id);
    const newLrn = lrn && !lrns.has(lrn) ? lrn : "";
    if (seen.has(id) || (!existing && lrn && !newLrn)) {
      skipped++;
      continue;
    }
    seen.add(id);
    if (existing) {
      // Already listed: only fill in what is missing.
      const add = { lrn: existing.lrn || newLrn, birthdate: existing.birthdate ?? born?.iso };
      if (add.lrn !== existing.lrn || add.birthdate !== existing.birthdate) updates.push({ student: existing, ...add });
      else skipped++;
    } else {
      fresh.push({ name, lrn: newLrn, birthdate: born?.iso });
    }
    if (newLrn) lrns.add(newLrn);
  }
  return { fresh, updates, skipped };
}

function PasteDialog({ classId, plan, students, onClose }: { classId: string; plan: Plan; students: Student[]; onClose: () => void }) {
  const [text, setText] = useState("");
  const [sex, setSex] = useState<Sex>("M");
  const [added, setAdded] = useState<string | null>(null);
  const { fresh, updates, skipped } = parseLines(text, students);
  const nothing = fresh.length + updates.length === 0;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (nothing) return;
    await addStudents(classId, fresh.map((f) => ({ ...f, sex })));
    for (const u of updates) await updateStudent(u.student.id, { name: u.student.name, sex: u.student.sex, lrn: u.lrn, birthdate: u.birthdate });
    setAdded(
      [
        fresh.length && `Added ${plural(fresh.length, sex === "M" ? "male learner" : "female learner")}.`,
        updates.length && `Completed ${plural(updates.length, "learner")}.`,
      ].filter(Boolean).join(" "),
    );
    setText("");
    if (fresh.length) setSex(sex === "M" ? "F" : "M");
  }

  const extras = plan.needsBirthdate ? "Put the LRN and birthdate (month/day/year) on the same line." : "You can put the LRN on the same line.";
  const preview = [
    fresh.length && `${plural(fresh.length, "learner")} ready to add`,
    updates.length && `${updates.length} already listed will get missing details`,
    skipped && `${skipped} skipped because they are already listed`,
  ].filter(Boolean).join(", ");
  return (
    <Dialog title="Paste a class list" onClose={onClose}>
      <form onSubmit={submit} className="space-y-6">
        <div>
          <p className="mb-1.5 font-semibold">These learners are</p>
          <Segmented label="Sex of these learners" options={SEXES} value={sex} onChange={setSex} />
        </div>
        <Field label="Names" hint={`One learner per line, last name first. ${extras}`}>
          {(p) => (
            <textarea
              {...p}
              autoFocus
              rows={9}
              spellCheck={false}
              className={`${inputClass} py-2.5 leading-relaxed`}
              placeholder={plan.needsBirthdate ? "Dela Cruz, Juan Santos 123456789012 5/31/2020…" : "Dela Cruz, Juan Santos\nReyes, Marco Villanueva…"}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setAdded(null);
              }}
            />
          )}
        </Field>
        <p role="status" className="min-h-6 text-muted">{added ?? (preview && `${preview}.`)}</p>
        <div className="flex justify-end gap-3">
          <Button onClick={onClose}>{added ? "Done" : "Cancel"}</Button>
          <Button type="submit" variant="primary" disabled={nothing}>
            {fresh.length ? `Add ${plural(fresh.length, "learner")}` : updates.length ? "Add missing details" : "Add learners"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
