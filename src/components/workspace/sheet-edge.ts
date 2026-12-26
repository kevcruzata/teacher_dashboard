/**
 * Tells the page how tall the pinned bar with the section tabs is, as some sections add a row to it, and tells the
 * scrollbar where the sheet starts, so the strip it stands on has the sheet's color beside it.
 * Put it as the 'ref' of the sheet. It only writes while the edge moves: under the pinned tabs it stays put.
 */
export function sheetEdge(sheet: HTMLElement | null) {
  if (!sheet) return;
  const root = document.documentElement;
  const corner = parseFloat(getComputedStyle(sheet, "::before").borderTopRightRadius) || 0; // below it the sheet reaches the edge
  const bar = sheet.previousElementSibling as HTMLElement | null;
  let last = -1;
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
    const pinned = parseFloat(getComputedStyle(root).scrollPaddingTop) - 16;
    const top = Math.round(Math.max(sheet.getBoundingClientRect().top + corner, pinned || 0));
    if (top !== last) root.style.setProperty("--sheet-top", `${top}px`);
    last = top;
  };
  update();
  addEventListener("scroll", update, { passive: true });
  const resized = new ResizeObserver(update);
  resized.observe(document.body);
  if (bar) resized.observe(bar);
  return () => {
    removeEventListener("scroll", update);
    resized.disconnect();
    root.style.removeProperty("--sheet-top");
    root.style.removeProperty("--section-tabs");
  };
}
