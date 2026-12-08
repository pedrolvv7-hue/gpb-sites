"use client";
import { createContext, useContext } from "react";
const Ctx = createContext<Set<string>>(new Set());
export function AssetsProvider({ list, children }: { list: string[]; children: React.ReactNode }) {
  return <Ctx.Provider value={new Set(list)}>{children}</Ctx.Provider>;
}
export const useHasImage = (src: string) => useContext(Ctx).has(src);
