import { fit, tracks, type Fit } from "./geometry.js";
export { fit, tracks, type Fit, type Track } from "./geometry.js";

export type GridTarget = {
  /** The box the grid belongs to: its content area, without padding. */
  selector: string;
  /** Fixed number of columns here; otherwise the one chosen in the panel. */
  columns?: number;
  /** Pixels, or a CSS length / custom property read on the target ("var(--gap)"). */
  gap?: number | string;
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
export type Miss = Fit & { element: Element; target: string };
export type DesignGrid = {
  set(patch: Partial<State>): void;
  state(): Readonly<State>;
  /** Boxes in multi-column rows whose edges miss the columns. */
  audit(): Miss[];
  dispose(): void;
};
type State = { on: boolean; columns: number; vertical: boolean; baseline: boolean; audit: boolean };

const css = `
:host{all:initial}
.box{position:fixed;overflow:hidden;pointer-events:none;box-sizing:border-box}
.col{position:absolute;inset-block:0;background:rgb(255 105 180/.13);border-inline:1px solid rgb(255 105 180/.45)}
.col span{position:absolute;top:3px;left:4px;font:9px/1 ui-monospace,monospace;color:rgb(255 105 180/.95)}
.rows{position:absolute;inset:0}
.miss{position:fixed;pointer-events:none;box-sizing:border-box;outline:1.5px solid #ff3b30;outline-offset:-1px}
.miss span{position:absolute;left:0;top:0;padding:2px 5px;background:#ff3b30;color:#fff;font:10px/1.2 ui-monospace,monospace;white-space:nowrap}
.panel{position:fixed;left:12px;bottom:12px;display:flex;gap:4px;align-items:center;padding:5px;border-radius:12px;background:#0d0e11ee;box-shadow:0 10px 30px #0008;font:600 10px/1 system-ui;color:#fff;pointer-events:auto}
button,select{all:unset;box-sizing:border-box;padding:7px 9px;border-radius:8px;background:#ffffff1a;cursor:pointer;letter-spacing:.06em}
button[aria-pressed=true]{background:#d4ff00;color:#000}
button:focus-visible,select:focus-visible{outline:2px solid #d4ff00}
option{color:#000}`;

/** Mounts the overlay. Load it in development only, see the README; it adds nothing to the page itself. */
export function mountDesignGrid(options: GridOptions = {}): DesignGrid {
  const { divisions = [2, 3, 4, 6, 8, 12, 16, 24], baseline = { unit: 8, lead: 3 }, tolerance = 1, shortcut = "KeyG", storageKey = "design-grid" } = options;
  const targets = options.targets?.length ? options.targets : [{ selector: "main" }];
  const url = new URLSearchParams(location.search), asked = Number(url.get("grid"));
  let state: State = { on: false, columns: options.columns ?? 12, vertical: true, baseline: false, audit: false };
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
  function gapOf(element: Element, target: GridTarget) {
    const gap = target.gap ?? options.gap ?? 20;
    if (typeof gap === "number") return gap;
    probe.style.cssText = `position:absolute;visibility:hidden;width:${gap}`;
    element.append(probe);
    const width = probe.getBoundingClientRect().width;
    probe.remove();
    return width;
  }
  type Box = { target: GridTarget; element: Element; left: number; top: number; width: number; height: number; gap: number; count: number };
  const gaps = new Map<Element, { width: number; gap: number }>();
  function boxes(): Box[] {
    return targets.flatMap(target => [...document.querySelectorAll(target.selector)].map(element => {
      const rect = element.getBoundingClientRect(), look = getComputedStyle(element), n = parseFloat;
      const left = rect.left + n(look.paddingLeft) + n(look.borderLeftWidth), top = rect.top + n(look.paddingTop) + n(look.borderTopWidth);
      const width = rect.width - n(look.paddingLeft) - n(look.paddingRight) - n(look.borderLeftWidth) - n(look.borderRightWidth);
      const height = rect.height - n(look.paddingTop) - n(look.paddingBottom) - n(look.borderTopWidth) - n(look.borderBottomWidth);
      let known = gaps.get(element);
      if (known?.width !== innerWidth) gaps.set(element, known = { width: innerWidth, gap: gapOf(element, target) });
      return { target, element, left, top, width, height, gap: known.gap, count: target.columns ?? state.columns };
    }).filter(box => box.width > 0 && box.height > 0));
  }

  function audit(): Miss[] {
    const out: Miss[] = [];
    for (const box of boxes()) {
      const columns = tracks(box.width, box.count, box.gap);
      for (const parent of box.element.querySelectorAll("*")) {
        const display = getComputedStyle(parent).display;
        if (parent.children.length < 2 || !/grid|flex/.test(display) || parent.clientWidth < box.width * .9) continue;
        const items = [...parent.children].map(element => ({ element, rect: element.getBoundingClientRect() })).filter(item => item.rect.width >= 64);
        for (const { element, rect } of items) {
          // Only boxes that share a row are columns; text lines and toolbars are not.
          if (!items.some(other => other.element !== element && Math.abs(other.rect.top - rect.top) < 2 && other.rect.height > 40) || rect.height <= 40) continue;
          const result = fit(rect.left - box.left, rect.right - box.left, columns, tolerance);
          if (result && !result.fits) out.push({ ...result, element, target: box.target.selector });
        }
      }
    }
    return out;
  }

  const div = (className: string, look: string) => { const el = document.createElement("div"); el.className = className; el.style.cssText = look; return el; };
  const px = (value: number) => Math.round(value * 100) / 100 + "px";
  let drawn = "", frame = 0, checked = 0, misses: Miss[] = [];
  function draw(now: number) {
    frame = requestAnimationFrame(draw);
    const list = boxes();
    if (state.audit && now - checked > 400) { checked = now; misses = audit(); }
    const marks = state.audit ? misses.map(miss => ({ miss, rect: miss.element.getBoundingClientRect() })) : [];
    const next = JSON.stringify([state, list.map(b => [b.left, b.top, b.width, b.height, b.gap, b.count]), marks.map(m => [m.rect.x, m.rect.y, m.rect.width, m.rect.height])]);
    if (next === drawn) return;
    drawn = next;
    layer.replaceChildren(...list.map(box => {
      const el = div("box", `left:${px(box.left)};top:${px(box.top)};width:${px(box.width)};height:${px(box.height)}`);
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
    }), ...marks.map(({ miss, rect }) => {
      const el = div("miss", `left:${px(rect.left)};top:${px(rect.top)};width:${px(rect.width)};height:${px(rect.height)}`), label = document.createElement("span");
      label.textContent = `${miss.from}-${miss.to}  L ${miss.left.toFixed(1)}  R ${miss.right.toFixed(1)}`;
      el.append(label);
      return el;
    }));
  }

  const toggles: [keyof State, string, string][] = [["on", "Grid", "Ctrl+Alt+G"], ["vertical", "Columns", "Column lines"], ["baseline", "Rows", "Baseline rhythm"], ["audit", "Audit", "Mark boxes that miss the columns"]];
  const buttons = toggles.map(([key, label, title]) => {
    const button = document.createElement("button");
    button.textContent = label; button.title = title;
    button.onclick = () => set({ [key]: !state[key], ...(key !== "on" && !state.on ? { on: true } : {}) });
    return button;
  });
  const select = document.createElement("select");
  select.title = "Number of columns";
  select.onchange = () => set({ columns: Number(select.value), on: true });
  panel.append(buttons[0]!, select, ...buttons.slice(1));

  function show() {
    const options = [...new Set([...divisions, state.columns])].sort((a, b) => a - b);
    select.replaceChildren(...options.map(n => Object.assign(document.createElement("option"), { value: String(n), textContent: String(n), selected: n === state.columns })));
    buttons.forEach((button, i) => button.setAttribute("aria-pressed", String(!!state[toggles[i]![0]])));
    cancelAnimationFrame(frame);
    drawn = ""; checked = 0;
    // Nothing runs while the grid is off.
    if (state.on) frame = requestAnimationFrame(draw); else layer.replaceChildren();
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
    dispose() { cancelAnimationFrame(frame); removeEventListener("keydown", key); host.remove(); },
  };
}
