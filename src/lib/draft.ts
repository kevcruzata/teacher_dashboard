import Dexie, { type DBCore, type DBCoreMutateRequest } from "dexie";
import { useSyncExternalStore } from "react";
import { db } from "./db";

/**
 * Undo, redo and saving, for every open class on its own.
 *
 * Edits are written to the database at once, so every page shows them. This file remembers how each changed
 * row looked when it was last saved. Saving forgets that, and not saving puts those rows back. The same rows are
 * kept in the 'unsaved' table, so a browser that closed in between can still ask what to do with them.
 */

type Row = Record<string, unknown> | undefined;
interface Change { table: string; key: string; before: Row; after: Row }
interface Step { changes: Change[]; time: number }
export interface UnsavedRow { id: string; session: string; classId: string; table: string; key: string; time: number; row: Row | null }

const NAMES: Record<string, string> = {
  students: "learner", classes: "class details", terms: "score columns", scores: "score", entries: "rating or note",
  attendance: "attendance", settings: "template",
};
const MOST_STEPS = 200;
const TYPING = 1500; // ms. Letters typed in one field within this time are one step.

const session = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16)).join("");
const lockName = (id: string) => `track-n-teach-${id}`;

interface Draft {
  steps: Step[];
  done: number; // how many of the steps are applied
  saved: Map<string, Change>; // by row: 'before' is the saved row, 'after' the row now
}
const drafts = new Map<string, Draft>(); // by class
const EMPTY: Draft = { steps: [], done: 0, saved: new Map() };
/** The class on screen. Read from the address, so it is right from the first moment of a page. */
const here = () => (typeof window !== "undefined" && /^\/class\/([^/]+)/.exec(window.location.pathname)?.[1]) || null;
function draftOf(id: string) {
  if (!drafts.has(id)) drafts.set(id, { steps: [], done: 0, saved: new Map() });
  return drafts.get(id)!;
}
let quiet = 0;
let running = false;
let writing = 0; // edits on their way to the database
let reverts = 0;
const replays = new WeakSet<object>();

// ---- What the page shows

/** The first three are about the class on screen. 'unsaved' lists every open class with changes. */
interface Status { canUndo: boolean; canRedo: boolean; dirty: boolean; unsaved: string[]; autosave: boolean }
const FIRST: Status = { canUndo: false, canRedo: false, dirty: false, unsaved: [], autosave: false };
let status = FIRST;
const listeners = new Set<() => void>();
const subscribe = (tell: () => void) => {
  listeners.add(tell);
  return () => void listeners.delete(tell);
};
/** Also needed after going to another class. */
export function tell() {
  const id = here();
  const { steps, done } = drafts.get(id ?? "") ?? EMPTY;
  const unsaved = [...drafts].filter(([, d]) => [...d.saved.values()].some((c) => !same(c.before, c.after))).map(([key]) => key);
  status = { canUndo: done > 0, canRedo: done < steps.length, dirty: unsaved.includes(id ?? ""), unsaved, autosave: autosaves() };
  listeners.forEach((l) => l());
}
export const useDraft = () => useSyncExternalStore(subscribe, () => status, () => FIRST);
/** Goes up when rows were put back. A field then forgets what was typed in it. */
export const useReverts = () => useSyncExternalStore(subscribe, () => reverts, () => 0);
/** Also while an edit is still being written, for someone who types and closes right away. */
export const isDirty = (id: string) => status.unsaved.includes(id) || (writing > 0 && id === here() && !status.autosave);
export const anyDirty = () => status.unsaved.length > 0 || (writing > 0 && !status.autosave);

// ---- The setting

const KEY = "autosave";
let memory = false; // for when the browser blocks storage
function autosaves() {
  try {
    return localStorage.getItem(KEY) === "on";
  } catch {
    return memory;
  }
}
export async function setAutosave(on: boolean) {
  memory = on;
  try {
    if (on) localStorage.setItem(KEY, "on");
    else localStorage.removeItem(KEY);
  } catch {
    // Private browsing can block storage. The choice still holds for this visit.
  }
  tell();
  if (on) for (const id of drafts.keys()) await saveDraft(id);
}

// ---- Watching the database

function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  const [x, y] = [a as Record<string, unknown>, b as Record<string, unknown>];
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].every((k) => same(x[k], y[k]));
}

