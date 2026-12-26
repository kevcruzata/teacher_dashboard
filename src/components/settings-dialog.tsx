"use client";

import { Cloud, Download, RotateCcw, Trash2, Upload, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { clearAllData } from "@/src/lib/actions";
import { setAppColor, useAppColor } from "@/src/lib/app-color";
import { setAutosave, useDraft } from "@/src/lib/draft";
import { createBackup, parseBackup, restoreBackup } from "@/src/lib/backup";
import { downloadJson, isoDate, plural } from "@/src/lib/format";
import { loadSampleClasses, SAMPLE_COUNT } from "@/src/lib/sample-data";
import { spreadFrom } from "@/src/lib/liquid";
import { useSchoolLevel } from "@/src/lib/use-school-level";
import { ColorChoice } from "./color-choice";
import { Badge, Button, Dialog } from "./ui";

type Pending = { kind: "clear" } | { kind: "reset" } | { kind: "restore"; backup: ReturnType<typeof parseBackup> };

/** Theme from the device, sidebar showing: the same as on a first visit. */
function resetDisplay() {
  try {
    localStorage.removeItem("theme");
    localStorage.removeItem("sidebar");
    localStorage.removeItem("calendar");
  } catch {
    // Private browsing can block storage. The classes below still change for this visit.
  }
  const root = document.documentElement.classList;
  root.toggle("dark", matchMedia("(prefers-color-scheme: dark)").matches);
  root.remove("no-board");
  setAppColor("green");
  setAutosave(false);
}

function Row({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-md bg-sunken px-4 py-3">
      <div className="min-w-0 flex-1 basis-44">
        <h3 className="font-semibold">{title}</h3>
        <p className="mt-0.5 text-sm text-muted">{text}</p>
      </div>
      {children}
    </li>
  );
}

export function SettingsDialog({ onClose, onProfile }: { onClose: () => void; onProfile: () => void }) {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [working, setWorking] = useState(false);
  const color = useAppColor();
  const { autosave } = useDraft();
  const [, setLevel] = useSchoolLevel();
  const [message, setMessage] = useState<{ text: string; isError?: boolean } | null>(null);

  function ask(next: Pending) {
    setMessage(null);
    setPending(next);
  }

  async function readFile(file: File) {
    setMessage(null);
    try {
      setPending({ kind: "restore", backup: parseBackup(await file.text()) });
    } catch (error) {
      setMessage({ text: (error as Error).message, isError: true });
    }
  }

  async function confirm() {
    if (!pending || working) return;
    setWorking(true);
    try {
      if (pending.kind === "clear") await clearAllData();
      else if (pending.kind === "reset") {
        await loadSampleClasses({ replaceAll: true });
        resetDisplay();
        setLevel(null);
      }
      else await restoreBackup(pending.backup);
      setMessage({
        text:
          pending.kind === "clear"
            ? "All data on this device was deleted."
            : pending.kind === "reset"
              ? `Reset done. The ${SAMPLE_COUNT} demo classes are back.`
            : `Restored ${plural(pending.backup.data.classes.filter((c) => !c.deletedAt).length, "class", "classes")}.`,
      });
      router.push("/");
    } catch {
      setMessage({ text: "That did not work, so nothing was changed. Try again.", isError: true });
    }
    setWorking(false);
    setPending(null);
  }

  return (
    <Dialog title="Settings and backup" onClose={onClose} className="max-w-lg md:max-w-4xl">
      <ul className="grid gap-2 md:grid-cols-2">
        <li className="rounded-md bg-sunken px-4 pb-1.5 pt-3">
          <ColorChoice label="App color" value={color} onChange={(id, circle) => spreadFrom(circle, () => setAppColor(id))} />
        </li>
        <Row title="Autosave" text="Saves every change at once. When off, you press Save, and closing a class asks first.">
          <button
            type="button" role="switch" aria-checked={autosave} aria-label="Autosave" onClick={() => setAutosave(!autosave)}
            className="group inline-flex min-h-11 items-center gap-3 rounded-md px-1 font-semibold"
          >
            <span aria-hidden className="relative h-7 w-12 rounded-full bg-line-strong transition-colors duration-150 group-aria-checked:bg-accent">
              <span className="absolute left-1 top-1 size-5 rounded-full bg-surface shadow-raised transition-transform duration-150 group-aria-checked:translate-x-5" />
            </span>
            <span aria-hidden className="w-7 text-left">{autosave ? "On" : "Off"}</span>
          </button>
        </Row>
        <Row title="Profiles" text="Teachers on this device, each with their own classes.">
          <Button onClick={onProfile}>
            <UserRound aria-hidden className="size-4" /> Open profiles
          </Button>
        </Row>
        <Row title="Google Drive backup" text="Will save backups to your own Drive.">
          <Badge tone="neutral">
            <Cloud aria-hidden className="size-4" /> Coming Soon
          </Badge>
        </Row>
        <Row title="Export all data" text="Saves all classes and records as one .json file.">
          <Button
            onClick={async () => {
              downloadJson(`track-n-teach-backup-${isoDate(new Date())}.json`, await createBackup());
              setMessage({ text: "Backup saved. It contains learner names and LRNs, so keep it somewhere private." });
            }}
          >
            <Download aria-hidden className="size-4" /> Export
          </Button>
        </Row>
        <Row title="Import a backup" text="Replaces everything on this device with a backup file.">
          <Button onClick={() => fileInput.current?.click()}>
            <Upload aria-hidden className="size-4" /> Choose file
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept=".json,application/json"
            aria-label="Backup file"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) readFile(file);
            }}
          />
        </Row>
        <Row title="Reset to default" text={`Deletes everything you added and the trash, then brings back the ${SAMPLE_COUNT} demo classes and the first display settings.`}>
          <Button aria-label="Reset to default" onClick={() => ask({ kind: "reset" })}>
            <RotateCcw aria-hidden className="size-4" /> Reset
          </Button>
        </Row>
        <Row title="Clear All Local Data" text="For shared computers. Deletes everything in this browser and the trash. This cannot be undone.">
          <Button variant="danger" onClick={() => ask({ kind: "clear" })}>
            <Trash2 aria-hidden className="size-4" /> Clear data
          </Button>
        </Row>
      </ul>

      {pending && (
        <div role="alert" className="mt-4 rounded-md bg-coral-soft p-4">
          <p className="font-semibold text-coral">
            {pending.kind === "clear"
              ? "Delete every class, score and attendance record on this device?"
              : pending.kind === "reset"
                ? "Delete all your classes and records, and go back to the demo classes? Export a backup first if you may need them."
                : `Replace everything on this device with this backup (${plural(pending.backup.data.classes.filter((c) => !c.deletedAt).length, "class", "classes")}, ${plural(pending.backup.data.students.length, "learner")})?`}
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            <Button variant="danger" disabled={working} onClick={confirm}>
              {working ? "Working…" : pending.kind === "clear" ? "Delete everything" : pending.kind === "reset" ? "Delete and reset" : "Replace my data"}
            </Button>
            <Button variant="quiet" disabled={working} onClick={() => setPending(null)}>
              Keep my data
            </Button>
          </div>
        </div>
      )}
      <p role="status" className={`text-sm ${message ? "mt-4" : ""} ${message?.isError ? "text-coral" : "text-muted"}`}>
        {message?.text}
      </p>
    </Dialog>
  );
}
