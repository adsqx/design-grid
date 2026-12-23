# Design Grid

A development overlay for modular grids. It measures the real content boxes of your page, draws columns and
a baseline over them, and marks every box as on or off the grid. No dependencies, any framework.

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

For one grid across the whole window, target the page shell and audit its regions:

```ts
mountDesignGrid({ columns: 20, targets: [{ selector: '.shell', gap: 'var(--gap)', inset: 'var(--page-pad)', areas: 'main, aside' }] });
```

`Ctrl+Alt+G` toggles it. The panel in the corner sets the number of columns (2 to 24) and switches column
lines, rows, the audit and measuring. `?grid=12&baseline=1` opens a page with the grid on. Choices are remembered.

## Options

| Option | Default | |
|---|---|---|
| `targets` | `main` | Boxes to draw on: `selector`, own `columns`, `gap`, `inset` (page margin), `areas` (selector of the parts to audit) and `media` (use this target only while the query matches, e.g. four columns on phones) |
| `columns` | 12 | Starting number of columns |
| `divisions` | 2 3 4 6 8 12 16 24 | Choices in the panel |
| `gap` | 20 | Pixels, a CSS length or a custom property such as `var(--space)` |
| `baseline` | `{ unit: 8, lead: 3 }` | Thin line every 8 px, stronger every 24 px |
| `tolerance` | 1 | Pixels a box may be off before the audit marks it |
| `shortcut` | `KeyG` | Pressed with Ctrl+Alt |

The audit marks every laid out box: green with the columns it spans, red with the distance of each edge when it
misses. Text lines and toolbars are ignored, a box alone in its row is never marked red, and neither is the content
of a card (a box with a border, a rounded fill or padding): it follows the card.

**Sizes** adds width, height, padding and margin to every audit label at once; without it labels show only columns.

**Measure** shows the box under the pointer: size, padding (green), margin (orange), gap, columns, font and radius.
`Alt+click` pins a box; the distance from it to the next one you point at is drawn between them.

`mountDesignGrid()` returns `{ set, state, audit, dispose }`. `audit()` lists the same boxes, so a browser test can
assert that a page stays on its grid: `audit().filter(box => !box.fits)`.

Rows of 2, 3, 4 or 6 equal cards land on 12 columns only when every row uses the same gap. That is the usual
reason a page misses its grid, and the first thing to check.

## Cost

Nothing runs while the grid is off. While it is on, boxes are measured once per frame and the overlay is
redrawn only when a box moved. The overlay lives in a shadow root and does not change page styles.
