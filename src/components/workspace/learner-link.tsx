"use client";

import { UserRound } from "lucide-react";
import Link from "next/link";
import type { Student } from "@/src/lib/db";

export const learnerHref = (s: Student) => `/class/${s.classId}?tab=learners&learner=${s.id}`;

/**
 * A learner's name, with a button that opens their progress. The button shows while the mouse is on the row.
 * Its click area fills the closest positioned parent: the whole row in a list, the name cell in a grading table.
 */
export function LearnerLink({ student, className = "" }: { student: Student; className?: string }) {
  return (
    <span className="flex min-w-0 flex-1 items-center justify-between gap-2">
      <span className={`min-w-0 ${className}`}>{student.name}</span>
      <Link
        href={learnerHref(student)}
        prefetch={false}
        aria-label={`See ${student.name}’s progress`}
        data-label="See progress"
        onNavigate={(event) => {
          // Same page, new address: no server round trip, so it also works offline.
          event.preventDefault();
          window.history.pushState(null, "", learnerHref(student));
          window.scrollTo(0, 0);
        }}
        className="learner-link after:absolute after:inset-0"
      >
        <UserRound aria-hidden className="size-4" />
      </Link>
    </span>
  );
}
