/**
 * Tells the page's scrollbar where the sheet starts, so the strip it stands on has the sheet's color beside it.
 * Put it as the 'ref' of the sheet. It only writes while the edge moves: under the pinned tabs it stays put.
 */
export function sheetEdge(sheet: HTMLElement | null) {
  if (!sheet) return;
  const root = document.documentElement;
  const corner = parseFloat(getComputedStyle(sheet, "::before").borderTopRightRadius) || 0; // below it the sheet reaches the edge
  let last = -1;
  const update = () => {
    if (!sheet.checkVisibility()) return;
    const pinned = parseFloat(getComputedStyle(root).scrollPaddingTop) - 16;
    const top = Math.round(Math.max(sheet.getBoundingClientRect().top + corner, pinned || 0));
    if (top !== last) root.style.setProperty("--sheet-top", `${top}px`);
    last = top;
  };
  update();
  addEventListener("scroll", update, { passive: true });
  const resized = new ResizeObserver(update);
  resized.observe(document.body);
  return () => {
    removeEventListener("scroll", update);
    resized.disconnect();
    root.style.removeProperty("--sheet-top");
  };
}
