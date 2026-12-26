"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useState } from "react";
import { db } from "@/src/lib/db";
import {
  discardDraft, draftPlace, findLeftovers, isDirty, openDraft, saveDraft, settleLeftovers, type UnsavedRow,
} from "@/src/lib/draft";
import { plural } from "@/src/lib/format";
import { Button, Dialog } from "./ui";

interface Leaving { name: string; go: () => void; stay?: () => void }
let ask: ((go: () => void) => void) | null = null;

/** Runs 'go', but asks first when the open class has changes that are not saved. */
export const askToLeave = (go: () => void) => (ask && isDirty() ? ask(go) : go());

const classIn = (path: string) => (path.startsWith("/class/") ? path.split("/")[2] : null);
async function nameOf(id: string | null) {
  const cls = id ? await db.classes.get(id) : undefined;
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

  const open = useEffectEvent((go: () => void, stay?: () => void) => {
    nameOf(draftPlace().classId).then((name) => {
      setProblem("");
      setLeaving({ name, go, stay });
    });
  });

  // The page changed. Links ask before that, but the browser's back button does not.
  const arrived = useEffectEvent((path: string) => {
    const [from, to] = [draftPlace(), classIn(path)];
    if (from.classId === to) return;
    if (isDirty()) open(() => openDraft(to), () => router.push(from.place));
    else openDraft(to);
  });
  useEffect(() => arrived(pathname), [pathname]);

  const onClick = useEffectEvent((event: MouseEvent) => {
    const link = (event.target as Element).closest?.<HTMLAnchorElement>("a[href]");
    if (!link || !isDirty() || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (link.target || link.hasAttribute("download") || link.origin !== window.location.origin || link.pathname === window.location.pathname) return;
    event.preventDefault();
    event.stopPropagation();
    open(() => router.push(link.pathname + link.search));
  });
  useEffect(() => {
    ask = (go) => open(go);
    const click = (event: MouseEvent) => onClick(event);
    // Browsers show their own words here.
    const unload = (event: BeforeUnloadEvent) => isDirty() && event.preventDefault();
    document.addEventListener("click", click, true);
    window.addEventListener("beforeunload", unload);
    return () => {
      ask = null;
      document.removeEventListener("click", click, true);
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
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <Button variant="danger" disabled={working} onClick={() => finish(false)}>Don’t save</Button>
          <Button variant="primary" disabled={working} onClick={() => finish(true)}>Save changes</Button>
        </div>
      </Dialog>
    );
  }
  if (!leaving) return null;
  const stay = () => {
    setLeaving(null);
    leaving.stay?.();
  };
  const go = () => {
    setLeaving(null);
    leaving.go();
  };
  return (
    <Dialog title="Save your changes?" onClose={stay} className="max-w-md">
      <p><strong>{leaving.name}</strong> has changes that are not saved. If you don’t save them, they are lost.</p>
      {problem && <p role="alert" className="mt-3 text-coral">{problem}</p>}
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <Button className="sm:mr-auto" disabled={working} onClick={stay}>Keep editing</Button>
        <Button variant="danger" disabled={working} onClick={() => run(discardDraft, go)}>Don’t save</Button>
        <Button variant="primary" disabled={working} onClick={() => run(saveDraft, go)}>Save</Button>
      </div>
    </Dialog>
  );
}
