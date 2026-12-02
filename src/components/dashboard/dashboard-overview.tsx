"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Briefcase, Laptop, Repeat, Search, WalletCards } from "lucide-react";
import { useAccount } from "wagmi";
import { loadEscrowMetadata } from "@/lib/escrow-metadata";
import { getEscrowStatus, formatTokenAmount, shortenHash } from "@/lib/web3/escrow-format";
import {
  trustflowContractAddress,
  trustflowContractError,
} from "@/lib/web3/trustflow-contract-config";
import { usePaymentToken, useUserEscrows } from "@/lib/web3/use-trustflow-contract";
import { WalletConnection } from "@/components/wallet/wallet-connection";
import {
  setTrustflowRole,
  useTrustflowRole,
  type TrustflowRole,
} from "@/lib/web3/use-trustflow-role";

const statusOptions = ["All statuses", "Created", "Active", "Completed", "Cancelled"];

const roles: { value: TrustflowRole; label: string; description: string; icon: typeof Briefcase }[] = [
  {
    value: "client",
    label: "I'm a Client",
    description: "I hire freelancers, create escrow agreements and fund milestones.",
    icon: Briefcase,
  },
  {
    value: "freelancer",
    label: "I'm a Freelancer",
    description: "I accept projects, submit milestone work and receive payments.",
    icon: Laptop,
  },
];

