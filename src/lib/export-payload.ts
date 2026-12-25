import { hasColumn, type Slots, type SlotSet } from "./grading";
import type { ClassRecord } from "./db";
import type { ClassData } from "./metrics";
import { gradeName, planFor, SUBJECTS, TERM_BLOCKS } from "./plan";
import { OTHER_ELECTIVE, ratingSections, type TemplateMap } from "./template-map";
import { plural } from "./format";

/**
 * Builds the JSON that scripts/update_ecr.py reads, and lists everything the official file
 * still needs. The rules here mirror the script, so problems show up before exporting.
 */

export type FixPlace = "class" | "details" | "learners" | "records" | "attendance" | "card";
export interface Check {
  place: FixPlace;
  title: string;
  /** Must be fixed: the script would refuse the file. */
  problems: string[];
  /** Fine to export, but worth knowing: usually cells that will be blank. */
  notes: string[];
}

const trimEnd = (slots: Slots) => slots.slice(0, slots.findLastIndex((v) => v !== null) + 1);
const text = (value?: string) => value?.trim() ?? "";

/** Report card headings we can fill in from the class. The teacher can change any of them. */
export function cardDefaults(cls: ClassRecord, firstLearner = ""): Record<string, string> {
  const d = cls.details;
  return {
    sf9Learner: firstLearner,
    paceLearner: firstLearner,
    sf9Region: text(d.region),
    sf9Division: d.division ? `Schools Division Office of ${text(d.division)}` : "",
    sf9District: text(d.district),
    sf9Municipality: text(d.municipality),
    sf9School: text(d.schoolName),
    sf9SchoolYear: cls.schoolYear,
    sf9AdviserName: cls.teacher,
    sf9SchoolHeadName: text(d.schoolHead),
  };
}

function classMeta(cls: ClassRecord) {
  const d = cls.details;
  const school = { region: text(d.region), division: text(d.division), schoolId: text(d.schoolId), schoolName: text(d.schoolName) };
  if (cls.gradeLevel <= 1) {
    return {
      ...school, municipality: text(d.municipality), district: text(d.district), schoolHead: text(d.schoolHead),
      schoolYear: cls.schoolYear, adviser: cls.teacher, gradeLevel: cls.gradeLevel === 0 ? "Kinder" : 1, section: cls.section,
    };
  }
  if (cls.gradeLevel <= 10) {
    return {
      ...school, schoolHead: text(d.schoolHead), schoolYear: cls.schoolYear, teacher: cls.teacher, subject: cls.subject,
      gradeLevel: cls.gradeLevel, section: cls.section,
    };
  }
  const shs = cls.shs;
  const base = {
    ...school, schoolYearStart: Number(cls.schoolYear.slice(0, 4)), teacher: cls.teacher, gradeLevel: cls.gradeLevel,
    section: cls.section, subjectCategory: shs?.category ?? "", cluster: shs?.cluster ?? "",
  };
  const block = shs && shs.terms < 3 ? (shs.termBlock ?? "") : "";
  if (shs?.cluster !== OTHER_ELECTIVE) return { ...base, subject: cls.subject, termBlock: block };
  const [written, performance, exams] = shs.weights;
  return {
    ...base, otherElective: cls.subject, otherTerms: shs.terms, otherTermBlock: block, otherUnits: shs.units ?? "",
    weightWrittenWorks: written / 100, weightPerformanceTasks: performance / 100, weightExaminations: exams / 100,
    ...(exams > 0 && {
      weightSummative1: shs.examSplit[0] / 100, weightSummative2: shs.examSplit[1] / 100, weightTermExam: shs.examSplit[2] / 100,
    }),
  };
}

function checkSubject(cls: ClassRecord, map: TemplateMap): string[] {
  if (cls.gradeLevel <= 1) return [];
  const again = "Edit the class and choose the subject from the official list.";
  if (cls.gradeLevel <= 10) return SUBJECTS[cls.subject] ? [] : [`“${cls.subject}” is not an official subject name. ${again}`];
  const shs = cls.shs;
  if (shs?.cluster === OTHER_ELECTIVE) return shs.units ? [] : ["Edit the class and add the units per term."];
  const found = map.subjectCatalog?.find(
    (s) => s.category === shs?.category && s.cluster === shs.cluster && s.subject === cls.subject,
  );
  const offering = found?.offerings.find((o) => o.gradeLevel === cls.gradeLevel);
  if (!found || !offering || offering.terms !== shs?.terms) return [again];
  return shs.terms < 3 && !TERM_BLOCKS.includes(shs.termBlock ?? "") ? ["Edit the class and choose the term it is taught in."] : [];
}

