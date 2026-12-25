"use client";

import { Minus, Plus } from "lucide-react";
import { Fragment, memo, useState } from "react";
import { addColumn, MAX_COLUMNS, removeLastColumn, setHps, setScore } from "@/src/lib/actions";
import { emptyScoreRow, emptyTermSheet, TERMS, type Student, type Term } from "@/src/lib/db";
import {
  COMPONENT_LABELS, COMPONENTS, PASSING_GRADE, roundsEachStep, type Component, type SlotSet, type TermGrade,
} from "@/src/lib/grading";
import type { ClassData, ClassMetrics } from "@/src/lib/metrics";
import { Segmented } from "../ui";
import { ScoreInput } from "./score-input";
import { NoLearners, type TabId } from "./workspace";

const EXAMS = [
  { short: "ST1", long: "Summative Test 1" },
  { short: "ST2", long: "Summative Test 2" },
  { short: "TE", long: "Term Exam" },
];
const columnName = (c: Component, slot: number) => (c === "ex" ? EXAMS[slot].long : `${c.toUpperCase()}${slot + 1}`);
const WAITING: Record<Component, string> = { ww: "written works", pt: "performance tasks", ex: "exams" };

const cell = "border-b border-line px-1 text-center";
const groupStart = "border-l border-l-line pl-2";
/** Stays in view on wider screens while the score columns scroll under it. */
const gradeCell = "border-b border-line bg-surface px-1 text-center sm:sticky sm:right-0 sm:z-10 sm:border-x";
const nameCell = "sticky left-0 z-10 w-36 min-w-36 max-w-36 border-b border-r border-line bg-surface px-3 text-left sm:w-60 sm:min-w-60 sm:max-w-60 sm:px-4";

export function Gradebook({
  data,
  metrics,
  openTab,
}: {
  data: ClassData;
  metrics: ClassMetrics;
  openTab: (tab: TabId) => void;
}) {
  const [term, setTerm] = useState<Term>(1);
  if (data.students.length === 0) return <NoLearners openTab={openTab} purpose="record their scores here" />;

  const { cls } = data;
  const hps = (data.terms.find((t) => t.term === term) ?? emptyTermSheet(cls.id, term)).hps;
  const scoresById = new Map(data.scores.map((row) => [row.id, row.scores]));
  const highest = (c: Component, slot: number) =>
    Math.max(-1, ...data.students.map((s) => scoresById.get(`${s.id}:${term}`)?.[c][slot] ?? -1));

  const checkHps = (c: Component, slot: number) => (next: number | null) => {
    const top = highest(c, slot);
    if (next === null) return top >= 0 ? "Clear this column’s scores first." : null;
    if (!Number.isInteger(next) || next < 1 || next > 1000) return "Use a whole number from 1 to 1000.";
    return next < top ? `A learner already scored ${top}.` : null;
  };

  const totalColumns = COMPONENTS.reduce((sum, c) => sum + hps[c].length + 1, 4);
  const groups = [
    { label: "Male", sex: "M" },
    { label: "Female", sex: "F" },
  ] as const;

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center gap-x-6 gap-y-3">
        <Segmented
          label="Term"
          options={TERMS.map((t) => ({ value: t, label: `Term ${t}` }))}
          value={term}
          onChange={setTerm}
        />
        <p className="max-w-2xl flex-1 basis-72 text-sm text-muted">
          Type the highest possible score at the top of a column to open it. Scores save as you type. A blank counts as
          zero once its component has a score, the same as in the DepEd file.
        </p>
      </div>

      <div
        tabIndex={0}
        role="region"
        aria-label={`Term ${term} scores`}
        className="max-h-[78vh] overflow-auto rounded-xl border border-line bg-surface"
      >
        <table key={term} className="border-separate border-spacing-0 text-[15px]">
          <thead className="sticky top-0 z-20 bg-surface">
            <tr>
              <th rowSpan={2} scope="col" className={`${nameCell} align-bottom pb-2`}>Learner</th>
              {COMPONENTS.map((c) => (
                <th key={c} colSpan={hps[c].length + 1} scope="colgroup" className={`h-14 border-l border-line px-3 text-left`}>
                  <span className="flex items-center gap-1 whitespace-nowrap">
                    <span className="mr-2">
                      {COMPONENT_LABELS[c]} <span className="font-medium text-muted">{cls.weights[c]}%</span>
                    </span>
                    {c !== "ex" && (
                      <>
                        <button
                          type="button"
                          disabled={hps[c].length >= MAX_COLUMNS}
                          onClick={() => addColumn(cls.id, term, c)}
                          aria-label={`Add Column to ${COMPONENT_LABELS[c]}`}
                          className="inline-flex min-h-11 items-center gap-1 rounded-md px-2 text-sm font-semibold text-accent transition-colors hover:bg-accent-soft disabled:text-muted disabled:opacity-60"
                        >
                          <Plus className="size-4" /> Add Column
                        </button>
                        {hps[c].length > 1 && hps[c].at(-1) === null && (
                          <button
                            type="button"
                            onClick={() => removeLastColumn(cls.id, term, c)}
                            aria-label={`Remove empty column ${columnName(c, hps[c].length - 1)}`}
                            title="Remove last empty column"
                            className="inline-flex size-11 items-center justify-center rounded-md text-muted transition-colors hover:bg-sunken hover:text-ink"
                          >
                            <Minus className="size-4" />
                          </button>
                        )}
                      </>
                    )}
                  </span>
                </th>
              ))}
              <th rowSpan={2} scope="col" className={`${cell} ${groupStart} min-w-20 pb-2 align-bottom`}>Initial grade</th>
              <th rowSpan={2} scope="col" className={`${gradeCell} min-w-28 pb-2 align-bottom`}>Transmuted grade</th>
              <th rowSpan={2} scope="col" className={`${cell} min-w-40 pb-2 pl-3 text-left align-bottom`}>Descriptor</th>
            </tr>
            <tr className="text-sm text-muted">
              {COMPONENTS.map((c) => (
                <Fragment key={c}>
                  {hps[c].map((_, slot) => (
                    <th key={slot} scope="col" className={`${cell} pb-2 ${slot === 0 ? groupStart : ""}`}>
                      {c === "ex" ? <abbr title={EXAMS[slot].long} className="no-underline">{EXAMS[slot].short}</abbr> : columnName(c, slot)}
                    </th>
                  ))}
                  <th scope="col" className={`${cell} min-w-16 pb-2`}>
                    <abbr title="Weighted score" className="no-underline">WS</abbr>
                  </th>
                </Fragment>
              ))}
            </tr>
            <tr className="bg-sunken">
              <th scope="row" className={`${nameCell} bg-sunken! text-sm sm:text-[15px]`}>Highest possible score</th>
              {COMPONENTS.map((c) => (
                <Fragment key={c}>
                  {hps[c].map((max, slot) => (
                    <td key={slot} className={`${cell} py-1.5 ${slot === 0 ? groupStart : ""}`}>
                      <ScoreInput
                        strong
                        value={max}
                        column={`${c}${slot}`}
                        label={`Highest possible score, ${columnName(c, slot)}`}
                        check={checkHps(c, slot)}
                        onSave={(next) => setHps(cls.id, term, c, slot, next)}
                      />
                    </td>
                  ))}
                  <td className={`${cell} font-semibold tabular-nums text-muted`}>{cls.weights[c]}</td>
                </Fragment>
              ))}
              <td className={`${cell} ${groupStart} font-semibold tabular-nums text-muted`}>100</td>
              <td className={`${gradeCell} bg-sunken! font-semibold tabular-nums text-muted`}>100</td>
              <td className={cell} />
            </tr>
          </thead>
          <tbody>
            {groups.map(({ label, sex }) => {
              const rows = metrics.students.filter((s) => s.student.sex === sex);
              if (rows.length === 0) return null;
              return (
                <Fragment key={sex}>
                  <tr>
                    <th scope="colgroup" className={`${nameCell} py-2 text-sm text-muted`}>
                      {label} ({rows.length})
                    </th>
                    <td colSpan={totalColumns - 1} className="border-b border-line" />
                  </tr>
                  {rows.map((s) => (
                    <LearnerRow
                      key={s.student.id}
                      student={s.student}
                      term={term}
                      hps={hps}
                      scores={scoresById.get(`${s.student.id}:${term}`) ?? emptyScoreRow(cls.id, s.student.id, term).scores}
                      result={s.termGrades[term - 1]}
                      wholeOnly={roundsEachStep(cls.gradeLevel)}
                    />
                  ))}
                </Fragment>
              );
            })}
          </tbody>
        </table>
        {/* Room for a warning under the last row. */}
        <div className="h-16" />
      </div>
    </div>
  );
}

