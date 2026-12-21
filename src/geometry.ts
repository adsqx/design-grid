/** Pure grid arithmetic: no DOM, so it can be tested and reused (canvas, PDF, node). */
export type Track = { start: number; end: number };

/** `count` equal columns with `gap` between them inside `width`. */
export function tracks(width: number, count: number, gap: number): Track[] {
  const size = (width - gap * (count - 1)) / count;
  if (!(size > 0)) return [];
  return Array.from({ length: count }, (_, i) => ({ start: i * (size + gap), end: i * (size + gap) + size }));
}

export type Fit = { from: number; to: number; left: number; right: number; fits: boolean };

/** How a box sits on the tracks: nearest first and last column (1-based) and the distance to their edges. */
export function fit(start: number, end: number, columns: readonly Track[], tolerance = 1): Fit | undefined {
  if (!columns.length) return;
  const nearest = (value: number, edge: keyof Track) =>
    columns.reduce((best, track, i) => Math.abs(track[edge] - value) < Math.abs(columns[best]![edge] - value) ? i : best, 0);
  const from = nearest(start, "start"), to = nearest(end, "end");
  const left = start - columns[from]!.start, right = end - columns[to]!.end;
  return { from: from + 1, to: to + 1, left, right, fits: Math.abs(left) <= tolerance && Math.abs(right) <= tolerance };
}
