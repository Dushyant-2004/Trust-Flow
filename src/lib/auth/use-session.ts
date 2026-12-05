"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchSession } from "@/lib/auth/client";

/** Server session for the onboarding flow and returning-user resume. */
export function useAuthSession() {
  return useQuery({
    queryKey: ["trustflow-auth-session"],
    queryFn: fetchSession,
    staleTime: 30_000,
    retry: 1,
  });
}
