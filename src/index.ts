import { scan, type Box } from "./audit.js";
import { css } from "./style.js";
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
  /** Follow CSS transforms and other continuous motion on every frame. */
  live?: boolean;
  /** `false` mounts no toolbar or toggle: the host drives the overlay with `set()`. */
  panel?: boolean;
  /** Space the panel leaves free at the viewport edges, e.g. a sticky header or a docked editor. Numbers are pixels. */
  panelInset?: { top?: number | string; right?: number | string; bottom?: number | string; left?: number | string };
  /** Called after every change of state: from `set()`, the panel or the shortcut. */
  onChange?(state: Readonly<State>): void;
};
/** A box measured against the columns; `fits` is false when an edge is further than the tolerance. */
export type Placement = Fit & { element: Element; target: string };
export type DesignGrid = {
  set(patch: Partial<State>): void;
  state(): Readonly<State>;
  /** Every box laid out in the audited areas, with the columns it spans and the distance of its edges. */
  audit(): Placement[];
  /** Redraw after a change the overlay cannot observe, such as an edit of an adopted stylesheet. */
  refresh(): void;
  dispose(): void;
};
export type State = { on: boolean; columns: number; vertical: boolean; baseline: boolean; audit: boolean; sizes: boolean; measure: boolean };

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
  host.setAttribute("data-design-grid", "");
  host.style.cssText = "position:fixed;inset:0;z-index:2147483000;pointer-events:none";
  const root = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = css;
  const layer = document.createElement("div"), panel = document.createElement("div");
  layer.setAttribute("aria-hidden", "true");
  panel.className = "panel";
  panel.setAttribute("role", "group");
  panel.setAttribute("aria-label", "Design grid");
  root.append(style, layer);
  if (options.panel !== false) root.append(panel);
  for (const [side, value] of Object.entries(options.panelInset ?? {})) {
    host.style.setProperty("--dg-" + side, typeof value === "number" ? value + "px" : value);
  }
  document.body.append(host);

  // Only complex lengths need a temporary child. Invalidate those measurements on layout changes.
  const probe = document.createElement("div");
  let lengths = new WeakMap<Element, Map<string, number>>();
  function measure(element: Element, length: number | string) {
    if (typeof length === "number") return length;
    let cache = lengths.get(element);
    if (!cache) lengths.set(element, cache = new Map());
    const cached = cache.get(length);
    if (cached !== undefined) return cached;
    const variable = /^var\((--[\w-]+)\)$/.exec(length);
    const raw = variable ? getComputedStyle(element).getPropertyValue(variable[1]!).trim() : length;
    let width: number;
    if (/^\d+(?:\.\d+)?px$/.test(raw)) width = parseFloat(raw);
    else {
      probe.style.cssText = "all:initial;position:absolute;visibility:hidden;font:inherit";
      probe.style.width = length;
      element.append(probe);
      width = probe.getBoundingClientRect().width;
      probe.remove();
    }
    cache.set(length, width);
    return width;
  }

  const queries = targets.map(target => target.media ? matchMedia(target.media) : undefined);
  const observed = new Set<Element>();
  function boxes(watch = false): Box[] {
    const list: Box[] = [];
    const current = watch && resize ? new Set<Element>() : undefined;
    targets.forEach((target, i) => {
      if (queries[i]?.matches === false) return;
      for (const element of document.querySelectorAll(target.selector)) {
        if (element === host) continue;
        current?.add(element);
        const rect = element.getBoundingClientRect(), look = getComputedStyle(element), n = parseFloat;
        if (!rect.width || !rect.height) continue;
        const inset = measure(element, target.inset ?? 0);
        const x = n(look.paddingLeft) + n(look.borderLeftWidth) + inset;
        const y = n(look.paddingTop) + n(look.borderTopWidth);
        const width = rect.width - x - n(look.paddingRight) - n(look.borderRightWidth) - inset;
        const height = rect.height - y - n(look.paddingBottom) - n(look.borderBottomWidth);
        if (width > 0 && height > 0) list.push({
          target, element, left: rect.left + x, top: rect.top + y, width, height,
          gap: measure(element, target.gap ?? options.gap ?? 20), count: target.columns ?? state.columns,
        });
      }
    });
    if (current) {
      for (const el of observed) if (!current.has(el)) { resize!.unobserve(el); observed.delete(el); }
      for (const el of current) if (!observed.has(el)) { resize!.observe(el); observed.add(el); }
    }
    return list;
  }
  function audit(): Placement[] {
    if (disposed) return [];
    lengths = new WeakMap();
    return scan(boxes(), tolerance);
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
  // Read before writing. Retain each node while its contents are the same, including on scroll.
  type Item = { key: string; place: string; build: () => HTMLElement };
  const kept: { key: string; place: string; el: HTMLElement }[] = [];
  function paint(items: Item[]) {
    items.forEach((item, i) => {
      const old = kept[i];
      if (old?.key === item.key) {
        if (old.place !== item.place) old.el.style.cssText = old.place = item.place;
        return;
      }
      const el = item.build();
      el.style.cssText = item.place;
      if (old) old.el.replaceWith(el); else layer.append(el);
      kept[i] = { key: item.key, place: item.place, el };
    });
    while (kept.length > items.length) kept.pop()!.el.remove();
  }
  const place = (left: number, top: number, width: number, height: number) =>
    `left:${px(left)};top:${px(top)};width:${px(width)};height:${px(height)}`;
  let frame = 0, dirty = true, disposed = false, checked = 0, placed: Placement[] = [];
  function schedule() {
    if (state.on && !disposed && !frame) frame = requestAnimationFrame(draw);
  }
  function refresh() { dirty = true; schedule(); }
  function draw(now: number) {
    frame = 0;
    const full = dirty || (options.live && now - checked >= 400);
    dirty = false;
    if (full) { lengths = new WeakMap(); checked = now; }
    const list = boxes(true);
    let measured: Map<Element, DOMRect> | undefined;
    if (state.audit && full) {
      measured = new Map();
      placed = scan(list, tolerance, measured);
    }
    const items: Item[] = [];
    for (const box of list) {
      const count = state.vertical && box.width > box.gap * (box.count - 1) ? box.count : 0;
      items.push({
        key: `b${count}/${state.baseline}`,
        place: place(box.left, box.top, box.width, box.height) + `;column-gap:${px(box.gap)}`,
        build() {
          const el = div("box", "");
          if (state.baseline) {
            const step = baseline.unit, lead = step * baseline.lead;
            el.append(div("rows", `background:repeating-linear-gradient(rgb(0 200 185/.42) 0 1px,transparent 1px ${lead}px),repeating-linear-gradient(rgb(0 200 185/.16) 0 1px,transparent 1px ${step}px)`));
          }
          for (let i = 1; i <= count; i++) {
            const col = div("col", ""), label = document.createElement("span");
            label.textContent = String(i);
            col.append(label);
            el.append(col);
          }
          return el;
        },
      });
    }
    const viewport = innerHeight;
    for (const mark of placed) {
      const rect = measured?.get(mark.element) ?? mark.element.getBoundingClientRect();
      if (rect.bottom <= 0 || rect.top >= viewport) continue;
      let text = `${mark.from}-${mark.to}` + (mark.fits ? "" : `  L ${mark.left.toFixed(1)}  R ${mark.right.toFixed(1)}`);
      if (state.sizes) text += `  ${Math.round(rect.width)} x ${Math.round(rect.height)}  p ${short(spacing(mark.element, "padding"))}  m ${short(spacing(mark.element, "margin"))}`;
      items.push({
        key: `m${mark.fits}/${text}`,
        place: place(rect.left, rect.top, rect.width, rect.height),
        build() {
          const el = div("mark", ""), label = document.createElement("span");
          el.toggleAttribute("data-fits", mark.fits);
          label.textContent = text;
          el.append(label);
          return el;
        },
      });
    }
    paint(items);
    if (options.live) schedule();
  }

  // ---- measure: box model of the element under the pointer; Alt+click pins one to measure from
  const inspect = document.createElement("div");
  inspect.setAttribute("aria-hidden", "true");
  layer.after(inspect);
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
    // Leave the click to the panel, or to a tool that already claimed it.
    if (!state.on || !state.measure || !event.altKey || event.defaultPrevented || event.composedPath().includes(host)) return;
    event.preventDefault(); event.stopPropagation();
    const element = document.elementFromPoint(event.clientX, event.clientY) ?? undefined;
    pinned = element === pinned ? undefined : element;
    measureAt(event.clientX, event.clientY);
  };
  // The shadow root is outside of this observation tree. Ignore our own length probes, too.
  let mutations: MutationObserver | undefined, resize: ResizeObserver | undefined;
  let watching = false, measuring = false;
  function watch(on: boolean) {
    if (watching === on) return;
    watching = on;
    if (on) {
      mutations ??= new MutationObserver(records => {
        if (records.some(r => r.type !== "childList" || (r.addedNodes[0] !== probe && r.removedNodes[0] !== probe))) refresh();
      });
      mutations.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
      if (typeof ResizeObserver !== "undefined") resize ??= new ResizeObserver(refresh);
    } else {
      mutations?.disconnect();
      resize?.disconnect();
      observed.clear();
      cancelAnimationFrame(frame);
      frame = 0;
      paint([]);
      lengths = new WeakMap();
    }
    const listen = on ? "addEventListener" : "removeEventListener";
    window[listen]("scroll", schedule, true);
    for (const event of ["resize", "load", "transitionend", "animationend"]) window[listen](event, refresh, true);
    document.fonts?.[listen]("loadingdone", refresh);
    for (const query of queries) query?.[listen]("change", refresh);
  }
  function watchPointer(on: boolean) {
    if (measuring === on) return;
    measuring = on;
    if (on) {
      addEventListener("pointermove", move, { passive: true });
      addEventListener("click", pin, true);
    } else {
      removeEventListener("pointermove", move);
      removeEventListener("click", pin, true);
      cancelAnimationFrame(pointer);
      inspect.replaceChildren();
      pinned = undefined;
    }
  }

  const toggles: [keyof State, string, string][] = [["on", "Grid", "Ctrl+Alt+" + shortcut.replace(/^Key/, "")], ["vertical", "Columns", "Column lines"], ["baseline", "Rows", "Baseline rhythm"], ["audit", "Audit", "Mark every box: green on the columns, red off them"], ["sizes", "Sizes", "Add size, padding and margin to the audit labels"], ["measure", "Measure", "Size, padding, margin, gap and font under the pointer; Alt+click pins a box to measure from"]];
  const buttons = toggles.map(([key, label, title]) => {
    const button = document.createElement("button");
    button.textContent = label; button.title = title;
    button.onclick = () => set({ [key]: !state[key], ...(key !== "on" && !state.on ? { on: true } : {}), ...(key === "sizes" && !state.sizes ? { audit: true } : {}) });
    return button;
  });
  const select = document.createElement("select");
  select.title = "Number of columns";
  select.setAttribute("aria-label", select.title);
  select.onchange = () => set({ columns: Number(select.value), on: true });
  panel.append(buttons[0]!, select, ...buttons.slice(1));

  function show() {
    panel.toggleAttribute("data-off", !state.on);
    if (select.value !== String(state.columns)) {
      const choices = [...new Set([...divisions, state.columns])].sort((a, b) => a - b);
      select.replaceChildren(...choices.map(n => Object.assign(document.createElement("option"), { value: String(n), textContent: String(n), selected: n === state.columns })));
    }
    buttons.forEach((button, i) => button.setAttribute("aria-pressed", String(!!state[toggles[i]![0]])));
    if (!state.on || !state.audit) placed = [];
    watch(state.on);
    watchPointer(state.on && state.measure);
    refresh();
  }
  function set(patch: Partial<State>) {
    if (disposed || !(Object.keys(patch) as (keyof State)[]).some(k => state[k] !== patch[k])) return;
    state = { ...state, ...patch };
    try { localStorage.setItem(storageKey, JSON.stringify(state)); } catch { /* this visit only */ }
    show();
    options.onChange?.(state);
  }
  const key = (event: KeyboardEvent) => { if (event.ctrlKey && event.altKey && event.code === shortcut) { event.preventDefault(); set({ on: !state.on }); } };
  addEventListener("keydown", key);
  show();
  return {
    set, audit, refresh, state: () => state,
    dispose() {
      if (disposed) return;
      disposed = true;
      watch(false);
      watchPointer(false);
      placed = [];
      removeEventListener("keydown", key);
      host.remove();
    },
  };
}
