import { fetchClientProfile } from "@/lib/client-profile-client";
import { fetchFreelancerProfile } from "@/lib/freelancer-profile-client";
import type { TrustflowRole } from "@/lib/web3/use-trustflow-role";

/**
 * The page a verified account lands on after sign-up: existing profiles go to
 * their dashboard, while new accounts set up a profile first.
 */
export async function resolvePostAuthPath(role: TrustflowRole) {
  if (role === "freelancer") {
    try {
      return (await fetchFreelancerProfile()) ? "/freelancer" : "/freelancer/profile";
    } catch {
      return "/freelancer/profile";
    }
  }

  try {
    return (await fetchClientProfile()) ? "/dashboard" : "/client/profile/create";
  } catch {
    return "/client/profile/create";
  }
}
