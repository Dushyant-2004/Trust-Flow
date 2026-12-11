import { DashboardShell } from "@/components/layout/dashboard-shell";
import { FreelancerProfileScreen } from "@/components/profile/freelancer-profile-screen";
import { requireVerifiedSession } from "@/lib/server/dashboard-gate";
import { getFreelancerProfile } from "@/lib/server/freelancer-profiles";

export const metadata = {
  title: "Freelancer profile",
};

// The page reads the session cookie and the profile row, so it cannot prerender.
export const instant = false;

export default async function FreelancerProfilePage() {
  const session = await requireVerifiedSession("freelancer");
  const stored = await getFreelancerProfile(session.email);

  const initialProfile = stored
    ? {
        username: stored.username,
        avatarUrl: stored.avatarUrl,
        title: stored.title,
        skills: stored.skills,
        bio: stored.bio,
        rateType: stored.rateType,
        rateAmount: stored.rateAmount,
        portfolioUrl: stored.portfolioUrl,
        githubUrl: stored.githubUrl,
        updatedAt: stored.updatedAt,
      }
    : null;

  return (
    <DashboardShell
      description={
        initialProfile
          ? "Your public profile, skills and rates"
          : "Set up how clients find and hire you"
      }
      title={initialProfile ? "Freelancer profile" : "Create your freelancer profile"}
      variant="freelancer"
    >
      <FreelancerProfileScreen
        email={session.email}
        initialProfile={initialProfile}
        wallet={session.wallet ?? ""}
      />
    </DashboardShell>
  );
}
