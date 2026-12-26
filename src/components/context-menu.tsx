"use client";

import {
  Check, ClipboardPaste, Copy, Eraser, FolderOpen, LineChart, type LucideIcon, Moon, Pencil, Plus, Redo2, RotateCcw,
  Save, Settings, SquarePlus, Sun, Trash2, Undo2, X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { editClass, trashClasses } from "@/src/lib/actions";
import type { ClassRecord } from "@/src/lib/db";
import { immediately, useDraft } from "@/src/lib/draft";
import { ratingName } from "@/src/lib/ratings";
import { openTab, useTabs } from "@/src/lib/tabs";
import { ClassFormDialog } from "./class-form-dialog";
import { closeClass } from "./leave-guard";
import { toggleTheme, useTools, type NoteState } from "./toolbar";
import { ConfirmDialog } from "./ui";

interface Item { label: string; icon?: LucideIcon; keys?: string; checked?: boolean; danger?: boolean; disabled?: boolean; run: () => void }
interface Group { title?: string; items: Item[] }
interface Menu { x: number; y: number; groups: Group[]; owner: HTMLElement | null; byKeyboard: boolean }

const EDGE = 8;
const isMac = () => /Mac|iP(hone|ad)/.test(navigator.platform);

/** Types into a field the way a person would, so its own checks run. */
function fill(input: HTMLInputElement, text: string) {
  input.focus({ preventScroll: true });
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, text);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

/**
 * One right-click menu for the whole app. What it offers depends on what is under the mouse: a cell, a learner, a class or
 * the page. It mostly presses the buttons that are already there, so both ways always do the same.
 * Text fields, selected text and pop-ups keep the browser's own menu, and so does a right click with Shift.
 */
export function ContextMenu({ onAdd, onSettings, noteState }: { onAdd: () => void; onSettings: () => void; noteState: NoteState }) {
  const router = useRouter();
  const { classes, openId, known, save, step, say } = useTools(noteState);
  const { canUndo, canRedo, dirty } = useDraft();
  const tabs = useTabs();
  const [menu, setMenu] = useState<Menu | null>(null);
  const [asking, setAsking] = useState<{ kind: "edit" | "trash"; cls: ClassRecord } | null>(null);
  const box = useRef<HTMLDivElement>(null);

  const copy = (text: string, what: string) =>
    navigator.clipboard.writeText(text).then(
      () => say({ kind: "done", text: `${what} copied` }),
      () => say({ kind: "problem", text: "Your browser did not allow copying." }),
    );

  function scoreGroup(input: HTMLInputElement): Group {
    return {
      title: input.getAttribute("aria-label") ?? undefined,
      items: [
        { label: "Copy", icon: Copy, disabled: !input.value, run: () => copy(input.value, "Score") },
        {
          label: "Paste", icon: ClipboardPaste,
          run: () => navigator.clipboard.readText().then(
            (text) => fill(input, text.trim()),
            () => say({ kind: "problem", text: `Your browser did not allow pasting here. Press ${isMac() ? "Cmd" : "Ctrl"} + V in the cell.` }),
          ),
        },
        { label: "Clear score", icon: Eraser, disabled: !input.value, run: () => fill(input, "") },
      ],
    };
  }

  function ratingGroup(cell: HTMLElement): Group {
    const options = cell.closest<HTMLElement>("[data-ratings]")!.dataset.ratings!.split("|");
    const now = cell.textContent;
    // The table already listens to these keys. It moves on after a letter, but here the cell stays selected.
    const press = (key: string) => {
      cell.focus({ preventScroll: true });
      cell.dispatchEvent(new window.KeyboardEvent("keydown", { key, bubbles: true }));
      cell.focus({ preventScroll: true });
    };
    return {
      title: cell.getAttribute("aria-label")?.split(":")[0],
      items: [
        ...options.map((o) => ({ label: `${o}, ${ratingName(o)}`, checked: now === o, run: () => press(o[0]) })),
        { label: "Clear rating", icon: Eraser, disabled: !options.includes(now ?? ""), run: () => press("Delete") },
      ],
    };
  }

  /** The whole column of a score or rating. The button for it is in the column's heading or in the card of the rated item. */
  function columnGroup(cell: HTMLElement): Group {
    const column = cell.closest<HTMLElement>("[data-c]")?.dataset.c;
    const isRating = cell.matches("[data-cell]");
    const find = () => isRating
      ? document.querySelector<HTMLElement>("#tab-panel button[data-delete-column]")
      : cell.closest("table")?.querySelector<HTMLElement>(`th[data-c="${column}"] button[data-delete-column]`);
    const press = () => {
      if (isRating) cell.focus({ preventScroll: true }); // the card follows the selected cell
      requestAnimationFrame(() => find()?.click());
    };
    const filled = isRating
      ? [...cell.closest("table")!.querySelectorAll(`td[data-c="${column}"] [data-cell]`)].some((c) => c.textContent !== "–")
      : !!find();
    return { items: [{ label: isRating ? "Delete ratings in this column" : "Delete column", icon: Trash2, danger: true, disabled: !filled, run: press }] };
  }

  function learnerGroups(row: Element): Group[] {
    const link = row.querySelector<HTMLElement>(".learner-link");
    const button = row.querySelector<HTMLElement>("[data-learner]");
    const name = (link?.previousElementSibling ?? button)?.textContent;
    if (!name) return [];
    const marks = [...row.querySelectorAll<HTMLElement>("[data-box]")];
    const [edit, remove] = row.querySelectorAll<HTMLElement>("[data-actions] button");
    return [
      {
        title: name,
        items: [
          { label: button?.ariaExpanded === "true" ? "Close progress" : "See progress", icon: LineChart, run: () => (link ?? button)!.click() },
          { label: "Copy name", icon: Copy, run: () => copy(name, "Name") },
        ],
      },
      { items: marks.map((m) => ({ label: m.ariaLabel!.split(": ")[1], checked: m.ariaPressed === "true", run: () => m.click() })) },
      {
        items: edit ? [
          { label: "Edit learner", icon: Pencil, run: () => edit.click() },
          { label: "Remove learner", icon: Trash2, danger: true, run: () => remove.click() },
        ] : [],
      },
    ];
  }

  function classGroups(cls: ClassRecord, row: Element | null): Group[] {
    const href = `/class/${cls.id}`;
    const go = (tab?: string) => () => {
      const address = tab ? `${href}?tab=${tab}` : href;
      if (cls.id === openId) window.history.replaceState(null, "", address);
      else router.push(address);
    };
    const marks = cls.gradeLevel > 1 ? { label: "Open gradebook", run: go("gradebook") } : { label: "Open ratings", run: go("ratings") };
    const [, edit, trash] = row?.querySelectorAll<HTMLElement>("button") ?? []; // the first one drags the row
    return [
      {
        title: `${cls.subject}, ${cls.section}`,
        items: [
          { label: "Open class", icon: FolderOpen, run: go() },
          ...(tabs.some((t) => t.id === cls.id) ? [] : [{
            label: "Open in a new tab", icon: SquarePlus,
            run: () => {
              openTab(cls.id);
              say({ kind: "done", text: `${cls.subject} is open in a tab` });
            },
          }]),
        ],
      },
      { items: [marks, { label: "Open attendance", run: go("attendance") }, { label: "Open learners", run: go("learners") }, { label: "Open export", run: go("export") }] },
      {
        items: [
          { label: "Edit class", icon: Pencil, run: () => (edit ? edit.click() : setAsking({ kind: "edit", cls })) },
          { label: "Move to trash", icon: Trash2, danger: true, run: () => (trash ? trash.click() : setAsking({ kind: "trash", cls })) },
        ],
      },
    ];
  }

  function changeGroup(): Group {
    const mac = isMac();
    return {
      items: !known ? [] : [
        { label: "Undo", icon: Undo2, keys: mac ? "⌘Z" : "Ctrl+Z", disabled: !canUndo, run: () => step("undo") },
        { label: "Redo", icon: Redo2, keys: mac ? "⇧⌘Z" : "Ctrl+Shift+Z", disabled: !canRedo, run: () => step("redo") },
        { label: "Save", icon: Save, keys: mac ? "⌘S" : "Ctrl+S", disabled: !dirty, run: save },
      ],
    };
  }

  function pageGroups(): Group[] {
    const cls = classes?.find((c) => c.id === openId);
    const dark = document.documentElement.classList.contains("dark");
    return [
      changeGroup(),
      {
        items: [
          ...(cls ? [{ label: "Edit class", icon: Pencil, run: () => setAsking({ kind: "edit" as const, cls }) }] : []),
          ...(cls ? [{ label: "Close class", icon: X, run: () => void closeClass(openId) }] : []),
          { label: "Add class", icon: Plus, run: onAdd },
        ],
      },
      {
        items: [
          { label: dark ? "Light theme" : "Dark theme", icon: dark ? Sun : Moon, run: () => toggleTheme(document.querySelector("#main h1") ?? document.body) },
          { label: "Settings", icon: Settings, run: onSettings },
        ],
      },
    ];
  }

  function groupsFor(target: Element): Group[] {
    const score = target.closest<HTMLInputElement>("input[data-col]:enabled") ?? target.closest("td")?.querySelector<HTMLInputElement>("input[data-col]:enabled");
    const rating = target.closest<HTMLElement>("[data-cell]") ?? target.closest("td")?.querySelector<HTMLElement>("[data-cell]");
    const row = target.closest("tr, li");
    const learner = row ? learnerGroups(row) : [];
    if (score) return [scoreGroup(score), columnGroup(score), ...learner, changeGroup()];
    if (rating) return [ratingGroup(rating), columnGroup(rating), ...learner, changeGroup()];
    if (learner.length) return [...learner, changeGroup()];
    const [restore, remove] = target.closest("[data-trashed]")?.querySelectorAll<HTMLElement>("button") ?? [];
    if (restore) {
      return [{
        title: row?.querySelector("h2 span")?.textContent ?? undefined,
        items: [
          { label: "Restore class", icon: RotateCcw, run: () => restore.click() },
          { label: "Delete forever", icon: Trash2, danger: true, run: () => remove.click() },
        ],
      }];
    }
    const id = (row?.querySelector("a[href^='/class/']") ?? target.closest("a[href^='/class/']"))?.getAttribute("href")?.split(/[/?]/)[2];
    const cls = classes?.find((c) => c.id === id);
    if (!cls) return pageGroups();
    if (!target.closest("[data-tab]")) return classGroups(cls, row?.matches("[data-row]") ? row : null);
    const others = tabs.filter((t) => t.id !== cls.id);
    return [
      {
        title: `${cls.subject}, ${cls.section}`,
        items: [
          { label: "Close tab", icon: X, run: () => void closeClass(cls.id) },
          {
            label: "Close other tabs", disabled: others.length === 0,
            run: async () => {
              for (const t of others) if (!(await closeClass(t.id))) return;
            },
          },
        ],
      },
      ...classGroups(cls, null).slice(1),
    ];
  }

  const onMenu = useEffectEvent((event: MouseEvent) => {
    const target = event.target as Element;
    if (box.current?.contains(target)) return event.preventDefault();
    setMenu(null);
    const touched = (event as PointerEvent).pointerType === "touch"; // a long press selects text there
    const native = target.closest("dialog, textarea, select, [contenteditable], input:not([data-col])");
    if (touched || event.shiftKey || native || getSelectionOver(target)) return;
    event.preventDefault();
    const groups = groupsFor(target).filter((g) => g.items.length > 0);
    const byKeyboard = event.button !== 2 && !event.ctrlKey;
    const at = target.getBoundingClientRect();
    const [x, y] = byKeyboard ? [at.left + Math.min(at.width / 2, 40), at.top + Math.min(at.height, 40)] : [event.clientX, event.clientY];
    setMenu({ x, y, groups, byKeyboard, owner: document.activeElement as HTMLElement | null });
  });
  useEffect(() => {
    const listener = (event: MouseEvent) => onMenu(event);
    document.addEventListener("contextmenu", listener);
    return () => document.removeEventListener("contextmenu", listener);
  }, []);

  useLayoutEffect(() => {
    const el = box.current;
    if (!menu || !el) return;
    el.showPopover();
    const { width, height } = el.getBoundingClientRect();
    el.style.left = `${Math.max(EDGE, menu.x + width > innerWidth - EDGE ? menu.x - width : menu.x)}px`;
    el.style.top = `${Math.max(EDGE, Math.min(menu.y, innerHeight - height - EDGE))}px`;
    (menu.byKeyboard ? el.querySelector<HTMLElement>("button:enabled") : el)?.focus({ preventScroll: true });
    const close = (event: Event) => {
      if (!(event.target instanceof Node && el.contains(event.target))) setMenu(null);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    window.addEventListener("blur", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
      window.removeEventListener("blur", close);
    };
  }, [menu]);

  function close() {
    menu?.owner?.focus({ preventScroll: true });
    setMenu(null);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape" || event.key === "Tab") {
      event.preventDefault();
      event.stopPropagation();
      return close();
    }
    const items = [...event.currentTarget.querySelectorAll<HTMLElement>("button:enabled")];
    const now = items.indexOf(document.activeElement as HTMLElement);
    const next =
      event.key === "ArrowDown" ? (now + 1) % items.length
      : event.key === "ArrowUp" ? (now <= 0 ? items.length : now) - 1
      : event.key === "Home" ? 0
      : event.key === "End" ? items.length - 1
      : -1;
    if (next < 0) return;
    event.preventDefault();
    items[next]?.focus();
  }

  const title = menu?.groups[0]?.title;
  return (
    <>
      {menu && (
        <div
          key={`${menu.x}:${menu.y}`} ref={box} popover="manual" role="menu" aria-label={title ?? "Options"} tabIndex={-1} onKeyDown={onKeyDown}
          className="context-menu fade-below fixed inset-auto m-0 max-h-[calc(100dvh-1rem)] w-64 overflow-y-auto rounded-md bg-surface p-1.5 text-ink shadow-float focus:outline-none"
        >
          {menu.groups.map((group, g) => (
            <div key={g} role="group" aria-label={group.title} className={g > 0 ? "-mx-1.5 mt-1.5 border-t-4 border-sunken px-1.5 pt-1.5" : ""}>
              {group.title && <p aria-hidden className="line-clamp-2 px-2.5 pb-1 pt-1.5 text-sm font-semibold text-muted">{group.title}</p>}
              {group.items.map((item) => {
                const Icon = item.checked ? Check : item.icon;
                return (
                  <button
                    key={item.label} type="button" disabled={item.disabled} tabIndex={-1}
                    role={item.checked === undefined ? "menuitem" : "menuitemcheckbox"} aria-checked={item.checked}
                    onPointerMove={(event) => event.currentTarget.focus({ preventScroll: true })}
                    onClick={() => {
                      close();
                      item.run();
                    }}
                    className={`flex min-h-10 w-full items-center gap-2.5 rounded px-2.5 text-left font-medium transition-none focus:outline-none disabled:cursor-not-allowed disabled:text-on-disabled ${
                      item.danger ? "text-coral focus:bg-solid-coral focus:text-on-coral" : "focus:bg-accent focus:text-on-accent"
                    }`}
                  >
                    <span aria-hidden className="flex size-4 shrink-0 items-center">{Icon && <Icon className="size-4" strokeWidth={item.checked ? 3 : 2} />}</span>
                    <span className="min-w-0 flex-1">{item.label}</span>
                    {item.keys && <span aria-hidden className="text-sm opacity-80">{item.keys}</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}
      {asking?.kind === "edit" && (
        <ClassFormDialog
          initial={asking.cls} onClose={() => setAsking(null)}
          onSave={async (input) => {
            // Only changes to the open class can be undone and wait for Save.
            const work = () => editClass(asking.cls, input);
            const problem = await (asking.cls.id === openId ? work() : immediately(work));
            if (!problem) setAsking(null);
            return problem;
          }}
        />
      )}
      {asking?.kind === "trash" && (
        <ConfirmDialog
          title="Move this class to the trash?" confirmLabel="Move to trash" onClose={() => setAsking(null)}
          onConfirm={async () => {
            setAsking(null);
            await trashClasses([asking.cls.id]);
            if (asking.cls.id === openId) router.push("/");
          }}
        >
          {asking.cls.subject}, {asking.cls.section} keeps all its learners and records there. You can restore it from Trash at any time.
        </ConfirmDialog>
      )}
    </>
  );
}

/** Someone who selected text wants to copy it. A field that was just clicked selects its number, which does not count. */
function getSelectionOver(target: Element) {
  const selection = window.getSelection();
  return !target.closest("input") && !!selection?.toString() && selection.containsNode(target, true);
}
