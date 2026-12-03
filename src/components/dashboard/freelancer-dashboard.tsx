"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAccount, useBlock, usePublicClient } from "wagmi";
import { keccak256, toBytes, type Hash, type Hex } from "viem";
import {
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Coins,
  ExternalLink,
  FileCheck2,
  FileUp,
  History,
  Laptop,
  Lock,
  Repeat,
  ShieldCheck,
  Wallet,
  WalletCards,
  XCircle,
} from "lucide-react";
import { TransactionFeedback } from "@/components/web3/transaction-feedback";
import { RoleGateView, useRoleGate } from "@/components/wallet/role-gate";
import { WalletConnection } from "@/components/wallet/wallet-connection";
import { loadEscrowMetadata } from "@/lib/escrow-metadata";
import {
  formatDeadline,
  formatTokenAmount,
  getEscrowStatus,
  getMilestoneStatus,
  shortenHash,
} from "@/lib/web3/escrow-format";
import {
  getTransactionExplorerUrl,
  trustflowContractAddress,
  trustflowContractError,
} from "@/lib/web3/trustflow-contract-config";
import { trustflowChain } from "@/lib/web3/config";
import { trustflowEventAbi } from "@/lib/web3/trustflow-escrow-abi";
import {
  usePaymentToken,
  useTrustflowTransactions,
  useUserEscrows,
} from "@/lib/web3/use-trustflow-contract";
import {
  setTrustflowRole,
  useTrustflowRole,
} from "@/lib/web3/use-trustflow-role";
import { shortenAddress } from "@/lib/web3/wallet-utils";

/** Block the escrow was deployed in — the start of its event history. */
const DEPLOY_BLOCK = BigInt(334440224);

const subscribeNoop = () => () => {};
const NOTES_KEY = "trustflow:submission-notes";

type EscrowList = ReturnType<typeof useUserEscrows>["escrows"];
type WalletEscrow = EscrowList[number];

type MilestoneRow = {
  index: number;
  amount: bigint;
  deadline: bigint;
  status: number;
  deliverableRef: Hex;
};

function readMilestones(escrow: WalletEscrow): MilestoneRow[] {
  return escrow.milestones.flatMap((entry, index) =>
    entry?.status === "success"
      ? [
          {
            index,
            amount: entry.result.amount,
            deadline: entry.result.deadline,
            status: entry.result.status,
            deliverableRef: entry.result.deliverableRef,
          },
        ]
      : [],
  );
}

type TimelineKind =
  | "funded"
  | "submitted"
  | "approved"
  | "paid"
  | "refund-proposed"
  | "refunded"
  | "completed"
  | "cancelled";

type TimelineEvent = {
  id: string;
  kind: TimelineKind;
  escrowId: bigint;
  milestoneId?: bigint;
  freelancer?: string;
  amount?: bigint;
  blockNumber: bigint;
  timestamp: bigint;
  txHash: Hash;
};

const asBig = (value: unknown) =>
  typeof value === "bigint" ? value : BigInt(0);

/**
 * Contract events from the deployment block to now: payment receipts for the
 * history table and a readable activity feed. Nothing is invented — if the RPC
 * refuses the range the section reports that instead of guessing.
 */
function useEscrowTimeline(enabled: boolean) {
  const client = usePublicClient();
  return useQuery({
    queryKey: ["trustflow-timeline", trustflowContractAddress],
    enabled: enabled && Boolean(client && trustflowContractAddress),
    retry: false,
    staleTime: 30_000,
    queryFn: async (): Promise<TimelineEvent[]> => {
      if (!client || !trustflowContractAddress) return [];
      const logs = await client.getContractEvents({
        address: trustflowContractAddress,
        abi: trustflowEventAbi,
        fromBlock: DEPLOY_BLOCK,
      });
      const blockNumbers = [...new Set(logs.map((log) => log.blockNumber))];
      const timestamps = new Map<bigint, bigint>();
      await Promise.all(
        blockNumbers.map(async (blockNumber) => {
          const block = await client.getBlock({ blockNumber });
          if (block.number !== null) timestamps.set(block.number, block.timestamp);
        }),
      );
      return logs.flatMap((log): TimelineEvent[] => {
        const args = log.args as unknown as Record<string, unknown>;
        const base = {
          id: `${log.transactionHash}-${log.logIndex}`,
          escrowId: asBig(args.escrowId),
          blockNumber: log.blockNumber,
          timestamp: timestamps.get(log.blockNumber) ?? BigInt(0),
          txHash: log.transactionHash,
        };
        switch (log.eventName) {
          case "EscrowFunded":
            return [{ ...base, kind: "funded", amount: asBig(args.amount) }];
          case "MilestoneSubmitted":
            return [
              { ...base, kind: "submitted", milestoneId: asBig(args.milestoneId) },
            ];
          case "MilestoneApproved":
            return [
              {
                ...base,
                kind: "approved",
                milestoneId: asBig(args.milestoneId),
                amount: asBig(args.amount),
              },
            ];
          case "MilestonePaid":
            return [
              {
                ...base,
                kind: "paid",
                milestoneId: asBig(args.milestoneId),
                amount: asBig(args.amount),
                freelancer: String(args.freelancer ?? ""),
              },
            ];
          case "RefundProposed":
            return [
              {
                ...base,
                kind: "refund-proposed",
                milestoneId: asBig(args.milestoneId),
              },
            ];
          case "MilestoneRefunded":
            return [
              {
                ...base,
                kind: "refunded",
                milestoneId: asBig(args.milestoneId),
                amount: asBig(args.amount),
              },
            ];
          case "EscrowCompleted":
            return [{ ...base, kind: "completed" }];
          case "EscrowCancelled":
            return [{ ...base, kind: "cancelled" }];
          default:
            return [];
        }
      });
    },
  });
}

