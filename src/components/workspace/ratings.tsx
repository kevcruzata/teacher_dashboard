"use client";

import { Trash2 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { memo, useRef, useState, type KeyboardEvent } from "react";
import { setEntries, setEntry } from "@/src/lib/actions";
import type { Student, Term } from "@/src/lib/db";
import { plural } from "@/src/lib/format";
import { ratingColor, ratingName } from "@/src/lib/ratings";
import { ratingSections, type EntryColumn } from "@/src/lib/template-map";
import { useTemplateMap } from "@/src/lib/use-template-map";
import { Button, ConfirmDialog, Count, Heading, IconButton, inputClass, Segmented, trashTone } from "../ui";
import { useCross } from "./cross";
import { SEX_GROUPS, nameCell } from "./gradebook";
import { Legend, ratingItems } from "./key";
import { LearnerLink } from "./learner-link";
import { MapStatus } from "./map-status";
import { Notes, notesHref } from "./notes";
import { TabTools } from "./tab-tools";
import { NoLearners, type TabProps } from "./workspace";

const itemName = (c: EntryColumn) => `${c.item}${c.skill ? ` ${c.skill}` : ""}`;

/** Item-by-item ratings for Kinder and Grade 1. Click to select, click again to step through, or type the first letter. */
export function Ratings(props: TabProps) {
  const { data, metrics, openTab } = props;
  const showNotes = useSearchParams().get("view") === "notes";
  const { map, failed, retry } = useTemplateMap(metrics.plan.template);
  const [term, setTerm] = useState<Term>(1);
  const [chosenArea, setArea] = useState<string | null>(null);
  const [chosenDomain, setDomain] = useState<string | null>(null);
  const [active, setActive] = useState({ row: 0, column: 0 });
  const [undo, setUndo] = useState<{ grid: string; key: string; ids: string[] } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const { crossProps, crossStyle } = useCross("ratings");
  const table = useRef<HTMLTableElement>(null);

  if (data.students.length === 0) return <NoLearners openTab={openTab} purpose="rate each skill here" />;
  if (!map) return <MapStatus failed={failed} retry={retry} />;

  const sections = ratingSections(map).filter((s) => s.term === term);
  const section = sections.find((s) => s.area === chosenArea) ?? sections[0];
  const domainOf = (c: EntryColumn) => c.strand ?? c.domain ?? "";
  const domains = [...new Set(section.columns.map(domainOf))];
  const split = domains.length > 1 && section.columns.length > 20;
  const domain = domains.find((d) => d === chosenDomain) ?? domains[0];
  const columns = split ? section.columns.filter((c) => domainOf(c) === domain) : section.columns;
  const at = { row: Math.min(active.row, data.students.length - 1), column: Math.min(active.column, columns.length - 1) };
  const item = columns[at.column];
  const values = new Map(data.entries.filter((e) => e.grid === section.grid).map((e) => [e.studentId, e.values]));
  const blanks = data.students.filter((s) => !values.get(s.id)?.[item.key]);
  const rated = data.students.filter((s) => values.get(s.id)?.[item.key]);
  const done = columns.reduce((sum, c) => sum + data.students.filter((s) => values.get(s.id)?.[c.key]).length, 0);
  const all = columns.length * data.students.length;

  function move(row: number, column: number) {
    if (row < 0 || column < 0 || row >= data.students.length || column >= columns.length) return;
    setActive({ row, column });
    table.current?.querySelector<HTMLElement>(`[data-cell="${row}:${column}"]`)?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLTableElement>) {
    const cell = (event.target as HTMLElement).dataset.cell;
    if (!cell || event.metaKey || event.ctrlKey || event.altKey) return;
    const [row, column] = cell.split(":").map(Number);
    const steps: Record<string, [number, number]> = {
      ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1],
    };
    if (steps[event.key]) {
      event.preventDefault();
      move(row + steps[event.key][0], column + steps[event.key][1]);
      return;
    }
    const rating = section.options.find((o) => o[0].toLowerCase() === event.key.toLowerCase());
    if (rating || event.key === "Backspace" || event.key === "Delete") {
      event.preventDefault();
      setEntry(data.students[row], section.grid, columns[column].key, rating ?? null);
      if (rating) move(row + 1, column);
    }
  }

  const reset = () => {
    setActive({ row: 0, column: 0 });
    setUndo(null);
  };

  // The Grade 1 file also asks for two notes per learner and term.
  const view = map.grids.some((g) => g.kind === "text") && (
    <Segmented
      label="View" options={[{ value: "ratings", label: "Ratings" }, { value: "notes", label: "Notes to parents" }]} value={showNotes ? "notes" : "ratings"}
      onChange={(v) => (v === "notes" ? window.history.replaceState(null, "", notesHref(data.cls.id)) : openTab("ratings"))}
    />
  );
  if (view && showNotes) return <Notes {...props} map={map} view={view} term={term} onTerm={(t) => { setTerm(t); reset(); }} />;

  return (
    // The room at the end lets the last rows and the legend scroll clear of the floating card.
    <div className="pb-36">
      <TabTools>
        {view}
        <Segmented
          label="Term" options={metrics.plan.terms.map((t) => ({ value: t, label: `Term ${t}` }))} value={term}
          onChange={(t) => { setTerm(t); reset(); }}
        />
      </TabTools>
      <TabTools below>
        <Picker
          label="Learning area" className="sm:w-72" value={section.area} options={sections.map((s) => s.area)}
          onChange={(a) => { setArea(a); setDomain(null); reset(); }}
        />
        {split && (
          <Picker label="Skill group" className="sm:w-72 xl:w-96" value={domain} options={domains} onChange={(d) => { setDomain(d); reset(); }} />
        )}
      </TabTools>
      <div className="mb-4">
        <Heading
          flush title={`${done} of ${all} rated here`}
          note={`Click a cell to select it, then click again to step through ${section.options.join(", ")}, or type the letter. Arrow keys move, Backspace clears.`}
        />
      </div>

      <div tabIndex={-1} role="region" aria-label={`${section.area}, Term ${term} ratings`} className="slim-bar max-h-[75vh] w-fit max-w-full overflow-auto rounded-lg border border-rule bg-surface shadow-card">
        {crossStyle}
        <table {...crossProps} data-ratings={section.options.join("|")} ref={table} onKeyDown={onKeyDown} className="border-separate border-spacing-0">
          <thead className="sticky top-0 z-20">
            <tr>
              <th scope="col" className={`${nameCell} bg-shade! py-2`}>Learner</th>
              {columns.map((c, i) => {
                const newItem = i === 0 || columns[i - 1].item !== c.item;
                return (
                  <th key={c.key} scope="col" className={`p-0 ${newItem && i > 0 ? "border-l-4 border-l-canvas" : ""} ${i === at.column ? "bg-accent text-on-accent" : "bg-shade"}`}>
                    <button
                      type="button"
                      tabIndex={-1}
                      title={`${c.label}${c.subLabel ? ` ${c.subLabel}` : ""}`}
                      onClick={() => setActive({ row: at.row, column: i })}
                      className="min-h-12 w-full min-w-14 px-1 text-sm leading-tight"
                    >
                      {c.item}
                      {c.skill && <span className="block text-xs font-medium">{c.skill}</span>}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {SEX_GROUPS.map(({ label, sex, tone }) => {
              const rows = data.students.map((student, row) => ({ student, row })).filter(({ student }) => student.sex === sex);
              return rows.length === 0 ? null : [
                <tr key={sex}>
                  <th scope="colgroup" className={`${nameCell} ${tone} py-2`}>{label} <Count n={rows.length} /></th>
                  <td colSpan={columns.length} className={`border-b border-rule ${tone}`} />
                </tr>,
                ...rows.map(({ student, row }) => (
                  <RatingRow
                    key={student.id} student={student} row={row} columns={columns} grid={section.grid} options={section.options}
                    values={values.get(student.id) ?? {}} activeColumn={row === at.row ? at.column : -1}
                    onActive={(column) => setActive({ row, column })}
                  />
                )),
              ];
            })}
          </tbody>
        </table>
      </div>
      <Legend className="mt-4" items={ratingItems(section.options)} />
      {/* Stays in the corner, so the item that is being rated can be read from any row. */}
      <div className="fixed inset-x-4 bottom-4 z-24 rounded-lg bg-surface p-4 shadow-float sm:left-auto sm:w-96" aria-live="polite">
        <div className="flex items-start gap-2">
          <p className="min-w-0 flex-1 font-bold">
            {itemName(item)}. {item.label}
            {item.subLabel && <span className="font-medium">{" "}{item.subLabel}</span>}
          </p>
          {rated.length > 0 && (
            <IconButton
              data-delete-column label={`Delete ${plural(rated.length, "rating")}`} className={`-my-2.5 -mr-2 ${trashTone}`}
              onClick={() => setDeleting(true)}
            >
              <Trash2 aria-hidden className="size-5" />
            </IconButton>
          )}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2 empty:hidden">
          {undo?.key === item.key ? (
            <Button
              onClick={async () => {
                await setEntries(data.cls.id, undo.grid, undo.ids.map((studentId) => ({ studentId, key: undo.key, value: null })));
                setUndo(null);
              }}
            >
              Undo {plural(undo.ids.length, "rating")}
            </Button>
          ) : blanks.length > 0 ? (
            <>
              <span className="w-full">Rate the {plural(blanks.length, "blank")} in this item:</span>
              {section.options.map((o, i) => (
                <button
                  key={o}
                  type="button"
                  onClick={async () => {
                    const ids = blanks.map((s) => s.id);
                    await setEntries(data.cls.id, section.grid, ids.map((studentId) => ({ studentId, key: item.key, value: o })));
                    setUndo({ grid: section.grid, key: item.key, ids });
                  }}
                  aria-label={`${o}, ${ratingName(o)}`}
                  data-label={ratingName(o)}
                  className={`min-h-11 min-w-12 rounded-md px-2 font-bold transition-[filter] duration-150 hover:brightness-90 ${ratingColor(i, section.options.length)}`}
                >
                  {o}
                </button>
              ))}
            </>
          ) : null}
        </div>
      </div>
      {deleting && (
        <ConfirmDialog
          title={`Delete the ratings of item ${itemName(item)}?`} confirmLabel="Delete ratings"
          onClose={() => setDeleting(false)}
          onConfirm={async () => {
            await setEntries(data.cls.id, section.grid, rated.map((s) => ({ studentId: s.id, key: item.key, value: null })));
            setUndo(null);
            setDeleting(false);
          }}
        >
          This clears the item for {plural(rated.length, "learner")} in Term {term}. The item itself stays, as it is part of the DepEd form. Undo brings the ratings back.
        </ConfirmDialog>
      )}
    </div>
  );
}

/** A dropdown with its label in front, so the fixed bar stays low. */
function Picker({ label, className, value, options, onChange }: {
  label: string; className: string; value: string; options: string[]; onChange: (value: string) => void;
}) {
  return (
    <label className="flex min-w-0 items-center gap-3 font-semibold max-sm:w-full max-sm:flex-col max-sm:items-stretch max-sm:gap-2">
      <span className="whitespace-nowrap">{label}</span>
      <select className={`${inputClass} min-w-0 truncate font-normal ${className}`} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => <option key={o}>{o}</option>)}
      </select>
    </label>
  );
}

interface RowProps {
  student: Student;
  row: number;
  columns: EntryColumn[];
  grid: string;
  options: string[];
  values: Record<string, string | number>;
  activeColumn: number;
  onActive: (column: number) => void;
}

const RatingRow = memo(
  function RatingRow({ student, row, columns, grid, options, values, activeColumn, onActive }: RowProps) {
    const selected = useRef(false);
    return (
      <tr>
        <th scope="row" className={`${nameCell} font-medium`}><LearnerLink student={student} /></th>
        {columns.map((c, i) => {
          const value = values[c.key] as string | undefined;
          const index = value ? options.indexOf(value) : -1;
          const newItem = i > 0 && columns[i - 1].item !== c.item;
          return (
            <td key={c.key} data-c={i} className={`border-b border-r border-rule p-1 text-center ${newItem ? "border-l-4 border-l-canvas" : ""}`}>
              <button
                type="button"
                data-cell={`${row}:${i}`}
                tabIndex={i === activeColumn ? 0 : -1}
                aria-label={`${student.name}, item ${itemName(c)}: ${value ? `${value}, ${ratingName(value)}` : "not rated"}`}
                title={value && ratingName(value)}
                onFocus={() => onActive(i)}
                onPointerDown={(event) => {
                  selected.current = document.activeElement === event.currentTarget;
                }}
                onClick={(event) => {
                  // 'detail' is 0 for Enter and Space. A first click only selects the cell.
                  if (event.detail === 0 || selected.current) setEntry(student, grid, c.key, options[index + 1] ?? null);
                  else event.currentTarget.focus({ preventScroll: true });
                }}
                className={`h-11 w-full min-w-13 scroll-mb-54 rounded font-bold focus:outline-3 focus:outline-offset-1 focus:outline-ink ${index >= 0 ? ratingColor(index, options.length) : "bg-shade text-muted hover:bg-shade-hover"}`}
              >
                {value ?? "–"}
              </button>
            </td>
          );
        })}
      </tr>
    );
  },
  (a, b) =>
    a.row === b.row && a.activeColumn === b.activeColumn && a.columns.length === b.columns.length && a.columns[0] === b.columns[0] &&
    a.grid === b.grid && a.student.name === b.student.name && JSON.stringify(a.values) === JSON.stringify(b.values),
);
