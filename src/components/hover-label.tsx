"use client";

import { useEffect, useRef } from "react";

const GAP = 6;

/**
 * One small label for every icon button and marked calendar day. It names the button under the mouse, or the one reached with the
 * keyboard, from its 'data-label'. As a popover it shows over pop-ups and is never cut off by a table.
 */
export function HoverLabel() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const tip = ref.current;
    if (!tip) return;
    let owner: Element | null = null;
    const hide = () => {
      owner = null;
      if (tip.matches(":popover-open")) tip.hidePopover();
    };
    const show = (target: EventTarget | null) => {
      const button = target instanceof Element ? target.closest<HTMLElement>("[data-label]") : null;
      if (button === owner) return;
      hide();
      if (!button) return;
      owner = button;
      tip.textContent = button.dataset.label!;
      tip.showPopover();
      const at = button.getBoundingClientRect();
      const { width, height } = tip.getBoundingClientRect();
      const above = at.top - height - GAP;
      tip.style.left = `${Math.max(8, Math.min(innerWidth - width - 8, at.left + (at.width - width) / 2))}px`;
      tip.style.top = `${above >= 8 ? above : at.bottom + GAP}px`;
    };
    const over = (event: PointerEvent) => event.pointerType === "mouse" && show(event.target);
    const focus = (event: FocusEvent) => event.target instanceof Element && event.target.matches(":focus-visible") && show(event.target);
    const key = (event: KeyboardEvent) => event.key === "Escape" && hide();
    document.addEventListener("pointerover", over);
    document.documentElement.addEventListener("pointerleave", hide);
    document.addEventListener("focusin", focus);
    document.addEventListener("focusout", hide);
    document.addEventListener("pointerdown", hide);
    document.addEventListener("keydown", key);
    document.addEventListener("scroll", hide, true);
    return () => {
      document.removeEventListener("pointerover", over);
      document.documentElement.removeEventListener("pointerleave", hide);
      document.removeEventListener("focusin", focus);
      document.removeEventListener("focusout", hide);
      document.removeEventListener("pointerdown", hide);
      document.removeEventListener("keydown", key);
      document.removeEventListener("scroll", hide, true);
    };
  }, []);
  // The button has the same words for screen readers.
  return (
    <div
      ref={ref} popover="manual" aria-hidden
      className="hover-label pointer-events-none fixed inset-auto m-0 whitespace-nowrap rounded bg-ink px-2.5 py-1 text-sm font-semibold text-canvas shadow-float"
    />
  );
}
