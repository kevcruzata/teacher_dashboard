"use client";

import { ClipboardPaste, Pencil, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { addStudents, removeStudent, updateStudent, type StudentInput } from "@/src/lib/actions";
import type { Sex, Student } from "@/src/lib/db";
import { plural } from "@/src/lib/format";
import type { ClassData } from "@/src/lib/metrics";
import { Button, ConfirmDialog, Dialog, Field, IconButton, inputClass, Segmented } from "../ui";

const SEXES: { value: Sex; label: string }[] = [
  { value: "M", label: "Male" },
  { value: "F", label: "Female" },
];

type Open = { kind: "add" } | { kind: "paste" } | { kind: "edit"; student: Student } | { kind: "remove"; student: Student };

export function Roster({ data }: { data: ClassData }) {
  const { cls, students } = data;
  const [open, setOpen] = useState<Open | null>(null);
  const close = () => setOpen(null);
  const males = students.filter((s) => s.sex === "M").length;

  return (
    <section>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold">Class list</h2>
          <p className="mt-1 text-sm text-muted">
            {plural(students.length, "learner")}: {males} male, {students.length - males} female
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button onClick={() => setOpen({ kind: "paste" })}>
            <ClipboardPaste className="size-4" /> Paste a list
          </Button>
          <Button variant="primary" onClick={() => setOpen({ kind: "add" })}>
            <Plus className="size-5" /> Add learner
          </Button>
        </div>
      </div>

      {students.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line-strong px-6 py-14 text-center text-muted">
          No learners yet. Paste your class list to add everyone at once.
        </p>
      ) : (
        <div className="overflow-hidden rounded-xl border border-line bg-surface">
          <table className="w-full text-left">
            <thead className="text-sm text-muted">
              <tr>
                <th scope="col" className="px-4 py-3 sm:px-6">Full name</th>
                <th scope="col" className="hidden px-4 py-3 sm:table-cell">LRN</th>
                <th scope="col" className="px-2 py-3">Sex</th>
                <th scope="col" className="px-2 py-3"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {students.map((s) => (
                <tr key={s.id} className="border-t border-line">
                  <th scope="row" className="px-4 py-1.5 font-medium sm:px-6">
                    {s.name}
                    <span className="block text-sm font-normal tabular-nums text-muted sm:hidden">{s.lrn || "No LRN"}</span>
                  </th>
                  <td className="hidden px-4 py-1.5 tabular-nums text-muted sm:table-cell">{s.lrn || "No LRN"}</td>
                  <td className="px-2 py-1.5 text-muted">{s.sex}</td>
                  <td className="whitespace-nowrap py-1.5 pr-2 text-right">
                    <IconButton label={`Edit ${s.name}`} onClick={() => setOpen({ kind: "edit", student: s })}>
                      <Pencil className="size-4" />
                    </IconButton>
                    <IconButton label={`Remove ${s.name}`} onClick={() => setOpen({ kind: "remove", student: s })}>
                      <Trash2 className="size-4" />
                    </IconButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {(open?.kind === "add" || open?.kind === "edit") && (
        <LearnerDialog classId={cls.id} students={students} student={open.kind === "edit" ? open.student : undefined} onClose={close} />
      )}
      {open?.kind === "paste" && <PasteDialog classId={cls.id} students={students} onClose={close} />}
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
          Their scores and attendance in this class will be deleted too. This cannot be undone.
        </ConfirmDialog>
      )}
    </section>
  );
}

function LearnerDialog({
  classId,
  students,
  student,
  onClose,
}: {
  classId: string;
  students: Student[];
  student?: Student;
  onClose: () => void;
}) {
  const [form, setForm] = useState<StudentInput>({ name: student?.name ?? "", lrn: student?.lrn ?? "", sex: student?.sex ?? "M" });
  const [tried, setTried] = useState(false);

  const lrn = form.lrn.replace(/[\s-]/g, "");
  const twin = lrn && students.find((s) => s.lrn === lrn && s.id !== student?.id);
  const nameError = form.name.trim() ? undefined : "Enter the learner’s name.";
  const lrnError = lrn && !/^\d{12}$/.test(lrn) ? "An LRN has 12 digits." : twin ? `${twin.name} already has this LRN.` : undefined;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setTried(true);
    if (nameError || lrnError) return;
    const input = { name: form.name.trim(), lrn, sex: form.sex };
    if (student) await updateStudent(student.id, input);
    else await addStudents(classId, [input]);
    onClose();
  }

  return (
    <Dialog title={student ? "Edit learner" : "Add learner"} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-5">
        <Field label="Full name" hint="Last name first, like Dela Cruz, Juan Santos" error={tried ? nameError : undefined}>
          {(p) => <input {...p} autoFocus className={inputClass} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />}
        </Field>
        <Field label="LRN" hint="12 digits. You can add it later." error={tried ? lrnError : undefined}>
          {(p) => <input {...p} inputMode="numeric" className={`${inputClass} tabular-nums`} value={form.lrn} onChange={(e) => setForm({ ...form, lrn: e.target.value })} />}
        </Field>
        <div>
          <p className="mb-1.5 text-sm font-semibold">Sex</p>
          <Segmented label="Sex" options={SEXES} value={form.sex} onChange={(sex) => setForm({ ...form, sex })} />
        </div>
        <div className="flex justify-end gap-3 pt-3">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary">{student ? "Save changes" : "Add learner"}</Button>
        </div>
      </form>
    </Dialog>
  );
}

/** One learner per line. A 12-digit number anywhere in the line becomes the LRN. */
function parseLines(text: string, students: Student[]) {
  const key = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const names = new Set(students.map((s) => key(s.name)));
  const lrns = new Set(students.map((s) => s.lrn).filter(Boolean));
  const fresh: { name: string; lrn: string }[] = [];
  let skipped = 0;
  for (const line of text.split(/\r?\n/)) {
    const lrn = line.match(/(?<!\d)\d{12}(?!\d)/)?.[0] ?? "";
    const name = line
      .replace(lrn, "")
      .replace(/^\s*\d{1,3}[.)\s]\s*/, "") // list numbers like "12. "
      .replace(/\s+/g, " ")
      .replace(/^[\s,;]+|[\s,;]+$/g, "");
    if (!name) continue;
    if (names.has(key(name)) || (lrn && lrns.has(lrn))) {
      skipped++;
      continue;
    }
    names.add(key(name));
    if (lrn) lrns.add(lrn);
    fresh.push({ name, lrn });
  }
  return { fresh, skipped };
}

function PasteDialog({ classId, students, onClose }: { classId: string; students: Student[]; onClose: () => void }) {
  const [text, setText] = useState("");
  const [sex, setSex] = useState<Sex>("M");
  const [added, setAdded] = useState<string | null>(null);
  const { fresh, skipped } = parseLines(text, students);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (fresh.length === 0) return;
    await addStudents(classId, fresh.map((f) => ({ ...f, sex })));
    setAdded(`Added ${plural(fresh.length, sex === "M" ? "male learner" : "female learner")}.`);
    setText("");
    setSex(sex === "M" ? "F" : "M");
  }

  return (
    <Dialog title="Paste a class list" onClose={onClose}>
      <form onSubmit={submit} className="space-y-5">
        <div>
          <p className="mb-1.5 text-sm font-semibold">These learners are</p>
          <Segmented label="Sex of these learners" options={SEXES} value={sex} onChange={setSex} />
        </div>
        <Field label="Names" hint="One learner per line, last name first. You can include the LRN on the same line.">
          {(p) => (
            <textarea
              {...p}
              autoFocus
              rows={9}
              className={`${inputClass} py-2.5 leading-relaxed`}
              placeholder={"Dela Cruz, Juan Santos\nReyes, Marco Villanueva"}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setAdded(null);
              }}
            />
          )}
        </Field>
        <p role="status" className="min-h-6 text-sm text-muted">
          {added ?? (text.trim() && `${plural(fresh.length, "learner")} ready to add${skipped ? `, ${skipped} skipped because they are already listed` : ""}.`)}
        </p>
        <div className="flex justify-end gap-3">
          <Button onClick={onClose}>{added ? "Done" : "Cancel"}</Button>
          <Button type="submit" variant="primary" disabled={fresh.length === 0}>
            {fresh.length ? `Add ${plural(fresh.length, "learner")}` : "Add learners"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
