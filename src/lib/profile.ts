import { useLiveQuery } from "dexie-react-hooks";
import { db, newId, type ClassRecord, type SchoolDetails } from "./db";
import { immediately } from "./draft";
import { getTemplate } from "./letterhead";

export const SCHOOL_FIELDS = ["region", "division", "schoolId", "schoolName", "schoolHead", "municipality", "district"] as const;

/** A teacher who uses this app on this device. New classes start with this name and school, and belong to the profile. */
export interface TeacherProfile extends SchoolDetails {
  id: string; // "profile" for the first one, then "profile:…"
  teacher: string;
  photo?: string;
  createdAt?: string;
  /** The one used last is the one in use. */
  usedAt?: string;
}
export type ProfileInput = Omit<TeacherProfile, "id" | "createdAt" | "usedAt">;

/** Profiles are rows of the settings, beside their templates. */
const FIRST = "profile";
/** The key of a profile's export template. The first profile has the one from before there were profiles. */
export const templateKey = (profile = FIRST) => profile.replace(FIRST, "template");
const table = () => db.table<TeacherProfile, string>("settings");
const now = () => new Date().toISOString();

export interface Profiles {
  /** Oldest first. */
  all: TeacherProfile[];
  /** Whose classes are on screen. Missing only while there are no profiles. */
  current?: TeacherProfile;
}

export async function getProfiles(): Promise<Profiles> {
  const all = await table().where("id").startsWith(FIRST).toArray();
  all.sort((a, b) => (a.createdAt ?? "").localeCompare(b.createdAt ?? ""));
  return { all, current: all.reduce<TeacherProfile | undefined>((last, p) => (last && (last.usedAt ?? "") >= (p.usedAt ?? "") ? last : p), undefined) };
}

/** undefined = loading. */
export const useProfiles = () => useLiveQuery(getProfiles, []);

/** Classes from before there were profiles, or of one that is gone, are the oldest profile's, so no class can get lost. */
export const ownerOf = (cls: ClassRecord, { all }: Profiles) => all.find((p) => p.id === cls.profile) ?? all[0];

/** The classes of the profile in use, with those in the trash. */
export async function myClasses(): Promise<ClassRecord[]> {
  const [classes, profiles] = await Promise.all([db.classes.toArray(), getProfiles()]);
  return classes.filter((c) => ownerOf(c, profiles)?.id === profiles.current?.id);
}

// None of these are changes to the open class, so they are saved at once and are not undo steps.

/** Changes a profile, or without 'id' adds one and switches to it. */
export const saveProfile = (input: ProfileInput, id?: string) =>
  immediately(() => db.transaction("rw", db.settings, async () => {
    const old = id ? await table().get(id) : undefined;
    const { all } = await getProfiles();
    const next = old?.id ?? (all.length ? `${FIRST}:${newId()}` : FIRST);
    if (!old && all.length) {
      // Probably the same school, so the new teacher starts with a copy of the template and its logos.
      await db.settings.put({ ...(await getTemplate()), id: templateKey(next) });
    }
    await table().put({
      ...input, id: next, createdAt: old ? old.createdAt : now(), usedAt: old ? old.usedAt : now(),
    });
  }));

export const switchProfile = (id: string) => immediately(() => table().update(id, { usedAt: now() }));

/** Removes a profile. Its classes, also those in the trash, go to another one. */
export const removeProfile = (id: string, heir: string) =>
  immediately(() => db.transaction("rw", db.classes, db.settings, async () => {
    const profiles = await getProfiles();
    const classes = (await db.classes.toArray()).filter((c) => ownerOf(c, profiles)?.id === id);
    await db.classes.bulkPut(classes.map((c) => ({ ...c, profile: heir })));
    await db.settings.bulkDelete([id, templateKey(id)]);
    if (profiles.current?.id === id) await table().update(heir, { usedAt: now() });
  }));

/** The class the teacher added last. Its name and school are the best guess for the next one. */
export const latestClass = async () =>
  (await myClasses()).filter((c) => !c.isDemo).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).at(0);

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