type SubmissionNotes = Record<string, string>;

const EMPTY_NOTES: SubmissionNotes = {};

function readStoredNotes(): SubmissionNotes {
  try {
    const raw = window.localStorage.getItem(NOTES_KEY);
    return raw ? (JSON.parse(raw) as SubmissionNotes) : EMPTY_NOTES;
  } catch {
    return EMPTY_NOTES;
  }
}

// One small store so the form and the pending list share the same notes
// without a setState-in-effect round trip.
let notesCache: SubmissionNotes | undefined;
const noteListeners = new Set<() => void>();

function getNotes(): SubmissionNotes {
  if (notesCache === undefined) notesCache = readStoredNotes();
  return notesCache;
}

function subscribeNotes(listener: () => void) {
  noteListeners.add(listener);
  return () => {
    noteListeners.delete(listener);
  };
}

function saveSubmissionNote(key: string, note: string) {
  notesCache = { ...getNotes(), [key]: note };
  try {
    window.localStorage.setItem(NOTES_KEY, JSON.stringify(notesCache));
  } catch {
    // private mode: the note simply is not kept
  }
  for (const listener of noteListeners) listener();
}

function useSubmissionNotes() {
  return useSyncExternalStore(subscribeNotes, getNotes, () => EMPTY_NOTES);
}

const escrowTone: Record<number, string> = {
  0: "border-amber-300/25 bg-amber-300/10 text-amber-200",
  1: "border-emerald-300/25 bg-emerald-300/10 text-emerald-200",
  2: "border-tf-accent/40 bg-tf-accent/15 text-tf-accent-soft",
  3: "border-rose-300/25 bg-rose-300/10 text-rose-200",
};

const milestoneTone: Record<number, string> = {
  0: "border-tf-ink/15 bg-tf-ink/[0.06] text-tf-ink/80",
  1: "border-indigo-300/25 bg-indigo-300/10 text-indigo-200",
  2: "border-amber-300/25 bg-amber-300/10 text-amber-200",
  3: "border-emerald-300/25 bg-emerald-300/10 text-emerald-200",
  4: "border-rose-300/25 bg-rose-300/10 text-rose-200",
};

