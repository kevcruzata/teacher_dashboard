import { type ClassRecord } from "./db";
import { COMPONENT_LABELS, COMPONENTS, type Component, type Slots } from "./grading";
import type { ClassData } from "./metrics";

/**
 * Builds the JSON that scripts/update_ecr.py reads, and checks it against the same
 * template map first, so problems show up here instead of in the script.
 */

const SCRIPT_KEYS: Record<Component, string> = {
  ww: "writtenWorks",
  pt: "performanceTasks",
  ex: "examinations",
};
export const TERM_BLOCKS = ["FIRST TERM", "SECOND TERM", "THIRD TERM"];

/** Grades 7 to 10 learning areas, and the official file each one uses. */
export const LEARNING_AREAS: Record<string, string | null> = {
  Science: "ecr_2to10_v26_core",
  Mathematics: "ecr_2to10_v26_core",
  English: "ecr_2to10_v26_core",
  Filipino: "ecr_2to10_v26_core",
  "Araling Panlipunan": "ecr_2to10_v26_core",
  TLE: "ecr_2to10_v26_epp_tle",
  // These sheets split scores further than this gradebook does.
  MAPEH: null,
  "Values Education": null,
};

interface CatalogSubject {
  category: string;
  cluster: string;
  subject: string;
  offerings: { gradeLevel: number; terms: number }[];
  weights: Record<string, number | null>;
}

export interface TemplateMap {
  fields: { id: string; options?: (string | number)[] }[];
  roster: { capacityPerSex: number };
  grids: {
    id: string;
    term?: number;
    kind: string;
    components?: { key: string; weight: string | number | null; columns: unknown[] }[];
  }[];
  subjectCatalog?: CatalogSubject[];
}

export const guessLearningArea = (subject: string) =>
  Object.keys(LEARNING_AREAS).find((area) => subject.toLowerCase().includes(area.toLowerCase()));

export const learningAreaOf = (cls: ClassRecord) => cls.details.learningArea ?? guessLearningArea(cls.subject);

export function templateFor(cls: ClassRecord): string | null {
  if (cls.gradeLevel >= 11) return "ecr_shs_v26";
  const area = learningAreaOf(cls);
  return area ? LEARNING_AREAS[area] : null;
}

const maps = new Map<string, Promise<TemplateMap>>();

export function loadTemplateMap(template: string): Promise<TemplateMap> {
  if (!maps.has(template)) {
    const request = fetch(`/templates/maps/${template}.json`).then((r) => {
      if (!r.ok) throw new Error(`Could not load the ${template} map`);
      return r.json() as Promise<TemplateMap>;
    });
    request.catch(() => maps.delete(template)); // allow another try
    maps.set(template, request);
  }
  return maps.get(template)!;
}

export function findOffering(cls: ClassRecord, map: TemplateMap) {
  const { category, cluster, shsSubject } = cls.details;
  const subject = map.subjectCatalog?.find(
    (s) => s.category === category && s.cluster === cluster && s.subject === shsSubject,
  );
  return { subject, offering: subject?.offerings.find((o) => o.gradeLevel === cls.gradeLevel) };
}

const trimEnd = (slots: Slots) => {
  const end = slots.findLastIndex((v) => v !== null);
  return slots.slice(0, end + 1);
};

