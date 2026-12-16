import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { ClientProfileForm } from "@/components/profile/client-profile-form";
import { getClientProfile } from "@/lib/server/client-profiles";
import { requireSession } from "@/lib/server/dashboard-gate";

export const metadata = {
  title: "Create client profile",
};

// The page reads the session cookie and the profile row.
export const instant = false;

export default async function CreateClientProfilePage() {
  const session = await requireSession("client");
  // Same rule as the read view: an outage must not present "create profile" to
  // a client who already has one and send them back and forth.
  const existing = await getClientProfile(session.email);
  if (existing) redirect("/client/profile");

  return (
    <DashboardShell
      description="Your public identity for chat requests and deal negotiation"
      title="Create your client profile"
    >
      <ClientProfileForm initial={null} mode="create" />
    </DashboardShell>
  );
}
