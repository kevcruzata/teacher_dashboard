/** The app's name. The database and backup files keep their first id, 'teach', so older records still open. */
export const APP_NAME = "Track N Teach";

/**
 * A class record: the header, two learners and a check. The colors are those of the Philippine flag.
 * The same drawing is in src/app/icon.svg.
 */
export function LogoMark({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`shrink-0 ${className}`}>
      <rect width="32" height="32" rx="8" className="fill-flag-white" />
      <path d="M8 8.8h16" strokeWidth="4.8" className="stroke-flag-blue" />
      <path d="M7.4 16.4h5M7.4 23.4h5" strokeWidth="3.4" className="stroke-flag-yellow" />
      <path d="m17 20 3.2 3.4 5-7" strokeWidth="3.9" className="stroke-flag-red" />
    </svg>
  );
}
