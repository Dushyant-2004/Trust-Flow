import Link from "next/link";
import { ExternalLink, GitBranch, ShieldCheck } from "lucide-react";
import {
  formatDirectoryRate,
  freelancerProfileHref,
  type DirectoryFreelancer,
} from "@/lib/freelancer-directory";
import { cn } from "@/lib/utils";

/** Avatar with initials fallback, shared by the directory list and detail. */
export function FreelancerAvatar({
  className,
  src,
  username,
}: {
  className?: string;
  src: string;
  username: string;
}) {
  if (src) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element -- the photo is a stored data URL */
      <img
        alt=""
        className={cn("shrink-0 rounded-2xl object-cover", className)}
        height={96}
        src={src}
        width={96}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center rounded-2xl bg-tf-accent/15 font-semibold text-tf-accent-soft",
        className,
      )}
    >
      {(username.trim().slice(0, 2) || "TF").toUpperCase()}
    </span>
  );
}

export function FreelancerCard({
  freelancer,
}: {
  freelancer: DirectoryFreelancer;
}) {
  const visibleSkills = freelancer.skills.slice(0, 4);
  const extraSkills = freelancer.skills.length - visibleSkills.length;

  return (
    <article className="surface-card flex h-full flex-col gap-4 rounded-2xl p-5">
      <div className="flex items-start gap-3">
        <FreelancerAvatar
          className="size-14 text-lg"
          src={freelancer.avatarUrl}
          username={freelancer.username}
        />
        <div className="min-w-0 flex-1">
          <Link
            className="block truncate text-base font-semibold text-tf-ink transition hover:text-tf-accent-soft"
            href={freelancerProfileHref(freelancer.username)}
          >
            @{freelancer.username}
          </Link>
          <p className="truncate text-sm text-tf-muted">{freelancer.title}</p>
          <p className="mt-1 text-sm font-medium text-tf-accent-soft">
            {formatDirectoryRate(freelancer.rateType, freelancer.rateAmount)}
          </p>
        </div>
        {freelancer.walletVerified && (
          <span
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-300/25 bg-emerald-300/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-200"
            title="Wallet verified by TRUSTFLOW"
          >
            <ShieldCheck aria-hidden="true" className="size-3.5" />
            Verified
          </span>
        )}
      </div>

      <p className="line-clamp-3 text-sm leading-6 text-tf-ink/80">
        {freelancer.bio}
      </p>

      <ul aria-label="Skills" className="flex flex-wrap gap-1.5">
        {visibleSkills.map((skill) => (
          <li
            className="rounded-full border border-tf-accent/30 bg-tf-accent/10 px-2.5 py-0.5 text-xs text-tf-accent-soft"
            key={skill}
          >
            {skill}
          </li>
        ))}
        {extraSkills > 0 && (
          <li className="rounded-full border border-tf-ink/10 px-2.5 py-0.5 text-xs text-tf-muted">
            +{extraSkills} more
          </li>
        )}
      </ul>

      <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
        <Link
          className="inline-flex h-9 items-center rounded-xl bg-tf-accent px-3.5 text-sm font-semibold text-white transition hover:bg-tf-accent-soft"
          href={freelancerProfileHref(freelancer.username)}
        >
          View profile
        </Link>
        {freelancer.portfolioUrl && (
          <a
            aria-label={`${freelancer.username} portfolio`}
            className="inline-flex size-9 items-center justify-center rounded-xl border border-tf-ink/12 bg-tf-ink/[0.04] text-tf-muted transition hover:border-tf-ink/35 hover:text-tf-ink"
            href={freelancer.portfolioUrl}
            rel="noreferrer noopener"
            target="_blank"
          >
            <ExternalLink aria-hidden="true" className="size-4" />
          </a>
        )}
        {freelancer.githubUrl && (
          <a
            aria-label={`${freelancer.username} GitHub`}
            className="inline-flex size-9 items-center justify-center rounded-xl border border-tf-ink/12 bg-tf-ink/[0.04] text-tf-muted transition hover:border-tf-ink/35 hover:text-tf-ink"
            href={freelancer.githubUrl}
            rel="noreferrer noopener"
            target="_blank"
          >
            <GitBranch aria-hidden="true" className="size-4" />
          </a>
        )}
      </div>
    </article>
  );
}
