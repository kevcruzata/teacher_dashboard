"use client";

import { Minus, Plus, Trash2 } from "lucide-react";
import { Fragment, memo, useState } from "react";
import { addColumn, deleteColumn, removeLastColumn, setHps, setScore } from "@/src/lib/actions";
import { plural } from "@/src/lib/format";
import { emptySlots, type Student, type Term } from "@/src/lib/db";
import {
  columnName, columnShort, describe, hasColumn, PASSING_GRADE, type ComponentDef, type SheetGrade, type SlotSet,
} from "@/src/lib/grading";
import { ConfirmDialog, Count, Heading, Segmented } from "../ui";
import { useCross } from "./cross";
import { FinalGrades } from "./final-grades";
import { Legend, scoreItems, swatch, WEIGHTED } from "./key";
import { LearnerLink } from "./learner-link";
import { ScoreInput } from "./score-input";
import { TabTools } from "./tab-tools";
import { SOLID, TINT } from "./tones";
import { WideTable } from "./wide-table";
import { NoLearners, type TabProps } from "./workspace";

const cell = "border-b border-r border-rule px-1 text-center";
/** Score cells have no padding: the input fills them, so the table lines are the box. */
const scoreCell = "border-b border-r border-rule p-0 text-center";
/** A wide gap in the page colour separates one component from the next. */
const groupStart = "border-l-8 border-l-canvas";
/** Stays in view on wider screens while the score columns scroll under it. */
const gradeCell = "pin-right border-b border-rule bg-tint-g px-1 text-center sm:sticky sm:right-0 sm:border-l-4 sm:border-l-canvas sm:z-10";
export const nameCell = "pin-left sticky left-0 z-10 w-36 min-w-36 max-w-36 border-b border-r border-rule bg-surface px-3 text-left sm:w-72 sm:min-w-72 sm:max-w-72 sm:px-4";
export const SEX_GROUPS = [
  { label: "Male", sex: "M", tone: "bg-male!" },
  { label: "Female", sex: "F", tone: "bg-female!" },
] as const;

export function Gradebook(props: TabProps) {
  const { data, metrics, openTab } = props;
  const { plan } = metrics;
  const [chosen, setChosen] = useState<Term | "final">(1);
  const [chosenArea, setArea] = useState<string | null>(null);
  if (data.students.length === 0) return <NoLearners openTab={openTab} purpose="record their scores here" />;

  const { cls } = data;
  const view = chosen === "final" || plan.terms.includes(chosen) ? chosen : plan.terms[0];
  const areas = plan.sheets.filter((s) => s.term === view && s.area);
  const sheet = view === "final" ? undefined : (areas.find((s) => s.area === chosenArea) ?? plan.sheets.find((s) => s.term === view));

  return (
    <div>
      <TabTools>
        <Segmented<Term | "final">
          label="Term"
          options={[...plan.terms.map((t) => ({ value: t, label: `Term ${t}` })), { value: "final" as const, label: "Final" }]}
          value={view}
          onChange={setChosen}
        />
        {areas.length > 0 && sheet && (
          <Segmented label="Sheet" options={areas.map((s) => ({ value: s.area!, label: s.area! }))} value={sheet.area!} onChange={setArea} />
        )}
      </TabTools>
      {!sheet ? (
        <FinalGrades {...props} />
      ) : (
        <>
          <div className="mb-4">
            <Heading
              flush title={`Term ${sheet.term} scores`}
              note="Type the highest possible score to open a column. Yellow cells are blank and count as zero, the same as in the DepEd file."
            />
          </div>
          <ScoreTable key={sheet.id} {...props} sheet={sheet.id} name={`Term ${sheet.term}${sheet.area ? `, ${sheet.area}` : ""}`} classId={cls.id} />
          <Legend
            className="mt-4"
            items={[...scoreItems(plan.components), WEIGHTED, swatch("var(--solid-amber)", "Blank, counts as zero")]}
          />
        </>
      )}
    </div>
  );
}

