/**
 * Ciclo React context instance — kept in its own file so store.tsx exports only components
 * and satisfies the react/only-export-components Fast Refresh rule.
 */
import { createContext } from "react";
import type { Ctx } from "./store";

export const CicloContext = createContext<Ctx | null>(null);
