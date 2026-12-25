import { db, newId, TERMS, type AttendanceDay, type Mark, type ScoreRow, type Sex, type Student } from "./db";
import { isoDate } from "./format";
import { DEFAULT_WEIGHTS, type SlotSet } from "./grading";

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

const HPS: SlotSet[] = [
  { ww: [20, 15, 25, null, null], pt: [50, 40, null, null, null], ex: [30, 30, 50] },
  { ww: [20, 20, 15, 10, null], pt: [50, 50, null, null, null], ex: [30, 30, 50] },
  // Term 3 has just started: no exams yet, so no term grade yet.
  { ww: [20, null, null, null, null], pt: [40, null, null, null, null], ex: [null, null, null] },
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

export async function loadSampleClass(): Promise<string> {
  const random = seeded(15);
  const classId = newId();
  const students: (Student & { skill: number; absent: number })[] = LEARNERS.map(([name, sex, skill, absent], i) => ({
    id: newId(), classId, name, sex, skill, absent, lrn: String(900000000001 + i),
  }));

  const scores: ScoreRow[] = students.flatMap((s) =>
    TERMS.map((term, i) => {
      const fill = (slots: (number | null)[]) =>
        slots.map((max) =>
          max === null ? null : Math.round(max * Math.min(1, Math.max(0.1, s.skill + (random() - 0.5) * 0.16))),
        );
      const hps = HPS[i];
      return {
        id: `${s.id}:${term}`, classId, studentId: s.id, term,
        scores: { ww: fill(hps.ww), pt: fill(hps.pt), ex: fill(hps.ex) },
      };
    }),
  );

  const attendance: AttendanceDay[] = lastSchoolDays(15).map((date) => ({
    id: `${classId}:${date}`, classId, date,
    marks: Object.fromEntries(
      students.map((s): [string, Mark] => [s.id, random() < s.absent ? "A" : random() < 0.05 ? "L" : "P"]),
    ),
  }));

  await db.transaction("rw", db.tables, async () => {
    await db.classes.add({
      id: classId, subject: "Science", gradeLevel: 7, section: "Sampaguita", schoolYear: "2026-2027",
      teacher: "Sample Teacher", weights: { ...DEFAULT_WEIGHTS }, isDemo: true, createdAt: new Date().toISOString(),
      details: {
        region: "Region V", division: "Sample Division", schoolId: "123456", schoolName: "Sample School",
        learningArea: "Science",
      },
    });
    await db.students.bulkAdd(students.map(({ id, name, sex, lrn }) => ({ id, classId, name, sex, lrn })));
    await db.terms.bulkAdd(TERMS.map((term, i) => ({ id: `${classId}:${term}`, classId, term, hps: HPS[i] })));
    await db.scores.bulkAdd(scores);
    await db.attendance.bulkAdd(attendance);
  });
  return classId;
}