function ScoreTable({ data, metrics, sheet, name, classId }: TabProps & { sheet: string; name: string; classId: string }) {
  const { plan } = metrics;
  const { crossProps, crossStyle } = useCross("scores");
  const [deleting, setDeleting] = useState<{ part: ComponentDef; slot: number } | null>(null);
  const parts = plan.components;
  const hps: SlotSet = { ...emptySlots(parts), ...data.hps.find((row) => row.sheet === sheet)?.hps };
  const scoresById = new Map(data.scores.map((row) => [row.id, row.scores]));
  const slotsOf = (c: ComponentDef) => hps[c.key].map((max, slot) => ({ max, slot })).filter(({ slot }) => hasColumn(c, slot));

  const checkHps = (c: ComponentDef, slot: number) => (next: number | null) => {
    const top = Math.max(-1, ...data.students.map((s) => scoresById.get(`${s.id}:${sheet}`)?.[c.key]?.[slot] ?? -1));
    if (next === null) return top >= 0 ? "Clear this column’s scores first." : null;
    if (!Number.isInteger(next) || next < 1 || next > 1000) return "Use a whole number from 1 to 1000.";
    return next < top ? `A learner already scored ${top}.` : null;
  };
  const scoresIn = (c: ComponentDef, slot: number) => data.students.filter((s) => (scoresById.get(`${s.id}:${sheet}`)?.[c.key]?.[slot] ?? null) !== null).length;
  const totalColumns = parts.reduce((sum, c) => sum + slotsOf(c).length + 1, 4);

  return (
    <>
      <WideTable label={`${name} scores`}>
        {crossStyle}
        <table {...crossProps} className="border-separate border-spacing-0">
          <thead className="sticky top-0 z-20 bg-surface">
            <tr>
              <th rowSpan={2} scope="col" className={`${nameCell} bg-shade! align-bottom pb-2`}>Learner</th>
              {parts.map((c) => (
                <th key={c.key} colSpan={slotsOf(c).length + 1} scope="colgroup" className={`h-14 border-l-8 border-l-canvas px-3 text-left ${SOLID[c.tone]}`}>
                  <span className="flex items-center gap-1 whitespace-nowrap">
                    <span className="mr-2">
                      {c.label} <span className="font-medium">{c.weight}%</span>
                    </span>
                    {c.maxColumns > c.columns && (
                      <>
                        <button
                          type="button"
                          disabled={hps[c.key].length >= c.maxColumns}
                          onClick={() => addColumn(classId, sheet, plan, c)}
                          aria-label={`Add Column to ${c.label}`}
                          className="inline-flex min-h-9 items-center gap-1 rounded-md px-2 bg-surface text-sm font-semibold text-ink transition-colors enabled:hover:bg-shade disabled:bg-disabled disabled:text-on-disabled"
                        >
                          <Plus className="size-4" /> Add Column
                        </button>
                        {hps[c.key].length > 1 && hps[c.key].at(-1) === null && (
                          <button
                            type="button"
                            onClick={() => removeLastColumn(classId, sheet, plan, c)}
                            aria-label={`Remove empty column ${columnName(c, hps[c.key].length - 1)}`}
                            title="Remove last empty column"
                            className="ml-1 inline-flex size-9 items-center justify-center rounded-md bg-surface text-ink transition-colors hover:bg-shade"
                          >
                            <Minus className="size-4" />
                          </button>
                        )}
                      </>
                    )}
                  </span>
                </th>
              ))}
              <th rowSpan={2} scope="col" className={`${cell} ${groupStart} min-w-20 pb-2 align-bottom ${SOLID.g}`}>Initial grade</th>
              <th rowSpan={2} scope="col" className={`${gradeCell} min-w-28 bg-part-g! pb-2 align-bottom text-on-part`}>Transmuted grade</th>
              <th rowSpan={2} scope="col" className={`${cell} min-w-40 pb-2 pl-3 text-left align-bottom ${SOLID.g}`}>Descriptor</th>
            </tr>
            <tr className="text-sm">
              {parts.map((c) => (
                <Fragment key={c.key}>
                  {slotsOf(c).map(({ max, slot }, i) => (
                    <th key={slot} data-c={`${c.key}${slot}`} scope="col" className={`${cell} column-head relative py-2 ${TINT[c.tone]} ${i === 0 ? groupStart : ""}`}>
                      <abbr title={columnName(c, slot)} className="no-underline">{columnShort(c, slot)}</abbr>
                      {max !== null && (
                        <button
                          type="button" data-delete-column aria-label={`Delete column ${columnName(c, slot)}`} data-label={`Delete ${columnShort(c, slot)}`}
                          onClick={() => setDeleting({ part: c, slot })} className="column-delete"
                        >
                          <Trash2 aria-hidden className="size-4" />
                        </button>
                      )}
                    </th>
                  ))}
                  <th scope="col" className={`${cell} min-w-16 py-2 ${TINT[c.tone]}`}>
                    <abbr title="Weighted score" className="no-underline">WS</abbr>
                  </th>
                </Fragment>
              ))}
            </tr>
            <tr className="bg-shade">
              <th scope="row" className={`${nameCell} bg-shade!`}>Highest possible score</th>
              {parts.map((c) => (
                <Fragment key={c.key}>
                  {slotsOf(c).map(({ max, slot }, i) => (
                    <td key={slot} data-c={`${c.key}${slot}`} className={`${scoreCell} ${i === 0 ? groupStart : ""}`}>
                      <ScoreInput
                        strong
                        value={max}
                        column={`${c.key}${slot}`}
                        label={`Highest possible score, ${columnName(c, slot)}`}
                        check={checkHps(c, slot)}
                        onSave={(next) => setHps(classId, sheet, plan, c.key, slot, next)}
                      />
                    </td>
                  ))}
                  <td className={`${cell} font-semibold tabular-nums ${TINT[c.tone]}`}>{c.weight}</td>
                </Fragment>
              ))}
              <td className={`${cell} ${groupStart} font-semibold tabular-nums text-muted`}>100</td>
              <td className={`${gradeCell} font-semibold tabular-nums text-muted`}>100</td>
              <td className={cell} />
            </tr>
          </thead>
          <tbody>
            {SEX_GROUPS.map(({ label, sex, tone }) => {
              const rows = metrics.students.filter((s) => s.student.sex === sex);
              if (rows.length === 0) return null;
              return (
                <Fragment key={sex}>
                  <tr>
                    <th scope="colgroup" className={`${nameCell} ${tone} py-2`}>
                      {label} <Count n={rows.length} />
                    </th>
                    <td colSpan={totalColumns - 1} className={`border-b border-rule ${tone}`} />
                  </tr>
                  {rows.map((s) => (
                    <LearnerRow
                      key={s.student.id}
                      student={s.student}
                      sheet={sheet}
                      parts={parts}
                      hps={hps}
                      scores={scoresById.get(`${s.student.id}:${sheet}`) ?? {}}
                      result={s.sheets[sheet]}
                      wholeOnly={plan.wholeScores}
                    />
                  ))}
                </Fragment>
              );
            })}
          </tbody>
        </table>
        {/* Room for a warning under the last row. */}
        <div className="h-16" />
      </WideTable>
      {deleting && (
        <ConfirmDialog
          title={`Delete ${columnName(deleting.part, deleting.slot)}?`} confirmLabel="Delete column"
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            await deleteColumn(classId, sheet, plan, deleting.part, deleting.slot);
            setDeleting(null);
          }}
        >
          This deletes its highest possible score and {plural(scoresIn(deleting.part, deleting.slot), "score")} in {name}.
          {!deleting.part.shares && hps[deleting.part.key].slice(deleting.slot + 1).some((max) => max !== null) && " The columns after it move one place to the left."}
          {" "}Undo brings it back.
        </ConfirmDialog>
      )}
    </>
  );
}

