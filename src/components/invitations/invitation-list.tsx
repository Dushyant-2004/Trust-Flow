import Link from "next/link";
import { ArrowRight, CalendarClock, Inbox, Layers } from "lucide-react";
import { InvitationStatusBadge } from "@/components/invitations/invitation-status-badge";
import {
  formatInvitationDate,
  formatInvitationDay,
} from "@/lib/invitation";
import type { InvitationSummary } from "@/lib/server/invitations";

type InvitationRole = "client" | "freelancer";

const roleBasePath: Record<InvitationRole, string> = {
  client: "/dashboard/invitations",
  freelancer: "/freelancer/invitations",
};

export function InvitationList({
  invitations,
  role,
}: {
  invitations: InvitationSummary[];
  role: InvitationRole;
}) {
  if (invitations.length === 0) {
    return <InvitationEmptyState role={role} />;
  }

  return (
    <ul className="grid gap-4 xl:grid-cols-2">
      {invitations.map((invitation) => (
        <li key={invitation.id}>
          <Link
            className="surface-card group flex h-full flex-col gap-4 rounded-2xl p-5 transition hover:border-tf-accent/40"
            href={`${roleBasePath[role]}/${invitation.id}`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium uppercase tracking-[0.14em] text-tf-muted">
                  {role === "client"
                    ? `To @${invitation.freelancerUsername}`
                    : "Project invitation"}
                </p>
                <h2 className="mt-1 text-lg font-semibold tracking-tight text-tf-ink">
                  {invitation.title}
                </h2>
              </div>
              <InvitationStatusBadge status={invitation.status} />
            </div>

            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-[11px] uppercase tracking-[0.12em] text-tf-muted">
                  Budget
                </dt>
                <dd className="mt-0.5 font-semibold text-tf-ink">
                  {invitation.budget} {invitation.currency}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] uppercase tracking-[0.12em] text-tf-muted">
                  Deadline
                </dt>
                <dd className="mt-0.5 text-tf-ink/85">
                  {formatInvitationDay(invitation.deadline)}
                </dd>
              </div>
            </dl>

            <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-tf-ink/10 pt-3 text-xs text-tf-muted">
              <span className="inline-flex items-center gap-1.5">
                <Layers aria-hidden="true" className="size-3.5" />
                {invitation.milestoneCount} milestone
                {invitation.milestoneCount === 1 ? "" : "s"}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CalendarClock aria-hidden="true" className="size-3.5" />
                Updated {formatInvitationDate(invitation.updatedAt)}
              </span>
              <span className="ml-auto inline-flex items-center gap-1 font-medium text-tf-accent-soft transition group-hover:text-tf-ink">
                View details
                <ArrowRight aria-hidden="true" className="size-3.5" />
              </span>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function InvitationEmptyState({ role }: { role: InvitationRole }) {
  return (
    <div className="surface-card rounded-2xl p-8 text-center">
      <Inbox aria-hidden="true" className="mx-auto size-8 text-tf-muted" />
      <p className="mt-3 text-base font-semibold text-tf-ink">
        {role === "client" ? "No invitations sent yet" : "No invitations received yet"}
      </p>
      <p className="mx-auto mt-1 max-w-[46ch] text-sm leading-6 text-tf-muted">
        {role === "client"
          ? "Browse the freelancer directory and invite someone to your next project."
          : "When a client invites you to a project, it will appear here."}
      </p>
      <Link
        className="mt-4 inline-flex h-10 items-center rounded-xl bg-tf-accent px-4 text-sm font-semibold text-white transition hover:bg-tf-accent-soft"
        href={role === "client" ? "/dashboard/freelancers" : "/freelancer/profile"}
      >
        {role === "client" ? "Browse freelancers" : "View your profile"}
      </Link>
    </div>
  );
}
