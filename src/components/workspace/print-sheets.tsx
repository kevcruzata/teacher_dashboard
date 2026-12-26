"use client";

import { Printer } from "lucide-react";
import { Fragment, useState, type ReactNode } from "react";
import { createPortal, flushSync } from "react-dom";
import type { Student, Term } from "@/src/lib/db";
import { dateLabel, plural, schoolYearLabel } from "@/src/lib/format";
import { columnName, columnShort, describe, hasColumn } from "@/src/lib/grading";
import { gradeName } from "@/src/lib/plan";
import { ratingName } from "@/src/lib/ratings";
import { ratingSections, type EntryColumn, type MapGrid, type TemplateMap } from "@/src/lib/template-map";
import { Button, Card, Heading, SelectField } from "../ui";
import { SEX_GROUPS } from "./gradebook";
import type { TabProps } from "./workspace";

type Props = Pick<TabProps, "data" | "metrics"> & { map: TemplateMap };
interface Sheet {
  id: string;
  label: string;
  empty?: boolean;
  /** One entry per page heading. A long table runs on over more pages by itself. */
  pages: () => { title?: string; body: ReactNode }[];
}

/** Everything that can go on paper for this class. Only learners and columns in use are printed. */
function sheetsFor({ data, metrics, map }: Props): Sheet[] {
  const { plan } = metrics;
  const months = [...new Set(data.days.map((d) => d.date.slice(0, 7)))];
  const records: Sheet[] =
    plan.kind === "scores"
      ? [
          ...plan.sheets.map((s) => ({
            id: s.id, label: `Term ${s.term} scores${s.area ? `, ${s.area}` : ""}`,
            empty: !data.hps.find((r) => r.sheet === s.id && Object.values(r.hps).some((slots) => slots.some(Boolean))),
            pages: () => [{ body: <ScoreSheet data={data} metrics={metrics} sheet={s.id} /> }],
          })),
          { id: "final", label: "Final grades", empty: metrics.gradedCount === 0, pages: () => [{ body: <FinalSheet data={data} metrics={metrics} /> }] },
        ]
      : plan.terms.map((t) => ({
          id: `term-${t}`, label: `Term ${t} ratings`, empty: ratedSections(data, map, t).length === 0,
          pages: () => ratingPages(data, map, t),
        }));
  const notes = map.grids.filter((g) => g.kind === "text" && g.term && data.entries.some((e) => e.grid === g.id && Object.values(e.values).some(Boolean)));
  return [
    ...records,
    ...(plan.kind === "ratings"
      ? [{ id: "notes", label: "Notes to parents", empty: notes.length === 0, pages: () => notes.map((g) => ({ title: `Term ${g.term}`, body: <NotesSheet data={data} grid={g} /> })) }]
      : []),
    { id: "attendance", label: "Attendance", empty: months.length === 0, pages: () => months.map((m) => ({ title: monthName(m), body: <MonthSheet data={data} month={m} /> })) },
    { id: "list", label: "Class list", pages: () => [{ body: <ClassList data={data} /> }] },
  ];
}

/** Prints from the browser, so it can also be saved as a PDF. */
export function PrintSection({ filename, locked, ...props }: Props & { filename: string; /** The school details are not filled in yet. */ locked: boolean }) {
  const sheets = sheetsFor(props);
  const usable = sheets.filter((s) => !s.empty);
  const [chosen, setChosen] = useState("all");
  const [printing, setPrinting] = useState(false);
  const picked = chosen === "all" ? usable : usable.filter((s) => s.id === chosen);
  const { cls, students } = props.data;

  function print() {
    const title = document.title;
    window.addEventListener("afterprint", () => {
      document.title = title;
      setPrinting(false);
    }, { once: true });
    flushSync(() => setPrinting(true));
    const root = document.querySelector<HTMLElement>(".print-root")!;
    for (const table of root.querySelectorAll("table")) {
      // Shrink a table with many columns so the last ones are not cut off.
      if (table.offsetWidth > root.clientWidth) table.style.zoom = String((root.clientWidth / table.offsetWidth) * 0.99);
    }
    document.title = filename; // the name a PDF is saved with
    window.print();
  }

  return (
    <Card>
      <Heading title="Print" note="Prints on wide pages, with only the learners and score columns in use. Choose 'Save as PDF' in the print window to keep a copy instead." />
      <div className="flex flex-wrap items-end gap-3">
        <SelectField
          label="What to print" className="w-full sm:w-72" value={picked.length ? chosen : "all"} onChange={setChosen} disabled={locked || students.length === 0}
          options={[{ value: "all", label: "Everything" }, ...usable.map((s) => ({ value: s.id, label: s.label }))]}
        />
        <Button className="px-5" disabled={locked || students.length === 0} onClick={print}>
          <Printer aria-hidden className="size-5" /> Print
        </Button>
      </div>
      {(locked || students.length === 0) && <p className="mt-3 text-muted">{locked ? "Fill in the school details first." : "Add learners first."}</p>}
      {printing && createPortal(
        <div className="print-root">
          {picked.flatMap((s) => s.pages().map((page, i) => (
            <section key={`${s.id}${i}`} className="print-sheet">
              <header>
                <h1>{s.label}{page.title && `, ${page.title}`}</h1>
                <p>
                  <strong>{cls.subject}</strong>, {gradeName(cls.gradeLevel)} {cls.section}. SY&nbsp;{schoolYearLabel(cls.schoolYear)}. Teacher: {cls.teacher}
                </p>
                {cls.details.schoolName && <p>{[cls.details.schoolName, cls.details.division, cls.details.region].filter(Boolean).join(", ")}</p>}
              </header>
              {page.body}
            </section>
          )))}
        </div>,
        document.body,
      )}
    </Card>
  );
}