function timeAgo(seconds: bigint) {
  if (!seconds) return "";
  const diff = Math.max(0, Math.floor(Date.now() / 1000) - Number(seconds));
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86_400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86_400)}d ago`;
}

const activityCopy: Record<TimelineKind, string> = {
  funded: "Escrow funded by the client",
  submitted: "Milestone submitted",
  approved: "Client approved a milestone",
  paid: "Payment released to you",
  "refund-proposed": "Refund proposed on a milestone",
  refunded: "Milestone refunded to the client",
  completed: "Escrow completed",
  cancelled: "Escrow cancelled",
};

export type FreelancerSection =
  | "projects"
  | "active"
  | "submit"
  | "payments"
  | "history"
  | "settings";

export function FreelancerDashboard({
  section,
}: {
  section?: FreelancerSection;
}) {
  const router = useRouter();
  const account = useAccount();
  const role = useTrustflowRole();
  const isHydrated = useSyncExternalStore(subscribeNoop, () => true, () => false);

  useEffect(() => {
    if (isHydrated && !role) router.replace("/#roles");
  }, [isHydrated, role, router]);

  const { escrows, isLoading, isError, error, refetch } = useUserEscrows();
  const paymentToken = usePaymentToken();
  const gate = useRoleGate(role);
  const block = useBlock({ watch: true });
  const now = block.data?.timestamp;
  const wallet = account.address?.toLowerCase();

  const [titles, setTitles] = useState<Record<string, string>>({});
  const notes = useSubmissionNotes();

  const mine = useMemo(
    () => escrows.filter((escrow) => escrow.freelancer.toLowerCase() === wallet),
    [escrows, wallet],
  );

  const briefKey = mine.map((escrow) => escrow.projectRef).join(",");
  useEffect(() => {
    let cancelled = false;
    const next: Record<string, string> = {};
    for (const projectRef of briefKey.split(",").filter(Boolean)) {
      const metadata = loadEscrowMetadata(projectRef);
      if (metadata) next[projectRef.toLowerCase()] = metadata.title;
    }
    queueMicrotask(() => {
      if (!cancelled) setTitles(next);
    });
    return () => {
      cancelled = true;
    };
  }, [briefKey]);

  const titleFor = (escrow: WalletEscrow) =>
    titles[escrow.projectRef.toLowerCase()] ?? `Escrow #${escrow.id.toString()}`;

  const timeline = useEscrowTimeline(Boolean(account.isConnected));
  const eventList = timeline.data;
  const historyUnavailable = timeline.isError;

  const myIds = useMemo(
    () => new Set(mine.map((escrow) => escrow.id.toString())),
    [mine],
  );

  const events = useMemo(
    () =>
      (eventList ?? [])
        .filter((event) => myIds.has(event.escrowId.toString()))
        .sort((a, b) => Number(b.blockNumber - a.blockNumber)),
    [eventList, myIds],
  );

  const payments = useMemo(
    () =>
      events.filter(
        (event) =>
          event.kind === "paid" &&
          event.freelancer?.toLowerCase() === account.address?.toLowerCase(),
      ),
    [events, account.address],
  );

  const money = (value: bigint) =>
    paymentToken.decimals === undefined
      ? "—"
      : `${formatTokenAmount(value, paymentToken.decimals)} ${paymentToken.symbol ?? ""}`;

  const totals = useMemo(() => {
    let received = BigInt(0);
    let pendingPayments = BigInt(0);
    let pendingSubmissions = 0;
    let active = 0;
    let completed = 0;
    for (const escrow of mine) {
      received += escrow.releasedAmount;
      if (escrow.status === 1) active += 1;
      if (escrow.status === 2) completed += 1;
      for (const milestone of readMilestones(escrow)) {
        if (escrow.status !== 1) continue;
        if (milestone.status === 0) pendingSubmissions += 1;
        if (milestone.status === 1) pendingPayments += milestone.amount;
      }
    }
    return { received, pendingPayments, pendingSubmissions, active, completed };
  }, [mine]);

  if (trustflowContractError || !trustflowContractAddress) {
    return (
      <div
        className="rounded-2xl border border-tf-ink/20 bg-tf-ink/[0.04] p-5 text-base leading-7 text-tf-ink"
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

  if (!account.isConnected) {
    return (
      <div className="surface-card rounded-2xl px-6 py-14 text-center">
        <span className="inline-flex items-center gap-2 rounded-full border border-tf-ink/30 bg-tf-ink/10 px-4 py-1.5 text-sm font-semibold text-tf-ink">
          <Laptop aria-hidden="true" className="size-4" />
          Freelancer · connect to continue
        </span>
        <WalletCards aria-hidden="true" className="mx-auto mt-6 size-10 text-tf-ink" />
        <h2 className="mt-4 text-2xl font-semibold tracking-tight text-tf-ink">
          Connect your wallet
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-base leading-7 text-tf-muted">
          Connect the MetaMask account your clients named as the freelancer. This
          dashboard only lists escrows where that address holds the freelancer role
          on-chain.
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
        Loading your escrow records from Arbitrum Sepolia…
      </div>
    );
  }

  if (isError || paymentToken.isError) {
    return (
      <div
        className="rounded-2xl border border-tf-ink/20 bg-tf-ink/[0.04] p-5 text-base text-tf-ink"
        role="alert"
      >
        <p>Could not load escrow records from the configured contract.</p>
        {error instanceof Error && <p className="mt-2 text-sm">{error.message}</p>}
        <button
          className="mt-4 h-11 rounded-lg border border-tf-ink/20 px-4 text-sm font-semibold hover:bg-tf-ink/[0.06]"
          onClick={() => void refetch()}
          type="button"
        >
          Retry
        </button>
      </div>
    );
  }

  const stats = [
    {
      label: "Total earnings",
      value: money(totals.received),
      hint: "Released to you so far",
      icon: Coins,
    },
    {
      label: "Active projects",
      value: String(totals.active),
      hint: "Funded and in progress",
      icon: Lock,
    },
    {
      label: "Pending submissions",
      value: String(totals.pendingSubmissions),
      hint: "Milestones still to submit",
      icon: Clock,
    },
    {
      label: "Pending payments",
      value: money(totals.pendingPayments),
      hint: "Submitted, awaiting approval",
      icon: FileCheck2,
    },
    {
      label: "Completed projects",
      value: String(totals.completed),
      hint: "Fully settled agreements",
      icon: CheckCircle2,
    },
  ];

  const activeEscrows = mine.filter((escrow) => escrow.status === 1);
  const payable = mine.flatMap((escrow) =>
    escrow.status === 1
      ? readMilestones(escrow)
          .filter((milestone) => milestone.status !== 3 && milestone.status !== 4)
          .map((milestone) => ({ escrow, milestone }))
      : [],
  );

  return (
    <div className="space-y-10">
      {!section && (
      <section
        id="overview"
        aria-label="Freelancer overview"
        className="scroll-mt-28 space-y-5"
      >
        <div className="surface-card flex flex-col gap-4 rounded-2xl p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="min-w-0">
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-tf-muted">
              Viewing as
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-2 rounded-full border border-tf-accent/40 bg-tf-accent/15 px-3.5 py-1.5 text-sm font-semibold text-tf-accent-soft">
                <Laptop aria-hidden="true" className="size-4" />
                Freelancer
              </span>
              <span className="break-all font-mono text-sm text-tf-ink/85">
                {account.address}
              </span>
            </div>
          </div>
          <button
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-tf-ink/15 bg-tf-ink/[0.05] px-4 text-sm font-semibold text-tf-ink transition hover:border-tf-ink/40 hover:bg-tf-ink/10"
            onClick={() => {
              setTrustflowRole(undefined);
              router.push("/#roles");
            }}
            type="button"
          >
            <Repeat aria-hidden="true" className="size-4" />
            Switch role
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {stats.map(({ label, value, hint, icon: Icon }) => (
            <div className="surface-card rounded-2xl p-5" key={label}>
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-medium text-tf-ink/80">{label}</p>
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-tf-accent/15 text-tf-accent-soft">
                  <Icon aria-hidden="true" className="size-4" />
                </span>
              </div>
              <p className="mt-4 break-words text-2xl font-semibold tracking-tight text-tf-ink">
                {value}
              </p>
              <p className="mt-1 text-xs text-tf-muted">{hint}</p>
            </div>
          ))}
        </div>
      </section>
      )}

      {section === "projects" && (
      <section id="projects">
        <div className="mb-5">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-tf-accent-soft">
            My projects
          </p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-tf-ink">
            Every escrow that names you
          </h2>
          <p className="mt-2 max-w-2xl text-base text-tf-muted">
            Amounts, statuses and milestone progress come straight from the
            contract. Titles appear when the brief is saved in this browser.
          </p>
        </div>

        {mine.length === 0 ? (
          <div className="surface-card rounded-2xl px-6 py-14 text-center">
            <h3 className="text-lg font-semibold text-tf-ink">
              No escrow lists this wallet as the freelancer yet
            </h3>
            <p className="mx-auto mt-2 max-w-lg text-base leading-7 text-tf-muted">
              Ask your client to create the escrow with this address, then open the
              escrow link they share.
            </p>
          </div>
        ) : (
          <div className="surface-card overflow-x-auto rounded-2xl">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="text-xs font-semibold uppercase tracking-[0.12em] text-tf-muted">
                <tr className="border-b border-tf-ink/10">
                  <th className="px-5 py-4">Project</th>
                  <th className="px-5 py-4">Client</th>
                  <th className="px-5 py-4">Total</th>
                  <th className="px-5 py-4">Received</th>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4 text-right">Details</th>
                </tr>
              </thead>
              <tbody>
                {mine.map((escrow) => (
                  <tr
                    className="border-b border-tf-ink/[0.06] last:border-0 hover:bg-tf-ink/[0.03]"
                    key={escrow.id.toString()}
                  >
                    <td className="px-5 py-4">
                      <p className="font-semibold text-tf-ink">{titleFor(escrow)}</p>
                      <p className="mt-0.5 font-mono text-xs text-tf-muted">
                        Escrow #{escrow.id.toString()}
                      </p>
                    </td>
                    <td className="px-5 py-4 font-mono text-xs text-tf-ink/80">
                      {shortenAddress(escrow.client)}
                    </td>
                    <td className="px-5 py-4 text-tf-ink/85">
                      {money(escrow.totalAmount)}
                    </td>
                    <td className="px-5 py-4 text-tf-ink/85">
                      {money(escrow.releasedAmount)}
                    </td>
                    <td className="px-5 py-4">
                      <span
                        className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${
                          escrowTone[escrow.status] ?? escrowTone[0]
                        }`}
                      >
                        {getEscrowStatus(escrow.status)}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-right">
                      <Link
                        className="inline-flex items-center gap-1 text-sm font-semibold text-tf-accent-soft transition hover:text-tf-ink"
                        href={`/escrow/${escrow.id.toString()}`}
                      >
                        View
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

      {section === "active" && (
      <section id="active">
        <div className="mb-5">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-tf-accent-soft">
            Active escrows
          </p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-tf-ink">
            Work in progress
          </h2>
          <p className="mt-2 max-w-2xl text-base text-tf-muted">
            Funded agreements with milestones still open. Deadlines are the
            contract&apos;s, in UTC.
          </p>
        </div>

        {activeEscrows.length === 0 ? (
          <div className="surface-card rounded-2xl px-6 py-12 text-center">
            <p className="text-base text-tf-muted" role="status">
              No active escrow right now. Funded projects appear here.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {activeEscrows.map((escrow) => {
              const milestones = readMilestones(escrow);
              const paid = milestones.filter((m) => m.status === 3).length;
              const progress =
                milestones.length === 0
                  ? 0
                  : Math.round((paid / milestones.length) * 100);
              const remaining =
                escrow.totalAmount - escrow.releasedAmount - escrow.refundedAmount;
              return (
                <article
                  className="surface-card flex flex-col gap-5 rounded-2xl p-5 sm:p-6"
                  key={escrow.id.toString()}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="font-mono text-xs text-tf-muted">
                        Escrow #{escrow.id.toString()}
                      </p>
                      <h3 className="mt-1 truncate text-lg font-semibold text-tf-ink">
                        {titleFor(escrow)}
                      </h3>
                      <p className="mt-1 break-all font-mono text-xs text-tf-muted">
                        Client {shortenAddress(escrow.client)}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full border border-emerald-300/25 bg-emerald-300/10 px-3 py-1 text-xs font-semibold text-emerald-200">
                      {getEscrowStatus(escrow.status)}
                    </span>
                  </div>

                  <dl className="grid grid-cols-3 gap-3 rounded-xl border border-tf-ink/10 bg-tf-ink/[0.03] p-4">
                    <div>
                      <dt className="text-[11px] uppercase tracking-[0.1em] text-tf-muted">
                        Total
                      </dt>
                      <dd className="mt-1 text-sm font-semibold text-tf-ink">
                        {money(escrow.totalAmount)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] uppercase tracking-[0.1em] text-tf-muted">
                        Received
                      </dt>
                      <dd className="mt-1 text-sm font-semibold text-emerald-200">
                        {money(escrow.releasedAmount)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] uppercase tracking-[0.1em] text-tf-muted">
                        Remaining
                      </dt>
                      <dd className="mt-1 text-sm font-semibold text-tf-ink">
                        {money(remaining)}
                      </dd>
                    </div>
                  </dl>

                  <div>
                    <div className="flex items-center justify-between text-xs text-tf-muted">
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
                  </div>

                  <Link
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-tf-ink/15 bg-tf-ink/[0.05] px-4 text-sm font-semibold text-tf-ink transition hover:border-tf-accent/50 hover:bg-tf-accent/10"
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

      {section === "submit" && (
      <section id="submit">
        <div className="mb-5">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-tf-accent-soft">
            Submit milestone
          </p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-tf-ink">
            Hand in work against a milestone
          </h2>
          <p className="mt-2 max-w-2xl text-base text-tf-muted">
            The contract stores only a hash of your deliverable reference. Keep the
            actual files or URLs and share them with your client.
          </p>
        </div>

        <SubmitMilestonePanel
          escrows={activeEscrows}
          decimals={paymentToken.decimals}
          money={money}
          notes={notes}
          now={now}
          onNote={saveSubmissionNote}
          onSubmitted={() => {
            void refetch();
            void paymentToken.refetchBalance();
            void timeline.refetch();
          }}
        />
      </section>
      )}

      {section === "payments" && (
      <section id="pending">
        <div className="mb-5">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-tf-accent-soft">
            Pending payments
          </p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-tf-ink">
            Money still inside escrow
          </h2>
          <p className="mt-2 max-w-2xl text-base text-tf-muted">
            Every open milestone on your active escrows, with what has to happen
            before it can pay out.
          </p>
        </div>

        {payable.length === 0 ? (
          <div className="surface-card rounded-2xl px-6 py-12 text-center">
            <p className="text-base text-tf-muted" role="status">
              Nothing pending. Paid and refunded milestones move to payment history.
            </p>
          </div>
        ) : (
          <div className="surface-card divide-y divide-tf-ink/[0.07] rounded-2xl">
            {payable.map(({ escrow, milestone }) => {
              const note = notes[`${escrow.id.toString()}:${milestone.index}`];
              const nextStep =
                milestone.status === 0
                  ? "Submit the deliverable"
                  : milestone.status === 1
                    ? "Awaiting client approval"
                    : "Refund proposal open";
              return (
                <div
                  className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between sm:gap-6"
                  key={`${escrow.id.toString()}-${milestone.index}`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-tf-ink">{titleFor(escrow)}</p>
                      <span className="font-mono text-xs text-tf-muted">
                        Escrow #{escrow.id.toString()} · Milestone {milestone.index + 1}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-tf-muted">
                      Deadline {formatDeadline(milestone.deadline)} · {nextStep}
                    </p>
                    {note && (
                      <p className="mt-2 rounded-lg border border-tf-ink/10 bg-tf-ink/[0.03] px-3 py-2 text-xs leading-5 text-tf-ink/75">
                        Your note: {note}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-3 sm:text-right">
                    <div>
                      <p className="text-sm font-semibold text-tf-ink">
                        {money(milestone.amount)}
                      </p>
                      <span
                        className={`mt-1 inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          milestoneTone[milestone.status] ?? milestoneTone[0]
                        }`}
                      >
                        {getMilestoneStatus(milestone.status)}
                      </span>
                    </div>
                    <Link
                      className="inline-flex size-10 items-center justify-center rounded-xl border border-tf-ink/12 text-tf-muted transition hover:border-tf-accent/50 hover:text-tf-ink"
                      href={`/escrow/${escrow.id.toString()}`}
                      aria-label={`Open escrow ${escrow.id.toString()}`}
                    >
                      <ArrowUpRight aria-hidden="true" className="size-4" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
      )}

      {section === "history" && (
      <section id="history">
        <div className="mb-5">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-tf-accent-soft">
            Payment history
          </p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-tf-ink">
            USDC released to you
          </h2>
          <p className="mt-2 max-w-2xl text-base text-tf-muted">
            Built from the contract&apos;s <code>MilestonePaid</code> events, so each
            row links to the exact Arbitrum Sepolia transaction.
          </p>
        </div>

        {historyUnavailable ? (
          <div
            className="surface-card rounded-2xl p-5 text-sm leading-6 text-tf-muted"
            role="alert"
          >
            The configured RPC did not return the contract&apos;s event history, so
            payment receipts cannot be listed. Escrow balances above are still read
            from contract state.
          </div>
        ) : payments.length === 0 ? (
          <div className="surface-card rounded-2xl px-6 py-12 text-center">
            <History
              aria-hidden="true"
              className="mx-auto size-8 text-tf-muted"
            />
            <p className="mt-3 text-base text-tf-muted" role="status">
              No payments released yet. Approved milestones show up here with their
              transaction hash.
            </p>
          </div>
        ) : (
          <div className="surface-card overflow-x-auto rounded-2xl">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="text-xs font-semibold uppercase tracking-[0.12em] text-tf-muted">
                <tr className="border-b border-tf-ink/10">
                  <th className="px-5 py-4">Escrow</th>
                  <th className="px-5 py-4">Project</th>
                  <th className="px-5 py-4">Milestone</th>
                  <th className="px-5 py-4">Received</th>
                  <th className="px-5 py-4">Paid</th>
                  <th className="px-5 py-4">Transaction</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((event) => {
                  const escrow = mine.find(
                    (item) => item.id === event.escrowId,
                  );
                  return (
                    <tr
                      className="border-b border-tf-ink/[0.06] last:border-0"
                      key={event.id}
                    >
                      <td className="px-5 py-4 font-mono text-xs text-tf-ink/80">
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
                      <td className="px-5 py-4 font-semibold text-emerald-200">
                        {event.amount !== undefined ? money(event.amount) : "—"}
                      </td>
                      <td className="px-5 py-4 text-xs text-tf-muted">
                        {formatDeadline(event.timestamp)}
                      </td>
                      <td className="px-5 py-4">
                        <a
                          className="inline-flex items-center gap-1 font-mono text-xs text-tf-accent-soft hover:text-tf-ink"
                          href={getTransactionExplorerUrl(event.txHash)}
                          rel="noreferrer"
                          target="_blank"
                        >
                          {shortenHash(event.txHash)}
                          <ExternalLink aria-hidden="true" className="size-3.5" />
                        </a>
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

      {!section && (
      <section id="activity">
        <div className="mb-5">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-tf-accent-soft">
            Recent activity
          </p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-tf-ink">
            What happened on your escrows
          </h2>
        </div>

        {events.length === 0 ? (
          <div className="surface-card rounded-2xl px-6 py-12 text-center">
            <p className="text-base text-tf-muted" role="status">
              No activity recorded yet. Funding, submissions and approvals appear
              here as they are mined.
            </p>
          </div>
        ) : (
          <ol className="surface-card divide-y divide-tf-ink/[0.07] rounded-2xl">
            {events.slice(0, 8).map((event) => (
              <li
                className="flex items-start gap-4 p-4 sm:px-5"
                key={event.id}
              >
                <span
                  className={`mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border ${
                    event.kind === "paid"
                      ? "border-emerald-300/25 bg-emerald-300/10 text-emerald-200"
                      : event.kind === "cancelled" || event.kind === "refunded"
                        ? "border-rose-300/25 bg-rose-300/10 text-rose-200"
                        : event.kind === "approved" || event.kind === "completed"
                          ? "border-tf-accent/40 bg-tf-accent/15 text-tf-accent-soft"
                          : "border-tf-ink/15 bg-tf-ink/[0.06] text-tf-ink/75"
                  }`}
                >
                  {event.kind === "paid" ? (
                    <Coins aria-hidden="true" className="size-4" />
                  ) : event.kind === "cancelled" ? (
                    <XCircle aria-hidden="true" className="size-4" />
                  ) : event.kind === "submitted" ? (
                    <FileUp aria-hidden="true" className="size-4" />
                  ) : event.kind === "approved" ? (
                    <FileCheck2 aria-hidden="true" className="size-4" />
                  ) : (
                    <ShieldCheck aria-hidden="true" className="size-4" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-tf-ink">
                    {activityCopy[event.kind]}
                    {event.milestoneId !== undefined
                      ? ` · milestone ${Number(event.milestoneId) + 1}`
                      : ""}
                  </p>
                  <p className="mt-0.5 text-xs text-tf-muted">
                    Escrow #{event.escrowId.toString()} · {timeAgo(event.timestamp)}
                  </p>
                </div>
                <a
                  className="shrink-0 text-tf-muted transition hover:text-tf-ink"
                  href={getTransactionExplorerUrl(event.txHash)}
                  rel="noreferrer"
                  target="_blank"
                  aria-label="Open transaction on Arbiscan"
                >
                  <ExternalLink aria-hidden="true" className="size-4" />
                </a>
              </li>
            ))}
          </ol>
        )}
      </section>
      )}

      {section === "settings" && (
      <section id="settings">
        <div className="mb-5">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-tf-accent-soft">
            Settings
          </p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-tf-ink">
            Wallet and connection
          </h2>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="surface-card rounded-2xl p-5 sm:p-6">
            <div className="flex items-center gap-2 text-sm font-semibold text-tf-ink">
              <Wallet aria-hidden="true" className="size-4 text-tf-accent-soft" />
              Connected wallet
            </div>
            <p className="mt-3 break-all font-mono text-xs text-tf-ink/80">
              {account.address}
            </p>
            <p className="mt-2 text-sm text-tf-muted">
              Network: {account.chain?.name ?? "Not connected"} · payout token:{" "}
              {paymentToken.symbol ?? "—"}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <WalletConnection />
            </div>
            <button
              className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl border border-tf-ink/15 px-4 text-sm font-semibold text-tf-ink transition hover:bg-tf-ink/[0.06]"
              onClick={() => {
                setTrustflowRole(undefined);
                router.push("/#roles");
              }}
              type="button"
            >
              <Repeat aria-hidden="true" className="size-4" />
              Change role
            </button>
          </div>

          <div className="surface-card rounded-2xl p-5 sm:p-6">
            <div className="flex items-center gap-2 text-sm font-semibold text-tf-ink">
              <ShieldCheck aria-hidden="true" className="size-4 text-tf-accent-soft" />
              Contract
            </div>
            <p className="mt-3 break-all font-mono text-xs text-tf-ink/80">
              {trustflowContractAddress}
            </p>
            <p className="mt-2 text-sm text-tf-muted">
              {trustflowChain.name} · chain {trustflowChain.id}
            </p>
            <a
              className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-tf-accent-soft hover:text-tf-ink"
              href={`${trustflowChain.blockExplorers.default.url}/address/${trustflowContractAddress}`}
              rel="noreferrer"
              target="_blank"
            >
              View on Arbiscan
              <ExternalLink aria-hidden="true" className="size-4" />
            </a>
          </div>
        </div>

        <p className="mt-6 max-w-3xl text-sm leading-6 text-tf-muted/80">
          Testnet preview. This dashboard scans escrow IDs sequentially from the
          contract, and on-chain permissions still come from the escrow record —
          never from the role you picked.
        </p>
      </section>
      )}
    </div>
  );
}

function SubmitMilestonePanel({
  escrows,
  decimals,
  money,
  notes,
  now,
  onNote,
  onSubmitted,
}: {
  escrows: WalletEscrow[];
  decimals: number | undefined;
  money: (value: bigint) => string;
  notes: SubmissionNotes;
  now: bigint | undefined;
  onNote: (key: string, value: string) => void;
  onSubmitted: () => void;
}) {
  const transaction = useTrustflowTransactions();
  const [escrowId, setEscrowId] = useState("");
  const [milestoneId, setMilestoneId] = useState("");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [reviewing, setReviewing] = useState(false);
  const [localError, setLocalError] = useState("");

  const escrow = escrows.find((item) => item.id.toString() === escrowId);
  const eligible = useMemo(() => {
    if (!escrow) return [];
    return readMilestones(escrow).filter(
      (milestone) =>
        milestone.status === 0 &&
        (now === undefined || milestone.deadline >= now),
    );
  }, [escrow, now]);
  const milestone = eligible.find((item) => String(item.index) === milestoneId);

  // Refetch once per confirmed submission, not on every re-render it causes.
  const confirmedHash = transaction.isConfirmed ? transaction.hash : undefined;
  const lastConfirmed = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!confirmedHash || lastConfirmed.current === confirmedHash) return;
    lastConfirmed.current = confirmedHash;
    onSubmitted();
  }, [confirmedHash, onSubmitted]);

  const submit = () => {
    setLocalError("");
    if (!escrow || !milestone) {
      setLocalError("Choose an escrow and an eligible milestone.");
      return;
    }
    if (now === undefined) {
      setLocalError("Waiting for the latest chain time. Try again in a moment.");
      return;
    }
    if (milestone.deadline < now) {
      setLocalError("That milestone deadline has passed on-chain.");
      return;
    }
    const referenceValue = reference.trim();
    if (!referenceValue) {
      setLocalError("Add a deliverable URL or reference before submitting.");
      return;
    }
    if (note.trim()) onNote(`${escrow.id}:${milestone.index}`, note.trim());
    void transaction.submitMilestone(
      escrow.id,
      BigInt(milestone.index),
      keccak256(toBytes(referenceValue)),
    );
  };

  return (
    <div className="surface-card rounded-2xl p-5 sm:p-6">
      {escrows.length === 0 ? (
        <p className="text-base text-tf-muted" role="status">
          No active escrow to submit against. Once a client funds your escrow this
          form unlocks.
        </p>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-tf-ink/85">
                Escrow
              </span>
              <select
                className="h-12 w-full rounded-xl border border-tf-ink/15 bg-tf-ink/[0.05] px-3 text-base text-tf-ink outline-none focus:border-tf-accent/60"
                onChange={(event) => {
                  setEscrowId(event.target.value);
                  setMilestoneId("");
                  setNote("");
                  setReviewing(false);
                }}
                value={escrowId}
              >
                <option value="">Select an active escrow</option>
                {escrows.map((item) => (
                  <option key={item.id.toString()} value={item.id.toString()}>
                    Escrow #{item.id.toString()} ·{" "}
                    {money(item.totalAmount)}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-tf-ink/85">
                Milestone
              </span>
              <select
                className="h-12 w-full rounded-xl border border-tf-ink/15 bg-tf-ink/[0.05] px-3 text-base text-tf-ink outline-none focus:border-tf-accent/60 disabled:opacity-60"
                disabled={!escrow}
                onChange={(event) => {
                  setMilestoneId(event.target.value);
                  setReviewing(false);
                  setNote(
                    event.target.value
                      ? (notes[`${escrowId}:${event.target.value}`] ?? "")
                      : "",
                  );
                }}
                value={milestoneId}
              >
                <option value="">
                  {escrow ? "Select an eligible milestone" : "Pick an escrow first"}
                </option>
                {eligible.map((item) => (
                  <option key={item.index} value={String(item.index)}>
                    Milestone {item.index + 1} · {money(item.amount)} · due{" "}
                    {formatDeadline(item.deadline)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {escrow && eligible.length === 0 && (
            <p className="text-sm leading-6 text-amber-200/90">
              Every milestone here is already submitted, paid, in refund, or past
              its on-chain deadline.
            </p>
          )}

          <label className="block">
            <span className="mb-2 block text-sm font-semibold text-tf-ink/85">
              Deliverable URL or reference
            </span>
            <input
              className="h-12 w-full rounded-xl border border-tf-ink/15 bg-tf-ink/[0.05] px-3 text-base text-tf-ink outline-none placeholder:text-tf-muted/70 focus:border-tf-accent/60"
              onChange={(event) => {
                setReference(event.target.value);
                setReviewing(false);
              }}
              placeholder="https://github.com/you/repo/pull/12"
              type="text"
              value={reference}
            />
            <span className="mt-2 block text-xs leading-5 text-tf-muted">
              Only <code>keccak256</code> of this string is stored on-chain.
            </span>
          </label>

          <label className="block">
            <span className="mb-2 block text-sm font-semibold text-tf-ink/85">
              What you delivered{" "}
              <span className="font-normal text-tf-muted">
                (optional, kept in this browser)
              </span>
            </span>
            <textarea
              className="min-h-24 w-full resize-y rounded-xl border border-tf-ink/15 bg-tf-ink/[0.05] px-3 py-3 text-base leading-7 text-tf-ink outline-none placeholder:text-tf-muted/70 focus:border-tf-accent/60"
              onChange={(event) => {
                setNote(event.target.value);
                setReviewing(false);
              }}
              placeholder="Short summary of the work in this milestone."
              value={note}
            />
          </label>

          {reviewing && escrow && milestone && (
            <dl className="space-y-2 rounded-xl border border-tf-accent/30 bg-tf-accent/[0.07] p-4 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-tf-muted">Escrow</dt>
                <dd className="text-right font-medium text-tf-ink">
                  #{escrow.id.toString()}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-tf-muted">Milestone</dt>
                <dd className="text-right font-medium text-tf-ink">
                  {milestone.index + 1} of {readMilestones(escrow).length}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-tf-muted">Amount on approval</dt>
                <dd className="text-right font-medium text-tf-ink">
                  {money(milestone.amount)}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-tf-muted">Deadline</dt>
                <dd className="text-right font-medium text-tf-ink">
                  {formatDeadline(milestone.deadline)}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-tf-muted">Reference hash</dt>
                <dd className="break-all text-right font-mono text-xs text-tf-ink/85">
                  {shortenHash(keccak256(toBytes(reference.trim())))}
                </dd>
              </div>
            </dl>
          )}

          {localError && (
            <p className="text-sm text-rose-200" role="alert">
              {localError}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3">
            {reviewing ? (
              <>
                <button
                  className="inline-flex h-11 items-center gap-2 rounded-xl bg-tf-accent px-5 text-base font-bold text-white transition hover:bg-tf-accent-soft disabled:cursor-wait disabled:opacity-70"
                  disabled={
                    transaction.isWalletPending ||
                    transaction.isConfirming ||
                    now === undefined
                  }
                  onClick={submit}
                  type="button"
                >
                  <FileUp aria-hidden="true" className="size-4" />
                  {transaction.isWalletPending
                    ? "Confirm in wallet…"
                    : transaction.isConfirming
                      ? "Submitting…"
                      : "Submit on-chain"}
                </button>
                <button
                  className="inline-flex h-11 items-center rounded-xl border border-tf-ink/15 px-4 text-sm font-semibold text-tf-ink transition hover:bg-tf-ink/[0.06]"
                  onClick={() => setReviewing(false)}
                  type="button"
                >
                  Back
                </button>
              </>
            ) : (
              <button
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-tf-accent px-5 text-base font-bold text-white transition hover:bg-tf-accent-soft disabled:cursor-not-allowed disabled:opacity-50"
                disabled={!escrow || !milestone || !reference.trim()}
                onClick={() => {
                  setLocalError("");
                  setReviewing(true);
                }}
                type="button"
              >
                Review submission
              </button>
            )}
            {decimals === undefined && (
              <span className="text-xs text-tf-muted">
                Waiting for token decimals…
              </span>
            )}
          </div>

          <TransactionFeedback
            errorMessage={transaction.errorMessage}
            hash={transaction.hash}
            isConfirmed={transaction.isConfirmed}
            isConfirming={transaction.isConfirming}
            isReverted={transaction.isReverted}
            isWalletPending={transaction.isWalletPending}
          />
        </div>
      )}
    </div>
  );
}
