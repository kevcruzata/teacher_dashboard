import {
  db, newId, type AttendanceDay, type ClassRecord, type EntryRow, type HpsRow, type Mark, type ScoreRow, type Sex, type Student,
} from "./db";
import { isoDate } from "./format";
import { hasColumn, type SlotSet } from "./grading";
import { columnFor } from "./monthly-days";
import { planFor } from "./plan";
import { loadTemplateMap, ratingSections } from "./template-map";

/** Made-up learners. Skill is the usual share of points earned; absent is how often they miss class. */
const LEARNERS: [name: string, sex: Sex, skill: number, absent: number][] = [
  ["Abad, Marco", "M", 0.9, 0], ["Bautista, Joel Reyes", "M", 0.82, 0.02], ["Castro, Paolo", "M", 0.74, 0.05],
  ["Domingo, Rafael Cruz", "M", 0.55, 0.25], ["Estrada, Nico", "M", 0.79, 0], ["Flores, Andres Lim", "M", 0.95, 0],
  ["Guevarra, Luis", "M", 0.68, 0.04], ["Herrera, Miguel Tan", "M", 0.86, 0.03], ["Ilagan, Enzo", "M", 0.73, 0.3],
  ["Javier, Carlo", "M", 0.77, 0], ["Aquino, Bea Santos", "F", 0.97, 0], ["Corpuz, Hannah", "F", 0.88, 0.02],
  ["Dizon, Ella", "F", 0.81, 0], ["Fajardo, Carla", "F", 0.6, 0.08], ["Garcia, Ana", "F", 0.92, 0],
  ["Lopez, Diana Cruz", "F", 0.76, 0.03], ["Mendoza, Kyla", "F", 0.84, 0], ["Navarro, Trisha", "F", 0.71, 0.05],
  ["Peña, Faith Ramos", "F", 0.89, 0], ["Quizon, Mara", "F", 0.3, 0.1],
];

/** One class for every grade. Together they use all 7 official files. */
const CLASSES: Pick<ClassRecord, "subject" | "gradeLevel" | "section" | "shs">[] = [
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
    subject: "Creative Composition 1", gradeLevel: 12, section: "Ruby",
    shs: {
      category: "SSHS - ACADEMIC", cluster: "ARTS, SOCIAL SCIENCES, AND HUMANITIES", terms: 1, termBlock: "FIRST TERM",
      weights: [20, 60, 20], examSplit: [30, 30, 40],
    },
  },
];
export const SAMPLE_COUNT = CLASSES.length;

