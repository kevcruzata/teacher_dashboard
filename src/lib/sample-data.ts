import { getProfiles, myClasses } from "./profile";
import { inClass } from "./enrollment";
import {
  db, newId, type AttendanceDay, type ClassRecord, type EntryRow, type HpsRow, type Mark, type ScoreRow, type Sex, type Student,
} from "./db";
import { immediately, resetDrafts } from "./draft";
import { isoDate } from "./format";
import { CERTIFICATE, transferKey } from "./export-payload";
import { hasColumn, PASSING_GRADE, type SlotSet } from "./grading";
import { summarize } from "./metrics";
import { planFor } from "./plan";
import { loadTemplateMap, OTHER_ELECTIVE, ratingSections } from "./template-map";

/** Made-up learners. Skill is the usual share of points earned; absent is how often they miss class. */
const LEARNERS: [name: string, sex: Sex, skill: number, absent: number][] = [
  ["Abad, Marco", "M", 0.9, 0], ["Bautista, Joel Reyes", "M", 0.82, 0.005], ["Castro, Paolo", "M", 0.74, 0.01],
  ["Domingo, Rafael Cruz", "M", 0.55, 0.08], ["Estrada, Nico", "M", 0.79, 0], ["Flores, Andres Lim", "M", 0.95, 0],
  ["Guevarra, Luis", "M", 0.68, 0.01], ["Herrera, Miguel Tan", "M", 0.86, 0.005], ["Ilagan, Enzo", "M", 0.73, 0.1],
  ["Javier, Carlo", "M", 0.77, 0], ["Aquino, Bea Santos", "F", 0.97, 0], ["Corpuz, Hannah", "F", 0.88, 0.005],
  ["Dizon, Ella", "F", 0.81, 0], ["Fajardo, Carla", "F", 0.6, 0.03], ["Garcia, Ana", "F", 0.92, 0],
  ["Lopez, Diana Cruz", "F", 0.76, 0.005], ["Mendoza, Kyla", "F", 0.84, 0], ["Navarro, Trisha", "F", 0.71, 0.01],
  ["Peña, Faith Ramos", "F", 0.89, 0], ["Quizon, Mara", "F", 0.3, 0.05],
];

/** In every demo class, one learner enrolled late, one came from another school and one dropped out. */
const MOVES: Record<string, Pick<Student, "joined" | "left">> = {
  "Corpuz, Hannah": { joined: { how: "late", date: "2026-06-22" } },
  "Javier, Carlo": { joined: { how: "transfer", date: "2026-07-06", school: "Sample South School" } },
  "Ilagan, Enzo": { left: { how: "dropped", date: "2027-03-19", reason: "b.1 Illness" } },
};

/** One class for every grade, and an elective that is not in DepEd's list. Together they use all 7 official files. */
export const SAMPLES: Pick<ClassRecord, "subject" | "gradeLevel" | "section" | "shs">[] = [
  { subject: "Kindergarten", gradeLevel: 0, section: "Sunflower" },
  { subject: "All learning areas", gradeLevel: 1, section: "Mabini" },
  { subject: "Makabansa", gradeLevel: 2, section: "Bonifacio" },
  { subject: "Filipino", gradeLevel: 3, section: "Luna" },
  { subject: "GMRC", gradeLevel: 4, section: "Rizal" },
  { subject: "EPP/TLE", gradeLevel: 5, section: "Silang" },
  { subject: "Araling Panlipunan", gradeLevel: 6, section: "Aquino" },
  { subject: "Science", gradeLevel: 7, section: "Sampaguita" },
  { subject: "MAPEH", gradeLevel: 8, section: "Narra" },
  { subject: "English", gradeLevel: 9, section: "Molave" },
  { subject: "Mathematics", gradeLevel: 10, section: "Acacia" },
  {
    subject: "General Science", gradeLevel: 11, section: "Diamond",
    shs: { category: "SSHS - CORE", cluster: "CORE", terms: 3, weights: [20, 50, 30], examSplit: [30, 30, 40] },
  },
  {
    subject: "Community Journalism", gradeLevel: 12, section: "Emerald",
    shs: { category: "SSHS - ACADEMIC", cluster: OTHER_ELECTIVE, terms: 3, units: 3, weights: [20, 60, 20], examSplit: [30, 30, 40] },
  },
  {
    subject: "Creative Composition 1", gradeLevel: 12, section: "Ruby",
    shs: {
      category: "SSHS - ACADEMIC", cluster: "ARTS, SOCIAL SCIENCES, AND HUMANITIES", terms: 1, termBlock: "FIRST TERM",
      weights: [20, 60, 20], examSplit: [30, 30, 40],
    },
  },
];
export const SAMPLE_COUNT = SAMPLES.length;
/** Which demo a class is. */
export const sampleKey = (c: Pick<ClassRecord, "gradeLevel" | "subject">) => `${c.gradeLevel}|${c.subject}`;

