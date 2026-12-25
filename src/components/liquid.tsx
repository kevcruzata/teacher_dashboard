"use client";

import { useLayoutEffect, useRef } from "react";

/**
 * The highlight behind the active option. Its front edge moves faster than its back edge, so it
 * stretches like a drop on the way. The parent must be positioned.
 */
export function LiquidMark({ active, watch, className = "", as: Tag = "span" }: {
  /** Finds the active option inside the parent. */
  active: string;
  /** Changes whenever another option becomes active. */
  watch: unknown;
  className?: string;
  as?: "span" | "li";
}) {
  const ref = useRef<HTMLElement>(null);
  const last = useRef<{ x: number; y: number } | null>(null);

  useLayoutEffect(() => {
    const mark = ref.current;
    const parent = mark?.parentElement;
    if (!mark || !parent) return;
    const target = parent.querySelector<HTMLElement>(active);
    mark.style.opacity = target ? "1" : "0";
    if (!target) {
      last.current = null;
      return;
    }
    const place = (moves: boolean) => {
      const { offsetLeft: x, offsetTop: y, offsetWidth: w, offsetHeight: h } = target;
      if (!w) return;
      const from = last.current;
      last.current = { x, y };
      const [fast, slow] = ["240ms", "420ms"];
      const right = !from || x >= from.x;
      const down = !from || y >= from.y;
      mark.style.transitionDuration = moves && from ? [right ? slow : fast, right ? fast : slow, down ? slow : fast, down ? fast : slow].join() : "0ms";
      mark.style.setProperty("--l", `${x}px`);
      mark.style.setProperty("--r", `${x + w}px`);
      mark.style.setProperty("--t", `${y}px`);
      mark.style.setProperty("--b", `${y + h}px`);
    };
    place(true);
    let first = true;
    const resized = new ResizeObserver(() => {
      // Inside a dialog that is still closed there was nothing to measure, so the first call counts too.
      if (!first || !last.current) place(false);
      first = false;
    });
    resized.observe(parent);
    resized.observe(target);
    return () => resized.disconnect();
  }, [active, watch]);

  return <Tag ref={ref as never} aria-hidden className={`liquid-mark ${className}`} />;
}
