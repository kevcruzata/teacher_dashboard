"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { ClassInput } from "@/src/lib/actions";
import type { ShsSubject } from "@/src/lib/db";
import { SCHOOL_YEARS, schoolYearLabel } from "@/src/lib/format";
import { EXAMS } from "@/src/lib/grading";
import { useProfiles } from "@/src/lib/profile";
import { gradeName, levelOf, planFor, SCHOOL_LEVELS, SUBJECTS, TERM_BLOCKS } from "@/src/lib/plan";
import { loadTemplateMap, OTHER_ELECTIVE, type CatalogSubject } from "@/src/lib/template-map";
import { useSchoolLevel } from "@/src/lib/use-school-level";
import { Button, Dialog, Field, inputClass, SelectField } from "./ui";

const FIXED_SUBJECT: Record<string, string> = { 0: "Kindergarten", 1: "All learning areas" };
const ELECTIVE_CATEGORIES = ["SSHS - ACADEMIC", "SSHS - TECH-PRO"];
const TERM_LABELS = ["Term 1", "Term 2", "Term 3"];
const keyOf = (s: { category: string; cluster: string; subject: string }) => [s.category, s.cluster, s.subject].join("|");
const number = (text: string) => (/^\d{1,3}(\.\d+)?$/.test(text.trim()) ? Number(text) : NaN);
const total = (texts: string[]) => texts.reduce((sum, t) => sum + number(t), 0);

const SMALL_WORDS = new Set(["a", "and", "for", "in", "of", "or", "the", "to"]);

/** "SCIENCE, TECHNOLOGY AND CREATIVE ARTS" is hard to scan in a long list. Small words like 'of' stay lowercase. */
const titleCase = (text: string) =>
  text.trim().toLowerCase().replace(/[a-z]+/g, (word, at) =>
    word === "ict" ? "ICT" : at > 0 && SMALL_WORDS.has(word) ? word : word[0].toUpperCase() + word.slice(1));

