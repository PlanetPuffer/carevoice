import { useSyncExternalStore } from "react";

/** Tracks a CSS media query. Without matchMedia (tests, old browsers) it reports a match. */
export function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia?.(query);
      list?.addEventListener("change", onChange);
      return () => list?.removeEventListener("change", onChange);
    },
    () => window.matchMedia?.(query).matches ?? true,
  );
}
