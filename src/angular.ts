import { afterNextRender, DestroyRef, inject, NgZone } from "@angular/core";
import { mountDesignGrid, type DesignGrid, type GridOptions } from "./index.js";

/** Call in a component's injection context. No browser work during server rendering. */
export function injectDesignGrid(options?: GridOptions): () => DesignGrid | undefined {
  const zone = inject(NgZone);
  let grid: DesignGrid | undefined;
  afterNextRender(() => {
    zone.runOutsideAngular(() => { grid = mountDesignGrid(options); });
  });
  inject(DestroyRef).onDestroy(() => {
    grid?.dispose();
    grid = undefined;
  });
  return () => grid;
}
