"use client";

import { useSyncExternalStore } from "react";

/**
 * The role a visitor picked for this browser session. It is a *view* preference
 * only: every on-chain permission is still decided by the escrow record, never
 * by this value.
 */
export type TrustflowRole = "client" | "freelancer";

const STORAGE_KEY = "trustflow:role";
const listeners = new Set<() => void>();

let role: TrustflowRole | undefined;
let hydrated = false;

function read(): TrustflowRole | undefined {
  if (hydrated || typeof window === "undefined") return role;
  hydrated = true;
  const stored = window.sessionStorage.getItem(STORAGE_KEY);
  if (stored === "client" || stored === "freelancer") role = stored;
  return role;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setTrustflowRole(next: TrustflowRole | undefined) {
  role = next;
  hydrated = true;
  if (typeof window !== "undefined") {
    if (next) window.sessionStorage.setItem(STORAGE_KEY, next);
    else window.sessionStorage.removeItem(STORAGE_KEY);
  }
  for (const listener of listeners) listener();
}

export function useTrustflowRole(
  serverRole?: TrustflowRole,
): TrustflowRole | undefined {
  const stored = useSyncExternalStore(
    subscribe,
    read,
    () => serverRole,
  );
  // A session role resolved on the server is authoritative; a stale
  // sessionStorage preference must not override it or trigger a redirect.
  return serverRole ?? stored;
}
