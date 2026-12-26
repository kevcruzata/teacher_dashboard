"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useState, type FormEvent } from "react";
import { getProfile, latestClass, saveProfile, SCHOOL_FIELDS, startingDetails, type TeacherProfile } from "@/src/lib/profile";
import { useTemplateMap } from "@/src/lib/use-template-map";
import { PhotoField } from "./photo";
import { Button, Dialog, Field, inputClass, SelectField } from "./ui";

type Values = Omit<TeacherProfile, "id">;

/** The teacher's name and school, typed once. The first time, it starts from the class they added last. */
export function ProfileDialog({ onClose }: { onClose: () => void }) {
  const start = useLiveQuery(async (): Promise<Values> => {
    const saved = await getProfile();
    if (saved) return saved;
    const latest = await latestClass();
    return { teacher: latest?.teacher ?? "", ...startingDetails({}, latest?.details) };
  }, []);
  return (
    <Dialog title="Your profile" onClose={onClose}>
      <p className="mb-6 text-muted">New classes start with this name and school. Classes you already have stay as they are.</p>
      {start && <ProfileForm start={start} onClose={onClose} />}
    </Dialog>
  );
}

function ProfileForm({ start, onClose }: { start: Values; onClose: () => void }) {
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
    const values: Values = { teacher: form.teacher.trim(), ...(form.photo && { photo: form.photo }) };
    for (const key of SCHOOL_FIELDS) if (form[key]?.trim()) values[key] = form[key].trim();
    try {
      await saveProfile(values);
      onClose();
    } catch {
      setFailed(true);
      setSaving(false);
    }
  }

  const text = (key: keyof Values) => ({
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
      {failed && <p role="alert" className="mt-6 rounded-md bg-amber-soft px-4 py-3 text-amber">Your profile could not be saved. Try again.</p>}
      <div className="mt-8 flex justify-end gap-3">
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary">{saving ? "Saving…" : "Save profile"}</Button>
      </div>
    </form>
  );
}
