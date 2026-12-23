import { fit, tracks } from "./geometry.js";
import type { GridTarget, Placement } from "./index.js";

export type Box = {
  target: GridTarget; element: Element;
  left: number; top: number; width: number; height: number; gap: number; count: number;
};

/** A surface of its own follows the card, not the page columns. Padding alone
 * counts only for a box already on the list, so padded wrappers still work. */
function insideCard(element: Element, area: Element, placed: ReadonlyMap<Element, Placement>) {
  for (let at: Element | null = element; at && at !== area; at = at.parentElement) {
    const look = getComputedStyle(at);
    const filled = look.backgroundImage !== "none" || !/^(transparent|rgba\(.*, 0\))$/.test(look.backgroundColor);
    if (parseFloat(look.borderLeftWidth) > 0 || (filled && parseFloat(look.borderTopLeftRadius) > 0) ||
        (placed.has(at) && parseFloat(look.paddingLeft) > 0)) return true;
  }
  return false;
}

type Item = { element: Element; rect: DOMRect };

/** A peer is less than 2 CSS px away vertically. Only the two neighboring
 * buckets can straddle a boundary, even with fractional or negative tops. */
function indexRows(items: Item[]) {
  const rows = new Map<number, { min: number; max: number; count: number }>();
  for (const { rect: { top } } of items) {
    const key = Math.floor(top / 2), row = rows.get(key);
    if (!row) rows.set(key, { min: top, max: top, count: 1 });
    else {
      row.min = Math.min(row.min, top);
      row.max = Math.max(row.max, top);
      row.count++;
    }
  }
  return (top: number) => {
    const key = Math.floor(top / 2);
    return rows.get(key)!.count > 1 || top - (rows.get(key - 1)?.max ?? -Infinity) < 2 ||
      (rows.get(key + 1)?.min ?? Infinity) - top < 2;
  };
}

export function scan(boxes: Box[], tolerance: number, measured?: Map<Element, DOMRect>): Placement[] {
  const out = new Map<Element, Placement>();
  for (const box of boxes) {
    const columns = tracks(box.width, box.count, box.gap);
    if (!columns.length) continue;
    const areas = box.target.areas ? box.element.querySelectorAll(box.target.areas) : [box.element];
    for (const area of areas) {
      const minWidth = area.clientWidth * .9;
      const descendants = area.querySelectorAll("*");
      for (let i = -1; i < descendants.length; i++) {
        const parent = i < 0 ? area : descendants[i]!;
        if (parent.childElementCount < 2 || !/grid|flex/.test(getComputedStyle(parent).display) ||
            parent.clientWidth < minWidth || insideCard(parent, area, out)) continue;

        const items: Item[] = [];
        for (const element of parent.children) {
          const rect = element.getBoundingClientRect();
          // Ignore text, toolbars and items slid out of a carousel.
          if (rect.width >= 64 && rect.height > 40 && rect.right <= box.left + box.width + tolerance) {
            items.push({ element, rect });
          }
        }
        let hasPeer: ReturnType<typeof indexRows> | undefined;
        for (const { element, rect } of items) {
          const result = fit(rect.left - box.left, rect.right - box.left, columns, tolerance);
          if (!result) continue;
          // Only a miss needs a row lookup. A lone box may hug its content.
          if (!result.fits && !(hasPeer ??= indexRows(items))(rect.top)) continue;
          out.set(element, { ...result, element, target: box.target.selector });
          measured?.set(element, rect);
        }
      }
    }
  }
  return [...out.values()];
}