/** 'scores.a1.scores.writtenWorks.2': the fields that differ. */
function fields(a: unknown, b: unknown, path: string): string[] {
  if (same(a, b)) return [];
  const isGroup = (v: unknown) => v === undefined || (typeof v === "object" && v !== null);
  if (!isGroup(a) || !isGroup(b)) return [path];
  const [x, y] = [(a ?? {}) as Record<string, unknown>, (b ?? {}) as Record<string, unknown>];
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].flatMap((k) => fields(x[k], y[k], `${path}.${k}`));
}
const fieldsOf = (step: Step) => step.changes.flatMap((c) => fields(c.before, c.after, `${c.table}.${c.key}`)).join();

const rowId = (c: { table: string; key: string }) => `${c.table}:${c.key}`;

/** Several writes to one row count as one change, and writes that change nothing are left out. */
function tidy(changes: Change[]) {
  const rows = new Map<string, Change>();
  for (const c of changes) {
    const earlier = rows.get(rowId(c));
    rows.set(rowId(c), earlier ? { ...earlier, after: c.after } : c);
  }
  return [...rows.values()].filter((c) => !same(c.before, c.after));
}

function track(classId: string, changes: Change[]) {
  if (autosaves()) return;
  const { saved } = draftOf(classId);
  const time = Date.now();
  const fresh: UnsavedRow[] = [];
  for (const c of changes) {
    const known = saved.get(rowId(c));
    saved.set(rowId(c), known ? { ...known, after: c.after } : c);
    if (!known) fresh.push({ id: `${session}:${classId}:${rowId(c)}`, session, classId, table: c.table, key: c.key, time, row: c.before ?? null });
  }
  if (fresh.length) db.unsaved.bulkPut(fresh).catch(() => {}); // only a safety net. The edit itself is written
}

function record(classId: string, all: Change[]) {
  const changes = tidy(all);
  if (changes.length === 0) return;
  const draft = draftOf(classId);
  const step: Step = { changes, time: Date.now() };
  const last = draft.steps[draft.done - 1];
  draft.steps = draft.steps.slice(0, draft.done);
  if (last && step.time - last.time < TYPING && changes[0].table !== "attendance" && fieldsOf(last) === fieldsOf(step)) {
    draft.steps[draft.done - 1] = { time: step.time, changes: tidy([...last.changes, ...changes]) };
  } else {
    draft.steps = [...draft.steps, step].slice(-MOST_STEPS);
  }
  draft.done = draft.steps.length;
  track(classId, changes);
  tell();
}

/** A class was edited, moved or trashed from outside. Those fields are saved, so its draft must not bring the old ones back. */
function rebase(changes: Change[]) {
  for (const { table, key, before, after } of changes) {
    const draft = drafts.get(key);
    if (!draft || !before || !after) continue;
    const newer = Object.keys({ ...before, ...after }).filter((k) => !same(before[k], after[k]));
    const update = (row: Row) => row && { ...row, ...Object.fromEntries(newer.map((k) => [k, after[k]])) };
    const fix = (c: Change) => (rowId(c) === rowId({ table, key }) ? { ...c, before: update(c.before), after: update(c.after) } : c);
    draft.steps = draft.steps.map((step) => ({ ...step, changes: step.changes.map(fix) }));
    draft.saved = new Map([...draft.saved].map(([id, c]) => [id, fix(c)]));
  }
}

function watch(down: DBCore): DBCore {
  const pending = new WeakMap<object, Change[]>();
  return {
    ...down,
    table(name) {
      const table = down.table(name);
      if (!NAMES[name]) return table;
      const keyOf = table.schema.primaryKey.extractKey!;
      return {
        ...table,
        mutate(req: DBCoreMutateRequest) {
          const { trans } = req;
          const classId = quiet ? null : here();
          if (replays.has(trans) || (!classId && (name !== "classes" || drafts.size === 0))) return table.mutate(req);
          const keys =
            req.type === "deleteRange"
              ? table.query({ trans, values: false, query: { index: table.schema.primaryKey, range: req.range } }).then((r) => r.result as string[])
              : Promise.resolve(req.type === "delete" ? (req.keys as string[]) : req.values.map((v) => keyOf(v) as string));
          // Dexie's own promises: others would let the transaction end too early.
          return Dexie.Promise.resolve(keys).then((ids) =>
            table.getMany({ trans, keys: ids }).then((before) => {
              const after = req.type === "add" || req.type === "put" ? structuredClone(req.values as Row[]) : [];
              return table.mutate(req).then((result) => {
                let changes = pending.get(trans);
                if (!changes) {
                  const list: Change[] = (changes = []);
                  pending.set(trans, list);
                  const edit = trans as unknown as IDBTransaction;
                  writing++;
                  edit.addEventListener("complete", () => {
                    writing--;
                    if (classId) record(classId, list);
                    else rebase(list);
                  });
                  edit.addEventListener("abort", () => void writing--);
                }
                ids.forEach((key, i) => {
                  if (!result.failures[i]) changes.push({ table: name, key, before: before[i] as Row, after: after[i] });
                });
                return result;
              });
            }),
          ) as unknown as ReturnType<typeof table.mutate>;
        },
      };
    },
  };
}
db.use({ stack: "dbcore", name: "draft", level: 3, create: watch });

