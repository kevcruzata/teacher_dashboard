import type { Student } from "./db";
import { dateLabel } from "./format";

/** When a learner was in the class: enrolled late, transferred in, dropped out or transferred out. */

/** The numbers of legend 2 on the SF2. */
export const DROP_REASONS = [
  "a.1 Had to take care of siblings", "a.2 Early marriage or pregnancy", "a.3 Parents’ attitude toward schooling", "a.4 Family problems",
  "b.1 Illness", "b.2 Overage", "b.3 Death", "b.4 Drug abuse", "b.5 Poor academic performance", "b.6 Lack of interest or distractions",
  "b.7 Hunger or malnutrition", "c.1 Teacher factor", "c.2 Physical condition of classroom", "c.3 Peer influence",
  "d.1 Distance between home and school", "d.2 Armed conflict", "d.3 Calamities or disasters", "e.1 Child labor, work", "f. Others",
];

/** Both dates are days in class: the first one and the last one. */
export const inClass = ({ joined, left }: Student, date: string) =>
  (!joined || joined.date <= date) && (!left || date <= left.date);

export const joinedLabel = (s: Student) => (s.joined?.how === "late" ? "Late enrollment" : "Transferred in");
export const leftLabel = (s: Student) => (s.left?.how === "dropped" ? "Dropped out" : "Transferred out");

/** Whole sentences for a learner's page. */
export function enrollmentNotes(s: Student): string[] {
  const { joined, left } = s;
  const notes: string[] = [];
  if (joined) {
    notes.push(`${joinedLabel(s)}${joined.how === "transfer" && joined.school ? ` from ${joined.school}` : ""}. First day in class: ${dateLabel(joined.date, "full")}.`);
  }
  if (left) {
    const why = left.how === "transfer" ? (left.school ? ` to ${left.school}` : "") : left.reason ? ` (${left.reason})` : "";
    notes.push(`${leftLabel(s)}${why}. Last day in class: ${dateLabel(left.date, "full")}.`);
  }
  return notes;
}
