"use client";

import { ImagePlus, UserRound } from "lucide-react";
import { useRef, useState } from "react";
import { initials, readPhoto } from "@/src/lib/photo";
import { Button } from "./ui";

/** A round photo, or the initials while there is none. It always stands beside the name, so it is not read aloud. */
export function Avatar({ name, photo, className = "size-9 text-sm" }: { name: string; photo?: string; className?: string }) {
  if (photo) {
    // eslint-disable-next-line @next/next/no-img-element -- a small picture kept in the browser
    return <img src={photo} alt="" draggable={false} className={`shrink-0 rounded-full object-cover ${className}`} />;
  }
  return (
    <span aria-hidden className={`grid shrink-0 select-none place-items-center rounded-full bg-shade font-semibold text-ink ${className}`}>
      {initials(name) || <UserRound className="size-1/2" />}
    </span>
  );
}

/** Chooses, changes or removes a photo. It is saved together with the rest of the form. */
export function PhotoField({ name, photo, onChange }: { name: string; photo?: string; onChange: (photo?: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState("");
  async function choose(file: File) {
    try {
      onChange(await readPhoto(file));
      setProblem("");
    } catch (error) {
      setProblem((error as Error).message);
    }
  }
  return (
    <div role="group" aria-label="Photo" className="flex items-center gap-4">
      <Avatar name={name} photo={photo} className="size-20 text-2xl" />
      <div className="min-w-0">
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => input.current?.click()}>
            <ImagePlus aria-hidden className="size-4" /> {photo ? "Change photo" : "Add photo"}
          </Button>
          {photo && <Button variant="quiet" onClick={() => { setProblem(""); onChange(undefined); }}>Remove photo</Button>}
        </div>
        <p role="status" className={`mt-1.5 text-sm ${problem ? "text-coral" : "text-muted"}`}>
          {problem || "Optional. Kept on this device and in your backups."}
        </p>
        <input
          ref={input} type="file" accept="image/*" hidden aria-label="Photo file"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = ""; // the same file can be chosen again
            if (file) choose(file);
          }}
        />
      </div>
    </div>
  );
}
