"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { IconButton } from "../ui";

const button = "bg-shade! text-ink! enabled:hover:bg-shade-hover! disabled:bg-disabled! disabled:text-on-disabled!";

/**
 * A table that can be wider than the page. With a mouse that only scrolls up and down, the buttons and
 * the slider above it reach the other columns. They are there only when some columns are hidden.
 */
export function WideTable({ label, children }: { label: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [scroll, setScroll] = useState({ at: 0, max: 0 });

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => {
      const next = { at: Math.round(el.scrollLeft), max: el.scrollWidth - el.clientWidth };
      setScroll((now) => (now.at === next.at && now.max === next.max ? now : next));
    };
    const resized = new ResizeObserver(read);
    resized.observe(el);
    for (const child of el.children) resized.observe(child);
    el.addEventListener("scroll", read, { passive: true });
    return () => {
      resized.disconnect();
      el.removeEventListener("scroll", read);
    };
  }, []);

  // The names, and often the grade, stay in place, so a step is a little less than what moves.
  const step = (way: 1 | -1) =>
    box.current?.scrollBy({
      left: way * Math.max(160, box.current.clientWidth * 0.4),
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });

  return (
    <>
      {scroll.max > 1 && (
        <div role="group" aria-label="Scroll the columns" className="on-sheet mb-3 flex items-center gap-3">
          <span aria-hidden className="text-sm font-semibold text-muted max-sm:hidden">More columns</span>
          <IconButton label="Scroll left" className={button} disabled={scroll.at <= 0} onClick={() => step(-1)}>
            <ChevronLeft aria-hidden className="size-5" />
          </IconButton>
          <input
            type="range" aria-label="Scroll position of the columns" min={0} max={scroll.max} value={Math.min(scroll.at, scroll.max)}
            aria-valuetext={`${Math.round((scroll.at / scroll.max) * 100)}% to the right`}
            onChange={(event) => box.current?.scrollTo({ left: Number(event.target.value) })}
            style={{ "--at": scroll.at / scroll.max } as CSSProperties} className="column-slider min-w-0 flex-1"
          />
          <IconButton label="Scroll right" className={button} disabled={scroll.at >= scroll.max - 1} onClick={() => step(1)}>
            <ChevronRight aria-hidden className="size-5" />
          </IconButton>
        </div>
      )}
      <div
        ref={box} tabIndex={0} role="region" aria-label={label}
        className="slim-bar wide-table max-h-[min(80vh,calc(100dvh-var(--pinned)-2rem))] overflow-auto overscroll-x-contain rounded-lg border border-rule bg-surface shadow-card"
      >
        {children}
      </div>
    </>
  );
}
