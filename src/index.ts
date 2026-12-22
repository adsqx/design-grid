import { fit, tracks, type Fit } from "./geometry.js";
export { fit, tracks, type Fit, type Track } from "./geometry.js";

export type GridTarget = {
  /** The box the grid belongs to: its content area, without padding. */
  selector: string;
  /** Only while this media query matches, e.g. four columns under "(max-width:620px)" and the page grid above it. */
  media?: string;
  /** Fixed number of columns here; otherwise the one chosen in the panel. */
  columns?: number;
  /** Pixels, or a CSS length / custom property read on the target ("var(--gap)"). */
  gap?: number | string;
  /** Margin left and right of the columns, in addition to the target's own padding. */
  inset?: number | string;
  /** Areas inside the target whose rows are audited against its columns; the target itself by default. */
  areas?: string;
};
export type GridOptions = {
  targets?: readonly GridTarget[];
  columns?: number;
  /** Subdivisions offered in the panel. */
  divisions?: readonly number[];
  gap?: number | string;
  /** Vertical rhythm: every `unit` px, a stronger line every `lead` units. */
  baseline?: { unit: number; lead: number };
  tolerance?: number;
  /** KeyboardEvent.code pressed with Ctrl+Alt. */
  shortcut?: string;
  storageKey?: string;
};
/** A box measured against the columns; `fits` is false when an edge is further than the tolerance. */
export type Placement = Fit & { element: Element; target: string };
export type DesignGrid = {
  set(patch: Partial<State>): void;
  state(): Readonly<State>;
  /** Every box laid out in the audited areas, with the columns it spans and the distance of its edges. */
  audit(): Placement[];
  dispose(): void;
};
type State = { on: boolean; columns: number; vertical: boolean; baseline: boolean; audit: boolean; sizes: boolean; measure: boolean };

const css = `
:host{all:initial}
.box{position:fixed;overflow:hidden;pointer-events:none;box-sizing:border-box}
.col{position:absolute;inset-block:0;background:rgb(255 105 180/.13);border-inline:1px solid rgb(255 105 180/.45)}
.col span{position:absolute;top:3px;left:4px;font:9px/1 ui-monospace,monospace;color:rgb(255 105 180/.95)}
.rows{position:absolute;inset:0}
.mark{--c:#ff3b30;position:fixed;pointer-events:none;box-sizing:border-box;outline:1.5px solid var(--c);outline-offset:-1px}
.mark[data-fits]{--c:#1fae6b;outline-width:1px}
.mark span{position:absolute;left:0;top:0;padding:2px 5px;background:var(--c);color:#fff;font:10px/1.2 ui-monospace,monospace;white-space:nowrap}
.pad,.margin{position:fixed;pointer-events:none;box-sizing:border-box;border-style:solid}
.pad{border-color:rgb(60 200 120/.42);background:rgb(90 150 255/.2)}
.margin{border-color:rgb(255 160 60/.45)}
.pin{position:fixed;pointer-events:none;box-sizing:border-box;outline:2px solid #d4ff00}
.tip{position:fixed;pointer-events:none;max-width:min(420px,90vw);padding:7px 9px;border-radius:8px;background:#0d0e11f2;color:#fff;font:11px/1.5 ui-monospace,monospace;white-space:pre;box-shadow:0 8px 24px #0009}
.gap{position:fixed;pointer-events:none;background:#d4ff00;color:#000;font:600 10px/14px ui-monospace,monospace;text-align:center;overflow:visible}
.gap span{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);padding:0 4px;border-radius:3px;background:#d4ff00;white-space:nowrap}
.panel{position:fixed;left:12px;bottom:12px;display:flex;gap:4px;align-items:center;padding:5px;border-radius:12px;background:#0d0e11ee;box-shadow:0 10px 30px #0008;font:600 10px/1 system-ui;color:#fff;pointer-events:auto}
@media(max-width:620px){.panel{bottom:auto;top:calc(4px + env(safe-area-inset-top,0px));left:50%;transform:translateX(-50%);max-width:calc(100vw - 24px);overflow-x:auto;box-sizing:border-box}.panel[data-off]>:not(:first-child){display:none}}
button,select{all:unset;box-sizing:border-box;padding:7px 9px;border-radius:8px;background:#ffffff1a;cursor:pointer;letter-spacing:.06em}
button[aria-pressed=true]{background:#d4ff00;color:#000}
button:focus-visible,select:focus-visible{outline:2px solid #d4ff00}
option{color:#000}`;