/** Male, then female, numbered like the official file. */
function Rows({ students, columns, cells }: { students: Student[]; columns: number; cells: (s: Student) => ReactNode }) {
  return SEX_GROUPS.map(({ label, sex }) => {
    const rows = students.filter((s) => s.sex === sex);
    return rows.length > 0 && (
      <tbody key={sex}>
        <tr><th colSpan={columns + 2} className="print-group">{label}, {plural(rows.length, "learner")}</th></tr>
        {rows.map((s, i) => <tr key={s.id}><td>{i + 1}</td><th scope="row">{s.name}</th>{cells(s)}</tr>)}
      </tbody>
    );
  });
}

const NameHead = ({ rows = 1 }: { rows?: number }) => <><th rowSpan={rows} className="print-number">No.</th><th rowSpan={rows} className="print-name">Learner</th></>;

function ScoreSheet({ data, metrics, sheet }: Omit<Props, "map"> & { sheet: string }) {
  const hps = data.hps.find((r) => r.sheet === sheet)?.hps ?? {};
  const scores = new Map(data.scores.map((r) => [r.id, r.scores]));
  const results = new Map(metrics.students.map((s) => [s.student.id, s.sheets[sheet]]));
  const parts = metrics.plan.components.map((c) => ({
    c, slots: (hps[c.key] ?? []).flatMap((max, slot) => (max && hasColumn(c, slot) ? [{ max, slot }] : [])),
  }));
  const columns = parts.reduce((sum, p) => sum + p.slots.length + 1, 3);
  return (
    <>
      <table>
        <thead>
          <tr>
            <NameHead rows={2} />
            {parts.map(({ c, slots }) => <th key={c.key} colSpan={slots.length + 1}>{c.label} {c.weight}%</th>)}
            <th rowSpan={2}>Initial grade</th><th rowSpan={2}>Term grade</th><th rowSpan={2}>Descriptor</th>
          </tr>
          <tr>
            {parts.map(({ c, slots }) => (
              <Fragment key={c.key}>
                {slots.map(({ max, slot }) => <th key={slot}>{columnShort(c, slot)}<br />/{max}</th>)}
                <th>WS</th>
              </Fragment>
            ))}
          </tr>
        </thead>
        <Rows
          students={data.students} columns={columns}
          cells={(s) => {
            const r = results.get(s.id);
            const mine = scores.get(`${s.id}:${sheet}`);
            return (
              <>
                {parts.map(({ c, slots }) => (
                  <Fragment key={c.key}>
                    {slots.map(({ slot }) => <td key={slot}>{mine?.[c.key]?.[slot] ?? ""}</td>)}
                    <td>{r?.components[c.key]?.weighted.toFixed(2) ?? ""}</td>
                  </Fragment>
                ))}
                <td>{r?.initial?.toFixed(2) ?? ""}</td>
                <td><strong>{r?.grade ?? ""}</strong></td>
                <td>{r?.grade == null ? "" : describe(r.grade)}</td>
              </>
            );
          }}
        />
      </table>
      <p className="print-note">
        {parts.flatMap(({ c, slots }) => slots.map(({ slot }) => columnName(c, slot))).join("; ")}. WS: weighted score.
      </p>
    </>
  );
}

function FinalSheet({ data, metrics }: Omit<Props, "map">) {
  const { terms } = metrics.plan;
  const byId = new Map(metrics.students.map((s) => [s.student.id, s]));
  const remarks = new Map(data.entries.filter((e) => e.grid === "remarks").map((e) => [e.studentId, e.values.remark]));
  const hasRemarks = [...remarks.values()].some(Boolean);
  return (
    <table>
      <thead>
        <tr><NameHead />{terms.map((t) => <th key={t}>Term {t}</th>)}<th>Final grade</th><th>Descriptor</th>{hasRemarks && <th>Remark</th>}</tr>
      </thead>
      <Rows
        students={data.students} columns={terms.length + (hasRemarks ? 3 : 2)}
        cells={(s) => {
          const r = byId.get(s.id)!;
          return (
            <>
              {terms.map((t) => <td key={t}>{r.termGrades[t - 1] ?? ""}</td>)}
              <td><strong>{r.final ?? ""}</strong></td>
              <td>{r.final === null ? "" : describe(r.final)}</td>
              {hasRemarks && <td>{remarks.get(s.id)}</td>}
            </>
          );
        }}
      />
    </table>
  );
}

