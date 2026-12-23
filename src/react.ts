import { useCallback, useEffect, useRef } from "react";
import { mountDesignGrid, type DesignGrid, type GridOptions } from "./index.js";

/** Reads options on mount. Call the returned getter from effects or event handlers. */
export function useDesignGrid(options?: GridOptions): () => DesignGrid | undefined {
  const initial = useRef(options);
  const grid = useRef<DesignGrid | undefined>(undefined);
  useEffect(() => {
    grid.current = mountDesignGrid(initial.current);
    return () => {
      grid.current?.dispose();
      grid.current = undefined;
    };
  }, []);
  return useCallback(() => grid.current, []);
}
