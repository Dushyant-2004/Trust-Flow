"use client";

import { useSyncExternalStore } from "react";

/** Home page palette. Persisted per browser; the dashboard is unaffected. */
export type HomeTheme = "dark" | "light";

const STORAGE_KEY = "trustflow:home-theme";
const listeners = new Set<() => void>();

let theme: HomeTheme | undefined;
let hydrated = false;

function read(): HomeTheme {
  if (hydrated || typeof window === "undefined") return theme ?? "dark";
  hydrated = true;
  const stored = window.localStorage.getItem(STORAGE_KEY);
  theme = stored === "light" ? "light" : "dark";
  return theme;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function toggleHomeTheme() {
  theme = read() === "light" ? "dark" : "light";
  if (typeof window !== "undefined") {
    window.localStorage.setItem(STORAGE_KEY, theme);
  }
  for (const listener of listeners) listener();
}

export function useHomeTheme(): HomeTheme {
  return useSyncExternalStore(subscribe, read, () => "dark");
}
