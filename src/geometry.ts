/** Pure grid arithmetic: no DOM, so it can be tested and reused (canvas, PDF, node). */
export type Track = { start: number; end: number };

/** `count` equal columns with `gap` between them inside `width`. */
export function tracks(width: number, count: number, gap: number): Track[] {
  if (!Number.isInteger(count) || count < 1) return [];
  const size = (width - gap * (count - 1)) / count;
  if (!(size > 0)) return [];
  return Array.from({ length: count }, (_, i) => ({ start: i * (size + gap), end: i * (size + gap) + size }));
}

export type Fit = { from: number; to: number; left: number; right: number; fits: boolean };

/** How a box sits on the tracks: nearest first and last column (1-based) and the distance to their edges. */
export function fit(start: number, end: number, columns: readonly Track[], tolerance = 1): Fit | undefined {
  if (!columns.length) return;
  let from = 0, to = 0;
  let left = start - columns[0]!.start, right = end - columns[0]!.end;
  for (let i = 1; i < columns.length; i++) {
    const a = start - columns[i]!.start, b = end - columns[i]!.end;
    if (Math.abs(a) < Math.abs(left)) { from = i; left = a; }
    if (Math.abs(b) < Math.abs(right)) { to = i; right = b; }
  }
  return { from: from + 1, to: to + 1, left, right, fits: Math.abs(left) <= tolerance && Math.abs(right) <= tolerance };
}
