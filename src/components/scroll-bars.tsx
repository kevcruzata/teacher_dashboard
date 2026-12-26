"use client";

import { useEffect, useRef } from "react";

const STAYS = 900; // milliseconds after the last movement

/** The box whose scrollbar is under the mouse. The bar belongs to its box, but lies outside the room of the content. */
function barAt({ target, clientX, clientY }: PointerEvent): HTMLElement | null {
  if (!(target instanceof HTMLElement)) return null;
  if (target.closest(".page-bar")) return document.documentElement;
  const box = target.getBoundingClientRect();
  const x = clientX - box.left - target.clientLeft;
  const y = clientY - box.top - target.clientTop;
  const down = target.scrollHeight > target.clientHeight && x >= target.clientWidth;
  const sideways = target.scrollWidth > target.clientWidth && y >= target.clientHeight;
  return (down || sideways) && getComputedStyle(target).display !== "inline" ? target : null;
}

/**
 * Marks what is scrolling, so the styles show its scrollbar only then: "" while it moves, "held" while the mouse drags it.
 * It also draws the scrollbar of the page, which fills up to where you are and lies over the page.
 */
export function ScrollBars() {
  const pageBar = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    const timers = new Map<HTMLElement, number>();
    let held: HTMLElement | null = null;
    let lastY = 0;

    const show = (box: HTMLElement) => {
      box.dataset.scrolling = box === held ? "held" : "";
      clearTimeout(timers.get(box));
      timers.set(box, window.setTimeout(() => {
        if (box === held) return;
        delete box.dataset.scrolling;
        timers.delete(box);
      }, STAYS));
    };
    const release = () => {
      const box = held;
      held = null;
      if (box) show(box);
    };
    const scrolled = ({ target }: Event) => {
      if (target === document) {
        pageBar.current?.style.setProperty("--reach", `${((scrollY + innerHeight) / root.scrollHeight) * 100}%`);
        show(root);
      }
      else if (target instanceof HTMLElement) show(target);
    };
    const pressed = (event: PointerEvent) => {
      const box = event.pointerType === "mouse" ? barAt(event) : null;
      if (!box) return;
      held = box;
      lastY = event.clientY;
      if (box === root) event.preventDefault(); // no text gets selected on the way
      show(box);
    };
    const moved = (event: PointerEvent) => {
      // Not every browser tells when a scrollbar is let go. The next move without a button does.
      if (held) {
        if (event.buttons === 0) release();
        else if (held === root && pageBar.current) {
          scrollBy({ top: ((event.clientY - lastY) * root.scrollHeight) / pageBar.current.clientHeight, behavior: "instant" });
          lastY = event.clientY;
        }
        return;
      }
      if (timers.size === 0 || event.pointerType !== "mouse") return;
      const box = barAt(event); // a bar that shows stays while the mouse is on it, so it can be caught
      if (box && timers.has(box)) show(box);
    };

    const early = { capture: true, passive: true };
    document.addEventListener("scroll", scrolled, early);
    document.addEventListener("pointerdown", pressed, { capture: true });
    document.addEventListener("pointermove", moved, early);
    document.addEventListener("pointerup", release, early);
    return () => {
      document.removeEventListener("scroll", scrolled, early);
      document.removeEventListener("pointerdown", pressed, { capture: true });
      document.removeEventListener("pointermove", moved, early);
      document.removeEventListener("pointerup", release, early);
      for (const [box, timer] of timers) {
        clearTimeout(timer);
        delete box.dataset.scrolling;
      }
    };
  }, []);
  return <div ref={pageBar} aria-hidden className="page-bar select-none"><span /></div>;
}
