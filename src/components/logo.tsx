/** A seedling growing from a chalk ledge, on a chalkboard-green badge. Same drawing as app/icon.svg. */
export function LogoMark({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" className={className}>
      <rect width="32" height="32" rx="8" className="fill-accent" />
      <g className="stroke-on-accent" strokeWidth="2.25" strokeLinecap="round">
        <path d="M8 23.5h16" />
        <path d="M16 19.5v-7" />
      </g>
      <g className="fill-on-accent">
        <path d="M16 15.5c0-4.2 2.6-7 7.5-7.5.2 4.9-2.6 7.5-7.5 7.5Z" />
        <path d="M16 18.5c0-3.2-2-5.4-6-5.8 0 3.9 2.2 5.8 6 5.8Z" opacity=".7" />
      </g>
    </svg>
  );
}
