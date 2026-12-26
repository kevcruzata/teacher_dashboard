"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import type { Student } from "@/src/lib/db";

export const learnerHref = (s: Student) => `/class/${s.classId}?tab=learners&learner=${s.id}`;

/**
 * A learner's name on one line, with a button that opens their progress. The button takes no room until the mouse is on the
 * row. Then a long name is cut short to make place for it.
 * What stands below the name goes in 'children', so the button is centered beside both.
 * Its click area fills the closest positioned parent: the whole row in a list, the name cell in a grading table.
 */
export function LearnerLink({ student, className = "", children }: { student: Student; className?: string; children?: ReactNode }) {
  return (
    <span className="flex min-w-0 flex-1 items-center justify-between gap-2">
      <span className="flex min-w-0 flex-col gap-1">
        <span className={`learner-name max-sm:line-clamp-2 sm:truncate ${className}`}>{student.name}</span>
        {children}
      </span>
      <Link
        href={learnerHref(student)}
        prefetch={false}
        aria-label={`See progress of ${student.name}`}
        onNavigate={(event) => {
          // Same page, new address: no server round trip, so it also works offline.
          event.preventDefault();
          window.history.pushState(null, "", learnerHref(student));
          window.scrollTo(0, 0);
        }}
        className="learner-link after:absolute after:inset-0"
      >
        <span>See progress</span>
      </Link>
    </span>
  );
}
