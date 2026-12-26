import { Fragment, type CSSProperties } from "react";
import type { Student } from "@/src/lib/db";
import { fitLogo, type Letterhead, type Logo } from "@/src/lib/letterhead";

const Logos = ({ list }: { list: Logo[] }) => (
  <div className="sheet-logos">
    {/* eslint-disable-next-line @next/next/no-img-element -- a small picture kept in the browser */}
    {list.map((l) => <img key={l.id} src={l.src} alt="" width={l.width} height={l.height} />)}
  </div>
);

/** How a sheet of the school's template looks: heading, class details, the first learners and room to sign. */
export function SchoolSheet({ head, students }: { head: Letterhead; students: Student[] }) {
  // The widest side, counted in logo heights, decides how high the logos can be. Both sides match.
  const span = Math.max(1, ...[head.left, head.right].map((side) => side.reduce((sum, l) => sum + fitLogo({ ...l, width: l.width * 100, height: l.height * 100 }, 100).width / 100 + 0.12, 0)));
  return (
    <section className="sheet" style={{ "--sheet-color": `#${head.color}`, "--logo-span": span } as CSSProperties}>
      <header>
        <div className="sheet-heading">
          <Logos list={head.left} />
          <div>{head.lines.map((l, i) => <p key={i} className={l.bold ? "sheet-bold" : undefined}>{l.text}</p>)}</div>
          <Logos list={head.right} />
        </div>
        <p className="sheet-title">{head.title}</p>
        <p className="sheet-part">Class list</p>
        <dl>{head.facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      </header>
      <table>
        <thead><tr><th>No.</th><th className="sheet-name">Learners’ names</th><th>LRN</th></tr></thead>
        <tbody>
          {(["M", "F"] as const).map((sex) => {
            const group = students.filter((s) => s.sex === sex).slice(0, 2);
            return group.length > 0 && (
              <Fragment key={sex}>
                <tr><th colSpan={3} className="sheet-group">{sex === "M" ? "Male" : "Female"}</th></tr>
                {group.map((s, i) => <tr key={s.id}><td>{i + 1}</td><th scope="row">{s.name}</th><td>{s.lrn}</td></tr>)}
              </Fragment>
            );
          })}
        </tbody>
      </table>
      {head.signatures.length > 0 && (
        <div className="sheet-signatures">
          {head.signatures.map((s) => <div key={s.heading}><p>{s.heading}</p><p className="sheet-signer">{s.name}</p><p className="sheet-role">{s.role}</p></div>)}
        </div>
      )}
    </section>
  );
}
