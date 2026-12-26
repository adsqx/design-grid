# Design Grid

A development overlay that checks a page against a column and baseline grid. It draws the columns on real content boxes, marks the cards that miss them and measures spacing. No runtime dependencies. One package, with optional lifecycle adapters for React, Angular and Solid.

## Install

```sh
npm install --save-dev 'git+https://github.com/adsqx/design-grid.git'
```

Framework peers are optional: npm does not install a framework your project does not already have.

## Use

Load it in development only. It needs a browser and `document.body`. With Vite:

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

**Ctrl+Alt+G** toggles the grid. `?grid=12&baseline=1` in the URL shows it on load. The panel sets the column count and switches:

- **Columns**, **Rows**: the guides.
- **Audit**: green boxes sit on the columns, red ones miss an edge, with the distance. **Sizes** adds size, padding and margin.
- **Measure**: box model, gap, columns and font under the pointer. **Alt+click** pins a box; point at another to see the distance.

The audit looks at grid and flex containers at least 90% as wide as the audited area. It skips small boxes and toolbars and the contents of cards (border, rounded fill or padding), and never reports a box that is alone in its row. If every card in a row misses by a similar amount, check `gap` first.

## Framework adapters

Render one of these in a development-only component. Options are read at mount; to change targets, remount the component. The returned getter is not reactive and gives `undefined` until the browser has mounted. Nothing runs during server rendering.

```tsx
// React 17+
import { useDesignGrid } from '@adsq/design-grid/react';

export function LayoutTools() {
  const grid = useDesignGrid({ gap: 16 });
  return <button onClick={() => grid()?.set({ on: true, audit: true })}>Check layout</button>;
}
```

```ts
// Angular 17+, zoneless or zone.js
import { Component } from '@angular/core';
import { injectDesignGrid } from '@adsq/design-grid/angular';

@Component({ selector: 'app-layout-tools', template: '<button (click)="check()">Check layout</button>' })
export class LayoutTools {
  private readonly grid = injectDesignGrid({ gap: 16 });
  check() { this.grid()?.set({ on: true, audit: true }); }
}
```

```tsx
// Solid 1.8+ and 2
import { createDesignGrid } from '@adsq/design-grid/solid';

export function LayoutTools() {
  const grid = createDesignGrid({ gap: 16 });
  return <button onClick={() => grid()?.set({ on: true, audit: true })}>Check layout</button>;
}
```

## Driving it from another tool

An editor can mount the overlay without its toolbar and toggle and stay in sync with the keyboard shortcut:

```ts
const grid = mountDesignGrid({ panel: false, onChange: state => editor.showGridState(state) });
grid.set({ on: true, audit: true });
```

The overlay never takes pointer events away from the page, except on its own panel. While Measure is on, it handles Alt+click; a `window` capture listener that was added earlier and calls `preventDefault()` keeps that click.

With the panel, `panelInset` keeps it clear of a sticky header or a docked sidebar:

```ts
mountDesignGrid({ panelInset: { top: 'var(--header-height)', left: 320 } });
```

## API

| Method | Behavior |
|---|---|
| `set(patch)` | Changes any of `on`, `columns`, `vertical`, `baseline`, `audit`, `sizes`, `measure`. |
| `state()` | The current state. |
| `audit()` | Measures now, also with the overlay off: `element`, `target`, `from`, `to` (1-based columns), `left`, `right` (signed offsets), `fits`. |
| `refresh()` | Redraws after a change the overlay cannot observe, such as an edit of an adopted stylesheet. |
| `dispose()` | Removes the overlay and every listener. |

`tracks(width, count, gap)` and `fit(start, end, tracks, tolerance?)` are pure and also run in Node.