// ---- Actions

/** For changes that are not part of editing a class, such as adding or trashing one. They are saved at once. */
export async function immediately<T>(work: () => PromiseLike<T>): Promise<T> {
  quiet++;
  try {
    return await work();
  } finally {
    quiet--;
  }
}

/** Waits for every write that is still in progress. Fails if the browser cannot write to its storage. */
const settle = () => db.transaction("rw", db.tables, () => db.classes.count());

/** Of one class, or of all. */
const forget = (id?: string) => db.unsaved.where("session").equals(session).and((r) => !id || r.classId === id).delete();

/** Writes rows without making a new step. */
const put = (rows: { table: string; key: string; row: Row | null }[]) =>
  db.transaction("rw", db.tables, async (tx) => {
    replays.add((tx as unknown as { idbtrans: object }).idbtrans);
    for (const { table, key, row } of rows) {
      if (row) await tx.table(table).put(row);
      else await tx.table(table).delete(key);
    }
  });

export async function saveDraft(id: string) {
  await settle();
  const draft = drafts.get(id);
  if (draft) draft.saved = new Map();
  await forget(id);
  tell();
}

/** Puts a class back to how it was last saved. */
export async function discardDraft(id: string) {
  await settle();
  const rows: { table: string; key: string; row: Row }[] = [];
  for (const { table, key, before, after } of drafts.get(id)?.saved.values() ?? []) {
    // All classes share the template. If another one changed it later, it is no longer this one's to put back.
    if (table === "settings" && !same(await db.table(table).get(key), after)) continue;
    rows.push({ table, key, row: before });
  }
  await put(rows);
  drafts.delete(id);
  reverts++;
  await forget(id);
  tell();
}

/** The class was closed, so its undo steps go. */
export function closeDraft(id: string) {
  drafts.delete(id);
  forget(id).catch(() => {}); // rows that were changed and then undone
  tell();
}

/** One step back or forward. Returns what it was about, or nothing when there is no such step. */
export async function travel(way: "undo" | "redo"): Promise<string | undefined> {
  const id = here();
  if (running || !id) return;
  running = true;
  try {
    await settle(); // what was just typed is a step too
    const draft = draftOf(id);
    const step = draft.steps[way === "undo" ? draft.done - 1 : draft.done];
    if (!step) return;
    const changes = step.changes.map((c) => (way === "undo" ? { ...c, before: c.after, after: c.before } : c));
    await put(changes.map((c) => ({ table: c.table, key: c.key, row: c.after })));
    draft.done += way === "undo" ? -1 : 1;
    step.time = 0; // typing after this is a new step
    reverts++;
    track(id, changes);
    tell();
    return NAMES[Object.keys(NAMES).find((name) => changes.some((c) => c.table === name))!];
  } finally {
    running = false;
  }
}

/** After all data was replaced there is nothing to go back to. */
export async function resetDrafts() {
  drafts.clear();
  reverts++;
  await forget();
  tell();
}

// ---- After the browser closed with unsaved changes

/** Rows that a closed window left behind. Those of a window that is still open are not touched. */
export async function findLeftovers(): Promise<UnsavedRow[]> {
  navigator.locks?.request(lockName(session), () => new Promise(() => {})).catch(() => {});
  const open = new Set((await navigator.locks?.query())?.held?.map((l) => l.name));
  const rows = (await db.unsaved.toArray()).filter((r) => r.session !== session && !open.has(lockName(r.session)));
  const first = new Map<string, UnsavedRow>();
  for (const r of rows.sort((a, b) => a.time - b.time)) if (!first.has(rowId(r))) first.set(rowId(r), r);
  const changed: UnsavedRow[] = [];
  for (const r of first.values()) if (!same((await db.table(r.table).get(r.key)) ?? undefined, r.row ?? undefined)) changed.push(r);
  if (changed.length === 0) await db.unsaved.bulkDelete(rows.map((r) => r.id));
  return changed;
}

export async function settleLeftovers(rows: UnsavedRow[], keep: boolean) {
  if (!keep) await put(rows);
  const sessions = [...new Set(rows.map((r) => r.session))];
  await db.unsaved.where("session").anyOf(sessions).delete();
  reverts++;
  tell();
}
