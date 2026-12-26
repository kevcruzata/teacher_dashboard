"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useState } from "react";
import { db } from "@/src/lib/db";
import {
  anyDirty, closeDraft, discardDraft, findLeftovers, isDirty, saveDraft, settleLeftovers, tell, type UnsavedRow,
} from "@/src/lib/draft";
import { plural } from "@/src/lib/format";
import { openTabs, slideTabOut, tabHref } from "@/src/lib/tabs";
import { Button, Dialog } from "./ui";

interface Leaving { id: string; name: string; answer: (closed: boolean) => void }
const ASK = "close-class";
interface Ask { id: string; answer: (closed: boolean) => void }

/** Closes the tab of a class, but asks first when it has changes that are not saved. False when the teacher keeps editing. */
export const closeClass = (id: string) =>
  // An event, because it still arrives when either side was replaced by a newer version while the page was open.
  new Promise<boolean>((answer) => void window.dispatchEvent(new CustomEvent<Ask>(ASK, { detail: { id, answer } })));

async function nameOf(id: string) {
  const cls = await db.classes.get(id);
  return cls ? `${cls.subject}, ${cls.section}` : "this class";
}

/** Asks what to do with unsaved changes when a class is closed, and when the app opens after it was closed with some. */
export function LeaveGuard() {
  const router = useRouter();
  const pathname = usePathname();
  const [leaving, setLeaving] = useState<Leaving | null>(null);
  const [left, setLeft] = useState<{ rows: UnsavedRow[]; names: string } | null>(null);
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState("");

  // Undo, redo and Save are about the class on screen.
  useEffect(tell, [pathname]);

  /** On to the tab beside it, or to all classes when it was the last one. */
  function finishClosing(id: string) {
    // Not the tabs of another profile, which are out of sight.
    const tabs = openTabs().filter((t) => document.querySelector(`[data-tab="${t.id}"]`));
    const at = tabs.findIndex((t) => t.id === id);
    const next = tabs[at + 1] ?? tabs[at - 1];
    closeDraft(id);
    slideTabOut(id);
    if (pathname === `/class/${id}`) router.push(next ? tabHref(next) : "/");
  }
  const start = useEffectEvent(async (id: string) => {
    if (!isDirty(id)) {
      finishClosing(id);
      return true;
    }
    const name = await nameOf(id);
    setProblem("");
    return new Promise<boolean>((answer) => setLeaving({ id, name, answer }));
  });
  useEffect(() => {
    const asked = (event: Event) => {
      const { id, answer } = (event as CustomEvent<Ask>).detail;
      void start(id).then(answer);
    };
    window.addEventListener(ASK, asked);
    // Browsers show their own words here.
    const unload = (event: BeforeUnloadEvent) => anyDirty() && event.preventDefault();
    window.addEventListener("beforeunload", unload);
    return () => {
      window.removeEventListener(ASK, asked);
      window.removeEventListener("beforeunload", unload);
    };
  }, []);

  useEffect(() => {
    findLeftovers()
      .then(async (rows) => {
        if (rows.length === 0) return;
        const names = await Promise.all([...new Set(rows.map((r) => r.classId))].map(nameOf));
        setLeft({ rows, names: names.join(" and ") });
      })
      .catch(() => {}); // the changes stay in the app, as if they were saved
  }, []);

  async function run(work: () => Promise<void>, after: () => void) {
    if (working) return;
    setWorking(true);
    try {
      await work();
      after();
    } catch {
      setProblem("Your browser could not save. Free up some storage, then try again.");
    }
    setWorking(false);
  }

  if (left) {
    const finish = (keep: boolean) => run(() => settleLeftovers(left.rows, keep), () => setLeft(null));
    return (
      <Dialog title="Save your changes from last time?" onClose={() => finish(true)} className="max-w-md">
        <p>
          The app closed before <strong>{left.names}</strong> was saved. {plural(left.rows.length, "record")} changed. If you close this window, the
          changes are saved.
        </p>
        {problem && <p role="alert" className="mt-3 text-coral">{problem}</p>}
        <div className="mt-8 flex flex-wrap justify-end gap-3">
          <Button variant="danger" disabled={working} onClick={() => finish(false)}>Don’t save</Button>
          <Button variant="primary" disabled={working} onClick={() => finish(true)}>Save changes</Button>
        </div>
      </Dialog>
    );
  }
  if (!leaving) return null;
  const stay = () => {
    setLeaving(null);
    leaving.answer(false);
  };
  const go = () => {
    setLeaving(null);
    finishClosing(leaving.id);
    leaving.answer(true);
  };
  return (
    <Dialog title="Save your changes?" onClose={stay} className="max-w-md">
      <p><strong>{leaving.name}</strong> has changes that are not saved. If you don’t save them, they are lost.</p>
      {problem && <p role="alert" className="mt-3 text-coral">{problem}</p>}
      <div className="mt-8 flex flex-wrap justify-end gap-3">
        <Button className="sm:mr-auto" disabled={working} onClick={stay}>Keep editing</Button>
        <Button variant="danger" disabled={working} onClick={() => run(() => discardDraft(leaving.id), go)}>Don’t save</Button>
        <Button variant="primary" disabled={working} onClick={() => run(() => saveDraft(leaving.id), go)}>Save</Button>
      </div>
    </Dialog>
  );
}