/** Grade 1 notes to parents, from the strongest learners to those who need the most help. One pair per term. */
const NOTES: { above: number; terms: [canDo: string, toImprove: string][] }[] = [
  {
    above: 0.85,
    terms: [
      ["Reads short sentences aloud and retells a story in the right order.", "Writing full sentences with proper spacing."],
      ["Reads simple stories with expression and adds numbers up to 50.", "Explaining how an answer was found."],
    ],
  },
  {
    above: 0.7,
    terms: [
      ["Names all the letters and reads two-syllable words.", "Reading short sentences without stopping at each word."],
      ["Reads short sentences and counts by twos and fives.", "Subtracting numbers without using fingers."],
    ],
  },
  {
    above: 0,
    terms: [
      ["Joins songs and group games, and writes own first name.", "Matching letters to their sounds. Please practice five letters a night."],
      ["Knows most letter sounds and counts up to 20.", "Reading two-syllable words. Please read together for ten minutes a day."],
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

function lastSchoolDays(count: number): string[] {
  const days: string[] = [];
  const day = new Date();
  while (days.length < count) {
    if (day.getDay() !== 0 && day.getDay() !== 6) days.unshift(isoDate(day));
    day.setDate(day.getDate() - 1);
  }
  return days;
}

/**
 * Adds a demo class for every grade that does not have one yet. With 'replaceAll', every saved record is
 * deleted first, in the same step: if anything fails, nothing is lost.
 */
export async function loadSampleClasses(replaceAll = false) {
  const have = new Set(replaceAll ? [] : (await db.classes.toArray()).filter((c) => c.isDemo && !c.deletedAt).map((c) => c.gradeLevel));
  const all = {
    classes: [] as ClassRecord[], students: [] as Student[], terms: [] as HpsRow[], scores: [] as ScoreRow[],
    entries: [] as EntryRow[], attendance: [] as AttendanceDay[],
  };
  for (const [i, sample] of CLASSES.entries()) {
    if (have.has(sample.gradeLevel)) continue;
    const random = seeded(15 + i);
    const classId = newId();
    const plan = planFor(sample);
    all.classes.push({
      ...sample, id: classId, schoolYear: "2026-2027", teacher: "Sample Teacher", isDemo: true,
      createdAt: new Date(Date.now() + i).toISOString(),
      details: {
        region: "Region V", division: "Sample Division", schoolId: "123456", schoolName: "Sample School",
        ...(sample.gradeLevel <= 1 && { municipality: "Sample City", district: "Sample District", schoolHead: "Sample Principal" }),
      },
    });

    const learners = LEARNERS.map(([name, sex, skill, absent], n) => ({
      skill, absent,
      student: {
        id: newId(), classId, name, sex, lrn: String(900000000001 + n),
        ...(plan.needsBirthdate && { birthdate: `${2021 - sample.gradeLevel}-${String((n % 12) + 1).padStart(2, "0")}-15` }),
      } satisfies Student,
    }));
    all.students.push(...learners.map((l) => l.student));

    // Some learners improve from term to term and some slip, so the progress graphs have something to show.
    const later = (n: number, term: number) => (((n * 7) % 5) - 2) * 0.035 * (term - 1);
    const earned = (skill: number) => Math.min(1, Math.max(0.1, skill + (random() - 0.5) * 0.16));

    for (const { id: sheet, term } of plan.sheets) {
      // Term 3 has just started: one column each, and no exams yet.
      const hps: SlotSet = Object.fromEntries(
        plan.components.map((c) => {
          const points = c.shares ? [30, 30, 50] : c.short.startsWith("W") ? [20, 15, 25] : [50, 40];
          const used = term < 3 ? points : c.shares ? [] : points.slice(0, 1);
          return [c.key, Array.from({ length: c.columns }, (_, slot) => (hasColumn(c, slot) ? (used[slot] ?? null) : null))];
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
        if (section.term > 2) continue;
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

    const recent = lastSchoolDays(15);
    if (sample.gradeLevel === 1) {
      const map = await loadTemplateMap(plan.template);
      for (const [n, { student, skill, absent }] of learners.entries()) {
        const add = (grid: string, values: EntryRow["values"]) =>
          all.entries.push({ id: `${student.id}:${grid}`, classId, studentId: student.id, grid, values });
        for (const grid of map.grids) {
          if (grid.kind === "text" && grid.term && grid.term < 3) {
            const [canDo, toImprove] = NOTES.find((note) => skill >= note.above)!.terms[grid.term - 1];
            add(grid.id, { canDo, toImprove });
          }
          if (grid.kind === "daysPresent") {
            // Terms 1 and 2. Months that have daily marks are counted from those.
            const columns = grid.columns!;
            const marked = new Set(recent.map((date) => columnFor(date, columns.map((c) => c.key))));
            const earlier = columns.filter((c) => (c.term ?? 1) < 3 && !marked.has(c.key));
            add(grid.id, Object.fromEntries(earlier.map((c, i) => {
              const classDays = Number(map.fields.find((f) => f.cell === c.classDaysCell && f.prefilled !== undefined)?.prefilled ?? 0);
              return [c.key, classDays - Math.round(classDays * absent) - ((n + i) % 6 === 0 ? 1 : 0)];
            })));
          }
        }
      }
    }

    all.attendance.push(
      ...recent.map((date) => ({
        id: `${classId}:${date}`, classId, date,
        marks: Object.fromEntries(
          learners.map((l): [string, Mark] => [l.student.id, random() < l.absent ? "A" : random() < 0.05 ? "L" : "P"]),
        ),
      })),
    );
  }

  await db.transaction("rw", db.tables, async () => {
    if (replaceAll) for (const table of db.tables) await table.clear();
    for (const [name, rows] of Object.entries(all)) await db.table(name).bulkAdd(rows);
  });
}
