/**
 * React hooks for Ciclo state. Separated from store.tsx so that file exports only components
 * (CicloProvider), satisfying the react/only-export-components Fast Refresh rule.
 */
import { useCallback, useContext, useEffect, useState } from "react";
import { CicloContext } from "./context";

export function useCiclo() {
  const ctx = useContext(CicloContext);
  if (!ctx) throw new Error("useCiclo outside CicloProvider");
  return ctx;
}

/** Re-renders every `ms` while mounted (live ride / charge timers). */
export function useNow(ms = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  const tick = useCallback(() => setNow(Date.now()), []);
  useEffect(() => {
    const t = setInterval(tick, ms);
    return () => clearInterval(t);
  }, [ms, tick]);
  return now;
}
