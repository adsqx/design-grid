# Design Grid

Inspect a page’s content boxes against a modular grid. Draw column guides and baseline rows, measure spacing, and check which cards miss a column edge. The core has no runtime dependencies. React, Angular and Solid each have an optional lifecycle adapter.

## Try it locally

From a repository checkout with Node 24, run the following commands.

```sh
npm ci
npm run bench:browser
```

Open [the alignment lab](http://127.0.0.1:4173). Pick 128, 1,000 or 4,000 cards and run the benchmark. Every eighth card starting with the first is deliberately shifted 3 px. Turn on **Columns** to inspect the tracks, then **Sizes** to see spacing.

## Install

```sh
npm install --save-dev 'git+https://github.com/adsqx/design-grid.git'
```

Load the overlay only in development. Call `mountDesignGrid` in the browser after the document body exists. This example uses Vite.

```ts
if (import.meta.env.DEV) {
  const { mountDesignGrid } = await import('@adsq/design-grid');
  const grid = mountDesignGrid({
    targets: [
      { selector: 'main', gap: 'var(--space)' },
      { selector: 'aside', columns: 4, gap: 12 },
    ],
  });
  import.meta.hot?.dispose(() => grid.dispose());
}
```

To audit several regions against the same page grid, use a shared target.

```ts
const grid = mountDesignGrid({
  columns: 20,
  targets: [{ selector: '.shell', gap: 'var(--gap)', inset: 'var(--page-pad)', areas: 'main, aside' }],
});
grid.set({ on: true, audit: true });
const misses = grid.audit().filter(box => !box.fits);
console.table(misses.map(({ element, left, right }) => ({ element, left, right })));
```

## Framework adapters

Use **one** adapter in a development-only component. Each reads its options at mount and returns a getter for event handlers. It returns `undefined` before browser mount and after cleanup. The getter is nonreactive. Changing an inline options object during a React render leaves the same overlay in place. Use `grid()?.set(...)` to change panel state.

### React 18 or 19

```tsx
import { useDesignGrid } from '@adsq/design-grid/react';

export function LayoutTools() {
  const grid = useDesignGrid({ gap: 16 });
  return <button onClick={() => grid()?.set({ on: true, audit: true })}>Check layout</button>;
}
```

### Angular 20–22

Call the helper in the component’s injection context. It mounts after the first browser render, outside Angular’s zone, and cleans up with the component.

```ts
import { Component } from '@angular/core';
import { injectDesignGrid } from '@adsq/design-grid/angular';

@Component({
  selector: 'app-layout-tools',
  template: '<button (click)="check()">Check layout</button>',
})
export class LayoutTools {
  private readonly grid = injectDesignGrid({ gap: 16 });
  check() { this.grid()?.set({ on: true, audit: true }); }
}
```

### Solid 1.8+

```tsx
import { createDesignGrid } from '@adsq/design-grid/solid';

export function LayoutTools() {
  const grid = createDesignGrid({ gap: 16 });
  return <button onClick={() => grid()?.set({ on: true, audit: true })}>Check layout</button>;
}
```

## Overlay controls and API

**Ctrl+Alt+G** toggles the grid. The panel sets the column count and switches **Columns**, **Rows**, **Audit**, **Sizes** and **Measure**. Open a page with `?grid=12&baseline=1` to show guides immediately. The panel remembers choices in local storage when available.

**Audit** marks aligned boxes in green and reports each misaligned edge in red. Rows of 2, 3, 4 or 6 equal cards fit 12 tracks when the gaps match. Check the gap first if all cards in a row miss by similar amounts.

The audit checks grid and flex containers spanning at least 90% of the audited area. It skips small text boxes and toolbars, ignores the contents of cards with their own border, rounded fill or padding, and never flags a solitary box in a row as a miss. **Sizes** adds width, height, padding and margin to the labels.

**Measure** shows the box under the pointer, including padding, margin, gap, columns, font and radius. **Alt+click** pins a box. Point to another box to see the distance between them.

| Method | Behavior |
|---|---|
| `set(patch)` | Changes any of `on`, `columns`, `vertical`, `baseline`, `audit`, `sizes`, `measure`. Repeated identical settings do no work. |
| `state()` | Reads the current panel state. |
| `audit()` | Measures synchronously, even with guides off. Each placement includes `element`, `target`, 1-based `from` and `to`, signed `left` and `right` offsets and `fits`. |
| `refresh()` | Redraws after a change the overlay cannot observe, such as an edit of an adopted stylesheet. |
| `dispose()` | Removes the overlay, listeners, observers and pending frames. Safe to repeat. |

The pure `tracks(width, count, gap)` and `fit(start, end, tracks, tolerance?)` exports also work in Node.

| Option | Default | Meaning |
|---|---|---|
| `targets` | `[{ selector: 'main' }]` | Each target can override `columns` and `gap`, add a horizontal `inset`, scope the audit with `areas`, or specify a `media` query. |
| `columns` | 12 | Initial number of columns |
| `divisions` | 2, 3, 4, 6, 8, 12, 16, 24 | Choices in the panel |
| `gap` | 20 | Pixels, CSS length or custom property such as `var(--space)` |
| `baseline` | `{ unit: 8, lead: 3 }` | Thin line every 8 px, stronger every 24 px |
| `tolerance` | 1 | Allowed error in CSS pixels |
| `shortcut` | `KeyG` | Keyboard code pressed with Ctrl+Alt |
| `storageKey` | `design-grid` | Local storage key for panel state |
| `live` | `false` | Track continuous motion on every frame, including CSS transforms |
| `panel` | `true` | `false` mounts no toolbar or toggle; drive the overlay with `set()` |
| `panelInset` | none | `{ top, right, bottom, left }` the panel leaves free, in pixels or CSS lengths such as `var(--header-height)` |
| `onChange` | none | Called with the new state after a change from `set()`, the panel or the shortcut |

## Rendering cost

While hidden, the overlay keeps its toggle available and stops observing the page. When visible, layout changes, DOM mutations, scrolling, media queries and resize events schedule work at most once per frame. The overlay reuses the measured rectangles during an audit and keeps unchanged nodes in a shadow root. Row matching uses a lazy index of 2 px vertical bands, including neighbors across a band boundary.

The default mode sleeps when the page settles. For animations, CSSOM edits or other position changes that emit no observed event, opt into `live: true`. This continuously updates positions and refreshes the audit at least every 400 ms while frames are available.

## Reproduce the measurements

```sh
npm test
npx playwright install chromium
npm run test:browser
npm run bench
npm run bench:size
```

Set `CHROMIUM_PATH` to use an existing Chromium executable for the CLI and browser tests. Add `-- --compare` to any benchmark command to build the historical revision with the same esbuild settings. This requires commit `54859b9` in local Git history. The benchmark never switches branches.

```sh
npm run bench -- --compare
npm run bench:browser -- --compare
npm run bench:size -- --compare
```

### Sample results

Chromium 158.0.8127.0 headless, 1280 × 800, Node 24.24.0, minified ES2022 bundles. The same 1,000-card grid in both builds produced 875 aligned placements and 125 misses. Each run checked placements, counted fixture `getBoundingClientRect()` calls over 24 idle frames, removed the counter, warmed up five times and timed 30 synchronous `audit()` calls. Each cell below reports the median of three runs.

| Build | Median audit | p95 audit | Idle reads |
|---|---:|---:|---:|
| `54859b9` | 40.85 ms | 82.5 ms | 25,025 |
| Current | 5.50 ms | 11.2 ms | 0 |

The measured median audit took about 7.4× less time on this fixture. Timings depend on the DOM, machine load and browser. Idle read counts for the historical build also depend on how often its 400 ms timer fires.

| Entry | Minified bytes | Gzip bytes |
|---|---:|---:|
| Core at `54859b9` | 11,865 | 5,012 |
| Core | 13,748 | 6,082 |
| React with core | 13,940 | 6,163 |
| Angular with core | 13,954 | 6,197 |
| Solid with core | 13,864 | 6,136 |

Size measurements use esbuild 0.28.2, ESM, gzip level 9 and external framework peers. The current core adds 1,070 gzip bytes for event-driven scheduling, responsive controls and the audit changes. The test tools and framework packages are development dependencies.