interface RowProps {
  student: Student;
  term: Term;
  hps: SlotSet;
  scores: SlotSet;
  result: TermGrade | null;
  wholeOnly: boolean;
}

/** Dexie returns fresh objects after every save, so compare contents: only the edited row redraws. */
const sameRow = (a: RowProps, b: RowProps) => JSON.stringify(a) === JSON.stringify(b);

const LearnerRow = memo(function LearnerRow({ student, term, hps, scores, result, wholeOnly }: RowProps) {
  const waiting = result?.waitingFor ?? [];
  const started = waiting.length < 3 && COMPONENTS.some((c) => result?.components[c]);
  return (
    <tr>
      <th scope="row" title={student.name} className={`${nameCell} text-sm font-medium sm:text-[15px]`}>
        <span className="line-clamp-2">{student.name}</span>
      </th>
      {COMPONENTS.map((c) => (
        <Fragment key={c}>
          {hps[c].map((max, slot) => (
            <td key={slot} className={`${cell} py-1 ${slot === 0 ? groupStart : ""}`}>
              <ScoreInput
                value={scores[c][slot] ?? null}
                column={`${c}${slot}`}
                label={`${student.name}, ${columnName(c, slot)}`}
                disabled={max === null}
                check={(next) => {
                  if (next === null) return null;
                  if (max !== null && next > max) return `The highest possible score is ${max}.`;
                  return wholeOnly && !Number.isInteger(next) ? "Senior High uses whole numbers." : null;
                }}
                onSave={(next) => setScore(student.classId, student.id, term, c, slot, next)}
              />
            </td>
          ))}
          <td className={`${cell} tabular-nums text-muted`}>{result?.components[c]?.weighted.toFixed(2) ?? "–"}</td>
        </Fragment>
      ))}
      <td className={`${cell} ${groupStart} tabular-nums`}>{result?.initial?.toFixed(2) ?? "–"}</td>
      <td className={`${gradeCell} text-lg font-bold tabular-nums ${result?.grade != null && result.grade < PASSING_GRADE ? "text-coral" : ""}`}>
        {result?.grade ?? "–"}
      </td>
      <td className={`${cell} whitespace-nowrap pl-3 pr-4 text-left`}>
        {result?.descriptor ??
          (started && <span className="text-sm text-muted">Waiting for {waiting.map((c) => WAITING[c]).join(", ")}</span>)}
      </td>
    </tr>
  );
}, sameRow);
