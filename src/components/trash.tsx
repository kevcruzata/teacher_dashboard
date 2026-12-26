"use client";

import { RotateCcw, Trash2 } from "lucide-react";
import { useState } from "react";
import { deleteForever, restoreClasses } from "@/src/lib/actions";
import type { ClassRecord } from "@/src/lib/db";
import { plural, schoolYearLabel } from "@/src/lib/format";
import { gradeName } from "@/src/lib/plan";
import { useTrash } from "@/src/lib/use-class-data";
import { InfoTip } from "./info-tip";
import { Badge, Button, ConfirmDialog, Loading } from "./ui";

const nameOf = (cls: ClassRecord) => `${cls.subject}, ${cls.section}`;

/** Classes moved to the trash. They keep every record until someone deletes them here. */
export function Trash() {
  const trash = useTrash();
  const [asking, setAsking] = useState<ClassRecord[] | null>(null);
  const [message, setMessage] = useState("");
  if (!trash) return <Loading />;

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-1">
            <h1 className="text-3xl font-extrabold">Trash</h1>
            <InfoTip about="Trash">Classes stay here with all their records until you delete them forever.</InfoTip>
          </div>
        </div>
        {trash.length > 0 && (
          <Button variant="danger" onClick={() => setAsking(trash.map((t) => t.cls))}>
            <Trash2 aria-hidden className="size-4" /> Empty trash
          </Button>
        )}
      </div>

      <p role="status" className={message ? "mb-4 rounded-md bg-tint-g px-4 py-3" : ""}>{message}</p>

      {trash.length === 0 ? (
        <p className="rounded-lg bg-sunken px-5 py-10 text-lg text-muted">The trash is empty. Classes you move here can be restored.</p>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface shadow-card">
          {trash.map(({ cls, learners }) => (
            <li key={cls.id} data-trashed className="trace-row flex flex-wrap items-center justify-between gap-x-6 gap-y-4 px-4 py-4 sm:px-5">
              <div className="min-w-0">
                <h2 className="flex flex-wrap items-center gap-x-2 text-xl font-bold">
                  <span className="min-w-0 break-words">{cls.subject}</span>
                  {cls.isDemo && <Badge tone="neutral">Demo</Badge>}
                </h2>
                <p className="mt-0.5 text-muted">
                  {gradeName(cls.gradeLevel)}, {cls.section}
                  <span className="block text-sm">
                    {plural(learners, "learner")}, SY&nbsp;{schoolYearLabel(cls.schoolYear)}. Moved here{" "}
                    {new Date(cls.deletedAt!).toLocaleDateString("en-PH", { month: "long", day: "numeric", year: "numeric" })}.
                  </span>
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Button
                  variant="primary"
                  aria-label={`Restore ${nameOf(cls)}`}
                  onClick={async () => {
                    await restoreClasses([cls.id]);
                    setMessage(`${nameOf(cls)} is back in your classes.`);
                  }}
                >
                  <RotateCcw aria-hidden className="size-4" /> Restore
                </Button>
                <Button aria-label={`Delete ${nameOf(cls)} forever`} onClick={() => setAsking([cls])}>Delete forever</Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {asking && (
        <ConfirmDialog
          title={asking.length === 1 ? `Delete ${nameOf(asking[0])} forever?` : `Delete ${asking.length} classes forever?`}
          confirmLabel="Delete forever"
          onClose={() => setAsking(null)}
          onConfirm={async () => {
            await deleteForever(asking.map((c) => c.id));
            setMessage(asking.length === 1 ? `${nameOf(asking[0])} was deleted.` : `${asking.length} classes were deleted.`);
            setAsking(null);
          }}
        >
          All learners, records and attendance in {asking.length === 1 ? "it" : "them"} are deleted too. This cannot be undone.
        </ConfirmDialog>
      )}
    </>
  );
}