/** Mounts the overlay. Load it in development only, see the README; it adds nothing to the page itself. */
export function mountDesignGrid(options: GridOptions = {}): DesignGrid {
  const { divisions = [2, 3, 4, 6, 8, 12, 16, 24], baseline = { unit: 8, lead: 3 }, tolerance = 1, shortcut = "KeyG", storageKey = "design-grid" } = options;
  const targets = options.targets?.length ? options.targets : [{ selector: "main" }];
  const url = new URLSearchParams(location.search), asked = Number(url.get("grid"));
  let state: State = { on: false, columns: options.columns ?? 12, vertical: true, baseline: false, audit: false, sizes: false, measure: false };
  try { state = { ...state, ...JSON.parse(localStorage.getItem(storageKey) ?? "{}") }; } catch { /* defaults */ }
  if (asked > 0) state = { ...state, on: true, columns: Math.min(32, Math.round(asked)) };
  if (url.has("baseline")) state.baseline = url.get("baseline") !== "0";

  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.style.cssText = "position:fixed;inset:0;z-index:2147483000;pointer-events:none";
  const root = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = css;
  const layer = document.createElement("div"), panel = document.createElement("div");
  panel.className = "panel";
  root.append(style, layer, panel);
  document.body.append(host);

  const probe = document.createElement("div");
  function measure(element: Element, length: number | string) {
    if (typeof length === "number") return length;
    probe.style.cssText = `position:absolute;visibility:hidden;width:${length}`;
    element.append(probe);
    const width = probe.getBoundingClientRect().width;
    probe.remove();
    return width;
  }
  type Box = { target: GridTarget; element: Element; left: number; top: number; width: number; height: number; gap: number; count: number };
  const sizes = new Map<Element, { width: number; gap: number; inset: number }>();
  function boxes(): Box[] {
    return targets.filter(target => !target.media || matchMedia(target.media).matches).flatMap(target => [...document.querySelectorAll(target.selector)].map(element => {
      const rect = element.getBoundingClientRect(), look = getComputedStyle(element), n = parseFloat;
      let known = sizes.get(element);
      if (known?.width !== innerWidth) sizes.set(element, known = { width: innerWidth, gap: measure(element, target.gap ?? options.gap ?? 20), inset: measure(element, target.inset ?? 0) });
      const left = rect.left + n(look.paddingLeft) + n(look.borderLeftWidth) + known.inset, top = rect.top + n(look.paddingTop) + n(look.borderTopWidth);
      const width = rect.width - n(look.paddingLeft) - n(look.paddingRight) - n(look.borderLeftWidth) - n(look.borderRightWidth) - 2 * known.inset;
      const height = rect.height - n(look.paddingTop) - n(look.paddingBottom) - n(look.borderTopWidth) - n(look.borderBottomWidth);
      return { target, element, left, top, width, height, gap: known.gap, count: target.columns ?? state.columns };
    }).filter(box => box.width > 0 && box.height > 0));
  }

  /** Anything with a surface of its own is a card; what is inside follows the card, not the page columns.
   * Padding alone counts only on a box that is itself on the audit list, so a padded page wrapper is still audited. */
  function insideCard(element: Element, area: Element, placed: ReadonlyMap<Element, Placement>) {
    for (let at: Element | null = element; at && at !== area; at = at.parentElement) {
      const look = getComputedStyle(at), n = parseFloat;
      const filled = look.backgroundImage !== "none" || !/^(transparent|rgba\(.*, 0\))$/.test(look.backgroundColor);
      if (n(look.borderLeftWidth) > 0 || (filled && n(look.borderTopLeftRadius) > 0) || (placed.has(at) && n(look.paddingLeft) > 0)) return true;
    }
    return false;
  }
  function audit(): Placement[] {
    const out = new Map<Element, Placement>();
    for (const box of boxes()) {
      const columns = tracks(box.width, box.count, box.gap);
      const areas = box.target.areas ? [...box.element.querySelectorAll(box.target.areas)] : [box.element];
      for (const area of areas) for (const parent of [area, ...area.querySelectorAll("*")]) {
        const display = getComputedStyle(parent).display;
        if (parent.children.length < 2 || !/grid|flex/.test(display) || parent.clientWidth < area.clientWidth * .9) continue;
        if (insideCard(parent, area, out)) continue;
        const items = [...parent.children].map(element => ({ element, rect: element.getBoundingClientRect() }))
          // Boxes, not lines of text or toolbars; and only what is on the page, not slid out of a carousel.
          .filter(item => item.rect.width >= 64 && item.rect.height > 40 && item.rect.right <= box.left + box.width + tolerance);
        for (const { element, rect } of items) {
          const result = fit(rect.left - box.left, rect.right - box.left, columns, tolerance);
          // A box alone in its row may hug its content: it is marked when it fits, never blamed.
          const row = items.some(other => other.element !== element && Math.abs(other.rect.top - rect.top) < 2);
          if (result && (result.fits || row)) out.set(element, { ...result, element, target: box.target.selector });
        }
      }
    }
    return [...out.values()];
  }

  const sides = ["top", "right", "bottom", "left"] as const;
  /** Four sides in CSS shorthand order, as computed: 18 or "18 20 18 20". */
  function spacing(element: Element, name: "padding" | "margin") {
    const look = getComputedStyle(element);
    return sides.map(side => Math.round((parseFloat(look.getPropertyValue(`${name}-${side}`)) || 0) * 10) / 10);
  }
  const short = (v: number[]) => v[0] === v[2] && v[1] === v[3] ? v[0] === v[1] ? String(v[0]) : `${v[0]} ${v[1]}` : v.join(" ");
  const div = (className: string, look: string) => { const el = document.createElement("div"); el.className = className; el.style.cssText = look; return el; };
  const px = (value: number) => Math.round(value * 100) / 100 + "px";
  /** Boxes and marks of the last frame. Scrolling moves them; building them again every frame flickers. */
  let kept: { key: string; el: HTMLElement }[] = [];
  function paint(items: { key: string; place: string; build: () => HTMLElement }[]) {
    kept = items.map((item, i) => {
      const old = kept[i], el = old?.key === item.key ? old.el : item.build();
      if (el !== old?.el) { if (old) old.el.replaceWith(el); else layer.append(el); }
      if (el.style.cssText !== item.place) el.style.cssText = item.place;
      return { key: item.key, el };
    });
    while (layer.childElementCount > kept.length) layer.lastElementChild!.remove();
  }
  let drawn = "", frame = 0, checked = 0, placed: Placement[] = [];
  function draw(now: number) {
    frame = requestAnimationFrame(draw);
    const list = boxes();
    if (state.audit && now - checked > 400) { checked = now; placed = audit(); }
    const marks = state.audit ? placed.map(mark => ({ mark, rect: mark.element.getBoundingClientRect() })).filter(({ rect }) => rect.bottom > 0 && rect.top < innerHeight) : [];
    const next = JSON.stringify([state, list.map(b => [b.left, b.top, b.width, b.height, b.gap, b.count]), marks.map(m => [m.rect.x, m.rect.y, m.rect.width, m.rect.height])]);
    if (next === drawn) return;
    drawn = next;
    const place = (left: number, top: number, width: number, height: number) => `left: ${px(left)}; top: ${px(top)}; width: ${px(width)}; height: ${px(height)};`;
    paint([...list.map(box => ({
      key: JSON.stringify(["box", box.width, box.height, box.gap, box.count, state.vertical, state.baseline]),
      place: place(box.left, box.top, box.width, box.height),
      build: () => {
        const el = div("box", "");
        if (state.baseline) {
          const step = baseline.unit, lead = step * baseline.lead;
          el.append(div("rows", `background:repeating-linear-gradient(rgb(0 200 185/.42) 0 1px,transparent 1px ${lead}px),repeating-linear-gradient(rgb(0 200 185/.16) 0 1px,transparent 1px ${step}px)`));
        }
        if (state.vertical) tracks(box.width, box.count, box.gap).forEach((track, i) => {
          const column = div("col", `left:${px(track.start)};width:${px(track.end - track.start)}`), label = document.createElement("span");
          label.textContent = String(i + 1);
          column.append(label);
          el.append(column);
        });
        return el;
      },
    })), ...marks.map(({ mark, rect }) => {
      let text = `${mark.from}-${mark.to}` + (mark.fits ? "" : `  L ${mark.left.toFixed(1)}  R ${mark.right.toFixed(1)}`);
      if (state.sizes) text += `  ${Math.round(rect.width)} x ${Math.round(rect.height)}  p ${short(spacing(mark.element, "padding"))}  m ${short(spacing(mark.element, "margin"))}`;
      return {
        key: JSON.stringify(["mark", mark.fits, text]),
        place: place(rect.left, rect.top, rect.width, rect.height),
        build: () => {
          const el = div("mark", ""), label = document.createElement("span");
          el.toggleAttribute("data-fits", mark.fits);
          label.textContent = text;
          el.append(label);
          return el;
        },
      };
    })]);
  }

  // ---- measure: box model of the element under the pointer; Alt+click pins one to measure from
  const inspect = document.createElement("div");
  root.insertBefore(inspect, panel);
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
    if (!state.on || !state.measure) return;
    cancelAnimationFrame(pointer);
    pointer = requestAnimationFrame(() => measureAt(event.clientX, event.clientY));
  };
  const pin = (event: MouseEvent) => {
    if (!state.on || !state.measure || !event.altKey) return;
    event.preventDefault(); event.stopPropagation();
    const element = document.elementFromPoint(event.clientX, event.clientY) ?? undefined;
    pinned = element === pinned ? undefined : element;
    measureAt(event.clientX, event.clientY);
  };
  addEventListener("pointermove", move, { passive: true });
  addEventListener("click", pin, true);

  const toggles: [keyof State, string, string][] = [["on", "Grid", "Ctrl+Alt+G"], ["vertical", "Columns", "Column lines"], ["baseline", "Rows", "Baseline rhythm"], ["audit", "Audit", "Mark every box: green on the columns, red off them"], ["sizes", "Sizes", "Add size, padding and margin to the audit labels"], ["measure", "Measure", "Size, padding, margin, gap and font under the pointer; Alt+click pins a box to measure from"]];
  const buttons = toggles.map(([key, label, title]) => {
    const button = document.createElement("button");
    button.textContent = label; button.title = title;
    button.onclick = () => set({ [key]: !state[key], ...(key !== "on" && !state.on ? { on: true } : {}), ...(key === "sizes" && !state.sizes ? { audit: true } : {}) });
    return button;
  });
  const select = document.createElement("select");
  select.title = "Number of columns";
  select.onchange = () => set({ columns: Number(select.value), on: true });
  panel.append(buttons[0]!, select, ...buttons.slice(1));

  function show() {
    panel.toggleAttribute("data-off", !state.on);
    const options = [...new Set([...divisions, state.columns])].sort((a, b) => a - b);
    select.replaceChildren(...options.map(n => Object.assign(document.createElement("option"), { value: String(n), textContent: String(n), selected: n === state.columns })));
    buttons.forEach((button, i) => button.setAttribute("aria-pressed", String(!!state[toggles[i]![0]])));
    cancelAnimationFrame(frame);
    drawn = ""; checked = 0;
    // Nothing runs while the grid is off.
    if (state.on) frame = requestAnimationFrame(draw); else { kept = []; layer.replaceChildren(); }
    if (!state.on || !state.measure) { inspect.replaceChildren(); pinned = undefined; }
  }
  function set(patch: Partial<State>) {
    state = { ...state, ...patch };
    try { localStorage.setItem(storageKey, JSON.stringify(state)); } catch { /* this visit only */ }
    show();
  }
  const key = (event: KeyboardEvent) => { if (event.ctrlKey && event.altKey && event.code === shortcut) { event.preventDefault(); set({ on: !state.on }); } };
  addEventListener("keydown", key);
  show();
  return {
    set, audit, state: () => state,
    dispose() { cancelAnimationFrame(frame); cancelAnimationFrame(pointer); removeEventListener("keydown", key); removeEventListener("pointermove", move); removeEventListener("click", pin, true); host.remove(); },
  };
}
