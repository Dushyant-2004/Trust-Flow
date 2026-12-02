"use client";

import type { ReactNode } from "react";
import { useHomeTheme } from "@/lib/use-home-theme";

/** Wraps the landing page so every section can follow the light/dark toggle. */
export function HomeTheme({ children }: { children: ReactNode }) {
  const theme = useHomeTheme();
  return (
    <main className="w-full" data-home-theme={theme}>
      {children}
    </main>
  );
}