interface RowProps {
  student: Student;
  sheet: string;
  parts: ComponentDef[];
  hps: SlotSet;
  scores: SlotSet;
  result: SheetGrade;
  wholeOnly: boolean;
}

/** Dexie returns fresh objects after every save, so compare contents: only the edited row redraws. */
const sameRow = (a: RowProps, b: RowProps) => JSON.stringify(a) === JSON.stringify(b);

const LearnerRow = memo(function LearnerRow({ student, sheet, parts, hps, scores, result, wholeOnly }: RowProps) {
  const started = parts.some((c) => result.components[c.key]);
  return (
    <tr>
      <th scope="row" className={`${nameCell} font-medium`}>
        <LearnerLink student={student} />
      </th>
      {parts.map((c) => (
        <Fragment key={c.key}>
          {hps[c.key].map((max, slot) =>
            hasColumn(c, slot) ? (
              <td key={slot} data-c={`${c.key}${slot}`} className={`${scoreCell} ${slot === c.shares?.findIndex((s) => s > 0) || (!c.shares && slot === 0) ? groupStart : ""}`}>
                <ScoreInput
                  value={scores[c.key]?.[slot] ?? null}
                  column={`${c.key}${slot}`}
                  label={`${student.name}, ${columnName(c, slot)}`}
                  disabled={max === null}
                  check={(next) => {
                    if (next === null) return null;
                    if (max !== null && next > max) return `The highest possible score is ${max}.`;
                    return wholeOnly && !Number.isInteger(next) ? "Senior High uses whole numbers." : null;
                  }}
                  onSave={(next) => setScore(student, sheet, c.key, slot, next)}
                />
              </td>
            ) : null,
          )}
          <td className={`${cell} font-semibold tabular-nums ${TINT[c.tone]}`}>{result.components[c.key]?.weighted.toFixed(2) ?? "–"}</td>
        </Fragment>
      ))}
      <td className={`${cell} ${groupStart} tabular-nums`}>{result.initial?.toFixed(2) ?? "–"}</td>
      <td className={`${gradeCell} text-lg font-bold tabular-nums ${result.grade !== null && result.grade < PASSING_GRADE ? "text-coral" : ""}`}>
        {result.grade ?? "–"}
      </td>
      <td className={`${cell} whitespace-nowrap pl-3 pr-4 text-left`}>
        {result.grade !== null
          ? describe(result.grade)
          : started && <span className="text-sm text-muted">Waiting for {result.waitingFor.join(", ")}</span>}
      </td>
    </tr>
  );
}, sameRow);
