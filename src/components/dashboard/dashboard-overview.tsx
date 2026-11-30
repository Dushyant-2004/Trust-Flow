"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Search, WalletCards } from "lucide-react";
import { useAccount } from "wagmi";
import { loadEscrowMetadata } from "@/lib/escrow-metadata";
import { getEscrowStatus, formatTokenAmount, shortenHash } from "@/lib/web3/escrow-format";
import {
  trustflowContractAddress,
  trustflowContractError,
} from "@/lib/web3/trustflow-contract-config";
import { usePaymentToken, useUserEscrows } from "@/lib/web3/use-trustflow-contract";

const statusOptions = ["All statuses", "Created", "Active", "Completed", "Cancelled"];

export function DashboardOverview() {
  const account = useAccount();
  const { escrows, isLoading, isError, error, refetch } = useUserEscrows();
  const paymentToken = usePaymentToken();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("All statuses");
  const [briefTitles, setBriefTitles] = useState<Record<string, string>>({});

  const briefKey = escrows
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
    return escrows.filter((escrow) => {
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
  }, [escrows, query, statusFilter, briefTitles]);

  const totalLocked = escrows.reduce(
    (total, escrow) =>
      total + escrow.fundedAmount - escrow.releasedAmount - escrow.refundedAmount,
    BigInt(0),
  );
  const activeEscrows = escrows.filter((escrow) => escrow.status === 1).length;
  const completedEscrows = escrows.filter((escrow) => escrow.status === 2).length;
  const pendingApprovals = escrows.reduce(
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

  if (!account.isConnected) {
    return (
      <div className="surface-card rounded-2xl px-6 py-12 text-center">
        <WalletCards aria-hidden="true" className="mx-auto size-8 text-indigo-200" />
        <h2 className="mt-4 text-lg font-semibold text-white">Connect your wallet</h2>
        <p className="mt-2 text-sm text-slate-400">
          Connect the client or freelancer wallet to load its escrow records from Arbitrum Sepolia.
        </p>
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
              {escrows.length === 0
                ? "No agreement involving this wallet was found on the configured contract."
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