// Rating columns that stay readable across a page. Skill names such as 'Listening' need more room.
const PER_PAGE = 24;
const PER_PAGE_SKILLS = 16;

/** '1: Follows instructions; 2, 4: Matches objects'. The Kinder file gives several items the same description. */
function describeItems(columns: EntryColumn[]) {
  const items = new Map<string, string[]>();
  for (const c of columns) {
    const text = `${c.label}${c.subLabel ? ` ${c.subLabel}` : ""}`;
    items.set(text, [...(items.get(text) ?? []), `${c.item}${c.skill ? ` ${c.skill}` : ""}`]);
  }
  return [...items].map(([text, names]) => `${names.join(", ")}: ${text}`).join("; ");
}

/** The areas of a term with at least one rating, so blank pages are not printed. */
function ratedSections(data: Props["data"], map: TemplateMap, term: Term) {
  return ratingSections(map).filter((s) =>
    s.term === term && data.entries.some((e) => e.id.endsWith(`:${s.grid}`) && s.columns.some((c) => e.values[c.key])));
}

function ratingPages(data: Props["data"], map: TemplateMap, term: Term) {
  const values = new Map(data.entries.map((e) => [e.id, e.values]));
  return ratedSections(data, map, term).flatMap((s) => {
    const size = s.columns.some((c) => c.skill) ? PER_PAGE_SKILLS : PER_PAGE;
    return Array.from({ length: Math.ceil(s.columns.length / size) }, (_, page) => {
      const columns = s.columns.slice(page * size, (page + 1) * size);
      return {
        title: `${s.area}${page > 0 ? ", continued" : ""}`,
        body: <>
          <table>
            <thead><tr><NameHead />{columns.map((c) => <th key={c.key}>{c.item}{c.skill && <><br />{c.skill}</>}</th>)}</tr></thead>
            <Rows students={data.students} columns={columns.length} cells={(st) => columns.map((c) => <td key={c.key}>{values.get(`${st.id}:${s.grid}`)?.[c.key] ?? ""}</td>)} />
          </table>
          <p className="print-note">{s.options.map((o) => `${o}: ${ratingName(o)}`).join("; ")}.</p>
          <p className="print-note">{describeItems(columns)}</p>
        </>,
      };
    });
  });
}

const monthName = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-PH", { month: "long", year: "numeric" });
};

function MonthSheet({ data, month }: { data: Props["data"]; month: string }) {
  const days = data.days.filter((d) => d.date.startsWith(month));
  return (
    <>
      <table>
        <thead>
          <tr><NameHead />{days.map((d) => <th key={d.date} title={dateLabel(d.date)}>{Number(d.date.slice(8))}</th>)}<th>Present</th><th>Late</th><th>Absent</th></tr>
        </thead>
        <Rows
          students={data.students} columns={days.length + 3}
          cells={(s) => (
            <>
              {days.map((d) => <td key={d.date}>{d.marks[s.id] ?? ""}</td>)}
              {(["P", "L", "A"] as const).map((k) => <td key={k}><strong>{days.filter((d) => d.marks[s.id] === k).length}</strong></td>)}
            </>
          )}
        />
      </table>
      <p className="print-note">P: present; L: late; A: absent. Late learners were in class.</p>
    </>
  );
}

function NotesSheet({ data, grid }: { data: Props["data"]; grid: MapGrid }) {
  const values = new Map(data.entries.filter((e) => e.grid === grid.id).map((e) => [e.studentId, e.values]));
  const columns = grid.columns ?? [];
  return (
    <table>
      <thead><tr><NameHead />{columns.map((c) => <th key={c.key}>{c.label}</th>)}</tr></thead>
      <Rows students={data.students} columns={columns.length} cells={(s) => columns.map((c) => <td key={c.key} className="print-text">{values.get(s.id)?.[c.key]}</td>)} />
    </table>
  );
}

function ClassList({ data }: { data: Props["data"] }) {
  const lrn = data.students.some((s) => s.lrn);
  const born = data.students.some((s) => s.birthdate);
  return (
    <table>
      <thead><tr><NameHead />{lrn && <th>LRN</th>}{born && <th>Birthdate</th>}</tr></thead>
      <Rows students={data.students} columns={Number(lrn) + Number(born)} cells={(s) => <>{lrn && <td>{s.lrn}</td>}{born && <td>{s.birthdate}</td>}</>} />
    </table>
  );
}
