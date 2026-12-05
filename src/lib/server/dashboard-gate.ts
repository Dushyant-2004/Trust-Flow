import { redirect } from "next/navigation";
import type { DbRole } from "@/lib/server/roles";
import { getSession } from "@/lib/server/session";

/**
 * Server-side gate for the workspace routes. Both a verified email and a
 * verified wallet are required, and a session only opens the dashboard for the
 * role it verified. Runs on every request because `getSession` reads cookies.
 */
export async function requireVerifiedSession(role: DbRole) {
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
