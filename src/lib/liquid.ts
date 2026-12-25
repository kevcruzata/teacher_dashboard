/** The theme change: a list of 'clip-path' keyframes with the same number of points. */

const FRAMES = 18;
const px = (n: number) => `${n.toFixed(1)}px`;
const polygon = (points: [number, number][]) => ({ clipPath: `polygon(${points.map(([x, y]) => `${px(x)} ${px(y)}`).join(",")})` });
const frames = (at: (t: number) => [number, number][]) => Array.from({ length: FRAMES + 1 }, (_, i) => polygon(at(i / FRAMES)));

const lessMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A drop that spreads from one point until it covers the window. */
function dropFrames(x: number, y: number) {
  const reach = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) * 1.15;
  return frames((t) => {
    const r = reach * (t * t * (3 - 2 * t));
    const wobble = Math.min(r * 0.14, 70) * (1 - t * 0.6);
    return Array.from({ length: 200 }, (_, i): [number, number] => {
      const a = (i / 200) * 2 * Math.PI;
      const edge = r + wobble * (Math.sin(a * 5 + t * 6) * 0.6 + Math.sin(a * 8 - t * 9) * 0.4);
      return [x + Math.cos(a) * edge, y + Math.sin(a) * edge];
    });
  });
}

/** Runs 'change', a change of theme, and lets the new colors spread from 'origin'. */
export function spreadFrom(origin: Element, change: () => void) {
  if (!document.startViewTransition || lessMotion()) return change();
  const box = origin.getBoundingClientRect();
  const root = document.documentElement;
  root.dataset.spreading = "";
  const transition = document.startViewTransition(change);
  transition.ready
    .then(() => {
      root.animate(dropFrames(box.x + box.width / 2, box.y + box.height / 2), {
        duration: 750, easing: "linear", pseudoElement: "::view-transition-new(root)",
      });
    })
    .catch(() => {}); // Skipped by the browser, for example in a background tab. The theme has changed.
  transition.finished.finally(() => delete root.dataset.spreading);
}

const SLIDE = 420; // The same time is in globals.css, under 'data-siding'.

/** The sidebar flows in or out: its edge bulges over the page while the page makes room. 'change' shows or hides it. */
export function slideSidebar(show: boolean, change: () => void) {
  if (!document.startViewTransition || lessMotion()) return change();
  const root = document.documentElement;
  const size = () => document.querySelector(".shell-board")!.getBoundingClientRect();
  let box = size();
  root.dataset.siding = "";
  const transition = document.startViewTransition(() => {
    change();
    if (show) box = size();
  });
  transition.ready
    .then(() => {
      const edge = frames((time) => {
        const t = show ? time : 1 - time;
        const x = box.width * t * t * (3 - 2 * t);
        const bulge = 56 * Math.sin(Math.PI * t);
        const side = Array.from({ length: 41 }, (_, i): [number, number] => [
          Math.min(box.width, x + bulge * Math.sin((Math.PI * i) / 40)), (box.height * i) / 40,
        ]);
        return [[0, 0], ...side, [0, box.height]];
      });
      root.animate(edge, { duration: SLIDE, easing: "linear", fill: "both", pseudoElement: `::view-transition-${show ? "new" : "old"}(board)` });
    })
    .catch(() => {}); // Skipped by the browser. The sidebar has changed.
  transition.finished.finally(() => delete root.dataset.siding);
}