/** Everything the official file asks about the class itself. Used for adding and editing. */
export function ClassFormDialog({
  initial,
  onSave,
  onClose,
}: {
  initial?: ClassInput;
  /** Returns a message when the change cannot be saved. */
  onSave: (input: ClassInput) => Promise<string | void>;
  onClose: () => void;
}) {
  const shs = initial?.shs;
  const [appLevel] = useSchoolLevel();
  const [school, setSchool] = useState(initial ? levelOf(initial.gradeLevel).id : appLevel);
  const [grade, setGrade] = useState(initial ? String(initial.gradeLevel) : appLevel === "kinder" ? "0" : "");
  const [subject, setSubject] = useState(
    !initial ? "" : shs ? keyOf({ ...shs, subject: shs.cluster === OTHER_ELECTIVE ? "" : initial.subject }) : initial.subject,
  );
  const [termBlock, setTermBlock] = useState(shs?.termBlock ?? "");
  const [form, setForm] = useState({
    section: initial?.section ?? "", schoolYear: initial?.schoolYear ?? SCHOOL_YEARS[0], teacher: initial?.teacher,
  });
  // Until the teacher types here, a new class takes the name in the profile.
  const profile = useProfiles()?.current;
  const fromProfile = form.teacher === undefined && !!profile?.teacher;
  const teacher = form.teacher ?? profile?.teacher ?? "";
  const [elective, setElective] = useState({
    name: shs?.cluster === OTHER_ELECTIVE ? (initial?.subject ?? "") : "",
    terms: String(shs?.terms ?? 3),
    units: String(shs?.units ?? ""),
    weights: (shs?.weights ?? [20, 50, 30]).map(String),
    split: (shs?.examSplit ?? [30, 30, 40]).map(String),
  });
  const [catalog, setCatalog] = useState<CatalogSubject[] | "failed" | null>(null);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [refused, setRefused] = useState("");
  const formRef = useRef<HTMLFormElement>(null);

  const level = grade === "" ? null : Number(grade);
  const isShs = level !== null && level >= 11;
  useEffect(() => {
    if (!isShs || Array.isArray(catalog)) return;
    let current = true;
    loadTemplateMap("ecr_shs_v26").then(
      (map) => current && setCatalog(map.subjectCatalog ?? []),
      () => current && setCatalog("failed"),
    );
    return () => {
      current = false;
    };
  }, [isShs, catalog]);

  // Senior High: the subject decides its cluster, terms and weights.
  const offered = Array.isArray(catalog) ? catalog.filter((s) => s.offerings.some((o) => o.gradeLevel === level)) : [];
  const clusters = [...new Set(offered.map((s) => `${s.category}|${s.cluster}`))];
  const picked = offered.find((s) => keyOf(s) === subject);
  const isElective = isShs && subject.split("|")[1] === OTHER_ELECTIVE;
  const terms = isElective ? Number(elective.terms) : (picked?.offerings.find((o) => o.gradeLevel === level)?.terms ?? 3);
  const blocks = TERM_BLOCKS.slice(0, 4 - terms);
  const hasExams = number(elective.weights[2]) > 0;

  function buildShs(): ShsSubject | undefined {
    if (!isShs) return undefined;
    const block = terms < 3 ? termBlock : undefined;
    if (isElective) {
      const [category, cluster] = subject.split("|");
      return {
        category, cluster, terms: terms as 1 | 2 | 3, termBlock: block, units: number(elective.units),
        weights: elective.weights.map(number) as ShsSubject["weights"], examSplit: hasExams ? elective.split.map(number) : [0, 0, 0],
      };
    }
    if (!picked) return undefined;
    const w = picked.weights;
    return {
      category: picked.category, cluster: picked.cluster, terms: terms as 1 | 2 | 3, termBlock: block,
      weights: [w.writtenWorks ?? 0, w.performanceTasks ?? 0, w.examinations ?? 0],
      examSplit: [w.summativeTest1 ?? 0, w.summativeTest2 ?? 0, w.termExam ?? 0],
    };
  }

  const errors: Record<string, string | false> = {
    school: !school && "Choose a school level.",
    grade: !!school && level === null && "Choose a grade level.",
    subject: level !== null && level > 1 && (isShs ? !picked && !isElective : !SUBJECTS[subject]) && "Choose a subject.",
    termBlock: isShs && (!!picked || isElective) && terms < 3 && !blocks.includes(termBlock) && "Choose a term.",
    section: !form.section.trim() && "Enter the section.",
    teacher: !teacher.trim() && "Enter a name.",
    ...(isElective && {
      electiveName: !elective.name.trim() && "Enter the subject name.",
      units: !(number(elective.units) > 0) && "Enter the units.",
      weights: total(elective.weights) !== 100 && "These must add up to 100%.",
      split: hasExams && total(elective.split) !== 100 && "These must add up to 100%.",
    }),
  };
  const error = (key: string) => (tried && errors[key]) || undefined;

  const ready = level !== null && !errors.subject;
  const plan = ready ? planFor({ gradeLevel: level, subject, shs: buildShs() }) : null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving || level === null || Object.values(errors).some(Boolean)) {
      setTried(true);
      requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
      return;
    }
    setSaving(true);
    const message = await onSave({
      gradeLevel: level,
      subject: FIXED_SUBJECT[level] ?? (isElective ? elective.name.trim() : (picked?.subject ?? subject)),
      section: form.section.trim(), schoolYear: form.schoolYear, teacher: teacher.trim(), shs: buildShs(),
    });
    if (message) {
      setRefused(message);
      setSaving(false);
    }
  }

  const text = (key: "section" | "teacher") => ({
    name: key, autoComplete: "off", className: inputClass, value: key === "teacher" ? teacher : form[key],
    onChange: (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value }),
  });
  const percents = (key: "weights" | "split", labels: string[]) => {
    const sum = total(elective[key]);
    return (
      <fieldset className="sm:col-span-2">
        <legend className="mb-1.5 font-semibold">{key === "weights" ? "Component weights" : "Share of each exam"}</legend>
        <div className="grid grid-cols-3 gap-3">
          {labels.map((label, i) => (
            <label key={label} className="flex flex-col justify-end text-sm text-muted">
              {label}
              <span className="mt-1 flex items-center gap-1.5">
                <input
                  inputMode="decimal"
                  autoComplete="off"
                  aria-invalid={error(key) ? true : undefined}
                  className={`${inputClass} tabular-nums`}
                  value={elective[key][i]}
                  onChange={(e) => setElective({ ...elective, [key]: elective[key].map((v, n) => (n === i ? e.target.value : v)) })}
                />
                %
              </span>
            </label>
          ))}
        </div>
        <p role="status" className={`mt-2 text-sm font-semibold ${sum === 100 ? "text-accent" : "text-amber"}`}>
          {Number.isNaN(sum) ? "Use numbers from 0 to 100." : sum === 100 ? "Total: 100%" : `Total: ${sum}%. It must be 100%.`}
        </p>
      </fieldset>
    );
  };

  return (
    <Dialog title={initial ? "Edit class" : "Add subject / class"} onClose={onClose}>
      <form ref={formRef} onSubmit={submit} noValidate>
        <div className="grid gap-x-4 gap-y-6 sm:grid-cols-2">
          <SelectField
            label="School level"
            value={school ?? ""}
            error={error("school")}
            className={school === "kinder" ? "sm:col-span-2" : ""}
            hint={school === "kinder" ? "Uses the Kinder record: ratings per skill." : undefined}
            options={SCHOOL_LEVELS.map((l) => ({ value: l.id, label: l.label }))}
            onChange={(next) => {
              setSchool(SCHOOL_LEVELS.find((l) => l.id === next)!.id);
              setGrade(next === "kinder" ? "0" : "");
              setSubject("");
            }}
          />
          {school !== "kinder" && <SelectField
            label="Grade level"
            value={grade}
            disabled={!school}
            error={error("grade")}
            hint={!school ? "Choose the school level first." : level === 1 ? "Uses the Grade 1 record: ratings in every learning area, with SF9 and PACE." : undefined}
            options={(SCHOOL_LEVELS.find((l) => l.id === school)?.grades ?? []).map((g) => ({ value: String(g), label: gradeName(g) }))}
            onChange={(next) => {
              const sameList = level !== null && level >= 2 && level <= 10 && Number(next) >= 2 && Number(next) <= 10;
              setGrade(next);
              if (!sameList) setSubject("");
            }}
          />}
          {(level === null || level > 1) && !isShs && (
            <SelectField
              label="Subject" className="sm:col-span-2" value={subject} disabled={level === null} error={error("subject")} options={Object.keys(SUBJECTS)}
              hint={level === null ? "Choose the grade first." : undefined} onChange={setSubject}
            />
          )}
          {isShs && (
            <Field
              label="Subject"
              className="sm:col-span-2"
              error={catalog === "failed" ? "The subject list did not load. Check your connection, then choose the grade again." : error("subject")}
              hint={picked ? titleCase(picked.cluster) : Array.isArray(catalog) ? "The official list for this grade, grouped by cluster. Type to jump to a name." : "Loading the official list…"}
            >
              {(p) => (
                <select {...p} disabled={!offered.length} className={inputClass} value={picked || isElective ? subject : ""} onChange={(e) => setSubject(e.target.value)}>
                  <option value="" disabled>Choose…</option>
                  {clusters.map((c) => (
                    <optgroup key={c} label={titleCase(c.split("|")[1])}>
                      {offered.filter((s) => `${s.category}|${s.cluster}` === c).map((s) => <option key={keyOf(s)} value={keyOf(s)}>{s.subject}</option>)}
                    </optgroup>
                  ))}
                  <optgroup label="Not in the list">
                    {ELECTIVE_CATEGORIES.map((category) => (
                      <option key={category} value={keyOf({ category, cluster: OTHER_ELECTIVE, subject: "" })}>
                        Other elective or special program ({category.endsWith("PRO") ? "Tech-Pro" : "Academic"})
                      </option>
                    ))}
                  </optgroup>
                </select>
              )}
            </Field>
          )}
          {isElective && (
            <>
              <Field label="Elective name" className="sm:col-span-2" error={error("electiveName")}>
                {(p) => <input {...p} autoComplete="off" className={inputClass} value={elective.name} onChange={(e) => setElective({ ...elective, name: e.target.value })} />}
              </Field>
              <SelectField
                label="Number of terms" value={elective.terms} options={["1", "2", "3"]}
                onChange={(next) => setElective({ ...elective, terms: next })}
              />
              <Field label="Units per term" error={error("units")}>
                {(p) => <input {...p} inputMode="decimal" autoComplete="off" className={inputClass} value={elective.units} onChange={(e) => setElective({ ...elective, units: e.target.value })} />}
              </Field>
              {percents("weights", ["Written works", "Performance tasks", "Exams"])}
              {hasExams && percents("split", EXAMS.map((e) => e.label))}
            </>
          )}
          {isShs && (picked || isElective) && terms < 3 && (
            <SelectField
              label={terms === 1 ? "Term taught" : "First term taught"} className="sm:col-span-2" value={termBlock} error={error("termBlock")}
              options={blocks.map((b, i) => ({ value: b, label: terms === 1 ? TERM_LABELS[i] : `${TERM_LABELS[i]} and ${TERM_LABELS[i + 1]}` }))}
              onChange={setTermBlock}
            />
          )}
          {plan?.kind === "scores" && !isElective && (
            <p className="rounded-md bg-sunken px-4 py-3 text-sm text-muted sm:col-span-2">
              <span className="font-semibold text-ink">Official weights: </span>
              {plan.components.map((c) => `${c.label.toLowerCase()} ${c.weight}%`).join(", ")}.
            </p>
          )}
          <Field label="Section" error={error("section")}>
            {(p) => <input {...p} {...text("section")} placeholder="Sampaguita…" />}
          </Field>
          <SelectField
            label="School year" value={form.schoolYear} options={SCHOOL_YEARS.map((y) => ({ value: y, label: schoolYearLabel(y) }))}
            onChange={(schoolYear) => setForm({ ...form, schoolYear })}
          />
          <Field label={level !== null && level <= 1 ? "Adviser" : "Teacher"} className="sm:col-span-2" hint={fromProfile ? "From your profile. What you type here is for this class only." : "As it should appear on the class record"} error={error("teacher")}>
            {(p) => <input {...p} {...text("teacher")} placeholder="Dela Cruz, Maria Santos…" />}
          </Field>
        </div>
        {refused && <p role="alert" className="mt-6 rounded-md bg-amber-soft px-4 py-3 text-amber">{refused}</p>}
        <div className="mt-8 flex justify-end gap-3">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary">{saving ? "Saving…" : initial ? "Save changes" : "Add class"}</Button>
        </div>
      </form>
    </Dialog>
  );
}
