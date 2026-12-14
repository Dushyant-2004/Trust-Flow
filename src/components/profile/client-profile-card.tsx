import type { ReactNode } from "react";
import {
  Briefcase,
  ExternalLink,
  Globe,
  Link2,
  MapPin,
} from "lucide-react";
import { ProfileAvatar } from "@/components/profile/avatar";
import type { PublicClientProfile } from "@/lib/client-profile";

/**
 * Read-only public rendering of a client identity. Shared by the owner's page
 * and `/clients/[username]`; it never receives an email or wallet.
 */
export function ClientProfileCard({
  profile,
  footer,
}: {
  profile: PublicClientProfile;
  footer?: ReactNode;
}) {
  return (
    <article className="surface-card overflow-hidden rounded-2xl">
      <div className="border-b border-tf-ink/10 bg-[linear-gradient(135deg,rgba(108,92,246,0.22),rgba(118,75,162,0.16))] p-5 sm:p-7">
        <div className="flex flex-wrap items-center gap-5">
          <ProfileAvatar
            className="size-20 text-xl ring-1 ring-white/15"
            name={profile.fullName}
            src={profile.avatarUrl}
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-tf-accent-soft">
              @{profile.username}
            </p>
            <h2 className="mt-0.5 text-xl font-semibold tracking-tight text-tf-ink sm:text-2xl">
              {profile.fullName}
            </h2>
            <p className="mt-1 text-sm text-tf-ink/75">{profile.title}</p>
            {profile.company && (
              <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-tf-muted">
                <Briefcase aria-hidden="true" className="size-4" />
                {profile.company}
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="space-y-6 p-5 sm:p-7">
        <p className="whitespace-pre-line text-sm leading-7 text-tf-ink/85">
          {profile.bio}
        </p>

        {(profile.industry || profile.location) && (
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-tf-muted">
            {profile.industry && (
              <span className="inline-flex items-center gap-1.5">
                <Briefcase aria-hidden="true" className="size-4" />
                {profile.industry}
              </span>
            )}
            {profile.location && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin aria-hidden="true" className="size-4" />
                {profile.location}
              </span>
            )}
          </div>
        )}

        {(profile.websiteUrl || profile.linkedinUrl) && (
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-tf-muted">
              Links
            </h3>
            <div className="mt-2 flex flex-wrap gap-3">
              {profile.websiteUrl && (
                <a
                  className="inline-flex items-center gap-2 rounded-xl border border-tf-ink/12 bg-tf-ink/[0.04] px-3 py-2 text-sm text-tf-ink transition hover:border-tf-ink/35"
                  href={profile.websiteUrl}
                  rel="noreferrer noopener"
                  target="_blank"
                >
                  <Globe aria-hidden="true" className="size-4" />
                  Website
                  <ExternalLink aria-hidden="true" className="size-3.5 text-tf-muted" />
                </a>
              )}
              {profile.linkedinUrl && (
                <a
                  className="inline-flex items-center gap-2 rounded-xl border border-tf-ink/12 bg-tf-ink/[0.04] px-3 py-2 text-sm text-tf-ink transition hover:border-tf-ink/35"
                  href={profile.linkedinUrl}
                  rel="noreferrer noopener"
                  target="_blank"
                >
                  <Link2 aria-hidden="true" className="size-4" />
                  LinkedIn
                  <ExternalLink aria-hidden="true" className="size-3.5 text-tf-muted" />
                </a>
              )}
            </div>
          </div>
        )}

        {footer}
      </div>
    </article>
  );
}
