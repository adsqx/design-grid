import { createEffect, onCleanup, untrack } from "solid-js";
import { mountDesignGrid, type DesignGrid, type GridOptions } from "./index.js";

/** Mount once in a Solid owner. The getter is for event handlers, not a reactive subscription. */
export function createDesignGrid(options?: GridOptions): () => DesignGrid | undefined {
  let grid: DesignGrid | undefined;
  const start = () => { grid ??= untrack(() => mountDesignGrid(options)); };
  // One call for Solid 1 and 2, which share no mount hook. Solid 1 passes the second argument to the
  // first as its initial value; Solid 2 calls the second as the effect. Neither mounts on the server.
  (createEffect as (compute: (initial?: unknown) => void, effect: () => void) => void)(
    initial => { if (initial === start) start(); },
    start,
  );
  onCleanup(() => {
    grid?.dispose();
    grid = undefined;
  });
  return () => grid;
}