export function buildExport(data: ClassData, map: TemplateMap) {
  const { cls, students } = data;
  const plan = planFor(cls);
  const isGrade1 = cls.gradeLevel === 1;
  const check = (place: FixPlace, title: string): Check => ({ place, title, problems: [], notes: [] });

  const classCheck = check("class", "Class and subject");
  classCheck.problems = checkSubject(cls, map);

  // School details
  const details = check("details", "School details");
  const meta: Record<string, string | number> = classMeta(cls);
  const needed = [["region", "region"], ["division", "division"], ["schoolId", "school ID"], ["schoolName", "school name"]];
  const missing = needed.filter(([key]) => !meta[key]).map(([, label]) => label);
  if (missing.length) details.problems.push(`Add the ${missing.join(", ")}.`);
  const optional = [["schoolHead", "school head"], ["municipality", "city or municipality"], ["district", "district"]];
  const blank = optional.filter(([key]) => key in meta && !meta[key]).map(([, label]) => label);
  if (blank.length) details.notes.push(`Left blank: ${blank.join(", ")}.`);

  // Learners
  const roster = check("learners", "Learners");
  if (students.length === 0) roster.problems.push("Add your class list.");
  for (const [sex, label] of [["M", "male"], ["F", "female"]] as const) {
    const count = students.filter((s) => s.sex === sex).length;
    if (count > plan.capacityPerSex) {
      roster.problems.push(`The official file holds ${plan.capacityPerSex} ${label} learners. You have ${count}.`);
    }
  }
  if (plan.needsLrn) {
    const without = students.filter((s) => !/^\d{12}$/.test(s.lrn)).length;
    if (without) roster.problems.push(`${plural(without, "learner needs", "learners need")} a 12-digit LRN.`);
    const lrns = students.map((s) => s.lrn).filter(Boolean);
    if (new Set(lrns).size < lrns.length) roster.problems.push("Two learners have the same LRN.");
  }
  if (plan.needsBirthdate) {
    const without = students.filter((s) => !s.birthdate).length;
    if (without) roster.problems.push(`${plural(without, "learner needs", "learners need")} a birthdate.`);
  }
  if (new Set(students.map((s) => s.name)).size < students.length) roster.notes.push("Two learners have the same name.");

  const keys = new Map(students.map((s, i) => [s.id, `L${i + 1}`]));
  const learners = students.map((s) => ({
    key: keys.get(s.id)!, name: s.name, sex: s.sex, lrn: s.lrn || null, birthdate: s.birthdate || null,
  }));

  const sheets: Record<string, unknown> = {};
  const checks = [classCheck, details, roster];

  if (plan.kind === "scores") checks.push(packScores(data, sheets, keys));

  // Ratings, notes, days present and remarks
  const entries = new Map(data.entries.map((row) => [row.id, row.values]));
  for (const grid of map.grids) {
    if (grid.kind === "scores") continue;
    const known = new Set(grid.columns?.map((c) => c.key));
    const values = Object.fromEntries(
      students.flatMap((s) => {
        const mine = Object.entries(entries.get(`${s.id}:${grid.id}`) ?? {}).filter(([key]) => known.has(key));
        return mine.length ? [[keys.get(s.id)!, Object.fromEntries(mine)]] : [];
      }),
    );
    if (Object.keys(values).length) sheets[grid.id] = { values };
  }
  const filled = (gridId: string, columns: string[]) =>
    students.reduce((sum, s) => sum + columns.filter((key) => entries.get(`${s.id}:${gridId}`)?.[key] !== undefined).length, 0);

  if (plan.kind === "ratings") {
    const rated = check("records", "Ratings");
    for (const term of plan.terms) {
      const sections = ratingSections(map).filter((s) => s.term === term);
      const total = sections.reduce((sum, s) => sum + s.columns.length, 0) * students.length;
      const done = sections.reduce((sum, s) => sum + filled(s.grid, s.columns.map((c) => c.key)), 0);
      if (done < total) rated.notes.push(`Term ${term}: ${done.toLocaleString()} of ${total.toLocaleString()} ratings entered.`);
    }
    checks.push(rated);
  }

  if (isGrade1) {
    const card = check("card", "Report card (SF9 and PACE)");
    const values = { ...cardDefaults(cls, students[0]?.name), ...cls.extras };
    const labels: string[] = [];
    for (const field of map.fields) {
      if (field.id in meta) continue;
      const value = values[field.id as keyof typeof values];
      if (value !== undefined && value !== "") meta[field.id] = value;
      else if (field.required) labels.push(field.label.replace(/^(SF9 heading|SF9|PACE): /, ""));
    }
    if (labels.length) card.problems.push(`Add: ${labels.join(", ")}.`);
    for (const id of ["sf9Learner", "paceLearner"]) {
      if (meta[id] && students.length && !students.some((s) => s.name === meta[id])) {
        card.problems.push("Choose which learner to show on the report card.");
        break;
      }
    }
    const summaries = map.grids.filter((g) => g.kind === "text");
    const notes = summaries.reduce((sum, g) => sum + filled(g.id, g.columns!.map((c) => c.key)), 0);
    const total = students.length * summaries.length * 2;
    if (notes < total) card.notes.push(`${notes} of ${total} report card notes written.`);
    checks.push(card);

    const present = check("attendance", "Days present per month");
    const months = map.grids.find((g) => g.kind === "daysPresent")!;
    const limit = (cellRef?: string) => {
      const field = map.fields.find((f) => f.cell === cellRef && f.prefilled !== undefined);
      return Number(cls.extras?.[field?.id ?? ""] ?? field?.prefilled ?? 0);
    };
    for (const c of months.columns ?? []) {
      const over = students.filter((s) => Number(entries.get(`${s.id}:${months.id}`)?.[c.key] ?? 0) > limit(c.classDaysCell));
      if (over.length) present.problems.push(`${c.label}: ${plural(over.length, "learner has", "learners have")} more days present than class days.`);
    }
    const done = filled(months.id, months.columns!.map((c) => c.key));
    if (done < students.length * 12) present.notes.push(`${done} of ${students.length * 12} monthly totals entered.`);
    checks.push(present);
  }

  // The script refuses optional fields only when they are wrong, so blanks can simply be left out.
  for (const key of Object.keys(meta)) if (meta[key] === "") delete meta[key];

  return {
    payload: { template: plan.template, meta, learners, sheets },
    checks,
    ready: checks.every((c) => c.problems.length === 0),
    title: `${gradeName(cls.gradeLevel)} ${cls.section}`,
  };
}

