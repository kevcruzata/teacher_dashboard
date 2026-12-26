import type { CSSProperties, ReactNode } from "react";
import { fitLogo, type Letterhead, type Logo } from "@/src/lib/letterhead";

const Logos = ({ list }: { list: Logo[] }) => (
  <div className="sheet-logos">
    {/* eslint-disable-next-line @next/next/no-img-element -- a small picture kept in the browser */}
    {list.map((l) => <img key={l.id} src={l.src} alt="" width={l.width} height={l.height} />)}
  </div>
);

/** One sheet of the school's template: heading, class details, content and room to sign. Sizes follow the font size. */
export function SchoolSheet({ head, part, signed, preview, children }: {
  head: Letterhead; part: string; signed?: boolean; /** Shown in the app, where the page has headings of its own. */ preview?: boolean; children: ReactNode;
}) {
  // The widest side, counted in logo heights, decides how high the logos can be. Both sides match.
  const span = Math.max(1, ...[head.left, head.right].map((side) => side.reduce((sum, l) => sum + fitLogo({ ...l, width: l.width * 100, height: l.height * 100 }, 100).width / 100 + 0.12, 0)));
  const Part = preview ? "p" : "h1";
  return (
    <section className="print-sheet" style={{ "--sheet-color": `#${head.color}`, "--logo-span": span } as CSSProperties}>
      <header>
        <div className="sheet-heading">
          <Logos list={head.left} />
          <div>{head.lines.map((l, i) => <p key={i} className={l.bold ? "sheet-bold" : undefined}>{l.text}</p>)}</div>
          <Logos list={head.right} />
        </div>
        <p className="sheet-title">{head.title}</p>
        <Part className="sheet-part">{part}</Part>
        <dl>{head.facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      </header>
      {children}
      {signed && head.signatures.length > 0 && (
        <div className="sheet-signatures">
          {head.signatures.map((s) => <div key={s.heading}><p>{s.heading}</p><p className="sheet-signer">{s.name}</p><p className="sheet-role">{s.role}</p></div>)}
        </div>
      )}
    </section>
  );
}
