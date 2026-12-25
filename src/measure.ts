// Loaded the first time Measure is switched on: the box model of the element under the pointer.
import type { Box } from "./audit.js";
import { div, px, short, spacing } from "./dom.js";
import { fit, tracks } from "./geometry.js";

const css = `
.pad,.margin,.pin,.tip,.gap{position:fixed;pointer-events:none;box-sizing:border-box}
.pad,.margin{border-style:solid}
.pad{border-color:rgb(60 200 120/.42);background:rgb(90 150 255/.2)}
.margin{border-color:rgb(255 160 60/.45)}
.pin{outline:2px solid var(--accent)}
.tip{max-width:min(420px,90vw);padding:9px 11px;border-radius:9px;font:11px/1.6 var(--mono);white-space:pre-wrap;overflow-wrap:anywhere}
.gap{background:var(--accent);color:#101820;font:600 10px/14px var(--mono);text-align:center}
.gap span{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);padding:0 4px;border-radius:3px;background:var(--accent);white-space:nowrap}
`;

/** Follows the pointer until the returned function is called; Alt+click pins a box to measure from. */
export function startMeasure(after: Element, host: Element, boxes: () => Box[], tolerance: number): () => void {
  const view = document.createElement("div"), style = document.createElement("style"), inspect = document.createElement("div");
  view.setAttribute("aria-hidden", "true");
  style.textContent = css;
  view.append(style, inspect);
  after.after(view);
  let pinned: Element | undefined;
  function measureAt(x: number, y: number) {
    const element = document.elementFromPoint(x, y);
    if (!element || element === host || element === document.documentElement) { inspect.replaceChildren(); return; }
    const rect = element.getBoundingClientRect(), look = getComputedStyle(element);
    const padding = spacing(element, "padding"), margin = spacing(element, "margin"), around = margin.map(v => Math.max(0, v));
    const box = (className: string, r: { left: number; top: number; width: number; height: number }, widths: number[]) =>
      div(className, `left:${px(r.left)};top:${px(r.top)};width:${px(r.width)};height:${px(r.height)};border-width:${widths.map(v => v + "px").join(" ")}`);
    const name = element.tagName.toLowerCase() + (element.id ? "#" + element.id : "") + [...element.classList].slice(0, 2).map(c => "." + c).join("");
    const place = boxes().find(b => b.element.contains(element)), on = place && fit(rect.left - place.left, rect.right - place.left, tracks(place.width, place.count, place.gap), tolerance);
    const lines = [`${name}   ${Math.round(rect.width * 10) / 10} x ${Math.round(rect.height * 10) / 10}`, `padding ${short(padding)}   margin ${short(margin)}`];
    if (/grid|flex/.test(look.display)) lines.push(`${look.display}   gap ${look.rowGap === look.columnGap ? look.rowGap : look.rowGap + " " + look.columnGap}`);
    if (on) lines.push(`columns ${on.from}-${on.to}` + (on.fits ? "" : `   off L ${on.left.toFixed(1)}  R ${on.right.toFixed(1)}`));
    lines.push(`font ${look.fontSize}/${look.lineHeight} ${look.fontWeight}   radius ${look.borderTopLeftRadius}`);
    const tip = div("tip", "");
    tip.textContent = lines.join("\n");
    const parts = [box("margin", { left: rect.left - around[3]!, top: rect.top - around[0]!, width: rect.width + around[1]! + around[3]!, height: rect.height + around[0]! + around[2]! }, around), box("pad", rect, padding), tip];
    if (pinned?.isConnected) {
      const from = pinned.getBoundingClientRect();
      parts.push(div("pin", `left:${px(from.left)};top:${px(from.top)};width:${px(from.width)};height:${px(from.height)}`));
      const bar = (left: number, top: number, width: number, height: number, value: number) => {
        const el = div("gap", `left:${px(left)};top:${px(top)};width:${px(width)};height:${px(height)}`), label = document.createElement("span");
        label.textContent = String(Math.round(value * 10) / 10);
        el.append(label);
        parts.push(el);
      };
      const midY = Math.max(from.top, rect.top) + Math.max(0, Math.min(from.bottom, rect.bottom) - Math.max(from.top, rect.top)) / 2;
      const midX = Math.max(from.left, rect.left) + Math.max(0, Math.min(from.right, rect.right) - Math.max(from.left, rect.left)) / 2;
      if (rect.left >= from.right) bar(from.right, midY, rect.left - from.right, 1, rect.left - from.right);
      else if (from.left >= rect.right) bar(rect.right, midY, from.left - rect.right, 1, from.left - rect.right);
      if (rect.top >= from.bottom) bar(midX, from.bottom, 1, rect.top - from.bottom, rect.top - from.bottom);
      else if (from.top >= rect.bottom) bar(midX, rect.bottom, 1, from.top - rect.bottom, from.top - rect.bottom);
    }
    inspect.replaceChildren(...parts);
    const size = tip.getBoundingClientRect();
    tip.style.left = px(Math.max(8, Math.min(x + 16, innerWidth - size.width - 8)));
    tip.style.top = px(y + 18 + size.height > innerHeight ? Math.max(8, y - size.height - 12) : y + 18);
  }
  let pointer = 0;
  const move = (event: PointerEvent) => {
    cancelAnimationFrame(pointer);
    pointer = requestAnimationFrame(() => measureAt(event.clientX, event.clientY));
  };
  const pin = (event: MouseEvent) => {
    // Leave the click to the panel, or to a tool that already claimed it.
    if (!event.altKey || event.defaultPrevented || event.composedPath().includes(host)) return;
    event.preventDefault(); event.stopPropagation();
    const element = document.elementFromPoint(event.clientX, event.clientY) ?? undefined;
    pinned = element === pinned ? undefined : element;
    measureAt(event.clientX, event.clientY);
  };
  addEventListener("pointermove", move, { passive: true });
  addEventListener("click", pin, true);
  return () => {
    removeEventListener("pointermove", move);
    removeEventListener("click", pin, true);
    cancelAnimationFrame(pointer);
    view.remove();
  };
}