| Option | Default | Meaning |
|---|---|---|
| `targets` | `[{ selector: 'main' }]` | Boxes that carry a grid. Each may set `columns`, `gap`, a horizontal `inset`, `areas` to audit and a `media` query. |
| `columns` | 12 | Initial number of columns |
| `divisions` | 2, 3, 4, 6, 8, 12, 16, 24 | Choices in the panel |
| `gap` | 20 | Pixels, CSS length or `var(--name)` |
| `baseline` | `{ unit: 8, lead: 3 }` | A line every 8 px, stronger every third |
| `tolerance` | 1 | Allowed error in CSS pixels |
| `shortcut` | `KeyG` | Key code pressed with Ctrl+Alt |
| `storageKey` | `design-grid` | Local storage key for the state |
| `live` | `false` | Follow continuous motion on every frame |
| `panel` | `true` | `false` mounts no toolbar or toggle |
| `panelInset` | none | `{ top, right, bottom, left }` the panel leaves free; numbers are pixels |
| `onChange` | none | Receives the state after a change from `set()`, the panel or the shortcut |

The overlay draws again only after layout changes, DOM mutations, scrolling and resizing, at most once per frame. Use `live: true` for motion that fires no event.

## Size

Bytes, esbuild 0.28.2, ES2022, minified, gzip -9, framework external. **Initial** is what loads with the entry when the bundler splits code; the **Measure chunk** loads the first time Measure is switched on.

| Entry | Initial | Initial gzip | Measure chunk gzip |
|---|---:|---:|---:|
| Core | 10,958 | 5,314 | 1,748 |
| React with core | 11,148 | 5,391 | 1,748 |
| Angular with core | 11,317 | 5,478 | 1,748 |
| Solid with core | 11,121 | 5,395 | 1,748 |

Without code splitting the core is one file of 14,682 bytes, 6,496 gzip.

Other grid overlays on npm, bundled the same way. They draw columns from their configuration; none of them audits or measures the page's boxes.

| Package | Gzip bytes | Also has |
|---|---:|---|
| `grid-debug-overlay` 1.0.7 | 1,556 | toggle button |
| `react-grid-overlay` 1.0.3 (React 16 only) | 2,206 | rows, settings box |
| Design Grid, initial | 5,314 | audit, panel (measure: +1,748) |
| `@layout-lib/core` 0.3.0 | 5,978 | breakpoints, settings panel, themes, CSS export |
| `grid-overlay` 1.3.0 | 10,142 | breakpoints, draggable control |

If you only need column lines, the first two are much smaller. With Measure loaded, Design Grid (7,062 in two files) is larger than `@layout-lib/core`.

## Speed

`audit()` on 1,000 cards, 125 of them shifted off the grid. Chromium 159.0.8154.112 headless, 1280×800, Node 22.24.0, 5 warm-ups and 30 timed calls; medians of three runs. Idle reads are `getBoundingClientRect()` calls on the cards over 24 frames with nothing changing. `54859b9` is the last version that polled.

| Build | Median | p95 | Idle reads |
|---|---:|---:|---:|
| `54859b9` | 23.6 ms | 50.4 ms | 25,025 |
| Current | 2.05 ms | 5.7 ms | 0 |

Timings depend on the machine and the DOM.

## Develop and reproduce

Node 22.18 or newer. Set `CHROMIUM_PATH` to use an installed Chromium, or run `npx playwright install chromium`.

```sh
npm ci
npm test
npm run test:browser
npm run bench:size -- --compare
npm run bench:compare              # other packages from npm
npm run bench -- --compare
npm run bench:browser -- --compare # the same benchmark as a page on http://127.0.0.1:4173
```

`--compare` builds commit `54859b9` from the local Git history.

The adapters were checked with production builds and server rendering with hydration on React 17.0.2, 18.3.1 and 19.3.1, Angular 17.3.12, 19.2.25 and 22.3.4 (with and without zone.js) and Solid 1.9.21 and 2.0.6. The repository tests run React 19.2, Angular 20.3, Solid 1.9 and an app on Solid 2.0.6 (development and production builds, hydration).