export function buildExport(data: ClassData, template: string, map: TemplateMap) {
  const { cls, students, terms, scores } = data;
  const d = cls.details;
  const isShs = cls.gradeLevel >= 11;
  const problems: string[] = []; // the script would refuse the file
  const notes: string[] = []; // worth knowing, not blocking

  const required: [string, string | undefined][] = [
    ["region", d.region], ["division", d.division], ["school ID", d.schoolId], ["school name", d.schoolName],
    ["teacher", cls.teacher],
  ];
  const missing = required.filter(([, value]) => !value?.trim()).map(([label]) => label);
  if (missing.length) problems.push(`Fill in: ${missing.join(", ")}.`);

  const meta: Record<string, string | number> = {
    region: d.region ?? "",
    division: d.division?.trim() ?? "",
    schoolId: d.schoolId?.trim() ?? "",
    schoolName: d.schoolName?.trim() ?? "",
    teacher: cls.teacher,
    gradeLevel: cls.gradeLevel,
    section: cls.section,
  };

  // Subject, and the terms it is taught in
  let taught = [1, 2, 3];
  let officialWeights: number[] | null = null;
  let examsUsed = [true, true, true];
  if (isShs) {
    meta.schoolYearStart = Number(cls.schoolYear.slice(0, 4));
    const { subject, offering } = findOffering(cls, map);
    if (!subject || !offering) {
      problems.push("Pick the official subject.");
    } else {
      Object.assign(meta, { subjectCategory: subject.category, cluster: subject.cluster, subject: subject.subject });
      const w = subject.weights;
      officialWeights = [w.writtenWorks ?? 0, w.performanceTasks ?? 0, w.examinations ?? 0];
      examsUsed = [w.summativeTest1, w.summativeTest2, w.termExam].map((share) => !!w.examinations && !!share);
      if (offering.terms < 3) {
        const first = TERM_BLOCKS.indexOf(d.termBlock ?? "");
        if (first < 0) problems.push("Choose the first term this subject is taught in.");
        else if (first + offering.terms > 3) problems.push("A 2-term subject cannot start in the third term.");
        else {
          meta.termBlock = TERM_BLOCKS[first];
          taught = taught.slice(first, first + offering.terms);
        }
      }
    }
  } else {
    meta.schoolYear = cls.schoolYear;
    meta.subject = learningAreaOf(cls) ?? "";
    if (d.schoolHead?.trim()) meta.schoolHead = d.schoolHead.trim();
    const grid = map.grids.find((g) => g.kind === "scores");
    officialWeights = grid?.components?.map((c) => Math.round(Number(c.weight) * 100)) ?? null;
  }
  const mine = COMPONENTS.map((c) => cls.weights[c]);
  if (officialWeights && officialWeights.join() !== mine.join()) {
    notes.push(
      `The official file grades this subject at ${officialWeights.join(" / ")}, but this class uses ${mine.join(" / ")}. ` +
        "Its grades will differ from the ones here.",
    );
  }

  // Learners
  if (students.length === 0) problems.push("Add at least one learner.");
  for (const [sex, label] of [["M", "male"], ["F", "female"]] as const) {
    const count = students.filter((s) => s.sex === sex).length;
    if (count > map.roster.capacityPerSex) {
      problems.push(`The official file holds ${map.roster.capacityPerSex} ${label} learners. This class has ${count}.`);
    }
  }
  if (isShs) {
    const without = students.filter((s) => !/^\d{12}$/.test(s.lrn)).length;
    if (without) problems.push(`Every learner needs a 12-digit LRN. ${without} missing.`);
    if (new Set(students.map((s) => s.lrn).filter(Boolean)).size + without < students.length) {
      problems.push("Two learners have the same LRN.");
    }
  }
  const keys = new Map(students.map((s, i) => [s.id, `L${i + 1}`]));
  const learners = students.map((s) => ({ key: keys.get(s.id)!, name: s.name, sex: s.sex, lrn: s.lrn || null }));

  // Scores
  const scoresById = new Map(scores.map((row) => [row.id, row.scores]));
  const sheets: Record<string, unknown> = {};
  for (const sheet of [...terms].sort((a, b) => a.term - b.term)) {
    const used = COMPONENTS.filter((c) => sheet.hps[c].some((v) => v !== null));
    if (used.length === 0) continue;
    if (!taught.includes(sheet.term)) {
      problems.push(`Term ${sheet.term} has scores, but this subject is not taught then.`);
      continue;
    }
    const grid = map.grids.find((g) => g.kind === "scores" && g.term === sheet.term);
    if (!grid) continue;
    for (const c of used) {
      const room = grid.components?.find((x) => x.key === SCRIPT_KEYS[c])?.columns.length ?? 0;
      const filled = trimEnd(sheet.hps[c]).length;
      if (filled > room) {
        problems.push(`Term ${sheet.term}: the official file has ${room} ${COMPONENT_LABELS[c].toLowerCase()} columns. You use ${filled}.`);
      }
    }
    if (sheet.hps.ex.some((v, i) => v !== null && !examsUsed[i])) {
      problems.push(`Term ${sheet.term}: this subject does not use every exam you entered.`);
    }
    const pack = (set: Record<Component, Slots>) =>
      Object.fromEntries(
        used.map((c) => [SCRIPT_KEYS[c], trimEnd(sheet.hps[c].map((max, i) => (max === null ? null : (set[c][i] ?? null))))]),
      );
    sheets[grid.id] = {
      hps: pack(sheet.hps),
      scores: Object.fromEntries(
        students.flatMap((s) => {
          const row = scoresById.get(`${s.id}:${sheet.term}`);
          return row ? [[keys.get(s.id)!, pack(row)]] : [];
        }),
      ),
    };
  }
  if (isShs && students.some((s) => [1, 2, 3].some((t) => {
    const row = scoresById.get(`${s.id}:${t}`);
    return row && COMPONENTS.some((c) => row[c].some((v) => v !== null && !Number.isInteger(v)));
  }))) {
    problems.push("The Senior High School file accepts whole-number scores only.");
  }

  return { payload: { template, meta, learners, sheets }, problems, notes };
}
