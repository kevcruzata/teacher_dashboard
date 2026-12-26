import { useLiveQuery } from "dexie-react-hooks";
import { db, type SchoolDetails } from "./db";
import { immediately } from "./draft";

export const SCHOOL_FIELDS = ["region", "division", "schoolId", "schoolName", "schoolHead", "municipality", "district"] as const;

/** Who uses this app. New classes start with this name and school. */
export interface TeacherProfile extends SchoolDetails {
  id: "profile";
  teacher: string;
  photo?: string;
}

/** The profile is a row of the settings, beside the school's template. */
const table = () => db.table<TeacherProfile, string>("settings");

export const getProfile = () => table().get("profile");

/** undefined = loading, null = none yet. */
export const useProfile = () => useLiveQuery(async () => (await getProfile()) ?? null, []);

/** Not a change to the open class, so it is saved at once and is not an undo step. */
export const saveProfile = (profile: Omit<TeacherProfile, "id">) =>
  immediately(() => table().put({ ...profile, id: "profile" }));

/** The class the teacher added last. Its name and school are the best guess for the next one. */
export const latestClass = async () => (await db.classes.orderBy("createdAt").reverse().toArray()).find((c) => !c.isDemo);

/** School details for a new class. The latest class fills what the profile leaves out, unless it is at another school. */
export function startingDetails(profile: SchoolDetails = {}, latest: SchoolDetails = {}): SchoolDetails {
  const sameSchool = SCHOOL_FIELDS.every((key) => !profile[key] || !latest[key] || profile[key] === latest[key]);
  const details: SchoolDetails = {};
  for (const key of SCHOOL_FIELDS) {
    const value = profile[key] || (sameSchool && latest[key]);
    if (value) details[key] = value;
  }
  return details;
}
