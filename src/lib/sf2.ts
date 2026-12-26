import { inClass } from "./enrollment";
import { transferKey } from "./export-payload";
import type { ClassData } from "./metrics";

/** The JSON scripts/sf2.py reads to fill in School Form 2, one sheet for each month with attendance. */
export function buildSf2({ cls, students, days }: ClassData) {
  const answer = (id: string) => cls.extras?.[id]?.toString().trim() ?? "";
  // A day whose marks all belong to learners since removed was not a class day of this list.
  const recorded = days.filter((d) => students.some((s) => d.marks[s.id]));
  const months = [...new Set(recorded.map((d) => d.date.slice(0, 7)))].sort();
  return {
    months,
    payload: {
      template: "sf2_monthly_attendance",
      schoolId: cls.details.schoolId?.trim() ?? "",
      schoolName: cls.details.schoolName?.trim() ?? "",
      schoolHead: cls.details.schoolHead?.trim() ?? "",
      schoolYear: cls.schoolYear,
      gradeLevel: cls.gradeLevel === 0 ? "Kinder" : cls.gradeLevel,
      section: cls.section,
      teacher: cls.teacher,
      learners: students.map((s) => {
        // A Grade 1 transfer may be written on the certificate only.
        const date = answer(transferKey(s.id, "date"));
        const left = s.left ?? (date ? { how: "transfer", date, school: answer(transferKey(s.id, "school")) } : undefined);
        return { name: s.name, sex: s.sex, joined: s.joined, left };
      }),
      days: recorded.map((d) => ({ date: d.date, marks: students.map((s) => d.marks[s.id] ?? (inClass(s, d.date) ? null : "N")) })),
    },
  };
}
