"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchSession } from "@/lib/auth/client";

export const AUTH_SESSION_QUERY_KEY = ["trustflow-auth-session"] as const;

/** Server session for the onboarding flow and returning-user resume. */
export function useAuthSession() {
  return useQuery({
    queryKey: AUTH_SESSION_QUERY_KEY,
    queryFn: fetchSession,
    staleTime: 30_000,
    retry: 1,
  });
}
