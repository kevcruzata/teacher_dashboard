import type { Term } from "./db";
import { columnName, columnShort, hasColumn, type ComponentDef } from "./grading";
import type { ClassData, ClassMetrics } from "./metrics";

export interface ScorePoint {
  id: string;
  term: Term;
  area?: string;
  part: ComponentDef;
  name: string;
  short: string;
  score: number | null;
  max: number;
  /** Percent of the highest possible score. */
  percent: number | null;
  classPercent: number | null;
}

const mean = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);

/** Every quiz, task and exam of one learner in the order of the class record, beside the class average. */
export function scoreHistory(data: ClassData, metrics: ClassMetrics, studentId: string): ScorePoint[] {
  const rows = new Map(data.scores.map((r) => [r.id, r.scores]));
  return metrics.plan.sheets.flatMap((sheet) => {
    const hps = data.hps.find((r) => r.sheet === sheet.id)?.hps ?? {};
    return metrics.plan.components.flatMap((part) =>
      (hps[part.key] ?? []).flatMap((max, slot) => {
        if (!max || !hasColumn(part, slot)) return [];
        const of = (id: string) => rows.get(`${id}:${sheet.id}`)?.[part.key]?.[slot] ?? null;
        const score = of(studentId);
        const all = mean(data.students.flatMap((s) => of(s.id) ?? []));
        return [{
          id: `${sheet.id}:${part.key}${slot}`, term: sheet.term, area: sheet.area, part, max, score,
          name: columnName(part, slot), short: columnShort(part, slot),
          percent: score === null ? null : (score / max) * 100,
          classPercent: all === null ? null : (all / max) * 100,
        }];
      }),
    );
  });
}

/** Average percentage per component and term, in the shape the component chart uses. */
export function learnerComponents(metrics: ClassMetrics, studentId: string): ClassMetrics["componentAverages"] {
  const sheets = metrics.students.find((s) => s.student.id === studentId)?.sheets ?? {};
  return metrics.plan.components.map(({ key, label, tone }) => ({
    key, label, tone,
    terms: ([1, 2, 3] as Term[]).map((term) =>
      mean(metrics.plan.sheets.filter((s) => s.term === term).flatMap((s) => sheets[s.id]?.components[key]?.percentage ?? [])),
    ),
  }));
}
