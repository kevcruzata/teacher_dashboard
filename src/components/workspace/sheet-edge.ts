/**
 * Tells the page how tall the pinned bar with the section tabs is, as some sections add a row to it.
 * Put it as the 'ref' of the sheet under that bar.
 */
export function sheetEdge(sheet: HTMLElement | null) {
  if (!sheet) return;
  const root = document.documentElement;
  const bar = sheet.previousElementSibling as HTMLElement | null;
  let tall = 0;
  const update = () => {
    if (!sheet.checkVisibility()) return;
    // On a phone the bar itself is not pinned, only its tabs, and the height from the stylesheet is right.
    const height = bar && getComputedStyle(bar).position === "sticky" ? bar.offsetHeight : 0;
    if (height !== tall) {
      if (height) root.style.setProperty("--section-tabs", `${height}px`);
      else root.style.removeProperty("--section-tabs");
      tall = height;
    }
  };
  update();
  const resized = new ResizeObserver(update);
  resized.observe(document.body);
  if (bar) resized.observe(bar);
  return () => {
    resized.disconnect();
    root.style.removeProperty("--section-tabs");
  };
}
