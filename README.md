# Design Grid

A development overlay for modular grids. It measures the real content boxes of your page, draws columns and
a baseline over them, and marks boxes whose edges miss the columns. No dependencies, any framework.

## Install

```sh
npm install --save-dev 'git+https://github.com/adsqx/design-grid.git'
```

Load it in development only, so it never reaches the production bundle:

```ts
if (import.meta.env.DEV) {
  void import('@adsq/design-grid').then(({ mountDesignGrid }) => mountDesignGrid({
    targets: [{ selector: 'main', gap: 'var(--space)' }, { selector: 'aside', columns: 4, gap: 12 }],
  }));
}
```

`Ctrl+Alt+G` toggles it. The panel in the corner sets the number of columns (2 to 24) and switches column
lines, rows and the audit. `?grid=12&baseline=1` opens a page with the grid on. Choices are remembered.

## Options

| Option | Default | |
|---|---|---|
| `targets` | `main` | Boxes to draw on: `selector`, own `columns`, own `gap` |
| `columns` | 12 | Starting number of columns |
| `divisions` | 2 3 4 6 8 12 16 24 | Choices in the panel |
| `gap` | 20 | Pixels, a CSS length or a custom property such as `var(--space)` |
| `baseline` | `{ unit: 8, lead: 3 }` | Thin line every 8 px, stronger every 24 px |
| `tolerance` | 1 | Pixels a box may be off before the audit marks it |
| `shortcut` | `KeyG` | Pressed with Ctrl+Alt |

`mountDesignGrid()` returns `{ set, state, audit, dispose }`. `audit()` lists the boxes that miss the grid with
the distance of each edge, so a browser test can assert that a page stays on it. The audit looks at boxes that
share a row in a flex or grid container spanning the target; text lines and toolbars are ignored.

Rows of 2, 3, 4 or 6 equal cards land on 12 columns only when every row uses the same gap. That is the usual
reason a page misses its grid, and the first thing to check.

## Cost

Nothing runs while the grid is off. While it is on, boxes are measured once per frame and the overlay is
redrawn only when a box moved. The overlay lives in a shadow root and does not change page styles.
