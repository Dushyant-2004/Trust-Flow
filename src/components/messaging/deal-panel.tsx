"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  FileText,
  History,
  Loader2,
  PencilLine,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { DealForm } from "@/components/messaging/deal-form";
import { DealStatusBadge } from "@/components/messaging/status-badge";
import {
  currentProposal,
  formatDealDate,
  isDealAgreed,
  type DealState,
  type Role,
} from "@/lib/messaging";
import { confirmDeal } from "@/lib/messaging-client";
import { cn } from "@/lib/utils";

export function DealPanel({
  conversationId,
  role,
  deal,
  freelancerWallet,
  clientWallet,
  onDeal,
}: {
  conversationId: string;
  role: Role;
  deal: DealState | null;
  freelancerWallet: string;
  clientWallet: string;
  onDeal: (deal: DealState) => void;
}) {
  const [editing, setEditing] = useState<"propose" | "counter" | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const current = currentProposal(deal);
  const agreed = isDealAgreed(deal);
  const myConfirmed =
    role === "client"
      ? deal?.clientConfirmedVersion === current?.version
      : deal?.freelancerConfirmedVersion === current?.version;
  const theirConfirmed =
    role === "client"
      ? deal?.freelancerConfirmedVersion === current?.version
      : deal?.clientConfirmedVersion === current?.version;
  const escrow = deal?.escrow ?? null;

  const confirm = async () => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await confirmDeal(conversationId);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      onDeal(result.deal);
      setMessage(
        result.agreed
          ? "Agreement confirmed by both sides."
          : "Confirmed. Waiting for the other participant.",
      );
    } catch {
      setError("The agreement could not be confirmed. Try again.");
    } finally {
      setBusy(false);
    }
  };

  if (editing) {
    return (
      <section className="surface-card rounded-2xl p-4">
        <DealForm
          conversationId={conversationId}
          initial={editing === "counter" ? (current ?? null) : null}
          isCounter={editing === "counter"}
          onCancel={() => setEditing(null)}
          onSaved={(next) => {
            onDeal(next);
            setEditing(null);
            setMessage("Proposal saved. Both sides must confirm this version.");
          }}
        />
      </section>
    );
  }

  return (
    <section className="surface-card space-y-4 rounded-2xl p-4">
      <header className="flex items-center justify-between gap-2">
        <h2 className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-tf-muted">
          <FileText aria-hidden="true" className="size-3.5" />
          Deal
        </h2>
        {deal ? (
          <DealStatusBadge status={deal.status} />
        ) : (
          <span className="text-[11px] font-medium text-tf-muted">
            No proposal yet
          </span>
        )}
      </header>

      {!deal || !current ? (
        <div className="space-y-3">
          <p className="text-xs leading-6 text-tf-muted">
            Agree on a budget, milestones and deadlines before any escrow exists.
            {role === "freelancer"
              ? " The client prepares the first proposal."
              : " Send the first proposal to start the negotiation."}
          </p>
          {role === "client" && (
            <button
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-tf-accent px-4 text-sm font-bold text-white transition hover:bg-tf-accent-soft"
              onClick={() => setEditing("propose")}
              type="button"
            >
              <PencilLine aria-hidden="true" className="size-4" />
              Propose a deal
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="rounded-xl border border-tf-ink/10 bg-tf-ink/[0.03] p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-tf-ink">{current.title}</p>
                <p className="mt-0.5 text-[11px] text-tf-muted">
                  v{current.version} by{" "}
                  {current.authorRole === role ? "you" : current.authorRole} ·{" "}
                  {formatDealDate(current.createdAt)}
                </p>
              </div>
              <p className="text-sm font-semibold text-tf-ink">
                {current.budget} {current.currency}
              </p>
            </div>
            <p className="mt-2 whitespace-pre-line text-xs leading-6 text-tf-ink/75">
              {current.description}
            </p>
            <p className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-tf-muted">
              <Clock3 aria-hidden="true" className="size-3.5" />
              Project deadline {formatDealDate(current.deadline)}
            </p>
          </div>

          <ol className="max-h-64 space-y-2 overflow-y-auto pr-1">
            {current.milestones.map((milestone, index) => (
              <li
                className="rounded-xl border border-tf-ink/10 bg-tf-ink/[0.02] p-2.5"
                key={`${milestone.title}-${index}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-semibold text-tf-ink">
                    {index + 1}. {milestone.title}
                  </p>
                  <p className="shrink-0 text-xs font-semibold text-tf-ink">
                    {milestone.amount} USDC
                  </p>
                </div>
                <p className="mt-1 text-[11px] leading-5 text-tf-muted">
                  {milestone.description}
                </p>
                <p className="mt-1 text-[10px] text-tf-muted">
                  Due {formatDealDate(milestone.deadline)}
                </p>
              </li>
            ))}
          </ol>

          <dl className="grid grid-cols-2 gap-2 text-[11px]">
            <div className="rounded-lg border border-tf-ink/10 px-2.5 py-2">
              <dt className="text-tf-muted">Your confirmation</dt>
              <dd
                className={cn(
                  "mt-0.5 font-semibold",
                  myConfirmed ? "text-emerald-300" : "text-amber-200",
                )}
              >
                {escrow ? "Locked in escrow" : myConfirmed ? "Confirmed" : "Pending"}
              </dd>
            </div>
            <div className="rounded-lg border border-tf-ink/10 px-2.5 py-2">
              <dt className="text-tf-muted">
                {role === "client" ? "Freelancer" : "Client"}
              </dt>
              <dd
                className={cn(
                  "mt-0.5 font-semibold",
                  theirConfirmed ? "text-emerald-300" : "text-amber-200",
                )}
              >
                {theirConfirmed ? "Confirmed" : "Pending"}
              </dd>
            </div>
          </dl>

          {deal.proposals.length > 1 && (
            <details className="rounded-xl border border-tf-ink/10 px-3 py-2">
              <summary className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-tf-muted">
                <History aria-hidden="true" className="size-3.5" />
                Proposal history ({deal.proposals.length} versions)
              </summary>
              <ol className="mt-2 space-y-1.5">
                {deal.proposals
                  .slice(0, -1)
                  .reverse()
                  .map((proposal) => (
                    <li
                      className="flex flex-wrap items-center justify-between gap-2 border-t border-tf-ink/10 pt-1.5 text-[11px] text-tf-muted"
                      key={proposal.version}
                    >
                      <span>
                        v{proposal.version} · {proposal.authorRole} ·{" "}
                        {proposal.budget} USDC
                      </span>
                      <span>{formatDealDate(proposal.createdAt)}</span>
                    </li>
                  ))}
              </ol>
            </details>
          )}

          {escrow ? (
            <div className="rounded-xl border border-violet-300/25 bg-violet-300/[0.07] p-3">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-200">
                <ShieldCheck aria-hidden="true" className="size-4" />
                Escrow #{escrow.escrowId} linked
              </p>
              <p className="mt-1 break-all font-mono text-[10px] leading-5 text-violet-100/70">
                tx {escrow.txHash}
              </p>
              <Link
                className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-lg bg-violet-300 px-3 text-xs font-bold text-slate-950 transition hover:bg-violet-200"
                href={
                  role === "freelancer"
                    ? `/freelancer/active#escrow-${escrow.escrowId}`
                    : `/escrow/${escrow.escrowId}`
                }
              >
                {role === "freelancer" ? "View in Active Escrows" : "View escrow"}
                <ArrowRight aria-hidden="true" className="size-3.5" />
              </Link>
            </div>
          ) : agreed ? (
            <div className="rounded-xl border border-emerald-300/25 bg-emerald-300/[0.07] p-3">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-200">
                <CheckCircle2 aria-hidden="true" className="size-4" />
                Agreement confirmed on v{current.version}
              </p>
              {role === "client" ? (
                <>
                  <p className="mt-1 text-[11px] leading-5 text-emerald-100/80">
                    Create the escrow with the verified freelancer wallet. Funding
                    is still a separate step.
                  </p>
                  <Link
                    className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-400 px-3 text-xs font-bold text-slate-950 transition hover:bg-emerald-300"
                    href={`/create-escrow?dealId=${conversationId}`}
                  >
                    Create Escrow
                    <ArrowRight aria-hidden="true" className="size-3.5" />
                  </Link>
                </>
              ) : (
                <p className="mt-1 text-[11px] leading-5 text-emerald-100/80">
                  Waiting for the client to create the escrow. Nothing is funded
                  until they do.
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <button
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 text-sm font-bold text-slate-950 transition hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-60"
                disabled={busy || myConfirmed}
                onClick={() => void confirm()}
                type="button"
              >
                {busy ? (
                  <Loader2 aria-hidden="true" className="size-4 animate-spin" />
                ) : (
                  <CheckCircle2 aria-hidden="true" className="size-4" />
                )}
                {myConfirmed ? "You confirmed this version" : `Confirm v${current.version}`}
              </button>
              <button
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-tf-ink/15 px-4 text-sm font-medium text-tf-ink transition hover:border-tf-ink/40"
                onClick={() => setEditing("counter")}
                type="button"
              >
                <PencilLine aria-hidden="true" className="size-4" />
                Send counteroffer
              </button>
            </div>
          )}
        </>
      )}

      {message && (
        <p
          className="rounded-xl border border-emerald-300/25 bg-emerald-300/[0.08] p-2.5 text-[11px] leading-5 text-emerald-200"
          role="status"
        >
          {message}
        </p>
      )}
      {error && (
        <p
          className="rounded-xl border border-rose-300/25 bg-rose-300/[0.06] p-2.5 text-[11px] leading-5 text-rose-200"
          role="alert"
        >
          {error}
        </p>
      )}

      <div className="border-t border-tf-ink/10 pt-3">
        <h3 className="text-[10px] font-semibold uppercase tracking-[0.12em] text-tf-muted">
          Verified wallets
        </h3>
        <div className="mt-1.5 space-y-1.5 text-[10px] leading-5">
          <p className="flex items-start gap-1.5 break-all font-mono text-tf-ink/65">
            <Wallet aria-hidden="true" className="mt-0.5 size-3 shrink-0" />
            Client {clientWallet}
          </p>
          <p className="flex items-start gap-1.5 break-all font-mono text-tf-ink/65">
            <Wallet aria-hidden="true" className="mt-0.5 size-3 shrink-0" />
            Freelancer {freelancerWallet}
          </p>
        </div>
      </div>
    </section>
  );
}