function packScores(data: ClassData, sheets: Record<string, unknown>, keys: Map<string, string>): Check {
  const { cls, students } = data;
  const plan = planFor(cls);
  const result: Check = { place: "records", title: "Scores", problems: [], notes: [] };
  const hpsRows = new Map(data.hps.map((row) => [row.sheet, row.hps]));
  const scoreRows = new Map(data.scores.map((row) => [row.id, row.scores]));
  let fractions = false;

  for (const { id, term, area } of plan.sheets) {
    const name = `Term ${term}${area ? `, ${area}` : ""}`;
    const hps = hpsRows.get(id) ?? {};
    const used = plan.components.filter((c) => hps[c.key]?.some((v) => v !== null));
    if (used.length === 0) {
      result.notes.push(`${name}: no scores yet.`);
      continue;
    }
    for (const c of used) {
      const width = trimEnd(hps[c.key]).length;
      if (width > c.maxColumns) {
        result.problems.push(`${name}: the official file has ${c.maxColumns} ${c.label.toLowerCase()} columns. You use ${width}.`);
      }
      if (hps[c.key].some((v, i) => v !== null && !hasColumn(c, i))) {
        result.problems.push(`${name}: this subject does not use every exam you entered.`);
      }
    }
    // A score only counts while its column has a highest possible score.
    const pack = (set: SlotSet) =>
      Object.fromEntries(
        used.map((c) => [c.key, trimEnd(hps[c.key].map((max, i) => (max === null ? null : (set[c.key]?.[i] ?? null))))]),
      );
    let blanks = 0;
    const scores: Record<string, unknown> = {};
    for (const s of students) {
      const packed = pack(scoreRows.get(`${s.id}:${id}`) ?? {});
      for (const c of used) {
        const columns = hps[c.key].filter((v) => v !== null).length;
        blanks += columns - packed[c.key].filter((v) => v !== null).length;
        fractions ||= packed[c.key].some((v) => v !== null && !Number.isInteger(v));
      }
      if (Object.values(packed).some((slots) => slots.length)) scores[keys.get(s.id)!] = packed;
    }
    sheets[id] = { hps: pack(hps), scores };
    if (blanks) result.notes.push(`${name}: ${plural(blanks, "blank score")}, counted as zero.`);
    const waiting = plan.components.filter((c) => !used.includes(c)).map((c) => c.label.toLowerCase());
    if (waiting.length) result.notes.push(`${name}: no ${waiting.join(" or ")} yet.`);
  }
  if (plan.wholeScores && fractions) result.problems.push("Senior High scores must be whole numbers.");
  return result;
}
