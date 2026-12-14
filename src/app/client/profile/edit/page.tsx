import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { ClientProfileForm } from "@/components/profile/client-profile-form";
import { getClientProfile } from "@/lib/server/client-profiles";
import { requireSession } from "@/lib/server/dashboard-gate";

export const metadata = {
  title: "Edit client profile",
};

// The page reads the session cookie and the profile row.
export const instant = false;

export default async function EditClientProfilePage() {
  const session = await requireSession("client");
  const stored = await getClientProfile(session.email).catch(() => null);
  if (!stored) redirect("/client/profile/create");

  const initial = {
    username: stored.username,
    fullName: stored.fullName,
    avatarUrl: stored.avatarUrl,
    title: stored.title,
    bio: stored.bio,
    company: stored.company,
    industry: stored.industry,
    location: stored.location,
    websiteUrl: stored.websiteUrl,
    linkedinUrl: stored.linkedinUrl,
    updatedAt: stored.updatedAt,
  };

  return (
    <DashboardShell
      description="Update the identity freelancers see"
      title="Edit client profile"
    >
      <ClientProfileForm initial={initial} mode="edit" />
    </DashboardShell>
  );
}
