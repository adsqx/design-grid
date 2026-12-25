import { afterNextRender, DestroyRef, inject, NgZone } from "@angular/core";
import { mountDesignGrid, type DesignGrid, type GridOptions } from "./index.js";

/** Call in a component's injection context. No browser work during server rendering. */
export function injectDesignGrid(options?: GridOptions): () => DesignGrid | undefined {
  const zone = inject(NgZone);
  let grid: DesignGrid | undefined;
  afterNextRender(() => {
    zone.runOutsideAngular(() => {
      const onChange = options?.onChange;
      const mounted = mountDesignGrid(onChange ? { ...options, onChange: state => zone.run(() => onChange.call(options, state)) } : options);
      // Listeners and frames started here must not run change detection on every pointer move.
      grid = {
        ...mounted,
        set: patch => zone.runOutsideAngular(() => mounted.set(patch)),
        refresh: () => zone.runOutsideAngular(mounted.refresh),
      };
    });
  });
  inject(DestroyRef).onDestroy(() => {
    grid?.dispose();
    grid = undefined;
  });
  return () => grid;
}
