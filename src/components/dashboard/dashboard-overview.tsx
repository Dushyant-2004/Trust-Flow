"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Briefcase, Laptop, Repeat, Search, WalletCards } from "lucide-react";
import { useSyncExternalStore } from "react";
import { useAccount } from "wagmi";
import { loadEscrowMetadata } from "@/lib/escrow-metadata";
import { getEscrowStatus, formatTokenAmount, shortenHash } from "@/lib/web3/escrow-format";
import {
  trustflowContractAddress,
  trustflowContractError,
} from "@/lib/web3/trustflow-contract-config";
import { usePaymentToken, useUserEscrows } from "@/lib/web3/use-trustflow-contract";
import { WalletConnection } from "@/components/wallet/wallet-connection";
import { RoleGateView, useRoleGate } from "@/components/wallet/role-gate";
import {
  setTrustflowRole,
  useTrustflowRole,
} from "@/lib/web3/use-trustflow-role";

const statusOptions = ["All statuses", "Created", "Active", "Completed", "Cancelled"];

const subscribeNoop = () => () => {};


export function DashboardOverview() {
  const account = useAccount();
  const { escrows, isLoading, isError, error, refetch } = useUserEscrows();
  const paymentToken = usePaymentToken();
  const role = useTrustflowRole();
  const gate = useRoleGate(role);
  const router = useRouter();
  // The role is picked on the home page; a direct visit goes back to that picker.
  const isHydrated = useSyncExternalStore(subscribeNoop, () => true, () => false);
  useEffect(() => {
    if (isHydrated && !role) router.replace("/#roles");
  }, [isHydrated, role, router]);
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
      <div className="rounded-2xl border border-tf-ink/20 bg-tf-ink/[0.04] p-5 text-base leading-7 text-tf-ink" role="alert">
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
          {role === "client" ? "Client" : "Freelancer"} · connect to continue
        </span>
        <WalletCards aria-hidden="true" className="mx-auto mt-6 size-10 text-tf-ink" />
        <h2 className="mt-4 text-2xl font-semibold tracking-tight text-tf-ink">
          Connect your wallet
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-base leading-7 text-tf-muted">
          Connect the MetaMask account you use as a {role}. The dashboard will only
          list escrows where this address holds that role on-chain.
        </p>
        <div className="mt-7 flex justify-center">
          <WalletConnection />
        </div>
        <button
          className="mt-6 text-sm font-medium text-tf-muted underline decoration-tf-ink/30 underline-offset-4 transition hover:text-tf-ink"
          onClick={() => {
            setTrustflowRole(undefined);
            router.push("/#roles");
          }}
          type="button"
        >
          Change role
        </button>
      </div>
    );
  }

  if (gate.isBlocked) return <RoleGateView gate={gate} />;

  if (isLoading || paymentToken.isLoading) {
    return (
      <div aria-busy="true" className="surface-card animate-pulse rounded-2xl p-8 text-base text-tf-ink/85" role="status">
        Loading escrow records from Arbitrum Sepolia…
      </div>
    );
  }

  if (isError || paymentToken.isError) {
    return (
      <div className="rounded-2xl border border-tf-ink/20 bg-tf-ink/[0.04] p-5 text-base text-tf-ink" role="alert">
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
    <div className="space-y-9">
      <section
        aria-label="Session role"
        className="surface-card flex flex-col gap-4 rounded-2xl p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
      >
        <div className="min-w-0">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-tf-muted">
            Viewing as
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-2 rounded-full border border-tf-ink/30 bg-tf-ink/10 px-3.5 py-1.5 text-sm font-semibold text-tf-ink">
              {role === "client" ? (
                <Briefcase aria-hidden="true" className="size-4" />
              ) : (
                <Laptop aria-hidden="true" className="size-4" />
              )}
              {role === "client" ? "Client" : "Freelancer"}
            </span>
            <span className="break-all font-mono text-sm text-tf-ink/85">
              {account.address}
            </span>
          </div>
        </div>
        <button
          className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-tf-ink/15 bg-tf-ink/[0.05] px-4 text-sm font-semibold text-tf-ink transition hover:border-tf-ink/50 hover:bg-tf-ink/10 hover:text-tf-ink"
          onClick={() => {
            setTrustflowRole(undefined);
            router.push("/#roles");
          }}
          type="button"
        >
          <Repeat aria-hidden="true" className="size-4" />
          Switch role
        </button>
      </section>

      <section aria-label="On-chain account summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric) => (
          <div className="surface-card rounded-2xl p-5 sm:p-6" key={metric.label}>
            <p className="text-base font-medium text-tf-ink/85">{metric.label}</p>
            <p className="mt-4 break-words text-3xl font-semibold tracking-tight text-tf-ink">
              {metric.value}
            </p>
          </div>
        ))}
      </section>

      <section className="min-w-0" id="projects">
        <div className="mb-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-tf-ink">
              Your escrow agreements
            </h2>
            <p className="mt-2 text-base text-tf-muted">
              Agreement and milestone values are read directly from the contract.
            </p>
          </div>
          <Link
            className="inline-flex h-11 items-center justify-center rounded-xl bg-tf-accent px-5 text-base font-bold text-white transition hover:bg-tf-accent-soft"
            href="/create-escrow"
          >
            Create escrow
          </Link>
        </div>

        <div className="mb-5 flex flex-col gap-3 sm:flex-row">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Search on-chain escrows</span>
            <Search aria-hidden="true" className="absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-tf-muted/80" />
            <input
              className="h-12 w-full rounded-xl border border-tf-ink/15 bg-tf-ink/[0.05] pl-11 pr-3 text-base text-tf-ink outline-none placeholder:text-tf-muted/80 focus:border-tf-ink/60"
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
              {statusOptions.map((status) => <option key={status}>{status}</option>)}
            </select>
          </label>
        </div>

        {filteredEscrows.length === 0 ? (
          <div className="surface-card rounded-2xl px-6 py-14 text-center">
            <h3 className="text-lg font-semibold text-tf-ink">No matching on-chain escrows</h3>
            <p className="mx-auto mt-2 max-w-lg text-base leading-7 text-tf-muted">
              {roleEscrows.length === 0
                ? `No escrow on this contract names this wallet as the ${role}. Switch role if you hold the other side of an agreement.`
                : "Try a different search or status filter."}
            </p>
          </div>
        ) : (
          <div className="grid gap-4">
            {filteredEscrows.map((escrow) => {
              const isClient =
                escrow.client.toLowerCase() === account.address?.toLowerCase();
              const briefTitle = briefTitles[escrow.projectRef.toLowerCase()];
              const locked =
                escrow.fundedAmount - escrow.releasedAmount - escrow.refundedAmount;
              return (
                <Link
                  className="surface-card block rounded-2xl p-5 transition hover:border-tf-ink/40 hover:bg-tf-ink/[0.04] sm:p-6"
                  href={`/escrow/${escrow.id.toString()}`}
                  key={escrow.id.toString()}
                >
                  <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-start">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-semibold text-tf-ink">
                          {briefTitle ?? `Escrow #${escrow.id.toString()}`}
                        </h3>
                        <span className="rounded-full border border-tf-ink/15 px-3 py-1 text-sm text-tf-ink/85">
                          {getEscrowStatus(escrow.status)}
                        </span>
                        <span className="rounded-full bg-tf-ink/12 px-3 py-1 text-sm font-medium text-tf-ink">
                          {isClient ? "Client" : "Freelancer"}
                        </span>
                      </div>
                      {briefTitle && (
                        <p className="mt-2 text-sm text-tf-muted/80">
                          Escrow #{escrow.id.toString()}
                        </p>
                      )}
                      <p className="mt-3 break-all font-mono text-sm text-tf-muted/80">
                        Project ref {shortenHash(escrow.projectRef)}
                      </p>
                      <p className="mt-2 break-all text-sm leading-6 text-tf-muted">
                        Client {escrow.client} · Freelancer {escrow.freelancer}
                      </p>
                    </div>
                    <div className="shrink-0 sm:text-right">
                      <p className="text-xl font-semibold text-tf-ink">
                        {paymentToken.decimals === undefined
                          ? "—"
                          : `${formatTokenAmount(locked, paymentToken.decimals)} ${paymentToken.symbol ?? ""}`}
                      </p>
                      <p className="mt-1 text-sm text-tf-muted">
                        {escrow.paidMilestones.toString()} / {escrow.milestoneCount.toString()} milestones paid
                      </p>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}

        <p className="mt-6 max-w-3xl text-sm leading-6 text-tf-muted/80">
          This dashboard reads escrow IDs sequentially from the contract. The
          contract does not store human-readable project names; titles appear
          when a brief is available in this browser or was opened from a shared
          brief link.
        </p>
      </section>
    </div>
  );
}
