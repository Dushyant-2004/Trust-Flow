import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight, Pencil } from "lucide-react";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { ClientProfileCard } from "@/components/profile/client-profile-card";
import { clientProfileHref } from "@/lib/client-profile";
import { getClientProfile } from "@/lib/server/client-profiles";
import { requireSession } from "@/lib/server/dashboard-gate";

export const metadata = {
  title: "Client profile",
};

// The page reads the session cookie and the profile row.
export const instant = false;

export default async function ClientProfilePage() {
  const session = await requireSession("client");
  // No `.catch`: a read failure is not "no profile". Swallowing it would bounce
  // an existing client into onboarding, which redirects straight back here.
  const profile = await getClientProfile(session.email);
  if (!profile) redirect("/client/profile/create");

  return (
    <DashboardShell
      description="Your public identity for chat requests and deal negotiation"
      title="Client profile"
    >
      <div className="mx-auto max-w-[880px] space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="eyebrow">Client profile</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-tf-ink sm:text-3xl">
              This is how freelancers see you
            </h2>
            <p className="mt-2 max-w-[62ch] text-base leading-7 text-tf-muted">
              Shown on your chat requests, conversations and deal negotiations.
              Your email and wallet stay private.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-tf-ink/15 bg-tf-ink/[0.04] px-4 text-sm font-medium text-tf-ink transition hover:border-tf-ink/40"
              href={clientProfileHref(profile.username)}
            >
              <ArrowUpRight aria-hidden="true" className="size-4" />
              Public view
            </Link>
            <Link
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-tf-accent px-4 text-sm font-bold text-white transition hover:bg-tf-accent-soft"
              href="/client/profile/edit"
            >
              <Pencil aria-hidden="true" className="size-4" />
              Edit profile
            </Link>
          </div>
        </div>

        <ClientProfileCard
          footer={
            <p className="border-t border-tf-ink/10 pt-4 text-xs leading-5 text-tf-muted">
              Last updated{" "}
              {new Date(profile.updatedAt).toLocaleDateString("en-US")}. Your
              email and wallet are never shown on the public profile.
            </p>
          }
          profile={profile}
        />
      </div>
    </DashboardShell>
  );
}
