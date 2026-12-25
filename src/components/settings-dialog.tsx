"use client";

import { Cloud, Download, Trash2, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { clearAllData } from "@/src/lib/actions";
import { createBackup, parseBackup, restoreBackup } from "@/src/lib/backup";
import { downloadJson, isoDate, plural } from "@/src/lib/format";
import { Badge, Button, Dialog } from "./ui";

type Pending = { kind: "clear" } | { kind: "restore"; backup: ReturnType<typeof parseBackup> };

function Row({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4 first:pt-0">
      <div className="min-w-0 flex-1 basis-56">
        <h3 className="font-semibold">{title}</h3>
        <p className="mt-0.5 text-sm text-muted">{text}</p>
      </div>
      {children}
    </li>
  );
}

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [message, setMessage] = useState<{ text: string; isError?: boolean } | null>(null);

  async function readFile(file: File) {
    setMessage(null);
    try {
      setPending({ kind: "restore", backup: parseBackup(await file.text()) });
    } catch (error) {
      setMessage({ text: (error as Error).message, isError: true });
    }
  }

  async function confirm() {
    if (!pending) return;
    try {
      if (pending.kind === "clear") await clearAllData();
      else await restoreBackup(pending.backup);
      setMessage({
        text:
          pending.kind === "clear"
            ? "All data on this device was deleted."
            : `Restored ${plural(pending.backup.data.classes.length, "class", "classes")}.`,
      });
      router.push("/");
    } catch {
      setMessage({ text: "That did not work, so nothing was changed. Try again.", isError: true });
    }
    setPending(null);
  }

  return (
    <Dialog title="Settings and backup" onClose={onClose}>
      <ul className="divide-y divide-line">
        <Row title="Export all data" text="Saves every class, learner, score and attendance record as one .json file.">
          <Button
            onClick={async () => {
              downloadJson(`teach-backup-${isoDate(new Date())}.json`, await createBackup());
              setMessage({ text: "Backup saved. It contains learner names and LRNs, so keep it somewhere private." });
            }}
          >
            <Download aria-hidden className="size-4" /> Export
          </Button>
        </Row>
        <Row title="Import a backup" text="Replaces everything on this device with the contents of a backup file.">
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
        <Row title="Google Drive backup" text="Will save backups to your own Drive.">
          <Badge tone="neutral">
            <Cloud aria-hidden className="size-4" /> Coming Soon
          </Badge>
        </Row>
        <Row title="Clear All Local Data" text="For shared computers. Deletes everything in this browser. This cannot be undone.">
          <Button variant="danger" onClick={() => setPending({ kind: "clear" })}>
            <Trash2 aria-hidden className="size-4" /> Clear All Local Data
          </Button>
        </Row>
      </ul>

      {pending && (
        <div role="alert" className="mt-4 rounded-md bg-coral-soft p-4">
          <p className="font-semibold text-coral">
            {pending.kind === "clear"
              ? "Delete every class, score and attendance record on this device?"
              : `Replace everything on this device with this backup (${plural(pending.backup.data.classes.length, "class", "classes")}, ${plural(pending.backup.data.students.length, "learner")})?`}
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            <Button variant="danger" onClick={confirm}>
              {pending.kind === "clear" ? "Delete everything" : "Replace my data"}
            </Button>
            <Button variant="quiet" onClick={() => setPending(null)}>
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