function RolePicker() {
  return (
    <section className="surface-card rounded-2xl p-6">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
        Step 1 of 2 · Choose a role
      </p>
      <h2 className="mt-2 text-lg font-semibold text-white">
        How are you using TRUSTFLOW?
      </h2>
      <p className="mt-2 text-sm leading-6 text-slate-400">
        This only changes what the dashboard shows you. Permissions always come
        from the escrow record on-chain, never from the role you pick.
      </p>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {roles.map(({ value, label, description, icon: Icon }) => (
          <button
            className="rounded-2xl border border-white/[0.09] bg-white/[0.025] p-5 text-left transition hover:border-indigo-300/40 hover:bg-indigo-300/[0.06]"
            key={value}
            onClick={() => setTrustflowRole(value)}
            type="button"
          >
            <Icon aria-hidden="true" className="size-6 text-indigo-200" />
            <span className="mt-4 block text-base font-semibold text-white">{label}</span>
            <span className="mt-1 block text-sm leading-6 text-slate-400">{description}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

export function DashboardOverview() {
  const account = useAccount();
  const { escrows, isLoading, isError, error, refetch } = useUserEscrows();
  const paymentToken = usePaymentToken();
  const role = useTrustflowRole();
  // The role only filters this view. The contract stays the source of truth for
  // who may do what, so a wrong pick can never unlock an action.
  const roleEscrows = useMemo(() => {
    const wallet = account.address?.toLowerCase();
    if (!role || !wallet) return [];
    return escrows.filter(
      (escrow) =>
        (role === "client" ? escrow.client : escrow.freelancer).toLowerCase() === wallet,
    );
  }, [escrows, role, account.address]);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("All statuses");
  const [briefTitles, setBriefTitles] = useState<Record<string, string>>({});

  const briefKey = roleEscrows
    .map((escrow) => escrow.projectRef)
    .join(",");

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

  const filteredEscrows = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return roleEscrows.filter((escrow) => {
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
  }, [roleEscrows, query, statusFilter, briefTitles]);

  const totalLocked = roleEscrows.reduce(
    (total, escrow) =>
      total + escrow.fundedAmount - escrow.releasedAmount - escrow.refundedAmount,
    BigInt(0),
  );
  const activeEscrows = roleEscrows.filter((escrow) => escrow.status === 1).length;
  const completedEscrows = roleEscrows.filter((escrow) => escrow.status === 2).length;
  const pendingApprovals = roleEscrows.reduce(
    (total, escrow) =>
      total + escrow.milestones.filter((milestone) => milestone?.status === "success" && milestone.result.status === 1).length,
    0,
  );

  if (trustflowContractError || !trustflowContractAddress) {
    return (
      <div className="rounded-2xl border border-amber-300/20 bg-amber-300/[0.05] p-5 text-sm leading-6 text-amber-100" role="alert">
        {trustflowContractError ??
          "The deployed escrow address is not configured. Set NEXT_PUBLIC_TRUSTFLOW_ESCROW_ADDRESS in .env.local, then restart Next.js."}
      </div>
    );
  }

  if (!role) {
    return <RolePicker />;
  }

  if (!account.isConnected) {
    return (
      <div className="surface-card rounded-2xl px-6 py-12 text-center">
        <span className="inline-flex items-center gap-2 rounded-full border border-indigo-300/20 bg-indigo-300/[0.08] px-3 py-1 text-xs font-medium text-indigo-100">
          {role === "client" ? "Client" : "Freelancer"} · step 2 of 2
        </span>
        <WalletCards aria-hidden="true" className="mx-auto mt-5 size-8 text-indigo-200" />
        <h2 className="mt-4 text-lg font-semibold text-white">Connect your wallet</h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-400">
          Connect the MetaMask account you use as a {role}. The dashboard will only
          list escrows where this address holds that role on-chain.
        </p>
        <div className="mt-6 flex justify-center">
          <WalletConnection />
        </div>
        <button
          className="mt-5 text-xs font-medium text-slate-400 underline decoration-white/20 underline-offset-4 transition hover:text-slate-100"
          onClick={() => setTrustflowRole(undefined)}
          type="button"
        >
          Change role
        </button>
      </div>
    );
  }

  if (isLoading || paymentToken.isLoading) {
    return (
      <div aria-busy="true" className="surface-card animate-pulse rounded-2xl p-8 text-sm text-slate-300" role="status">
        Loading escrow records from Arbitrum Sepolia…
      </div>
    );
  }

  if (isError || paymentToken.isError) {
    return (
      <div className="rounded-2xl border border-rose-300/20 bg-rose-300/[0.05] p-5 text-sm text-rose-100" role="alert">
        <p>Could not load escrow records from the configured contract.</p>
        {error instanceof Error && <p className="mt-2 text-xs">{error.message}</p>}
        <button
          className="mt-4 rounded-lg border border-rose-100/20 px-3 py-2 text-xs font-medium hover:bg-rose-100/[0.05]"
          onClick={() => void refetch()}
          type="button"
        >
          Retry
        </button>
      </div>
    );
  }

  const metrics = [
    {
      label: "Funds currently locked",
      value:
        paymentToken.decimals === undefined
          ? "—"
          : `${formatTokenAmount(totalLocked, paymentToken.decimals)} ${paymentToken.symbol ?? ""}`,
    },
    { label: "Active escrows", value: String(activeEscrows) },
    { label: "Completed escrows", value: String(completedEscrows) },
    { label: "Milestones awaiting approval", value: String(pendingApprovals) },
  ];

  return (
    <div className="space-y-8">
      <section
        aria-label="Session role"
        className="surface-card flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
            Viewing as
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-white">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-300/20 bg-indigo-300/[0.08] px-2.5 py-1 text-xs font-medium text-indigo-100">
              {role === "client" ? (
                <Briefcase aria-hidden="true" className="size-3.5" />
              ) : (
                <Laptop aria-hidden="true" className="size-3.5" />
              )}
              {role === "client" ? "Client" : "Freelancer"}
            </span>
            <span className="break-all font-mono text-xs text-slate-300">
              {account.address}
            </span>
          </p>
        </div>
        <button
          className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg border border-white/[0.1] bg-white/[0.03] px-3 text-xs font-medium text-slate-200 transition hover:border-indigo-300/40 hover:text-white"
          onClick={() => setTrustflowRole(undefined)}
          type="button"
        >
          <Repeat aria-hidden="true" className="size-3.5" />
          Switch role
        </button>
      </section>

      <section aria-label="On-chain account summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric) => (
          <div className="surface-card rounded-2xl p-4 sm:p-5" key={metric.label}>
            <p className="text-sm font-medium text-slate-300">{metric.label}</p>
            <p className="mt-4 break-words text-2xl font-semibold tracking-tight text-white">
              {metric.value}
            </p>
            <p className="mt-1 break-all text-xs text-slate-500">
              Wallet {account.address}
            </p>
          </div>
        ))}
      </section>

      <section className="min-w-0">
        <div className="mb-4 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h2 className="text-xl font-semibold text-white">Your escrow agreements</h2>
            <p className="mt-1 text-sm text-slate-400">
              Agreement and milestone values are read directly from the contract.
            </p>
          </div>
          <Link
            className="inline-flex h-10 items-center justify-center rounded-lg bg-indigo-400 px-4 text-sm font-semibold text-slate-950 transition hover:bg-indigo-300"
            href="/create-escrow"
          >
            Create escrow
          </Link>
        </div>

        <div className="mb-4 flex flex-col gap-2 sm:flex-row">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Search on-chain escrows</span>
            <Search aria-hidden="true" className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
            <input
              className="h-10 w-full rounded-xl border border-white/[0.09] bg-white/[0.025] pl-9 pr-3 text-sm text-slate-100 outline-none placeholder:text-slate-500 focus:border-indigo-300/40"
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search escrow ID, title, address, or project hash…"
              type="search"
              value={query}
            />
          </label>
          <label className="sm:w-48">
            <span className="sr-only">Filter escrows by status</span>
            <select
              className="h-10 w-full rounded-xl border border-white/[0.09] bg-[#151e36] px-3 text-sm text-slate-200 outline-none focus:border-indigo-300/40"
              onChange={(event) => setStatusFilter(event.target.value)}
              value={statusFilter}
            >
              {statusOptions.map((status) => <option key={status}>{status}</option>)}
            </select>
          </label>
        </div>

        {filteredEscrows.length === 0 ? (
          <div className="surface-card rounded-2xl px-6 py-12 text-center">
            <h3 className="text-base font-semibold text-white">No matching on-chain escrows</h3>
            <p className="mt-2 text-sm text-slate-400">
              {roleEscrows.length === 0
                ? `No escrow on this contract names this wallet as the ${role}. Switch role if you hold the other side of an agreement.`
                : "Try a different search or status filter."}
            </p>
          </div>
        ) : (
          <div className="grid gap-3">
            {filteredEscrows.map((escrow) => {
              const isClient =
                escrow.client.toLowerCase() === account.address?.toLowerCase();
              const briefTitle = briefTitles[escrow.projectRef.toLowerCase()];
              const locked =
                escrow.fundedAmount - escrow.releasedAmount - escrow.refundedAmount;
              return (
                <Link
                  className="surface-card block rounded-2xl p-4 transition hover:bg-white/[0.04] sm:p-5"
                  href={`/escrow/${escrow.id.toString()}`}
                  key={escrow.id.toString()}
                >
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-white">
                          {briefTitle ?? `Escrow #${escrow.id.toString()}`}
                        </h3>
                        <span className="rounded-full border border-white/[0.08] px-2.5 py-1 text-xs text-slate-300">
                          {getEscrowStatus(escrow.status)}
                        </span>
                        <span className="rounded-full bg-indigo-300/[0.08] px-2.5 py-1 text-xs text-indigo-100">
                          {isClient ? "Client" : "Freelancer"}
                        </span>
                      </div>
                      {briefTitle && (
                        <p className="mt-1 text-xs text-slate-500">
                          Escrow #{escrow.id.toString()}
                        </p>
                      )}
                      <p className="mt-2 break-all font-mono text-xs text-slate-500">
                        Project ref {shortenHash(escrow.projectRef)}
                      </p>
                      <p className="mt-2 break-all text-xs text-slate-400">
                        Client {escrow.client} · Freelancer {escrow.freelancer}
                      </p>
                    </div>
                    <div className="shrink-0 sm:text-right">
                      <p className="text-sm font-semibold text-white">
                        {paymentToken.decimals === undefined
                          ? "—"
                          : `${formatTokenAmount(locked, paymentToken.decimals)} ${paymentToken.symbol ?? ""}`}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        {escrow.paidMilestones.toString()} / {escrow.milestoneCount.toString()} milestones paid
                      </p>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}

        <p className="mt-5 text-xs leading-5 text-slate-500">
          This dashboard reads escrow IDs sequentially from the contract. The
          contract does not store human-readable project names; titles appear
          when a brief is available in this browser or was opened from a shared
          brief link.
        </p>
      </section>
    </div>
  );
}
