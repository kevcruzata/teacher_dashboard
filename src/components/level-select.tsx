"use client";

import { SCHOOL_LEVELS, type SchoolLevel } from "@/src/lib/plan";
import { useSchoolLevel } from "@/src/lib/use-school-level";

/** Chooses which school level the class lists show and new classes start from. */
export function LevelSelect({ id, className, labelClass }: { id: string; className: string; labelClass: string }) {
  const [level, setLevel] = useSchoolLevel();
  return (
    <div>
      <label htmlFor={id} className={`mb-1 block text-sm font-semibold ${labelClass}`}>School level</label>
      <select
        id={id}
        value={level ?? ""}
        onChange={(e) => setLevel((e.target.value || null) as SchoolLevel | null)}
        className={`min-h-11 w-full rounded-md px-3 font-semibold ${className}`}
      >
        <option value="">All levels</option>
        {SCHOOL_LEVELS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
      </select>
    </div>
  );
}
