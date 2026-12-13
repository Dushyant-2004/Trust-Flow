import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock3,
  Layers,
  Wallet,
} from "lucide-react";
import type { ReactNode } from "react";
import { InvitationStatusBadge } from "@/components/invitations/invitation-status-badge";
import { formatInvitationDate, formatInvitationDay } from "@/lib/invitation";
import type { InvitationDetail } from "@/lib/server/invitations";

type InvitationRole = "client" | "freelancer";

const roleBasePath: Record<InvitationRole, string> = {
  client: "/dashboard/invitations",
  freelancer: "/freelancer/invitations",
};

export function InvitationDetailView({
  actions,
  invitation,
  role,
}: {
  actions?: ReactNode;
  invitation: InvitationDetail;
  role: InvitationRole;
}) {
  return (
    <div className="mx-auto max-w-[980px] space-y-5">
      <Link
        className="inline-flex items-center gap-2 text-sm font-medium text-tf-muted transition hover:text-tf-ink"
        href={roleBasePath[role]}
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        Back to invitations
      </Link>

      <article className="surface-card overflow-hidden rounded-2xl">
        <div className="border-b border-tf-ink/10 bg-[linear-gradient(135deg,rgba(108,92,246,0.22),rgba(118,75,162,0.16))] p-5 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="eyebrow">
                {role === "client"
                  ? `Invitation to @${invitation.freelancerUsername}`
                  : "Project invitation"}
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-tf-ink sm:text-3xl">
                {invitation.title}
              </h2>
              <p className="mt-2 text-sm text-tf-muted">
                {invitation.budget} {invitation.currency} ·{" "}
                {invitation.milestoneCount} milestone
                {invitation.milestoneCount === 1 ? "" : "s"}
              </p>
            </div>
            <InvitationStatusBadge status={invitation.status} />
          </div>
        </div>

        <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[minmax(0,1fr)_280px]">
          <div className="space-y-7">
            <section>
              <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-tf-muted">
                Project description
              </h3>
              <p className="mt-2 whitespace-pre-line text-sm leading-7 text-tf-ink/85">
                {invitation.description}
              </p>
            </section>

            <section>
              <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-tf-muted">
                Milestones
              </h3>
              <ol className="mt-3 space-y-3">
                {invitation.milestones.map((milestone, index) => (
                  <li
                    className="rounded-xl border border-tf-ink/10 bg-tf-ink/[0.03] p-4"
                    key={`${milestone.title}-${index}`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5">
                        <span className="mt-0.5 font-mono text-[11px] text-tf-muted">
                          {String(index + 1).padStart(2, "0")}
                        </span>
                        <div>
                          <p className="text-sm font-semibold text-tf-ink">
                            {milestone.title}
                          </p>
                          <p className="mt-1 whitespace-pre-line text-xs leading-6 text-tf-muted">
                            {milestone.description}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-semibold text-tf-ink">
                          {milestone.amount} {invitation.currency}
                        </p>
                        <p className="mt-1 text-[11px] text-tf-muted">
                          {formatInvitationDate(milestone.deadline)}
                        </p>
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            </section>

            {invitation.status === "accepted" && role === "client" && (
              <section className="rounded-2xl border border-emerald-300/25 bg-emerald-300/[0.06] p-4">
                <div className="flex items-start gap-3">
                  <CheckCircle2
                    aria-hidden="true"
                    className="mt-0.5 size-5 shrink-0 text-emerald-300"
                  />
                  <div>
                    <p className="text-sm font-semibold text-emerald-200">
                      The freelancer accepted these terms
                    </p>
                    <p className="mt-1 text-xs leading-6 text-emerald-100/80">
                      No escrow exists yet. Review the terms again, then create
                      and fund the escrow yourself. Use the verified freelancer
                      wallet shown beside these details.
                    </p>
                    <Link
                      className="mt-3 inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-400 px-4 text-sm font-bold text-slate-950 transition hover:bg-emerald-300"
                      href="/create-escrow"
                    >
                      Proceed to Create Escrow
                      <ArrowRight aria-hidden="true" className="size-4" />
                    </Link>
                  </div>
                </div>
              </section>
            )}
          </div>

          <aside className="space-y-4">
            {actions}

            <dl className="space-y-4 rounded-2xl border border-tf-ink/10 bg-tf-ink/[0.03] p-4 text-sm">
              <div>
                <dt className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.12em] text-tf-muted">
                  <CalendarClock aria-hidden="true" className="size-3.5" />
                  Project deadline
                </dt>
                <dd className="mt-1 text-tf-ink/85">
                  {formatInvitationDay(invitation.deadline)}
                </dd>
              </div>
              <div>
                <dt className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.12em] text-tf-muted">
                  <Layers aria-hidden="true" className="size-3.5" />
                  Budget
                </dt>
                <dd className="mt-1 font-semibold text-tf-ink">
                  {invitation.budget} {invitation.currency}
                </dd>
              </div>
              <div>
                <dt className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.12em] text-tf-muted">
                  <Clock3 aria-hidden="true" className="size-3.5" />
                  Created
                </dt>
                <dd className="mt-1 text-tf-ink/85">
                  {formatInvitationDate(invitation.createdAt)}
                </dd>
              </div>
              <div>
                <dt className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.12em] text-tf-muted">
                  <Clock3 aria-hidden="true" className="size-3.5" />
                  Last updated
                </dt>
                <dd className="mt-1 text-tf-ink/85">
                  {formatInvitationDate(invitation.updatedAt)}
                </dd>
              </div>
            </dl>

            <div className="rounded-2xl border border-tf-ink/10 bg-tf-ink/[0.03] p-4">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-tf-muted">
                Verified participants
              </h3>
              <div className="mt-3 space-y-3 text-sm">
                <div>
                  <p className="text-tf-muted">Freelancer</p>
                  <p className="font-medium text-tf-ink">
                    @{invitation.freelancerUsername}
                  </p>
                  <p className="mt-1 inline-flex items-start gap-1.5 break-all font-mono text-[11px] leading-5 text-tf-ink/70">
                    <Wallet aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
                    {invitation.freelancerWallet}
                  </p>
                </div>
                <div>
                  <p className="text-tf-muted">Client wallet</p>
                  <p className="mt-1 inline-flex items-start gap-1.5 break-all font-mono text-[11px] leading-5 text-tf-ink/70">
                    <Wallet aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
                    {invitation.clientWallet}
                  </p>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </article>
    </div>
  );
}
