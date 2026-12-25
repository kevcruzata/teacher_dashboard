import type { ClassRecord, HpsRow, ScoreRow } from "./db";
import type { Slots, SlotSet } from "./grading";
import { planFor, SUBJECTS } from "./plan";

/**
 * Turns records from the first version of the app into the current shape. Used when the database
 * opens and when an old backup is restored. Version 1 had free-text subjects, and called the
 * components 'ww', 'pt' and 'ex'.
 */

interface V1Class {
  id: string; subject: string; gradeLevel: number; section: string; schoolYear: string; teacher: string;
  weights: { ww: number; pt: number; ex: number };
  details: Record<string, string | undefined>;
  isDemo?: boolean; createdAt: string;
}
interface V1Row { id: string; classId: string; studentId?: string; term: 1 | 2 | 3; hps?: V1Slots; scores?: V1Slots }
type V1Slots = { ww: Slots; pt: Slots; ex: Slots };
export interface V1Data { classes: V1Class[]; terms: V1Row[]; scores: V1Row[] }

function migrateClass(old: V1Class): ClassRecord {
  const { region, division, schoolId, schoolName, schoolHead, learningArea, category, cluster, shsSubject, termBlock } = old.details;
  const base = {
    id: old.id, gradeLevel: old.gradeLevel, section: old.section, schoolYear: old.schoolYear, teacher: old.teacher,
    details: { region, division, schoolId, schoolName, schoolHead }, isDemo: old.isDemo, createdAt: old.createdAt,
  };
  if (old.gradeLevel >= 11) {
    return {
      ...base, subject: shsSubject ?? old.subject,
      shs: {
        category: category ?? "", cluster: cluster ?? "", terms: 3, termBlock,
        weights: [old.weights.ww, old.weights.pt, old.weights.ex], examSplit: [30, 30, 40],
      },
    };
  }
  const guess = Object.keys(SUBJECTS).find((s) => old.subject.toLowerCase().includes(s.toLowerCase()));
  return { ...base, subject: learningArea ?? guess ?? old.subject };
}

export function migrateV1(old: V1Data): { classes: ClassRecord[]; terms: HpsRow[]; scores: ScoreRow[] } {
  const classes = old.classes.map(migrateClass);
  const byId = new Map(classes.map((c) => [c.id, c]));

  /** The sheet and component names in the official file. Values classes get the closest match. */
  const place = (row: V1Row) => {
    const cls = byId.get(row.classId);
    if (!cls) return null;
    const { template } = planFor(cls);
    const sheet = cls.gradeLevel >= 11 ? `term${row.term}` : template.includes("mapeh") ? `term_${row.term}_m_and_a` : `term_${row.term}`;
    const values = template.includes("gmrc");
    const convert = (slots: V1Slots): SlotSet => {
      const set: SlotSet = {
        [values ? "writtenWorksCognitive" : "writtenWorks"]: slots.ww,
        [values ? "performanceTasksBehavioral" : "performanceTasks"]: slots.pt,
        examinations: slots.ex,
      };
      // Drop empty columns the official file has no room for. Columns with scores are kept.
      for (const c of planFor(cls).components) {
        const kept = (set[c.key] ??= Array(c.columns).fill(null));
        while (kept.length > c.maxColumns && kept.at(-1) === null) kept.pop();
      }
      return set;
    };
    return { sheet, convert };
  };

  const terms: HpsRow[] = old.terms.flatMap((row) => {
    const to = place(row);
    return to && row.hps ? [{ id: `${row.classId}:${to.sheet}`, classId: row.classId, sheet: to.sheet, hps: to.convert(row.hps) }] : [];
  });
  const scores: ScoreRow[] = old.scores.flatMap((row) => {
    const to = place(row);
    return to && row.scores && row.studentId
      ? [{ id: `${row.studentId}:${to.sheet}`, classId: row.classId, studentId: row.studentId, sheet: to.sheet, scores: to.convert(row.scores) }]
      : [];
  });
  return { classes, terms, scores };
}
