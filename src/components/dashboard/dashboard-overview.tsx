"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { useAccount, useBlock } from "wagmi";
import {
  ArrowUpRight,
  Briefcase,
  CheckCircle2,
  Clock,
  Coins,
  ExternalLink,
  FileCheck2,
  FileUp,
  History,
  Lock,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Wallet,
  WalletCards,
  XCircle,
} from "lucide-react";
import { WalletConnection } from "@/components/wallet/wallet-connection";
import { RoleGateView, useRoleGate } from "@/components/wallet/role-gate";
import { loadEscrowMetadata } from "@/lib/escrow-metadata";
import { trustflowChain } from "@/lib/web3/config";
import {
  readMilestones,
  type MilestoneRow,
  type WalletEscrow,
} from "@/lib/web3/escrow-milestones";
import {
  formatDeadline,
  formatTokenAmount,
  getEscrowStatus,
  shortenHash,
} from "@/lib/web3/escrow-format";
import {
  getTransactionExplorerUrl,
  trustflowContractAddress,
  trustflowContractError,
} from "@/lib/web3/trustflow-contract-config";
import {
  timeAgo,
  timelineErrorMessage,
  useEscrowTimeline,
  type TimelineEvent,
  type TimelineKind,
} from "@/lib/web3/use-escrow-timeline";
import {
  usePaymentToken,
  useUserEscrows,
} from "@/lib/web3/use-trustflow-contract";
import {
  useTrustflowRole,
  type TrustflowRole,
} from "@/lib/web3/use-trustflow-role";
import { shortenAddress } from "@/lib/web3/wallet-utils";
import { getContractReadErrorMessage } from "@/lib/web3/transaction-errors";

export type ClientSection =
  | "projects"
  | "approvals"
  | "transactions"
  | "refunds"
  | "settings"
  | "help";

const statusOptions = ["All statuses", "Created", "Active", "Completed", "Cancelled"];

const subscribeNoop = () => () => {};

const activityCopy: Record<TimelineKind, string> = {
  funded: "Escrow funded",
  submitted: "Milestone submitted by the freelancer",
  approved: "You approved a milestone",
  paid: "Payment released to the freelancer",
  "refund-proposed": "Refund proposed on a milestone",
  "refund-cancelled": "Refund proposal cancelled",
  "refund-expired": "Refund proposal expired",
  refunded: "Mutual refund returned to you",
  reclaimed: "Deadline reclaim returned to you",
  completed: "Escrow completed",
  cancelled: "Escrow cancelled",
  unknown: "Unrecognized escrow activity",
};

type AttentionKind = "approval" | "refund" | "overdue";

type AttentionItem = {
  escrow: WalletEscrow;
  milestone: MilestoneRow;
  kind: AttentionKind;
};

const attentionCopy: Record<
  AttentionKind,
  { title: string; hint: string; tone: string; icon: typeof Clock }
> = {
  approval: {
    title: "Milestone submitted — waiting for your approval",
    hint: "The freelancer handed in work. Review it, then approve to release this milestone amount.",
    tone: "border-indigo-300/25 bg-indigo-300/10 text-indigo-200",
    icon: FileCheck2,
  },
  refund: {
    title: "Refund proposed — your confirmation needed",
    hint: "The freelancer proposed returning this milestone to you. Confirm it on the escrow page.",
    tone: "border-amber-300/25 bg-amber-300/10 text-amber-200",
    icon: RotateCcw,
  },
  overdue: {
    title: "Deadline passed on a pending milestone",
    hint: "This milestone was never submitted. Funds stay in escrow until both sides settle it.",
    tone: "border-rose-300/25 bg-rose-300/10 text-rose-200",
    icon: Clock,
  },
};

