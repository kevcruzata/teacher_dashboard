"use client";

import { Info } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";

/** An 'i' beside a title. The explanation opens on hover, click or tap, and closes with Escape. */
export function InfoTip({ about, children }: { about: string; children: ReactNode }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** 'pinned' stays open when the mouse leaves. */
  const [open, setOpen] = useState<"hover" | "pinned" | null>(null);
  const isOpen = open !== null;

  // In the top layer, so no table or card can cut it off. Kept inside the window.
  useLayoutEffect(() => {
    if (!isOpen || !tip.current || !button.current) return;
    tip.current.showPopover();
    const from = button.current.getBoundingClientRect();
    const { offsetWidth: w, offsetHeight: h } = tip.current;
    const below = from.bottom + h + 12 < innerHeight;
    tip.current.style.left = `${Math.max(12, Math.min(from.x + from.width / 2 - 28, innerWidth - w - 12))}px`;
    tip.current.style.top = `${below ? from.bottom - 4 : from.top - h + 4}px`;
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const close = () => setOpen(null);
    const onDown = (event: PointerEvent) => {
      const at = event.target as Node;
      if (!button.current?.contains(at) && !tip.current?.contains(at)) close();
    };
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && close();
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", close, { passive: true });
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close);
    };
  }, [isOpen]);
  useEffect(() => () => clearTimeout(leaving.current), []);

  const hover = {
    onPointerEnter: (event: React.PointerEvent) => {
      clearTimeout(leaving.current);
      if (event.pointerType === "mouse") setOpen((now) => now ?? "hover");
    },
    onPointerLeave: () => {
      leaving.current = setTimeout(() => setOpen((now) => (now === "hover" ? null : now)), 150);
    },
  };

  return (
    <>
      <button
        ref={button} type="button" aria-label={`About: ${about}`} aria-expanded={isOpen} aria-describedby={isOpen ? id : undefined}
        onClick={() => setOpen(open === "pinned" ? null : "pinned")} {...hover}
        className={`-my-2.5 inline-flex size-11 shrink-0 items-center justify-center rounded-full align-middle transition-colors duration-150 hover:bg-shade hover:text-accent ${isOpen ? "text-accent" : "text-muted"}`}
      >
        <Info aria-hidden className="size-4.5" />
      </button>
      {isOpen && (
        <div
          ref={tip} id={id} popover="manual" {...hover}
          className="info-tip fixed inset-auto m-0 w-max max-w-[min(22rem,calc(100vw-1.5rem))] rounded-md bg-ink px-4 py-3 text-left text-base font-normal leading-normal tracking-normal text-canvas shadow-float"
        >
          {children}
        </div>
      )}
    </>
  );
}
