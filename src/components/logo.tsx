/** The app's name. The database and backup files keep their first id, 'teach', so older records still open. */
export const APP_NAME = "Track N Teach";

/**
 * A round class record: two rows and a check inside a ring. The colors are those of the Philippine flag,
 * lighter here to stand out on the green. There is no background. src/app/icon.svg is the same drawing.
 */
export function LogoMark({ className = "size-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`shrink-0 ${className}`}>
      <path d="M3.2 14.2a13 13 0 0 1 25.6 0" strokeWidth="3.2" className="stroke-mark-blue" />
      <path d="M28.8 17.8a13 13 0 0 1-25.6 0" strokeWidth="3.2" className="stroke-mark-red" />
      <path d="M10.2 12h11.6M10.2 18.6h3.2" strokeWidth="3" className="stroke-flag-white" />
      <path d="m16.4 18.8 2.6 2.8 4.4-5.2" strokeWidth="3" className="stroke-flag-yellow" />
    </svg>
  );
}
