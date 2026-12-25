"use client";

import Link from "next/link";
import type { Student } from "@/src/lib/db";

export const learnerHref = (s: Student) => `/class/${s.classId}?tab=learners&learner=${s.id}`;

/** A learner's name that opens their progress page. */
export function LearnerLink({ student, className = "" }: { student: Student; className?: string }) {
  return (
    <Link
      href={learnerHref(student)}
      prefetch={false}
      title={`See ${student.name}’s progress`}
      onNavigate={(event) => {
        // Same page, new address: no server round trip, so it also works offline.
        event.preventDefault();
        window.history.pushState(null, "", learnerHref(student));
        window.scrollTo(0, 0);
      }}
      className={`underline decoration-transparent underline-offset-4 transition-[text-decoration-color] duration-150 hover:decoration-current ${className}`}
    >
      {student.name}
    </Link>
  );
}