/** Grade 1 notes to parents, from the strongest learners to those who need the most help. One pair per term. */
const NOTES: { above: number; terms: [canDo: string, toImprove: string][] }[] = [
  {
    above: 0.85,
    terms: [
      ["Reads short sentences aloud and retells a story in the right order.", "Writing full sentences with proper spacing."],
      ["Reads simple stories with expression and adds numbers up to 50.", "Explaining how an answer was found."],
      ["Reads a short story alone and answers questions about it.", "Writing a short paragraph about one idea."],
    ],
  },
  {
    above: 0.7,
    terms: [
      ["Names all the letters and reads two-syllable words.", "Reading short sentences without stopping at each word."],
      ["Reads short sentences and counts by twos and fives.", "Subtracting numbers without using fingers."],
      ["Reads simple stories and subtracts numbers up to 20.", "Reading aloud with expression."],
    ],
  },
  {
    above: 0,
    terms: [
      ["Joins songs and group games, and writes own first name.", "Matching letters to their sounds. Please practice five letters a night."],
      ["Knows most letter sounds and counts up to 20.", "Reading two-syllable words. Please read together for ten minutes a day."],
      ["Reads two-syllable words and adds numbers up to 20.", "Reading short sentences. Please keep reading together every day."],
    ],
  },
];

/** Small seeded generator, so the demo looks the same every time. */
function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

/** Weekdays without classes in SY 2026-2027. Without them, every month has the class days printed in the Grade 1 file. */
const NO_CLASSES = new Set([
  "2026-06-12", "2026-08-21", "2026-08-31", "2026-11-02", "2026-11-30", "2026-12-08", "2027-03-25", "2027-03-26",
]);

/** The whole school year: June 8 to December 18, then January 4 to April 8. */
function schoolDays(): string[] {
  const days: string[] = [];
  for (const [from, to] of [["2026-06-08", "2026-12-18"], ["2027-01-04", "2027-04-08"]]) {
    const [y, m, d] = from.split("-").map(Number);
    for (const day = new Date(y, m - 1, d); isoDate(day) <= to; day.setDate(day.getDate() + 1)) {
      if (day.getDay() !== 0 && day.getDay() !== 6 && !NO_CLASSES.has(isoDate(day))) days.push(isoDate(day));
    }
  }
  return days;
}

/**
 * Adds the demo classes that are not there yet, or only those named in 'only' ('sampleKey's). Everything a
 * teacher can fill in is filled in. With 'replaceAll', every saved record is deleted first, in the same step:
 * if anything fails, nothing is lost.
 */
