import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ExternalLink,
  GitBranch,
  MessageSquarePlus,
  ShieldCheck,
} from "lucide-react";
import { FreelancerAvatar } from "@/components/directory/freelancer-card";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import {
  freelancerInviteHref,
  formatDirectoryRate,
} from "@/lib/freelancer-directory";
import { requireVerifiedSession } from "@/lib/server/dashboard-gate";
import { getPublicFreelancerProfile } from "@/lib/server/freelancer-profiles";

export const metadata = {
  title: "Freelancer profile",
};

// The page reads the session cookie and queries Mongo, so it cannot prerender.
export const instant = false;

export default async function FreelancerDetailPage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  await requireVerifiedSession("client");
  const { username } = await params;
  const freelancer = await getPublicFreelancerProfile(username);
  if (!freelancer) notFound();

  return (
    <DashboardShell
      description="Review this freelancer before starting an escrow"
      title={`@${freelancer.username}`}
    >
      <div className="mx-auto max-w-[880px] space-y-5">
        <Link
          className="inline-flex items-center gap-2 text-sm font-medium text-tf-muted transition hover:text-tf-ink"
          href="/dashboard/freelancers"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Back to freelancers
        </Link>

        <article className="surface-card overflow-hidden rounded-2xl">
          <div className="border-b border-tf-ink/10 bg-[linear-gradient(135deg,rgba(108,92,246,0.22),rgba(118,75,162,0.16))] p-5 sm:p-7">
            <div className="flex flex-wrap items-center gap-5">
              <FreelancerAvatar
                className="size-24 text-2xl ring-1 ring-white/15"
                src={freelancer.avatarUrl}
                username={freelancer.username}
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-tf-accent-soft">
                  @{freelancer.username}
                </p>
                <h2 className="mt-0.5 text-xl font-semibold tracking-tight text-tf-ink sm:text-2xl">
                  {freelancer.title}
                </h2>
                <p className="mt-1 text-sm text-tf-muted">
                  {formatDirectoryRate(
                    freelancer.rateType,
                    freelancer.rateAmount,
                  )}
                </p>
              </div>
              {freelancer.walletVerified && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/25 bg-emerald-300/10 px-3 py-1.5 text-xs font-semibold text-emerald-200">
                  <ShieldCheck aria-hidden="true" className="size-3.5" />
                  Verified wallet
                </span>
              )}
              <Link
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-tf-accent px-4 text-sm font-bold text-white transition hover:bg-tf-accent-soft"
                href={freelancerInviteHref(freelancer.username)}
              >
                <MessageSquarePlus aria-hidden="true" className="size-4" />
                Invite to Chat
              </Link>
            </div>
          </div>

          <div className="space-y-6 p-5 sm:p-7">
            <p className="whitespace-pre-line text-sm leading-7 text-tf-ink/85">
              {freelancer.bio}
            </p>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-tf-muted">
                Skills
              </h3>
              <ul className="mt-2 flex flex-wrap gap-2">
                {freelancer.skills.map((skill) => (
                  <li
                    className="rounded-full border border-tf-accent/30 bg-tf-accent/10 px-3 py-1 text-sm text-tf-accent-soft"
                    key={skill}
                  >
                    {skill}
                  </li>
                ))}
              </ul>
            </div>

            {(freelancer.portfolioUrl || freelancer.githubUrl) && (
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-tf-muted">
                  Links
                </h3>
                <div className="mt-2 flex flex-wrap gap-3">
                  {freelancer.portfolioUrl && (
                    <a
                      className="inline-flex items-center gap-2 rounded-xl border border-tf-ink/12 bg-tf-ink/[0.04] px-3 py-2 text-sm text-tf-ink transition hover:border-tf-ink/35"
                      href={freelancer.portfolioUrl}
                      rel="noreferrer noopener"
                      target="_blank"
                    >
                      <ExternalLink aria-hidden="true" className="size-4" />
                      Portfolio
                    </a>
                  )}
                  {freelancer.githubUrl && (
                    <a
                      className="inline-flex items-center gap-2 rounded-xl border border-tf-ink/12 bg-tf-ink/[0.04] px-3 py-2 text-sm text-tf-ink transition hover:border-tf-ink/35"
                      href={freelancer.githubUrl}
                      rel="noreferrer noopener"
                      target="_blank"
                    >
                      <GitBranch aria-hidden="true" className="size-4" />
                      GitHub
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>
        </article>
      </div>
    </DashboardShell>
  );
}
