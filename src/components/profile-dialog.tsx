"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { useState, type FormEvent } from "react";
import { db } from "@/src/lib/db";
import { plural } from "@/src/lib/format";
import {
  getProfiles, latestClass, ownerOf, removeProfile, saveProfile, SCHOOL_FIELDS, startingDetails, switchProfile,
  type ProfileInput, type TeacherProfile,
} from "@/src/lib/profile";
import { useTemplateMap } from "@/src/lib/use-template-map";
import { Avatar, PhotoField } from "./photo";
import { Badge, Button, Dialog, Field, IconButton, inputClass, SelectField, trashTone } from "./ui";

type View = { kind: "list" } | { kind: "add" } | { kind: "edit" | "remove"; profile: TeacherProfile };
const nameOf = (profile: TeacherProfile) => profile.teacher || "No name yet";

/** The teachers who use this device. Choosing one shows their classes. Without any, it starts with the form. */
export function ProfilesDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const pathname = usePathname();
  const [view, setView] = useState<View>({ kind: "list" });
  const data = useLiveQuery(async () => {
    const [profiles, classes] = await Promise.all([getProfiles(), db.classes.toArray()]);
    return { ...profiles, counts: profiles.all.map((p) => classes.filter((c) => !c.deletedAt && ownerOf(c, profiles)?.id === p.id).length) };
  }, []);
  if (!data) return null;
  const { all, current, counts } = data;
  const back = () => setView({ kind: "list" });
  /** The page of a class makes no sense to the next teacher. */
  const goHome = () => {
    onClose();
    if (pathname !== "/") router.push("/");
  };

  if (all.length === 0 || view.kind === "add" || view.kind === "edit") {
    const profile = view.kind === "edit" ? view.profile : undefined;
    return (
      <Dialog key="form" title={all.length === 0 ? "Your profile" : profile ? "Edit profile" : "Add profile"} onClose={onClose}>
        <p className="mb-6 text-muted">
          {all.length > 0 && !profile
            ? "It starts without classes, and those of the other teachers stay with them."
            : "New classes start with this name and school. Classes already there stay as they are."}
        </p>
        <ProfileForm profile={profile} onCancel={all.length ? back : onClose} onSaved={profile || !all.length ? onClose : goHome} />
      </Dialog>
    );
  }

  if (view.kind === "remove") {
    const { profile } = view;
    return (
      <RemoveProfile
        key="remove" profile={profile} others={all.filter((p) => p.id !== profile.id)} classes={counts[all.findIndex((p) => p.id === profile.id)] ?? 0}
        onCancel={back} onClose={onClose} onRemoved={profile.id === current?.id ? goHome : back}
      />
    );
  }

  return (
    <Dialog key="list" title="Profiles" onClose={onClose}>
      <p className="mb-6 text-muted">Choose a teacher to see their classes. This is not a lock: anyone on this device can switch.</p>
      <ul className="banded overflow-clip rounded-md">
        {all.map((p, i) => {
          const inUse = p.id === current?.id;
          return (
            <li key={p.id} className="trace-row relative px-0! py-0!">
              <button
                type="button" aria-pressed={inUse}
                className={`flex min-h-16 w-full items-center gap-3 px-3 py-2.5 text-left focus-visible:-outline-offset-2 ${all.length > 1 ? "pr-26" : "pr-16"}`}
                onClick={async () => {
                  if (inUse) return onClose();
                  await switchProfile(p.id);
                  goHome();
                }}
              >
                <Avatar name={p.teacher} photo={p.photo} className="size-11" />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-2">
                    <span className="min-w-0 break-words font-semibold">{nameOf(p)}</span>
                    {inUse && <Badge tone="green">In use</Badge>}
                  </span>
                  <span className="block text-sm text-muted">{p.schoolName && `${p.schoolName}, `}{plural(counts[i], "class", "classes")}</span>
                </span>
              </button>
              <div className="row-tools absolute inset-y-0 right-2 flex items-center">
                <IconButton label={`Edit ${nameOf(p)}`} text="Edit" onClick={() => setView({ kind: "edit", profile: p })}><Pencil aria-hidden className="size-4" /></IconButton>
                {all.length > 1 && (
                  <IconButton label={`Remove ${nameOf(p)}`} text="Remove" className={trashTone} onClick={() => setView({ kind: "remove", profile: p })}>
                    <Trash2 aria-hidden className="size-4" />
                  </IconButton>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <Button className="mt-6 w-full" onClick={() => setView({ kind: "add" })}><Plus aria-hidden className="size-5" /> Add profile</Button>
    </Dialog>
  );
}

function RemoveProfile({ profile, others, classes, onCancel, onClose, onRemoved }: {
  profile: TeacherProfile; others: TeacherProfile[]; classes: number; onCancel: () => void; onClose: () => void; onRemoved: () => void;
}) {
  const [heir, setHeir] = useState(others[0]?.id ?? "");
  return (
    <Dialog title={`Remove ${nameOf(profile)}?`} onClose={onClose}>
      <p className="mb-6 text-muted">
        The name, photo, school details and export template are deleted. {classes > 0 ? `The ${plural(classes, "class", "classes")} and all records are kept, and move` : "Anything in the trash moves"} to the profile you choose.
      </p>
      <SelectField label="Move to" value={heir} options={others.map((p) => ({ value: p.id, label: nameOf(p) }))} onChange={setHeir} />
      <div className="mt-8 flex justify-end gap-3">
        <Button onClick={onCancel}>Cancel</Button>
        <Button
          variant="danger"
          onClick={async () => {
            await removeProfile(profile.id, heir);
            onRemoved();
          }}
        >
          Remove profile
        </Button>
      </div>
    </Dialog>
  );
}

/** What the form starts with. A new teacher is probably at the same school. The first one is probably the teacher of the latest class. */
async function startOf(profile?: TeacherProfile): Promise<ProfileInput> {
  if (profile) return profile;
  const { current } = await getProfiles();
  if (current) return { teacher: "", ...startingDetails(current) };
  const latest = await latestClass();
  return { teacher: latest?.teacher ?? "", ...startingDetails({}, latest?.details) };
}

interface FormProps { profile?: TeacherProfile; onCancel: () => void; onSaved: () => void }

function ProfileForm(props: FormProps) {
  const { profile } = props;
  const start = useLiveQuery(() => startOf(profile), [profile]);
  return start && <Fields {...props} start={start} />;
}

function Fields({ profile, start, onCancel, onSaved }: FormProps & { start: ProfileInput }) {
  const [form, setForm] = useState(start);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const { map, failed: noList } = useTemplateMap("ecr_2to10_v26_core");
  const listed = (map?.fields.find((f) => f.id === "region")?.options ?? []).map(String);
  const regions = form.region && !listed.includes(form.region) ? [form.region, ...listed] : listed;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    const values: ProfileInput = { teacher: form.teacher.trim(), ...(form.photo && { photo: form.photo }) };
    for (const key of SCHOOL_FIELDS) if (form[key]?.trim()) values[key] = form[key].trim();
    try {
      await saveProfile(values, profile?.id);
      onSaved();
    } catch {
      setFailed(true);
      setSaving(false);
    }
  }

  const text = (key: keyof ProfileInput) => ({
    name: key, autoComplete: "off", className: inputClass, value: form[key] ?? "",
    onChange: (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value }),
  });

  return (
    <form onSubmit={save} noValidate>
      <div className="grid gap-x-4 gap-y-6 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <PhotoField name={form.teacher} photo={form.photo} onChange={(photo) => setForm((now) => ({ ...now, photo }))} />
        </div>
        <Field label="Teacher’s name" className="sm:col-span-2" hint="As it should appear on the class record">
          {(p) => <input {...p} {...text("teacher")} placeholder="Dela Cruz, Maria Santos…" />}
        </Field>
        <Field label="School name" className="sm:col-span-2">{(p) => <input {...p} {...text("schoolName")} />}</Field>
        <Field label="School ID">{(p) => <input {...p} {...text("schoolId")} inputMode="numeric" />}</Field>
        <Field label="School head">{(p) => <input {...p} {...text("schoolHead")} />}</Field>
        <SelectField
          label="Region" value={form.region} options={regions} onChange={(region) => setForm({ ...form, region })}
          hint={noList ? "The list of regions could not be loaded. Close this and try again." : undefined}
        />
        <Field label="Division">{(p) => <input {...p} {...text("division")} />}</Field>
        <Field label="City or municipality">{(p) => <input {...p} {...text("municipality")} />}</Field>
        <Field label="District">{(p) => <input {...p} {...text("district")} />}</Field>
      </div>
      {failed && <p role="alert" className="mt-6 rounded-md bg-amber-soft px-4 py-3 text-amber">The profile could not be saved. Try again.</p>}
      <div className="mt-8 flex justify-end gap-3">
        <Button onClick={onCancel}>Cancel</Button>
        <Button type="submit" variant="primary">{saving ? "Saving…" : "Save profile"}</Button>
      </div>
    </form>
  );
}