export async function loadSampleClasses({ replaceAll = false, only }: { replaceAll?: boolean; only?: string[] } = {}) {
  const have = new Set(replaceAll ? [] : (await myClasses()).filter((c) => c.isDemo && !c.deletedAt).map(sampleKey));
  const profile = replaceAll ? undefined : (await getProfiles()).current?.id;
  const all = {
    classes: [] as ClassRecord[], students: [] as Student[], terms: [] as HpsRow[], scores: [] as ScoreRow[],
    entries: [] as EntryRow[], attendance: [] as AttendanceDay[],
  };
  for (const [i, sample] of SAMPLES.entries()) {
    const key = sampleKey(sample);
    if (have.has(key) || (only && !only.includes(key))) continue;
    const random = seeded(15 + i);
    const classId = newId();
    const plan = planFor(sample);
    const cls: ClassRecord = {
      ...sample, id: classId, schoolYear: "2026-2027", teacher: "Sample Teacher", isDemo: true, ...(profile && { profile }),
      createdAt: new Date(Date.now() + i).toISOString(),
      details: {
        region: "Region V", division: "Sample Division", schoolId: "123456", schoolName: "Sample School",
        municipality: "Sample City", district: "Sample District", schoolHead: "Sample Principal",
      },
    };
    all.classes.push(cls);

    const learners = LEARNERS.map(([name, sex, skill, absent], n) => ({
      skill, absent,
      student: {
        id: newId(), classId, name, sex, lrn: String(900000000001 + n), ...MOVES[name],
        ...(plan.needsBirthdate && { birthdate: `${2021 - sample.gradeLevel}-${String((n % 12) + 1).padStart(2, "0")}-15` }),
      } satisfies Student,
    }));
    all.students.push(...learners.map((l) => l.student));

    // Some learners improve from term to term and some slip, so the progress graphs have something to show.
    const later = (n: number, term: number) => (((n * 7) % 5) - 2) * 0.035 * (term - 1);
    const earned = (skill: number) => Math.min(1, Math.max(0.1, skill + (random() - 0.5) * 0.16));

    for (const { id: sheet, term } of plan.sheets) {
      // Every column the official file has.
      const hps: SlotSet = Object.fromEntries(
        plan.components.map((c) => {
          const points = c.shares ? [30, 30, 50] : c.short.startsWith("W") ? [20, 15, 25, 10, 30] : [50, 40, 30];
          return [c.key, Array.from({ length: c.maxColumns }, (_, slot) => (hasColumn(c, slot) ? points[slot % points.length] : null))];
        }),
      );
      all.terms.push({ id: `${classId}:${sheet}`, classId, sheet, hps });
      for (const [n, { student, skill }] of learners.entries()) {
        all.scores.push({
          id: `${student.id}:${sheet}`, classId, studentId: student.id, sheet,
          scores: Object.fromEntries(
            Object.entries(hps).map(([key, slots]) => [key, slots.map((max) => max && Math.round(max * earned(skill + later(n, term))))]),
          ),
        });
      }
    }

    if (plan.kind === "ratings") {
      for (const section of ratingSections(await loadTemplateMap(plan.template))) {
        for (const [n, { student, skill }] of learners.entries()) {
          const id = `${student.id}:${section.grid}`;
          let row = all.entries.find((e) => e.id === id);
          if (!row) all.entries.push((row = { id, classId, studentId: student.id, grid: section.grid, values: {} }));
          for (const c of section.columns) {
            // Options run from highest to lowest.
            row.values[c.key] = section.options[Math.min(section.options.length - 1, Math.floor((1 - earned(skill + later(n, section.term))) * section.options.length * 1.6))];
          }
        }
      }
    }

    // The remark on the Final Grades sheet. Senior High's is a formula.
    if (plan.kind === "scores" && sample.gradeLevel <= 10) {
      const mine = <T extends { classId: string }>(rows: T[]) => rows.filter((r) => r.classId === classId);
      const data = { cls, students: learners.map((l) => l.student), hps: mine(all.terms), scores: mine(all.scores), entries: [], days: [] };
      for (const { student, final } of summarize(data, plan).students) {
        if (final === null) continue;
        const remark = final >= PASSING_GRADE ? "Passed" : "Failed";
        all.entries.push({ id: `${student.id}:remarks`, classId, studentId: student.id, grid: "remarks", values: { remark } });
      }
    }

    if (sample.gradeLevel === 1) {
      // The transfer certificate on the SF9. One learner moved to another school.
      const moved = learners.find((l) => l.student.name === "Domingo, Rafael Cruz")!.student.id;
      cls.extras = {
        [CERTIFICATE.admittedTo]: "Grade 1", [CERTIFICATE.eligibleFor]: "Grade 2",
        [transferKey(moved, "school")]: "Sample North Elementary School", [transferKey(moved, "date")]: "2027-06-14",
        [transferKey(moved, "schoolHead")]: "Sample North Principal",
      };
      for (const grid of (await loadTemplateMap(plan.template)).grids) {
        if (grid.kind !== "text" || !grid.term) continue;
        for (const { student, skill } of learners) {
          const [canDo, toImprove] = NOTES.find((note) => skill >= note.above)!.terms[grid.term - 1];
          all.entries.push({ id: `${student.id}:${grid.id}`, classId, studentId: student.id, grid: grid.id, values: { canDo, toImprove } });
        }
      }
    }

    all.attendance.push(
      ...schoolDays().map((date) => ({
        id: `${classId}:${date}`, classId, date,
        marks: Object.fromEntries(
          learners
            .map((l) => ({ student: l.student as Student, mark: random() < l.absent ? "A" : random() < 0.02 ? "L" : "P" }) as const)
            .filter(({ student }) => inClass(student, date))
            .map(({ student, mark }): [string, Mark] => [student.id, mark]),
        ),
      })),
    );
  }

  await immediately(() => db.transaction("rw", db.tables, async () => {
    if (replaceAll) for (const table of db.tables) await table.clear();
    for (const [name, rows] of Object.entries(all)) await db.table(name).bulkAdd(rows);
  }));
  if (replaceAll) await resetDrafts();
}
