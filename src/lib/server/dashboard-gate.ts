import { redirect } from "next/navigation";
import { getClientProfile } from "@/lib/server/client-profiles";
import { isBackendConfigured } from "@/lib/server/mongo";
import type { DbRole } from "@/lib/server/roles";
import { getSession } from "@/lib/server/session";

/**
 * Session gate without onboarding side effects. Both a verified email and a
 * verified wallet are required, and a session only opens the workspace for the
 * role it verified. Runs on every request because `getSession` reads cookies.
 */
export async function requireSession(role: DbRole) {
  const session = await getSession();

  if (!session || !session.wallet || !session.walletVerifiedAt) {
    redirect("/signin");
  }

  // A role outside the supported pair can only come from a corrupted record.
  if (session.role !== "client" && session.role !== "freelancer") {
    redirect("/signin");
  }

  if (session.role !== role) {
    redirect(session.role === "freelancer" ? "/freelancer" : "/dashboard");
  }

  return session;
}

/**
 * Workspace gate used by the client dashboard: a client without a public
 * profile is sent to onboarding first, so chat requests and deals always have
 * an identity to show. Freelancers keep their existing optional profile flow.
 * The profile pages themselves use `requireSession` to avoid a redirect loop.
 */
export async function requireVerifiedSession(role: DbRole) {
  const session = await requireSession(role);

  if (session.role === "client" && isBackendConfigured()) {
    // A lookup outage must not lock the client out of the whole workspace, and
    // must not be mistaken for "no profile": onboarding sends an existing
    // client straight back here, which turns a flaky read into a redirect loop.
    // Only a confirmed missing profile redirects to onboarding.
    let profile: Awaited<ReturnType<typeof getClientProfile>> | undefined;
    try {
      profile = await getClientProfile(session.email);
    } catch {
      return session;
    }
    if (!profile) redirect("/client/profile/create");
  }

  return session;
}
