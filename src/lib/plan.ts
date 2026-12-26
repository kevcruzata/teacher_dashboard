import type { ClassRecord, Term } from "./db";
import type { ComponentDef } from "./grading";

/**
 * What one class records, taken from the official DepEd file for its grade and subject:
 * which file, which score sheets, which components and weights. Everything on screen and in
 * the export follows from this.
 */
export interface Plan {
  template: string;
  /** Kinder and Grade 1 are rated item by item. Everyone else is scored. */
  kind: "scores" | "ratings";
  components: ComponentDef[];
  /** One official sheet each. MAPEH has two per term. Ids match the template maps. */
  sheets: { id: string; term: Term; area?: string }[];
  terms: Term[]; // terms in which the subject is taught
  wholeScores: boolean;
  roundsSteps: boolean;
  needsLrn: boolean;
  needsBirthdate: boolean;
  capacityPerSex: number;
}

export const KINDER = 0;
export type SchoolLevel = "kinder" | "elementary" | "junior" | "senior";
export const SCHOOL_LEVELS: { id: SchoolLevel; label: string; grades: number[] }[] = [
  { id: "kinder", label: "Kinder", grades: [KINDER] },
  { id: "elementary", label: "Elementary", grades: [1, 2, 3, 4, 5, 6] },
  { id: "junior", label: "Junior High School", grades: [7, 8, 9, 10] },
  { id: "senior", label: "Senior High School", grades: [11, 12] },
];
export const levelOf = (grade: number) => SCHOOL_LEVELS.find((l) => l.grades.includes(grade))!;
export const gradeName = (level: number) => (level === KINDER ? "Kinder" : `Grade ${level}`);

/** Grades 2 to 10: every subject in the official dropdowns, and the file it belongs to. */
export const SUBJECTS: Record<string, string> = {
  English: "ecr_2to10_v26_core",
  Filipino: "ecr_2to10_v26_core",
  Mathematics: "ecr_2to10_v26_core",
  Science: "ecr_2to10_v26_core",
  "Araling Panlipunan": "ecr_2to10_v26_core",
  Makabansa: "ecr_2to10_v26_core",
  MAPEH: "ecr_2to10_v26_mapeh",
  "EPP/TLE": "ecr_2to10_v26_epp_tle",
  TLE: "ecr_2to10_v26_epp_tle",
  GMRC: "ecr_2to10_v26_gmrc_ep",
  "Values Education": "ecr_2to10_v26_gmrc_ep",
};

const TERMS: Term[] = [1, 2, 3];
export const TERM_BLOCKS = ["FIRST TERM", "SECOND TERM", "THIRD TERM"];
const STANDARD_SHARES = [30, 30, 40];

const written = (weight: number, max = 5): ComponentDef => ({
  key: "writtenWorks", label: "Written works", short: "WW", tone: "w", weight, columns: 5, maxColumns: max,
});
const performance = (weight: number, columns = 3, max = 3): ComponentDef => ({
  key: "performanceTasks", label: "Performance tasks", short: "PT", tone: "p", weight, columns, maxColumns: max,
});
const exams = (weight: number, shares = STANDARD_SHARES): ComponentDef => ({
  key: "examinations", label: "Exams", short: "", tone: "e", weight, columns: 3, maxColumns: 3, shares,
});

const VALUES_COMPONENTS: ComponentDef[] = [
  { key: "writtenWorksCognitive", label: "Written: cognitive", short: "WC", tone: "w", weight: 10, columns: 5, maxColumns: 5 },
  { key: "writtenWorksAffective", label: "Written: affective", short: "WA", tone: "w2", weight: 10, columns: 5, maxColumns: 5 },
  { key: "performanceTasksCognitive", label: "Tasks: cognitive", short: "TC", tone: "p", weight: 10, columns: 3, maxColumns: 3 },
  { key: "performanceTasksAffective", label: "Tasks: affective", short: "TA", tone: "p2", weight: 10, columns: 3, maxColumns: 3 },
  { key: "performanceTasksBehavioral", label: "Tasks: behavioral", short: "TB", tone: "p3", weight: 30, columns: 3, maxColumns: 3 },
  exams(30),
];

const middle = (template: string, components: ComponentDef[]): Plan => ({
  template, kind: "scores", components,
  sheets: TERMS.map((term) => ({ id: `term_${term}`, term })),
  terms: TERMS, wholeScores: false, roundsSteps: false, needsLrn: false, needsBirthdate: false, capacityPerSex: 50,
});

const ratings = (template: string, capacityPerSex: number): Plan => ({
  template, kind: "ratings", components: [], sheets: [], terms: TERMS,
  wholeScores: false, roundsSteps: false, needsLrn: true, needsBirthdate: true, capacityPerSex,
});

/** Terms in which a Senior High subject is taught. */
export function taughtTerms(shs: ClassRecord["shs"]): Term[] {
  if (!shs || shs.terms === 3) return TERMS;
  const first = Math.max(0, TERM_BLOCKS.indexOf(shs.termBlock ?? ""));
  return TERMS.slice(first, first + shs.terms);
}

export function planFor(cls: Pick<ClassRecord, "gradeLevel" | "subject" | "shs">): Plan {
  if (cls.gradeLevel === KINDER) return ratings("ecr_kinder_v26", 49); // its term sheets hold 49, not 50
  if (cls.gradeLevel === 1) return ratings("ecr_grade1_v26", 50);
  if (cls.gradeLevel >= 11) {
    const w = cls.shs?.weights ?? [20, 50, 30];
    const terms = taughtTerms(cls.shs);
    return {
      template: "ecr_shs_v26",
      kind: "scores",
      components: [written(w[0], 10), performance(w[1], 5, 10), exams(w[2], cls.shs?.examSplit ?? STANDARD_SHARES)]
        .filter((c) => c.weight > 0),
      sheets: terms.map((term) => ({ id: `term${term}`, term })),
      terms, wholeScores: true, roundsSteps: true, needsLrn: true, needsBirthdate: false, capacityPerSex: 50,
    };
  }
  const template = SUBJECTS[cls.subject] ?? "ecr_2to10_v26_core";
  switch (template) {
    case "ecr_2to10_v26_mapeh":
      return {
        ...middle(template, [written(20), performance(60), exams(20)]),
        sheets: TERMS.flatMap((term) => [
          { id: `term_${term}_m_and_a`, term, area: "Music and Arts" },
          { id: `term_${term}_pe_and_h`, term, area: "PE and Health" },
        ]),
      };
    case "ecr_2to10_v26_epp_tle":
      return middle(template, [written(20), performance(60), exams(20)]);
    case "ecr_2to10_v26_gmrc_ep":
      return middle(template, VALUES_COMPONENTS);
    default:
      return middle(template, [written(20), performance(50), exams(30)]);
  }
}
