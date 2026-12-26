/** The app's name. The database and backup files keep their first id, 'teach', so older records still open. */
export const APP_NAME = "Track N Teach";

/**
 * A round seal with one drawing that reads three ways: an open book, a check mark, and a learner with a hand raised.
 * It keeps its own colors in every app theme. src/app/icon.svg is the same drawing.
 */
export function LogoMark({ className = "size-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={`shrink-0 ${className}`}>
      <circle cx="32" cy="32" r="30" className="fill-mark-seal" />
      <path d="M28 56.5C25.6 49.8 19.5 45.9 9.2 44.5A26 26 0 0 1 6.3 28.3C18.5 29.5 25.9 34.2 28 41.5ZM31.5 56.5C34.2 44.5 42.8 35.7 58 30.7A26 26 0 0 0 50.6 13.8C39.8 19.7 33.3 29.4 31.5 41.5Z" className="fill-mark-pages" />
      <circle cx="24" cy="19" r="7.6" className="fill-mark-sun" />
    </svg>
  );
}
