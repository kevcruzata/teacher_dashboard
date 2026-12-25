"use client";

import { useEffect } from "react";

/** A ripple from the point that was pressed, on every button. Drawn in CSS, so nothing is added to the page. */
export function Ripple() {
  useEffect(() => {
    const target = (event: Event) => (event.target as Element).closest<HTMLElement>("button:enabled, a.pressable");
    const onDown = (event: PointerEvent) => {
      const button = target(event);
      if (!button || event.button !== 0) return;
      const box = button.getBoundingClientRect();
      button.style.setProperty("--ripple-x", `${event.clientX - box.x}px`);
      button.style.setProperty("--ripple-y", `${event.clientY - box.y}px`);
      delete button.dataset.ripple;
      void button.offsetWidth; // restarts the animation on a quick second press
      button.dataset.ripple = "";
    };
    const onEnd = (event: AnimationEvent) => {
      if (event.animationName === "ripple") delete (event.target as HTMLElement).dataset.ripple;
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("animationend", onEnd);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("animationend", onEnd);
    };
  }, []);
  return null;
}