export function DashboardOverview({
  section,
  initialRole,
}: {
  section?: ClientSection;
  initialRole?: TrustflowRole;
}) {
  const account = useAccount();
  const { escrows, isLoading, isError, error, refetch } = useUserEscrows();
  const paymentToken = usePaymentToken();
  const role = useTrustflowRole(initialRole);
  const gate = useRoleGate(role);
  const router = useRouter();
  const isHydrated = useSyncExternalStore(subscribeNoop, () => true, () => false);

  // The role is picked on the home page; a direct visit goes back to that
  // picker, and the freelancer perspective belongs on its own dashboard.
  useEffect(() => {
    if (!isHydrated) return;
    if (!role) router.replace("/#roles");
    else if (role === "freelancer") router.replace("/freelancer");
  }, [isHydrated, role, router]);

  const wallet = account.address?.toLowerCase();

  // Only escrows where this wallet is the client belong on this dashboard.
  const mine = useMemo(
    () =>
      wallet
        ? escrows.filter((escrow) => escrow.client.toLowerCase() === wallet)
        : [],
    [escrows, wallet],
  );

  const timeline = useEscrowTimeline(Boolean(account.isConnected));
  const block = useBlock({ watch: true });
  const now = block.data?.timestamp;

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("All statuses");
  const [briefTitles, setBriefTitles] = useState<Record<string, string>>({});

  const briefKey = mine.map((escrow) => escrow.projectRef).join(",");

  useEffect(() => {
    let cancelled = false;
    const titles: Record<string, string> = {};
    for (const projectRef of briefKey.split(",").filter(Boolean)) {
      const metadata = loadEscrowMetadata(projectRef);
      if (metadata) titles[projectRef.toLowerCase()] = metadata.title;
    }
    queueMicrotask(() => {
      if (!cancelled) setBriefTitles(titles);
    });
    return () => {
      cancelled = true;
    };
  }, [briefKey]);

  const titleFor = (escrow: WalletEscrow) =>
    briefTitles[escrow.projectRef.toLowerCase()] ?? `Escrow #${escrow.id.toString()}`;

  const myIds = useMemo(
    () => new Set(mine.map((escrow) => escrow.id.toString())),
    [mine],
  );

  const events = useMemo(
    () =>
      (timeline.data ?? [])
        .filter((event) => myIds.has(event.escrowId.toString()))
        .sort((a, b) =>
          a.blockNumber === b.blockNumber
            ? b.logIndex - a.logIndex
            : Number(b.blockNumber - a.blockNumber),
        ),
    [timeline.data, myIds],
  );

  const filteredEscrows = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return mine.filter((escrow) => {
      const briefTitle = briefTitles[escrow.projectRef.toLowerCase()];
      const matchesQuery =
        !normalizedQuery ||
        escrow.id.toString().includes(normalizedQuery) ||
        escrow.client.toLowerCase().includes(normalizedQuery) ||
        escrow.freelancer.toLowerCase().includes(normalizedQuery) ||
        escrow.projectRef.toLowerCase().includes(normalizedQuery) ||
        Boolean(briefTitle?.toLowerCase().includes(normalizedQuery));
      const matchesStatus =
        statusFilter === "All statuses" ||
        getEscrowStatus(escrow.status) === statusFilter;
      return matchesQuery && matchesStatus;
    });
  }, [mine, query, statusFilter, briefTitles]);

  const totals = useMemo(() => {
    let deposited = BigInt(0);
    let released = BigInt(0);
    let refunded = BigInt(0);
    let active = 0;
    let pendingApprovals = 0;
    for (const escrow of mine) {
      deposited += escrow.fundedAmount;
      released += escrow.releasedAmount;
      refunded += escrow.refundedAmount;
      if (escrow.status === 1) active += 1;
      for (const milestone of readMilestones(escrow)) {
        if (milestone.status === 1) pendingApprovals += 1;
      }
    }
    return { deposited, released, refunded, active, pendingApprovals };
  }, [mine]);

  const attention = useMemo(() => {
    const items: AttentionItem[] = [];
    for (const escrow of mine) {
      if (escrow.status !== 1) continue;
      for (const milestone of readMilestones(escrow)) {
        if (milestone.status === 1) {
          items.push({ escrow, milestone, kind: "approval" });
        } else if (
          milestone.status === 2 &&
          milestone.refundProposer.toLowerCase() !== wallet
        ) {
          items.push({ escrow, milestone, kind: "refund" });
        } else if (
          milestone.status === 0 &&
          now !== undefined &&
          milestone.deadline < now
        ) {
          items.push({ escrow, milestone, kind: "overdue" });
        }
      }
    }
    return items;
  }, [mine, now, wallet]);

  const pendingApprovalRows = useMemo(
    () =>
      mine.flatMap((escrow) =>
        escrow.status === 1
          ? readMilestones(escrow)
              .filter((milestone) => milestone.status === 1)
              .map((milestone) => ({ escrow, milestone }))
          : [],
      ),
    [mine],
  );

  const refundRows = useMemo(
    () =>
      events.filter(
        (event) => event.kind === "refunded" || event.kind === "reclaimed",
      ),
    [events],
  );

  const activeEscrows = useMemo(
    () => mine.filter((escrow) => escrow.status === 1),
    [mine],
  );

  if (trustflowContractError || !trustflowContractAddress) {
    return (
      <div
        className="rounded-2xl border border-tf-ink/20 bg-tf-ink/4 p-5 text-base leading-7 text-tf-ink"
        role="alert"
      >
        {trustflowContractError ??
          "The deployed escrow address is not configured. Set NEXT_PUBLIC_TRUSTFLOW_ESCROW_ADDRESS in .env.local, then restart Next.js."}
      </div>
    );
  }

  if (!role) {
    return (
      <div className="surface-card rounded-2xl px-6 py-14 text-center">
        <p className="text-base text-tf-ink/85" role="status">
          Taking you to the role picker on the home page…
        </p>
        <Link
          className="mt-4 inline-flex h-11 items-center rounded-xl bg-tf-accent px-5 text-base font-bold text-white transition hover:bg-tf-accent-soft"
          href="/#roles"
        >
          Choose a role
        </Link>
      </div>
    );
  }

  if (!isHydrated) {
    return (
      <div
        aria-busy="true"
        className="surface-card animate-pulse rounded-2xl p-8 text-base text-tf-ink/85"
        role="status"
      >
        Checking your wallet…
      </div>
    );
  }

  if (!account.isConnected) {
    return (
      <div className="surface-card rounded-2xl px-6 py-14 text-center">
        <span className="inline-flex items-center gap-2 rounded-full border border-tf-ink/30 bg-tf-ink/10 px-4 py-1.5 text-base font-semibold text-tf-ink">
          <Briefcase aria-hidden="true" className="size-4" />
          Client · connect to continue
        </span>
        <WalletCards aria-hidden="true" className="mx-auto mt-6 size-10 text-tf-ink" />
        <h2 className="mt-4 text-2xl font-semibold tracking-tight text-tf-ink">
          Connect your wallet
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-base leading-7 text-tf-muted">
          Connect the MetaMask account you use as a client. This dashboard only
          lists escrows where that address holds the client role on-chain.
        </p>
        <div className="mt-7 flex justify-center">
          <WalletConnection />
        </div>
      </div>
    );
  }

  if (gate.isBlocked) return <RoleGateView gate={gate} />;

  if (isLoading || paymentToken.isLoading) {
    return (
      <div
        aria-busy="true"
        className="surface-card animate-pulse rounded-2xl p-8 text-base text-tf-ink/85"
        role="status"
      >
        Loading escrow records from Arbitrum Sepolia…
      </div>
    );
  }

  if (isError || paymentToken.isError) {
    return (
      <div
        className="rounded-2xl border border-tf-ink/20 bg-tf-ink/4 p-5 text-base text-tf-ink"
        role="alert"
      >
        <p>
          {getContractReadErrorMessage(error) ??
            "Could not load escrow records from the configured contract."}
        </p>
        {!getContractReadErrorMessage(error) && error instanceof Error && (
          <p className="mt-2 text-base">{error.message}</p>
        )}
        <button
          className="mt-4 h-11 rounded-lg border border-tf-ink/20 px-4 text-base font-semibold hover:bg-tf-ink/6"
          onClick={() => void refetch()}
          type="button"
        >
          Retry
        </button>
      </div>
    );
  }

  const money = (value: bigint) =>
    paymentToken.decimals === undefined
      ? "—"
      : `${formatTokenAmount(value, paymentToken.decimals)} ${paymentToken.symbol ?? ""}`;

  const stats = [
    {
      label: "Total funds deposited",
      value: money(totals.deposited),
      hint: "USDC you have locked in escrow",
      icon: Coins,
    },
    {
      label: "Active escrows",
      value: String(totals.active),
      hint: "Funded and still running",
      icon: Lock,
    },
    {
      label: "Pending approvals",
      value: String(totals.pendingApprovals),
      hint: "Milestones waiting on you",
      icon: FileCheck2,
    },
    {
      label: "Total released",
      value: money(totals.released),
      hint: "Paid out to freelancers",
      icon: Send,
    },
  ];

  return (
    <div className="space-y-9">
      {!section && (
        <section aria-label="Client overview" className="space-y-5">
          <div className="surface-card flex flex-col gap-4 rounded-2xl p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div className="min-w-0">
              <p className="text-base font-semibold uppercase tracking-[0.18em] text-tf-muted">
                Viewing as
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-2 rounded-full border border-tf-accent/40 bg-tf-accent/15 px-3.5 py-1.5 text-base font-semibold text-tf-accent-soft">
                  <Briefcase aria-hidden="true" className="size-4" />
                  Client
                </span>
                <span className="break-all font-mono text-base text-tf-ink/85">
                  {account.address}
                </span>
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {stats.map(({ label, value, hint, icon: Icon }) => (
              <div className="surface-card rounded-2xl p-5 sm:p-6" key={label}>
                <div className="flex items-center justify-between gap-3">
                  <p className="text-base font-medium text-tf-ink/80">{label}</p>
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-tf-accent/15 text-tf-accent-soft">
                    <Icon aria-hidden="true" className="size-4" />
                  </span>
                </div>
                <p className="mt-4 wrap-break-word text-2xl font-semibold tracking-tight text-tf-ink">
                  {value}
                </p>
                <p className="mt-1 text-sm text-tf-muted">{hint}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {!section && (
        <section aria-labelledby="attention-heading">
          <div className="mb-4 flex items-end justify-between gap-4">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-tf-accent-soft">
                Needs your attention
              </p>
              <h2
                className="mt-2 text-2xl font-semibold tracking-tight text-tf-ink"
                id="attention-heading"
              >
                Projects requiring attention
              </h2>
            </div>
            <Link
              className="shrink-0 text-base font-semibold text-tf-accent-soft transition hover:text-tf-ink"
              href="/dashboard/approvals"
            >
              View approvals
            </Link>
          </div>

          {attention.length === 0 ? (
            <div className="surface-card rounded-2xl px-6 py-10 text-center">
              <CheckCircle2
                aria-hidden="true"
                className="mx-auto size-8 text-emerald-200/80"
              />
              <p className="mt-3 text-base text-tf-muted" role="status">
                Nothing needs your signature right now. Submitted milestones,
                refund proposals and missed deadlines appear here.
              </p>
            </div>
          ) : (
            <ul className="surface-card divide-y divide-tf-ink/[0.07] rounded-2xl">
              {attention.slice(0, 6).map(({ escrow, milestone, kind }) => {
                const copy = attentionCopy[kind];
                const Icon = copy.icon;
                return (
                  <li
                    className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                    key={`${escrow.id.toString()}-${milestone.index}-${kind}`}
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <span
                        className={`mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border ${copy.tone}`}
                      >
                        <Icon aria-hidden="true" className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-base font-semibold text-tf-ink">
                          {copy.title}
                        </p>
                        <p className="mt-1 text-sm text-tf-muted">
                          {titleFor(escrow)} · Escrow #{escrow.id.toString()} ·
                          Milestone {milestone.index + 1} · {money(milestone.amount)}
                        </p>
                        <p className="mt-1 max-w-2xl text-sm leading-5 text-tf-muted/80">
                          {copy.hint}
                        </p>
                      </div>
                    </div>
                    <Link
                      className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-tf-ink/15 bg-tf-ink/5 px-4 text-base font-semibold text-tf-ink transition hover:border-tf-accent/50 hover:bg-tf-accent/10"
                      href={`/escrow/${escrow.id.toString()}`}
                    >
                      Review escrow
                      <ArrowUpRight aria-hidden="true" className="size-4" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {!section && (
        <section aria-labelledby="activity-heading">
          <div className="mb-4">
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-tf-accent-soft">
              Recent escrow activity
            </p>
            <h2
              className="mt-2 text-2xl font-semibold tracking-tight text-tf-ink"
              id="activity-heading"
            >
              What happened on your escrows
            </h2>
          </div>

          {timeline.isError ? (
            <div
              className="surface-card rounded-2xl p-5 text-base leading-6 text-tf-muted"
              role="alert"
            >
              {timelineErrorMessage(
                timeline.error,
                "The configured RPC did not return the contract's event history. Escrow balances and milestone states above are still read from contract state.",
              )}
            </div>
          ) : timeline.isLoading ? (
            <div
              aria-busy="true"
              className="surface-card animate-pulse rounded-2xl p-8 text-base text-tf-ink/85"
              role="status"
            >
              Loading on-chain activity from Arbitrum Sepolia…
            </div>
          ) : events.length === 0 ? (
            <div className="surface-card rounded-2xl px-6 py-12 text-center">
              <p className="text-base text-tf-muted" role="status">
                No activity recorded yet. Funding, submissions and approvals appear
                here as they are mined.
              </p>
            </div>
          ) : (
            <ol className="surface-card divide-y divide-tf-ink/[0.07] rounded-2xl">
              {events.slice(0, 6).map((event) => (
                <li className="flex items-start gap-4 p-4 sm:px-5" key={event.id}>
                  <span
                    className={`mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border ${activityTone[event.kind]}`}
                  >
                    {activityIcon(event)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-base font-medium text-tf-ink">
                      {activityCopy[event.kind]}
                      {event.milestoneId !== undefined
                        ? ` · milestone ${Number(event.milestoneId) + 1}`
                        : ""}
                    </p>
                    <p className="mt-0.5 text-sm text-tf-muted">
                      Escrow #{event.escrowId.toString()}
                      {event.amount !== undefined
                        ? ` · ${money(event.amount)}`
                        : ""}{" "}
                      · {event.timestamp ? timeAgo(event.timestamp) : "recent"}
                    </p>
                    {event.reasonRef && (
                      <p className="mt-0.5 break-all font-mono text-xs text-tf-ink/45">
                        Refund reason ref {shortenHash(event.reasonRef)}
                      </p>
                    )}
                  </div>
                  <a
                    aria-label="Open transaction on Arbiscan"
                    className="shrink-0 text-tf-muted transition hover:text-tf-ink"
                    href={getTransactionExplorerUrl(event.txHash)}
                    rel="noreferrer"
                    target="_blank"
                  >
                    <ExternalLink aria-hidden="true" className="size-4" />
                  </a>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}

      {!section && (
        <section aria-labelledby="transactions-heading">
          <div className="mb-4 flex items-end justify-between gap-4">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-tf-accent-soft">
                Recent transactions
              </p>
              <h2
                className="mt-2 text-2xl font-semibold tracking-tight text-tf-ink"
                id="transactions-heading"
              >
                Latest on-chain records
              </h2>
            </div>
            <Link
              className="shrink-0 text-base font-semibold text-tf-accent-soft transition hover:text-tf-ink"
              href="/dashboard/transactions"
            >
              View all
            </Link>
          </div>

          {timeline.isError ? (
            <div
              className="surface-card rounded-2xl p-5 text-base leading-6 text-tf-muted"
              role="alert"
            >
              {timelineErrorMessage(
                timeline.error,
                "Transaction history is unavailable from the configured RPC.",
              )}
            </div>
          ) : timeline.isLoading ? (
            <div
              aria-busy="true"
              className="surface-card animate-pulse rounded-2xl p-8 text-base text-tf-ink/85"
              role="status"
            >
              Loading transactions from Arbitrum Sepolia…
            </div>
          ) : events.length === 0 ? (
            <div className="surface-card rounded-2xl px-6 py-12 text-center">
              <History
                aria-hidden="true"
                className="mx-auto size-8 text-tf-muted"
              />
              <p className="mt-3 text-base text-tf-muted" role="status">
                No transactions yet. Every escrow event will be listed here with its
                hash and Arbiscan link.
              </p>
            </div>
          ) : (
            <div className="surface-card overflow-x-auto rounded-2xl">
              <table className="w-full min-w-180 text-left text-base">
                <thead className="text-sm font-semibold uppercase tracking-[0.12em] text-tf-muted">
                  <tr className="border-b border-tf-ink/10">
                    <th className="px-5 py-4">Activity</th>
                    <th className="px-5 py-4">Escrow</th>
                    <th className="px-5 py-4">Amount</th>
                    <th className="px-5 py-4">When</th>
                    <th className="px-5 py-4">Transaction</th>
                  </tr>
                </thead>
                <tbody>
                  {events.slice(0, 5).map((event) => (
                    <tr
                      className="border-b border-tf-ink/6 last:border-0"
                      key={event.id}
                    >
                      <td className="px-5 py-4 text-tf-ink">
                        {activityCopy[event.kind]}
                      </td>
                      <td className="px-5 py-4 font-mono text-sm text-tf-ink/80">
                        #{event.escrowId.toString()}
                      </td>
                      <td className="px-5 py-4 text-tf-ink/85">
                        {event.amount !== undefined ? money(event.amount) : "—"}
                      </td>
                      <td className="px-5 py-4 text-sm text-tf-muted">
                        {event.timestamp ? formatDeadline(event.timestamp) : "—"}
                      </td>
                      <td className="px-5 py-4">
                        <TransactionLink event={event} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {!section && (
        <section aria-labelledby="progress-heading">
          <div className="mb-4">
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-tf-accent-soft">
              Milestone progress
            </p>
            <h2
              className="mt-2 text-2xl font-semibold tracking-tight text-tf-ink"
              id="progress-heading"
            >
              Where each active escrow stands
            </h2>
          </div>

          {activeEscrows.length === 0 ? (
            <div className="surface-card rounded-2xl px-6 py-12 text-center">
              <p className="text-base text-tf-muted" role="status">
                No active escrow right now. Funded agreements appear here with
                milestone progress.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {activeEscrows.map((escrow) => {
                const milestones = readMilestones(escrow);
                const paid = milestones.filter(
                  (milestone) => milestone.status === 3,
                ).length;
                const progress =
                  milestones.length === 0
                    ? 0
                    : Math.round((paid / milestones.length) * 100);
                return (
                  <article
                    className="surface-card rounded-2xl p-5 sm:p-6"
                    key={escrow.id.toString()}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <p className="font-mono text-sm text-tf-muted">
                          Escrow #{escrow.id.toString()}
                        </p>
                        <h3 className="mt-1 truncate text-lg font-semibold text-tf-ink">
                          {titleFor(escrow)}
                        </h3>
                        <p className="mt-1 break-all font-mono text-sm text-tf-muted">
                          Freelancer {shortenAddress(escrow.freelancer)}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full border border-emerald-300/25 bg-emerald-300/10 px-3 py-1 text-sm font-semibold text-emerald-200">
                        {getEscrowStatus(escrow.status)}
                      </span>
                    </div>

                    <div className="mt-5 flex items-center justify-between text-sm text-tf-muted">
                      <span>
                        {paid} / {milestones.length} milestones paid
                      </span>
                      <span>{progress}%</span>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-tf-ink/10">
                      <div
                        className="h-full rounded-full bg-tf-accent transition-[width]"
                        style={{ width: `${progress}%` }}
                      />
                    </div>

                    <div className="mt-4 grid grid-cols-3 gap-3 rounded-xl border border-tf-ink/10 bg-tf-ink/3 p-4">
                      <div>
                        <p className="text-sm uppercase tracking-widest text-tf-muted">
                          Total
                        </p>
                        <p className="mt-1 text-base font-semibold text-tf-ink">
                          {money(escrow.totalAmount)}
                        </p>
                      </div>
                      <div>
                        <p className="text-sm uppercase tracking-widest text-tf-muted">
                          Released
                        </p>
                        <p className="mt-1 text-base font-semibold text-emerald-200">
                          {money(escrow.releasedAmount)}
                        </p>
                      </div>
                      <div>
                        <p className="text-sm uppercase tracking-widest text-tf-muted">
                          Locked
                        </p>
                        <p className="mt-1 text-base font-semibold text-tf-ink">
                          {money(
                            escrow.fundedAmount -
                              escrow.releasedAmount -
                              escrow.refundedAmount,
                          )}
                        </p>
                      </div>
                    </div>

                    <Link
                      className="mt-4 inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-tf-ink/15 bg-tf-ink/5 px-4 text-base font-semibold text-tf-ink transition hover:border-tf-accent/50 hover:bg-tf-accent/10"
                      href={`/escrow/${escrow.id.toString()}`}
                    >
                      View details
                      <ArrowUpRight aria-hidden="true" className="size-4" />
                    </Link>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {section === "projects" && (
        <section id="projects" className="min-w-0">
          <div className="mb-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-tf-accent-soft">
                Escrow projects
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-tf-ink">
                Your escrow agreements
              </h2>
              <p className="mt-2 max-w-2xl text-base text-tf-muted">
                Agreement and milestone values are read directly from the contract.
              </p>
            </div>
            <Link
              className="inline-flex h-11 shrink-0 items-center justify-center rounded-xl bg-tf-accent px-5 text-base font-bold text-white transition hover:bg-tf-accent-soft"
              href="/create-escrow"
            >
              Create escrow
            </Link>
          </div>

          <div className="mb-5 flex flex-col gap-3 sm:flex-row">
            <label className="relative min-w-0 flex-1">
              <span className="sr-only">Search on-chain escrows</span>
              <Search
                aria-hidden="true"
                className="absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-tf-muted/80"
              />
              <input
                className="h-12 w-full rounded-xl border border-tf-ink/15 bg-tf-ink/5 pl-11 pr-3 text-base text-tf-ink outline-none placeholder:text-tf-muted/80 focus:border-tf-ink/60"
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search escrow ID, title, address, or project hash…"
                type="search"
                value={query}
              />
            </label>
            <label className="sm:w-52">
              <span className="sr-only">Filter escrows by status</span>
              <select
                className="h-12 w-full rounded-xl border border-tf-ink/15 bg-tf-paper px-3 text-base text-tf-ink outline-none focus:border-tf-ink/60"
                onChange={(event) => setStatusFilter(event.target.value)}
                value={statusFilter}
              >
                {statusOptions.map((status) => (
                  <option key={status}>{status}</option>
                ))}
              </select>
            </label>
          </div>

          {filteredEscrows.length === 0 ? (
            <div className="surface-card rounded-2xl px-6 py-14 text-center">
              <h3 className="text-lg font-semibold text-tf-ink">
                No matching on-chain escrows
              </h3>
              <p className="mx-auto mt-2 max-w-lg text-base leading-7 text-tf-muted">
                {mine.length === 0
                  ? "No escrow on this contract names this wallet as the client. Create one to get started."
                  : "Try a different search or status filter."}
              </p>
            </div>
          ) : (
            <div className="grid gap-4">
              {filteredEscrows.map((escrow) => {
                const briefTitle = briefTitles[escrow.projectRef.toLowerCase()];
                const locked =
                  escrow.fundedAmount - escrow.releasedAmount - escrow.refundedAmount;
                return (
                  <Link
                    className="surface-card block rounded-2xl p-5 transition hover:border-tf-ink/40 hover:bg-tf-ink/4 sm:p-6"
                    href={`/escrow/${escrow.id.toString()}`}
                    key={escrow.id.toString()}
                  >
                    <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-start">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-lg font-semibold text-tf-ink">
                            {briefTitle ?? `Escrow #${escrow.id.toString()}`}
                          </h3>
                          <span className="rounded-full border border-tf-ink/15 px-3 py-1 text-base text-tf-ink/85">
                            {getEscrowStatus(escrow.status)}
                          </span>
                        </div>
                        {briefTitle && (
                          <p className="mt-2 text-base text-tf-muted/80">
                            Escrow #{escrow.id.toString()}
                          </p>
                        )}
                        <p className="mt-3 break-all font-mono text-base text-tf-muted/80">
                          Freelancer {escrow.freelancer}
                        </p>
                        <p className="mt-2 break-all font-mono text-base text-tf-muted/80">
                          Project ref {shortenHash(escrow.projectRef)}
                        </p>
                      </div>
                      <div className="shrink-0 sm:text-right">
                        <p className="text-xl font-semibold text-tf-ink">
                          {money(locked)}
                        </p>
                        <p className="mt-1 text-base text-tf-muted">
                          {escrow.paidMilestones.toString()} /{" "}
                          {escrow.milestoneCount.toString()} milestones paid
                        </p>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}

          <p className="mt-6 max-w-3xl text-base leading-6 text-tf-muted/80">
            This dashboard reads escrow IDs sequentially from the contract. The
            contract does not store human-readable project names; titles appear
            when a brief is available in this browser or was opened from a shared
            brief link.
          </p>
        </section>
      )}

      {section === "approvals" && (
        <section id="approvals">
          <div className="mb-5">
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-tf-accent-soft">
              Pending approvals
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-tf-ink">
              Work waiting for your sign-off
            </h2>
            <p className="mt-2 max-w-2xl text-base text-tf-muted">
              Milestones the freelancer submitted. Approving releases that
              milestone amount from escrow; approval is signed on the escrow page
              so the full context stays in view.
            </p>
          </div>

          {pendingApprovalRows.length === 0 ? (
            <div className="surface-card rounded-2xl px-6 py-12 text-center">
              <CheckCircle2
                aria-hidden="true"
                className="mx-auto size-8 text-emerald-200/80"
              />
              <p className="mt-3 text-base text-tf-muted" role="status">
                Nothing waiting for approval. Submitted milestones appear here
                automatically.
              </p>
            </div>
          ) : (
            <div className="surface-card overflow-x-auto rounded-2xl">
              <table className="w-full min-w-195 text-left text-base">
                <thead className="text-sm font-semibold uppercase tracking-[0.12em] text-tf-muted">
                  <tr className="border-b border-tf-ink/10">
                    <th className="px-5 py-4">Project</th>
                    <th className="px-5 py-4">Escrow</th>
                    <th className="px-5 py-4">Milestone</th>
                    <th className="px-5 py-4">Amount</th>
                    <th className="px-5 py-4">Deadline</th>
                    <th className="px-5 py-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {pendingApprovalRows.map(({ escrow, milestone }) => (
                    <tr
                      className="border-b border-tf-ink/6 last:border-0 hover:bg-tf-ink/3"
                      key={`${escrow.id.toString()}-${milestone.index}`}
                    >
                      <td className="px-5 py-4">
                        <p className="font-semibold text-tf-ink">
                          {titleFor(escrow)}
                        </p>
                        <p className="mt-0.5 break-all font-mono text-sm text-tf-muted">
                          Freelancer {shortenAddress(escrow.freelancer)}
                        </p>
                      </td>
                      <td className="px-5 py-4 font-mono text-sm text-tf-ink/80">
                        #{escrow.id.toString()}
                      </td>
                      <td className="px-5 py-4 text-tf-ink/85">
                        {milestone.index + 1} of{" "}
                        {Number(escrow.milestoneCount)}
                      </td>
                      <td className="px-5 py-4 font-semibold text-tf-ink">
                        {money(milestone.amount)}
                      </td>
                      <td className="px-5 py-4 text-sm text-tf-muted">
                        {formatDeadline(milestone.deadline)}
                      </td>
                      <td className="px-5 py-4 text-right">
                        <Link
                          className="inline-flex items-center gap-1 text-base font-semibold text-tf-accent-soft transition hover:text-tf-ink"
                          href={`/escrow/${escrow.id.toString()}`}
                        >
                          Approve
                          <ArrowUpRight aria-hidden="true" className="size-4" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {section === "transactions" && (
        <section id="transactions">
          <div className="mb-5">
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-tf-accent-soft">
              Transactions
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-tf-ink">
              Every on-chain record
            </h2>
            <p className="mt-2 max-w-2xl text-base text-tf-muted">
              Built from this contract&apos;s events on Arbitrum Sepolia. Each row
              links to the exact transaction on Arbiscan.
            </p>
          </div>

          {timeline.isError ? (
            <div
              className="surface-card rounded-2xl p-5 text-base leading-6 text-tf-muted"
              role="alert"
            >
              {timelineErrorMessage(
                timeline.error,
                "The configured RPC did not return the contract's event history, so transactions cannot be listed. Escrow balances are still read from contract state.",
              )}
            </div>
          ) : timeline.isLoading ? (
            <div
              aria-busy="true"
              className="surface-card animate-pulse rounded-2xl p-8 text-base text-tf-ink/85"
              role="status"
            >
              Loading transactions from Arbitrum Sepolia…
            </div>
          ) : events.length === 0 ? (
            <div className="surface-card rounded-2xl px-6 py-12 text-center">
              <History
                aria-hidden="true"
                className="mx-auto size-8 text-tf-muted"
              />
              <p className="mt-3 text-base text-tf-muted" role="status">
                No transactions yet. Escrow events appear here as they are mined.
              </p>
            </div>
          ) : (
            <div className="surface-card overflow-x-auto rounded-2xl">
              <table className="w-full min-w-205 text-left text-base">
                <thead className="text-sm font-semibold uppercase tracking-[0.12em] text-tf-muted">
                  <tr className="border-b border-tf-ink/10">
                    <th className="px-5 py-4">Activity</th>
                    <th className="px-5 py-4">Escrow</th>
                    <th className="px-5 py-4">Amount</th>
                    <th className="px-5 py-4">When</th>
                    <th className="px-5 py-4">Transaction</th>
                  </tr>
                </thead>
                <tbody>
                  {events.map((event) => (
                    <tr
                      className="border-b border-tf-ink/6 last:border-0"
                      key={event.id}
                    >
                      <td className="px-5 py-4 text-tf-ink">
                        {activityCopy[event.kind]}
                      </td>
                      <td className="px-5 py-4 font-mono text-sm text-tf-ink/80">
                        #{event.escrowId.toString()}
                      </td>
                      <td className="px-5 py-4 text-tf-ink/85">
                        {event.amount !== undefined ? money(event.amount) : "—"}
                      </td>
                      <td className="px-5 py-4 text-sm text-tf-muted">
                        {event.timestamp ? formatDeadline(event.timestamp) : "—"}
                      </td>
                      <td className="px-5 py-4">
                        <TransactionLink event={event} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {section === "refunds" && (
        <section id="refunds">
          <div className="mb-5">
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-tf-accent-soft">
              Refund history
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-tf-ink">
              Milestones returned to you
            </h2>
            <p className="mt-2 max-w-2xl text-base text-tf-muted">
              Completed refunds and deadline reclaims are listed. Prepared from
              the contract&apos;s <code>MilestoneRefunded</code> events, so the
              amounts match on-chain state.
            </p>
          </div>

          <div className="mb-5 grid gap-4 sm:grid-cols-2">
            <div className="surface-card rounded-2xl p-5 sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <p className="text-base font-medium text-tf-ink/80">
                  Total refunded
                </p>
                <span className="flex size-8 items-center justify-center rounded-lg bg-tf-accent/15 text-tf-accent-soft">
                  <RotateCcw aria-hidden="true" className="size-4" />
                </span>
              </div>
              <p className="mt-4 text-2xl font-semibold tracking-tight text-tf-ink">
                {money(totals.refunded)}
              </p>
              <p className="mt-1 text-sm text-tf-muted">Returned from escrow</p>
            </div>
            <div className="surface-card rounded-2xl p-5 sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <p className="text-base font-medium text-tf-ink/80">Refund events</p>
                <span className="flex size-8 items-center justify-center rounded-lg bg-tf-accent/15 text-tf-accent-soft">
                  <History aria-hidden="true" className="size-4" />
                </span>
              </div>
              <p className="mt-4 text-2xl font-semibold tracking-tight text-tf-ink">
                {timeline.isLoading
                  ? "…"
                  : timeline.isError
                    ? "—"
                    : String(refundRows.length)}
              </p>
              <p className="mt-1 text-sm text-tf-muted">
                Completed refunds and reclaims
              </p>
            </div>
          </div>

          {timeline.isError ? (
            <div
              className="surface-card rounded-2xl p-5 text-base leading-6 text-tf-muted"
              role="alert"
            >
              {timelineErrorMessage(
                timeline.error,
                "The configured RPC did not return refund events. The total above is still read from contract state.",
              )}
            </div>
          ) : timeline.isLoading ? (
            <div
              aria-busy="true"
              className="surface-card animate-pulse rounded-2xl p-8 text-base text-tf-ink/85"
              role="status"
            >
              Loading refund events from Arbitrum Sepolia…
            </div>
          ) : refundRows.length === 0 ? (
            <div className="surface-card rounded-2xl px-6 py-12 text-center">
              <RotateCcw
                aria-hidden="true"
                className="mx-auto size-8 text-tf-muted"
              />
              <p className="mt-3 text-base text-tf-muted" role="status">
                No refunds or reclaims yet. Refunded and reclaimed milestones
                appear here with their transaction hash.
              </p>
            </div>
          ) : (
            <div className="surface-card overflow-x-auto rounded-2xl">
              <table className="w-full min-w-225 text-left text-base">
                <thead className="text-sm font-semibold uppercase tracking-[0.12em] text-tf-muted">
                  <tr className="border-b border-tf-ink/10">
                    <th className="px-5 py-4">Escrow</th>
                    <th className="px-5 py-4">Project</th>
                    <th className="px-5 py-4">Milestone</th>
                    <th className="px-5 py-4">Type</th>
                    <th className="px-5 py-4">Returned</th>
                    <th className="px-5 py-4">Settled</th>
                    <th className="px-5 py-4">Transaction</th>
                  </tr>
                </thead>
                <tbody>
                  {refundRows.map((event) => {
                    const escrow = mine.find(
                      (item) => item.id === event.escrowId,
                    );
                    return (
                      <tr
                        className="border-b border-tf-ink/6 last:border-0"
                        key={event.id}
                      >
                        <td className="px-5 py-4 font-mono text-sm text-tf-ink/80">
                          #{event.escrowId.toString()}
                        </td>
                        <td className="px-5 py-4 text-tf-ink">
                          {escrow ? titleFor(escrow) : "Unknown escrow"}
                        </td>
                        <td className="px-5 py-4 text-tf-ink/80">
                          {event.milestoneId !== undefined
                            ? `Milestone ${Number(event.milestoneId) + 1}`
                            : "—"}
                        </td>
                        <td className="px-5 py-4 text-sm text-tf-ink/80">
                          {event.kind === "reclaimed"
                            ? "Deadline reclaim"
                            : "Mutual refund"}
                        </td>
                        <td className="px-5 py-4 font-semibold text-emerald-200">
                          {event.amount !== undefined ? money(event.amount) : "—"}
                        </td>
                        <td className="px-5 py-4 text-sm text-tf-muted">
                          {event.timestamp
                            ? formatDeadline(event.timestamp)
                            : "—"}
                        </td>
                        <td className="px-5 py-4">
                          <TransactionLink event={event} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {section === "settings" && (
        <section id="settings">
          <div className="mb-5">
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-tf-accent-soft">
              Settings
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-tf-ink">
              Wallet and connection
            </h2>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="surface-card rounded-2xl p-5 sm:p-6">
              <div className="flex items-center gap-2 text-base font-semibold text-tf-ink">
                <Wallet aria-hidden="true" className="size-4 text-tf-accent-soft" />
                Connected wallet
              </div>
              <p className="mt-3 break-all font-mono text-sm text-tf-ink/80">
                {account.address}
              </p>
              <p className="mt-2 text-base text-tf-muted">
                Network: {account.chain?.name ?? "Not connected"} · role: Client
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <WalletConnection />
              </div>
            </div>

            <div className="surface-card rounded-2xl p-5 sm:p-6">
              <div className="flex items-center gap-2 text-base font-semibold text-tf-ink">
                <ShieldCheck
                  aria-hidden="true"
                  className="size-4 text-tf-accent-soft"
                />
                Contract
              </div>
              <p className="mt-3 break-all font-mono text-sm text-tf-ink/80">
                {trustflowContractAddress}
              </p>
              <p className="mt-2 text-base text-tf-muted">
                {trustflowChain.name} · chain {trustflowChain.id}
              </p>
              <p className="mt-3 break-all font-mono text-sm text-tf-ink/80">
                Token {paymentToken.tokenAddress ?? "—"}
              </p>
              <a
                className="mt-4 inline-flex items-center gap-1 text-base font-semibold text-tf-accent-soft hover:text-tf-ink"
                href={`${trustflowChain.blockExplorers.default.url}/address/${trustflowContractAddress}`}
                rel="noreferrer"
                target="_blank"
              >
                View on Arbiscan
                <ExternalLink aria-hidden="true" className="size-4" />
              </a>
            </div>
          </div>

          <p className="mt-6 max-w-3xl text-base leading-6 text-tf-muted/80">
            The role is a view preference. On-chain permissions always come from
            the escrow record, so a wrong role can never unlock an action. This
            dashboard scans escrow IDs sequentially — a documented testnet
            limitation.
          </p>
        </section>
      )}

      {section === "help" && (
        <section id="help">
          <div className="mb-5">
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-tf-accent-soft">
              Help &amp; support
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-tf-ink">
              Answers for the client side
            </h2>
            <p className="mt-2 max-w-2xl text-base text-tf-muted">
              TRUSTFLOW is a testnet MVP. These answers describe what the deployed
              contract actually does.
            </p>
          </div>

          <div className="surface-card divide-y divide-tf-ink/[0.07] rounded-2xl">
            {helpTopics.map((topic) => (
              <details className="group p-5 sm:p-6" key={topic.question}>
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-base font-semibold text-tf-ink marker:hidden">
                  {topic.question}
                  <span
                    aria-hidden="true"
                    className="text-tf-muted transition group-open:rotate-45"
                  >
                    +
                  </span>
                </summary>
                <p className="mt-3 max-w-2xl text-base leading-7 text-tf-muted">
                  {topic.answer}
                </p>
              </details>
            ))}
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <div className="surface-card rounded-2xl p-5 sm:p-6">
              <h3 className="text-base font-semibold text-tf-ink">
                Testnet tools
              </h3>
              <div className="mt-3 grid gap-2 text-base">
                <a
                  className="inline-flex items-center gap-2 font-semibold text-tf-accent-soft hover:text-tf-ink"
                  href="https://faucet.circle.com/"
                  rel="noreferrer"
                  target="_blank"
                >
                  Circle USDC faucet
                  <ExternalLink aria-hidden="true" className="size-4" />
                </a>
                <a
                  className="inline-flex items-center gap-2 font-semibold text-tf-accent-soft hover:text-tf-ink"
                  href={trustflowChain.blockExplorers.default.url}
                  rel="noreferrer"
                  target="_blank"
                >
                  Arbiscan — Arbitrum Sepolia
                  <ExternalLink aria-hidden="true" className="size-4" />
                </a>
                <a
                  className="inline-flex items-center gap-2 font-semibold text-tf-accent-soft hover:text-tf-ink"
                  href="https://metamask.io/"
                  rel="noreferrer"
                  target="_blank"
                >
                  MetaMask wallet
                  <ExternalLink aria-hidden="true" className="size-4" />
                </a>
              </div>
            </div>

            <div className="surface-card rounded-2xl p-5 sm:p-6">
              <h3 className="text-base font-semibold text-tf-ink">
                Never use real funds
              </h3>
              <p className="mt-2 text-base leading-7 text-tf-muted">
                This deployment lives on Arbitrum Sepolia and holds test USDC only.
                Never send mainnet assets to the escrow contract or any address on
                this page.
              </p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

const activityTone: Record<TimelineKind, string> = {
  funded: "border-tf-ink/15 bg-tf-ink/[0.06] text-tf-ink/75",
  submitted: "border-indigo-300/25 bg-indigo-300/10 text-indigo-200",
  approved: "border-tf-accent/40 bg-tf-accent/15 text-tf-accent-soft",
  paid: "border-emerald-300/25 bg-emerald-300/10 text-emerald-200",
  "refund-proposed": "border-amber-300/25 bg-amber-300/10 text-amber-200",
  "refund-cancelled": "border-tf-ink/15 bg-tf-ink/[0.06] text-tf-ink/75",
  "refund-expired": "border-tf-ink/15 bg-tf-ink/[0.06] text-tf-ink/75",
  refunded: "border-rose-300/25 bg-rose-300/10 text-rose-200",
  reclaimed: "border-amber-300/25 bg-amber-300/10 text-amber-200",
  completed: "border-tf-accent/40 bg-tf-accent/15 text-tf-accent-soft",
  cancelled: "border-rose-300/25 bg-rose-300/10 text-rose-200",
  unknown: "border-tf-ink/15 bg-tf-ink/[0.06] text-tf-ink/75",
};

function activityIcon(event: TimelineEvent) {
  switch (event.kind) {
    case "paid":
      return <Send aria-hidden="true" className="size-4" />;
    case "submitted":
      return <FileUp aria-hidden="true" className="size-4" />;
    case "approved":
      return <FileCheck2 aria-hidden="true" className="size-4" />;
    case "refunded":
    case "reclaimed":
    case "refund-proposed":
    case "refund-cancelled":
    case "refund-expired":
      return <RotateCcw aria-hidden="true" className="size-4" />;
    case "cancelled":
      return <XCircle aria-hidden="true" className="size-4" />;
    case "funded":
      return <Coins aria-hidden="true" className="size-4" />;
    default:
      return <ShieldCheck aria-hidden="true" className="size-4" />;
  }
}

function TransactionLink({ event }: { event: TimelineEvent }) {
  return (
    <a
      className="inline-flex items-center gap-1 font-mono text-sm text-tf-accent-soft hover:text-tf-ink"
      href={getTransactionExplorerUrl(event.txHash)}
      rel="noreferrer"
      target="_blank"
    >
      {shortenHash(event.txHash)}
      <ExternalLink aria-hidden="true" className="size-3.5" />
    </a>
  );
}

const helpTopics = [
  {
    question: "What does funding an escrow do?",
    answer:
      "Funding locks the full project amount in the escrow contract before the earliest milestone deadline. The token is fixed for this deployment and never chosen per project. Fees on transfer are rejected, so the amount received must match exactly.",
  },
  {
    question: "How does approving a milestone work?",
    answer:
      "Only the freelancer can submit a milestone, and only the client can approve it. Approval transfers that milestone's exact amount to the freelancer in the same transaction. Late approval is allowed; deadlines never auto-release or auto-refund funds.",
  },
  {
    question: "How do refunds work?",
    answer:
      "Refunds are mutual. Either side proposes a refund for an unpaid milestone, the other confirms it, and the proposer can cancel. If a proposal sits for seven days, anyone can clear it. Paid milestones cannot be refunded. Separately, a client can reclaim a milestone the freelancer never submitted before its deadline; a reclaim needs no confirmation and stores no refund reason.",
  },
  {
    question: "Where are project titles stored?",
    answer:
      "The contract stores only a project reference hash. The readable brief stays in this browser and is shared through a link fragment. When a brief is present, this dashboard verifies it against the on-chain reference before showing its title.",
  },
  {
    question: "Why do I see only my own escrows?",
    answer:
      "The dashboard scans escrow IDs from the contract and keeps the ones where your connected address is the client. There is no indexer, so very large deployments would load slowly — a documented testnet limitation.",
  },
];
