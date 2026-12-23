import { onCleanup, onMount } from "solid-js";
import { mountDesignGrid, type DesignGrid, type GridOptions } from "./index.js";

/** Mount once in a Solid owner. The getter is for event handlers, not a reactive subscription. */
export function createDesignGrid(options?: GridOptions): () => DesignGrid | undefined {
  let grid: DesignGrid | undefined;
  onMount(() => { grid = mountDesignGrid(options); });
  onCleanup(() => {
    grid?.dispose();
    grid = undefined;
  });
  return () => grid;
}
