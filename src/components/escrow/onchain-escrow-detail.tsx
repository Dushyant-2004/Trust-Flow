"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAccount, useBlock, useSignMessage } from "wagmi";
import { keccak256, toBytes, zeroHash, type Hex } from "viem";
import { TransactionFeedback } from "@/components/web3/transaction-feedback";
import {
  decodeMetadataFragment,
  fetchEscrowMetadata,
  getMetadataProjectRef,
  getMetadataSharePath,
  loadEscrowMetadata,
  publishEscrowMetadata,
  saveEscrowMetadata,
  type EscrowMetadata,
} from "@/lib/escrow-metadata";
import {
  formatDeadline,
  formatTokenAmount,
  getEscrowStatus,
  getMilestoneStatus,
  isFundingClosed,
  isMilestoneReclaimable,
  isRefundProposalExpired,
  REFUND_PROPOSAL_TIMEOUT_SECONDS,
  shortenHash,
} from "@/lib/web3/escrow-format";
import { shortenAddress } from "@/lib/web3/wallet-utils";
import { getContractReadErrorMessage } from "@/lib/web3/transaction-errors";
import {
  MAX_REFUND_REASON_LENGTH,
  normalizeRefundReason,
  refundReasonRef,
} from "@/lib/refund-metadata";
import {
  publishRefundReason,
  revealRefundReason,
} from "@/lib/web3/refund-reason-client";
import {
  trustflowContractAddress,
  trustflowContractError,
} from "@/lib/web3/trustflow-contract-config";
import {
  useEscrowDetails,
  usePaymentToken,
  useTrustflowTransactions,
} from "@/lib/web3/use-trustflow-contract";
import { trustflowChain } from "@/lib/web3/config";

type OnchainEscrowDetailProps = {
  escrowId: string;
  dashboardHref?: string;
};

type RefundReveal = {
  state: "loading" | "ready" | "error";
  reason?: string;
  error?: string;
  verified?: boolean;
  proposer?: string;
};

export function OnchainEscrowDetail({
  escrowId: rawEscrowId,
  dashboardHref = "/dashboard",
}: OnchainEscrowDetailProps) {
  const escrowId =
    /^[1-9]\d*$/.test(rawEscrowId) ? BigInt(rawEscrowId) : undefined;
  const account = useAccount();
  const details = useEscrowDetails(escrowId);
  const paymentToken = usePaymentToken();
  const transaction = useTrustflowTransactions();
  const clientAddress = details.escrow?.client.toLowerCase();
  const freelancerAddress = details.escrow?.freelancer.toLowerCase();
  const isClient =
    Boolean(account.address) && account.address?.toLowerCase() === clientAddress;
  const isFreelancer =
    Boolean(account.address) &&
    account.address?.toLowerCase() === freelancerAddress;
  // Chain time, not device time: a wrong local clock must not unlock funding,
  // reclaim, or refund-proposal expiry. Poll it only while a participant is
  // looking at an escrow whose decisions depend on it.
  const needsChainTime =
    details.escrow?.status === 0 ||
    (details.escrow?.status === 1 && (isClient || isFreelancer));
  const latestBlock = useBlock({
    query: {
      enabled: needsChainTime,
      refetchInterval: 12_000,
      refetchIntervalInBackground: false,
    },
  });
  const { signMessageAsync } = useSignMessage();
  const [deliverableRefs, setDeliverableRefs] = useState<Record<number, string>>({});
  const [refundReasonRefs, setRefundReasonRefs] = useState<Record<number, string>>({});
  const [refundReveals, setRefundReveals] = useState<Record<string, RefundReveal>>({});
  const [refundPending, setRefundPending] = useState<number>();
  const [localError, setLocalError] = useState("");
  const [brief, setBrief] = useState<{
    metadata: EscrowMetadata;
    source: "shared" | "local" | "remote";
  }>();
  const [briefError, setBriefError] = useState("");
  const [briefCopied, setBriefCopied] = useState(false);
  const refetchEscrow = details.refetch;
  const refetchBalance = paymentToken.refetchBalance;
  const refetchAllowance = paymentToken.refetchAllowance;
  const projectRef = details.escrow?.projectRef;

  useEffect(() => {
    if (!projectRef) return;
    let cancelled = false;

    const resolveBrief = async () => {
      const hash = window.location.hash;
      const fragment = hash.startsWith("#brief=")
        ? hash.slice("#brief=".length)
        : "";
      if (fragment) {
        const metadata = decodeMetadataFragment(fragment);
        if (!metadata) {
          if (!cancelled) {
            setBrief(undefined);
            setBriefError(
              "This shared brief link is malformed or too large to read.",
            );
          }
          return;
        }
        if (
          getMetadataProjectRef(metadata) !== projectRef.toLowerCase()
        ) {
          if (!cancelled) {
            setBrief(undefined);
            setBriefError(
              "This shared brief does not match the on-chain project reference. It may have been edited, so it is not shown.",
            );
          }
          return;
        }
        if (!cancelled) {
          setBrief({ metadata, source: "shared" });
          setBriefError("");
          saveEscrowMetadata(projectRef, metadata);
          // The link carried the brief, so this also seeds the shared store for
          // everyone who opens the escrow later.
          void publishEscrowMetadata(projectRef, metadata);
        }
        return;
      }

      const localMetadata = loadEscrowMetadata(projectRef);
      if (!cancelled) {
        setBrief(
          localMetadata
            ? { metadata: localMetadata, source: "local" }
            : undefined,
        );
        setBriefError("");
      }
      if (localMetadata) return;

      const remoteMetadata = await fetchEscrowMetadata(projectRef);
      if (!cancelled && remoteMetadata) {
        setBrief({ metadata: remoteMetadata, source: "remote" });
      }
    };

    void resolveBrief();
    const onHashChange = () => void resolveBrief();
    window.addEventListener("hashchange", onHashChange);
    return () => {
      cancelled = true;
      window.removeEventListener("hashchange", onHashChange);
    };
  }, [projectRef]);

  useEffect(() => {
    if (!transaction.isConfirmed) return;
    void refetchEscrow();
    void refetchBalance();
    void refetchAllowance();
  }, [
    transaction.hash,
    transaction.isConfirmed,
    refetchEscrow,
    refetchAllowance,
    refetchBalance,
  ]);

  if (!escrowId) {
    return <p className="rounded-xl border border-rose-300/20 p-4 text-sm text-rose-100">Enter a valid escrow ID.</p>;
  }
  if (trustflowContractError || !trustflowContractAddress) {
    return (
      <p className="rounded-xl border border-amber-300/20 bg-amber-300/[0.05] p-4 text-sm leading-6 text-amber-100">
        {trustflowContractError ??
          "The deployed escrow contract address is not configured. Set NEXT_PUBLIC_TRUSTFLOW_ESCROW_ADDRESS in .env.local."}
      </p>
    );
  }
  if (details.isLoading || paymentToken.isLoading) {
    return (
      <div aria-busy="true" className="surface-card animate-pulse rounded-2xl p-8" role="status">
        Loading escrow #{rawEscrowId} from Arbitrum Sepolia…
      </div>
    );
  }
  if (details.isError || !details.escrow || !paymentToken.decimals || !paymentToken.symbol) {
    return (
      <div className="rounded-xl border border-rose-300/20 bg-rose-300/[0.05] p-4 text-sm leading-6 text-rose-100" role="alert">
        {getContractReadErrorMessage(details.error) ??
          "Could not read this escrow or its payment token from Arbitrum Sepolia. Verify the escrow ID, deployed contract address, RPC, and network."}
      </div>
    );
  }

  const escrow = details.escrow;
  const tokenDecimals = paymentToken.decimals;
  const lockedAmount =
    escrow.fundedAmount - escrow.releasedAmount - escrow.refundedAmount;
  const isWrongNetwork =
    account.isConnected && account.chainId !== trustflowChain.id;
  const isCreated = escrow.status === 0;
  const isActive = escrow.status === 1;
  const firstMilestone = details.milestones?.[0];
  const firstDeadline =
    firstMilestone?.status === "success"
      ? Number(firstMilestone.result.deadline)
      : undefined;
  const chainNow = latestBlock.data ? Number(latestBlock.data.timestamp) : undefined;
  const fundingWindowClosed = isCreated && isFundingClosed(firstDeadline, chainNow);
  const needsApproval =
    paymentToken.allowance === undefined ||
    paymentToken.allowance < escrow.totalAmount;
  const insufficientBalance =
    paymentToken.balance !== undefined &&
    paymentToken.balance < escrow.totalAmount;
  const isActionDisabled =
    !account.isConnected ||
    isWrongNetwork ||
    transaction.isWalletPending ||
    transaction.isConfirming;

  const approveToken = () => {
    setLocalError("");
    if (!paymentToken.tokenAddress) {
      setLocalError("Could not determine the payment token from the escrow contract.");
      return;
    }
    if (insufficientBalance) {
      setLocalError(
        `Insufficient ${paymentToken.symbol} balance. The escrow requires ${formatTokenAmount(escrow.totalAmount, tokenDecimals)} ${paymentToken.symbol}.`,
      );
      return;
    }
    void transaction.approvePaymentToken(
      paymentToken.tokenAddress,
      escrow.totalAmount,
    );
  };

  const fundEscrow = () => {
    setLocalError("");
    if (insufficientBalance) {
      setLocalError(
        `Insufficient ${paymentToken.symbol} balance. The escrow requires ${formatTokenAmount(escrow.totalAmount, tokenDecimals)} ${paymentToken.symbol}.`,
      );
      return;
    }
    if (needsApproval) {
      setLocalError(`Approve ${paymentToken.symbol} for this escrow before funding.`);
      return;
    }
    void transaction.fundEscrow(escrowId);
  };

  const submitMilestone = (milestoneId: number) => {
    setLocalError("");
    const reference = deliverableRefs[milestoneId]?.trim();
    if (!reference) {
      setLocalError("Enter a deliverable URL or identifier before submitting.");
      return;
    }
    void transaction.submitMilestone(
      escrowId,
      BigInt(milestoneId),
      keccak256(toBytes(reference)),
    );
  };

  const refundReasonKey = (milestoneId: number, reasonRef: string) =>
    `${milestoneId}:${reasonRef.toLowerCase()}`;

  const proposeRefund = async (milestoneId: number) => {
    setLocalError("");
    if (!account.address) {
      setLocalError("Connect your wallet before proposing a refund.");
      return;
    }
    const reason = normalizeRefundReason(refundReasonRefs[milestoneId] ?? "");
    if (!reason) {
      setLocalError("Enter a refund explanation before proposing.");
      return;
    }
    if (reason.length > MAX_REFUND_REASON_LENGTH) {
      setLocalError(
        `Keep the refund explanation under ${MAX_REFUND_REASON_LENGTH} characters.`,
      );
      return;
    }

    const reasonRef = refundReasonRef(reason);
    setRefundPending(milestoneId);
    try {
      // Publish first so a proposal that lands on-chain always has a readable
      // reason. A rejected transaction only leaves an unreferenced document.
      const published = await publishRefundReason({
        escrowId,
        milestoneId,
        reasonRef,
        address: account.address,
        reason,
        signMessage: signMessageAsync,
      });
      if (!published.ok) {
        setLocalError(published.error);
        return;
      }

      // Keep the exact normalized text that was hashed and stored.
      setRefundReasonRefs((current) => ({ ...current, [milestoneId]: reason }));
      setRefundReveals((current) => ({
        ...current,
        [refundReasonKey(milestoneId, reasonRef)]: {
          state: "ready",
          reason,
          proposer: account.address,
          verified: true,
        },
      }));

      await transaction.proposeRefund(escrowId, BigInt(milestoneId), reasonRef);
    } finally {
      setRefundPending(undefined);
    }
  };

  const revealRefund = async (milestoneId: number, reasonRef: Hex) => {
    if (!account.address) {
      setLocalError("Connect your wallet to read this refund explanation.");
      return;
    }
    const key = refundReasonKey(milestoneId, reasonRef);
    setRefundReveals((current) => ({ ...current, [key]: { state: "loading" } }));

    const result = await revealRefundReason({
      escrowId,
      milestoneId,
      reasonRef,
      address: account.address,
      signMessage: signMessageAsync,
    });

    setRefundReveals((current) => ({
      ...current,
      [key]: result.ok
        ? {
            state: "ready",
            reason: result.data.reason,
            proposer: result.data.proposer,
            verified: result.data.verified,
          }
        : { state: "error", error: result.error },
    }));
  };

  const copyBriefLink = async (metadata: EscrowMetadata) => {
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}${getMetadataSharePath(escrowId, metadata)}`,
      );
      setBriefCopied(true);
      window.setTimeout(() => setBriefCopied(false), 2000);
    } catch {
      setBriefCopied(false);
    }
  };

  const renderRefundExplanation = (milestoneId: number, reasonRef: Hex) => {
    const reveal = refundReveals[refundReasonKey(milestoneId, reasonRef)];

    return (
      <div className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-3">
        <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-slate-500">
          Refund explanation
        </p>

        {!reveal && (
          <>
            <p className="mt-2 text-xs leading-5 text-slate-400">
              The full explanation is stored off-chain and only this escrow&apos;s
              participants can read it. Sign a gasless message to retrieve it and
              compare it with the on-chain reference.
            </p>
            <button
              className="mt-2 rounded-lg border border-white/10 px-3 py-1.5 text-xs font-medium text-slate-100 transition hover:bg-white/[0.05] disabled:opacity-50"
              disabled={!account.isConnected}
              onClick={() => void revealRefund(milestoneId, reasonRef)}
              type="button"
            >
              Reveal explanation
            </button>
          </>
        )}

        {reveal?.state === "loading" && (
          <p className="mt-2 text-xs leading-5 text-slate-400" role="status">
            Waiting for the signature and retrieving the explanation…
          </p>
        )}

        {reveal?.state === "error" && (
          <div className="mt-2 space-y-2">
            <p className="text-xs leading-5 text-rose-200" role="alert">
              {reveal.error}
            </p>
            <button
              className="rounded-lg border border-white/10 px-3 py-1.5 text-xs font-medium text-slate-100 transition hover:bg-white/[0.05]"
              onClick={() => void revealRefund(milestoneId, reasonRef)}
              type="button"
            >
              Try again
            </button>
          </div>
        )}

        {reveal?.state === "ready" && (
          <>
            <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-200">
              {reveal.reason}
            </p>
            <p
              className={`mt-2 text-xs leading-5 ${
                reveal.verified ? "text-emerald-200" : "text-rose-200"
              }`}
              role="status"
            >
              {reveal.verified
                ? "Verified: keccak256 of this text matches the on-chain refund reason reference."
                : "Mismatch: this text does not match the on-chain refund reason reference. Do not confirm this refund."}
            </p>
            {reveal.proposer && (
              <p className="mt-1 text-[11px] text-slate-500">
                Explanation uploaded by {shortenAddress(reveal.proposer)}
              </p>
            )}
          </>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <Link
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-400 transition hover:text-white"
        href={dashboardHref}
      >
        ← Back to dashboard
      </Link>

      {isWrongNetwork && (
        <p className="rounded-xl border border-amber-300/20 bg-amber-300/[0.05] p-3 text-sm text-amber-100" role="alert">
          Your wallet is on the wrong network. Switch to Arbitrum Sepolia before sending transactions.
        </p>
      )}

      <section className="surface-card rounded-2xl p-5 sm:p-7">
        <div className="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
              On-chain escrow #{escrowId.toString()}
            </p>
            <h2 className="mt-2 text-2xl font-semibold text-white">
              {getEscrowStatus(escrow.status)}
            </h2>
            <p className="mt-2 break-all font-mono text-xs text-slate-500">
              Project reference: {escrow.projectRef}
            </p>
          </div>
          <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-4">
            <p className="text-xs text-slate-400">Funds currently locked</p>
            <p className="mt-1 text-xl font-semibold text-white">
              {formatTokenAmount(lockedAmount, tokenDecimals)} {paymentToken.symbol}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Total agreement: {formatTokenAmount(escrow.totalAmount, tokenDecimals)} {paymentToken.symbol}
            </p>
          </div>
        </div>

        <dl className="mt-6 grid gap-4 border-t border-white/[0.07] pt-5 sm:grid-cols-2">
          <div>
            <dt className="text-xs text-slate-500">Client</dt>
            <dd className="mt-1 break-all font-mono text-sm text-slate-200">{escrow.client}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Freelancer</dt>
            <dd className="mt-1 break-all font-mono text-sm text-slate-200">{escrow.freelancer}</dd>
          </div>
        </dl>
        <p className="mt-4 rounded-lg border border-amber-300/10 bg-amber-300/[0.035] p-3 text-xs leading-5 text-amber-100/80">
          The contract stores the project reference hash, amounts, deadlines,
          and statuses. The readable brief lives off-chain and is checked
          against that hash before it is shown.
        </p>
      </section>

      {brief && (
        <section className="surface-card space-y-4 rounded-2xl p-5 sm:p-6">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
            <div>
              <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-slate-500">
                Project brief
              </p>
              <h3 className="mt-2 text-xl font-semibold text-white">
                {brief.metadata.title}
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-emerald-300/20 bg-emerald-300/[0.08] px-2.5 py-1 text-[10px] font-medium text-emerald-200">
                {brief.source === "local"
                  ? "Saved in this browser"
                  : "Verified against on-chain hash"}
              </span>
              <button
                className="rounded-lg border border-white/10 px-3 py-1.5 text-xs font-medium text-slate-100 transition hover:bg-white/[0.05]"
                onClick={() => void copyBriefLink(brief.metadata)}
                type="button"
              >
                {briefCopied ? "Link copied" : "Copy brief link"}
              </button>
            </div>
          </div>
          <p className="whitespace-pre-wrap text-sm leading-6 text-slate-300">
            {brief.metadata.description}
          </p>
          {brief.metadata.milestones.length > 0 && (
            <div className="border-t border-white/[0.07] pt-4">
              <h4 className="text-xs font-semibold text-white">
                Agreed milestones
              </h4>
              <ol className="mt-2 grid gap-1.5 text-xs text-slate-400">
                {brief.metadata.milestones.map((milestone, index) => (
                  <li className="flex items-start gap-2" key={index}>
                    <span className="font-mono text-[10px] text-slate-600">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span>
                      {milestone.title}
                      {milestone.deadline ? (
                        <span className="text-slate-600">
                          {" "}
                          · due {milestone.deadline.replace("T", " ")}
                        </span>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </section>
      )}

      {briefError && (
        <p
          className="rounded-xl border border-amber-300/20 bg-amber-300/[0.05] p-3 text-xs leading-5 text-amber-100"
          role="alert"
        >
          {briefError}
        </p>
      )}

      {isClient && isCreated && !fundingWindowClosed && (
        <section className="surface-card space-y-4 rounded-2xl p-5">
          <h3 className="text-lg font-semibold text-white">Fund this escrow</h3>
          <p className="text-sm leading-6 text-slate-400">
            First approve the contract to spend the exact token amount, then
            submit the funding transaction. Both steps require blockchain confirmation.
          </p>
          {paymentToken.balance !== undefined && (
            <p className="text-sm text-slate-300">
              Your balance: {formatTokenAmount(paymentToken.balance, tokenDecimals)} {paymentToken.symbol}
            </p>
          )}
          {insufficientBalance && (
            <p className="text-sm text-rose-200" role="alert">
              Your token balance is below the amount required to fund this escrow.
            </p>
          )}
          <button
            className="rounded-xl bg-indigo-400 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-indigo-300 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={
              !account.isConnected ||
              isWrongNetwork ||
              transaction.isWalletPending ||
              transaction.isConfirming ||
              insufficientBalance
            }
            onClick={needsApproval ? approveToken : fundEscrow}
            type="button"
          >
            {transaction.isWalletPending
              ? "Confirm in wallet…"
              : transaction.isConfirming
                ? "Waiting for confirmation…"
                : needsApproval
                  ? `Approve ${paymentToken.symbol}`
                  : `Fund ${formatTokenAmount(escrow.totalAmount, tokenDecimals)} ${paymentToken.symbol}`}
          </button>
        </section>
      )}

      {isClient && fundingWindowClosed && (
        <section className="surface-card space-y-4 rounded-2xl p-5">
          <h3 className="text-lg font-semibold text-white">Funding window closed</h3>
          <p className="text-sm leading-6 text-slate-400">
            Nobody funded this escrow before its first deadline, so it can no longer be
            funded. Cancelling closes it on-chain; the contract holds no tokens for it.
          </p>
          <button
            className="rounded-xl border border-white/15 px-4 py-2.5 text-sm font-semibold text-slate-100 transition hover:border-rose-300/50 hover:text-rose-100 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={isActionDisabled}
            onClick={() => {
              setLocalError("");
              void transaction.cancelUnfundedEscrow(escrowId);
            }}
            type="button"
          >
            {transaction.isWalletPending
              ? "Confirm in wallet…"
              : transaction.isConfirming
                ? "Waiting for confirmation…"
                : "Cancel unfunded escrow"}
          </button>
        </section>
      )}

      <section>
        <div className="mb-4 flex items-end justify-between gap-4">
          <div>
            <h3 className="text-xl font-semibold text-white">Milestones</h3>
            <p className="mt-1 text-sm text-slate-400">
              Payment and status values are read from the escrow contract.
            </p>
          </div>
          <span className="text-sm text-slate-400">
            {escrow.paidMilestones.toString()} / {escrow.milestoneCount.toString()} paid
          </span>
        </div>
        <div className="grid gap-3">
          {details.milestones?.map((result, index) => {
            if (result.status !== "success") {
              return (
                <article className="surface-card rounded-2xl p-4 text-sm text-rose-200" key={index}>
                  Could not read milestone {index + 1}.
                </article>
              );
            }
            const milestone = result.result;
            const isPending = milestone.status === 0;
            const isSubmitted = milestone.status === 1;
            const isRefundProposed = milestone.status === 2;
            const isRefundProposer =
              account.address?.toLowerCase() ===
              milestone.refundProposer.toLowerCase();
            const refundExpired =
              isRefundProposed &&
              isRefundProposalExpired(milestone.refundProposedAt, chainNow);
            // The contract requires block.timestamp > deadline, so use chain time.
            const canReclaim =
              isClient &&
              isActive &&
              isPending &&
              isMilestoneReclaimable(milestone.deadline, chainNow);
            // A reclaim is unilateral and refunds the same amount, so the client
            // gets one clear action instead of two competing ones. Freelancers
            // keep the mutual refund path.
            const canProposeRefund =
              isActive &&
              (isClient || isFreelancer) &&
              (isSubmitted || (isPending && !canReclaim));
            const reasonReveal =
              refundReveals[refundReasonKey(index, milestone.reasonRef)];
            const reasonReviewed =
              reasonReveal?.state === "ready" && reasonReveal.verified === true;
            return (
              <article className="surface-card space-y-4 rounded-2xl p-4 sm:p-5" key={index}>
                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                  <div>
                    <h4 className="font-semibold text-white">
                      {brief?.metadata.milestones[index]?.title ??
                        `Milestone ${index + 1}`}
                    </h4>
                    <p className="mt-1 text-sm text-slate-400">
                      Milestone {index + 1} · due {formatDeadline(milestone.deadline)}
                    </p>
                    {milestone.deliverableRef !== zeroHash && (
                      <p className="mt-2 break-all font-mono text-xs text-slate-500">
                        Deliverable reference hash: {shortenHash(milestone.deliverableRef)}
                      </p>
                    )}
                    {(isRefundProposed || milestone.status === 4) &&
                      milestone.reasonRef !== zeroHash && (
                        <p className="mt-2 break-all font-mono text-xs text-slate-500">
                          Refund reason reference hash: {shortenHash(milestone.reasonRef)}
                        </p>
                      )}
                  </div>
                  <div className="sm:text-right">
                    <p className="font-semibold text-white">
                      {formatTokenAmount(milestone.amount, tokenDecimals)} {paymentToken.symbol}
                    </p>
                    <p className="mt-1 text-sm text-indigo-200">
                      {getMilestoneStatus(milestone.status)}
                    </p>
                  </div>
                </div>

                {isFreelancer && isActive && isPending && (
                  <div className="space-y-2 border-t border-white/[0.07] pt-4">
                    <label className="grid gap-2 text-sm text-slate-300">
                      Deliverable URL or identifier
                      <input
                        className="h-10 rounded-lg border border-white/[0.09] bg-white/[0.025] px-3 text-sm text-white outline-none focus:border-indigo-300/40"
                        onChange={(event) =>
                          setDeliverableRefs((current) => ({
                            ...current,
                            [index]: event.target.value,
                          }))
                        }
                        placeholder="https://…"
                        value={deliverableRefs[index] ?? ""}
                      />
                    </label>
                    <p className="text-xs leading-5 text-slate-500">
                      Only a hash of this reference is stored on-chain. Share the actual deliverable with the client separately.
                    </p>
                    <button
                      className="rounded-lg border border-white/10 px-3 py-2 text-sm font-medium text-slate-100 hover:bg-white/[0.05] disabled:opacity-50"
                      disabled={
                        !account.isConnected ||
                        isWrongNetwork ||
                        transaction.isWalletPending ||
                        transaction.isConfirming
                      }
                      onClick={() => submitMilestone(index)}
                      type="button"
                    >
                      Submit milestone
                    </button>
                  </div>
                )}

                {isClient && isActive && isSubmitted && (
                  <div className="border-t border-white/[0.07] pt-4">
                    <button
                      className="rounded-lg bg-emerald-300 px-3 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-200 disabled:opacity-50"
                      disabled={isActionDisabled}
                      onClick={() =>
                        void transaction.approveMilestone(escrowId, BigInt(index))
                      }
                      type="button"
                    >
                      Approve and release payment
                    </button>
                  </div>
                )}

                {canReclaim && (
                  <div className="space-y-2 border-t border-white/[0.07] pt-4">
                    <button
                      className="rounded-lg border border-white/10 px-3 py-2 text-sm font-medium text-slate-100 transition hover:bg-white/[0.05] disabled:cursor-not-allowed disabled:opacity-50"
                      disabled={isActionDisabled}
                      onClick={() =>
                        void transaction.reclaimMilestone(escrowId, BigInt(index))
                      }
                      type="button"
                    >
                      Reclaim {formatTokenAmount(milestone.amount, tokenDecimals)}{" "}
                      {paymentToken.symbol}
                    </button>
                    <p className="text-xs leading-5 text-slate-500">
                      The freelancer did not submit this milestone before its
                      deadline, so the amount can be returned to you. Reclaim takes
                      effect immediately and does not need the freelancer&apos;s
                      confirmation, unlike a mutual refund. No refund explanation is
                      stored.
                    </p>
                  </div>
                )}

                {canProposeRefund && (
                  <div className="space-y-2 border-t border-white/[0.07] pt-4">
                    <label className="grid gap-2 text-sm text-slate-300">
                      Refund explanation
                      <textarea
                        className="min-h-20 rounded-lg border border-white/[0.09] bg-white/[0.025] px-3 py-2 text-sm text-white outline-none focus:border-indigo-300/40"
                        maxLength={MAX_REFUND_REASON_LENGTH}
                        onChange={(event) =>
                          setRefundReasonRefs((current) => ({
                            ...current,
                            [index]: event.target.value,
                          }))
                        }
                        placeholder="Explain why this milestone should be refunded…"
                        value={refundReasonRefs[index] ?? ""}
                      />
                    </label>
                    <p className="text-xs leading-5 text-slate-500">
                      Only a hash of this explanation is stored on-chain. The full
                      text is stored privately and shared with the other participant,
                      who can verify it against that hash before confirming.
                    </p>
                    <button
                      className="rounded-lg border border-amber-300/20 px-3 py-2 text-sm font-medium text-amber-100 transition hover:bg-amber-300/[0.06] disabled:cursor-not-allowed disabled:opacity-50"
                      disabled={isActionDisabled || refundPending === index}
                      onClick={() => void proposeRefund(index)}
                      type="button"
                    >
                      {refundPending === index
                        ? "Signing and saving explanation…"
                        : "Propose refund"}
                    </button>
                    <p className="text-xs leading-5 text-slate-500">
                      Refunds require the other participant&apos;s confirmation.
                      No funds move until then.
                    </p>
                  </div>
                )}

                {isRefundProposed && (
                  <div className="space-y-3 border-t border-white/[0.07] pt-4">
                    {(isClient || isFreelancer) &&
                      milestone.reasonRef !== zeroHash &&
                      renderRefundExplanation(index, milestone.reasonRef)}

                    <div className="rounded-lg border border-amber-300/15 bg-amber-300/[0.04] p-3 text-xs leading-5 text-amber-100/80">
                      <p>
                        Refund proposed by{" "}
                        {shortenAddress(milestone.refundProposer)}.
                        {isRefundProposer
                          ? " The other participant must confirm it."
                          : " Confirm it to return this milestone's amount to the client."}
                      </p>
                      <p className="mt-1">
                        Proposal expires{" "}
                        {formatDeadline(
                          BigInt(
                            Number(milestone.refundProposedAt) +
                              REFUND_PROPOSAL_TIMEOUT_SECONDS,
                          ),
                        )}
                        .
                      </p>
                    </div>

                    {isRefundProposer && !refundExpired && (
                      <button
                        className="rounded-lg border border-white/10 px-3 py-2 text-sm font-medium text-slate-100 transition hover:bg-white/[0.05] disabled:cursor-not-allowed disabled:opacity-50"
                        disabled={isActionDisabled}
                        onClick={() =>
                          void transaction.cancelRefundProposal(
                            escrowId,
                            BigInt(index),
                          )
                        }
                        type="button"
                      >
                        Cancel refund proposal
                      </button>
                    )}

                    {!isRefundProposer &&
                      (isClient || isFreelancer) &&
                      !refundExpired && (
                        <div className="space-y-2">
                          <button
                            className="rounded-lg bg-amber-300 px-3 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-200 disabled:cursor-not-allowed disabled:opacity-50"
                            disabled={isActionDisabled || !reasonReviewed}
                            onClick={() =>
                              void transaction.confirmRefund(
                                escrowId,
                                BigInt(index),
                              )
                            }
                            type="button"
                          >
                            Confirm refund (
                            {formatTokenAmount(milestone.amount, tokenDecimals)}{" "}
                            {paymentToken.symbol})
                          </button>
                          {!reasonReviewed && (
                            <p className="text-xs leading-5 text-amber-100/80">
                              Reveal and verify the refund explanation above
                              before confirming.
                            </p>
                          )}
                          <p className="text-[11px] leading-5 text-slate-500">
                            The contract only checks that you are the other
                            participant. Reviewing the explanation here is an
                            app-level safeguard, not an on-chain check.
                          </p>
                        </div>
                      )}

                    {refundExpired && (
                      <button
                        className="rounded-lg border border-amber-300/20 px-3 py-2 text-sm font-medium text-amber-100 transition hover:bg-amber-300/[0.06] disabled:cursor-not-allowed disabled:opacity-50"
                        disabled={isActionDisabled}
                        onClick={() =>
                          void transaction.expireRefundProposal(
                            escrowId,
                            BigInt(index),
                          )
                        }
                        type="button"
                      >
                        Clear expired proposal
                      </button>
                    )}
                  </div>
                )}

                {milestone.status === 4 &&
                  milestone.reasonRef !== zeroHash &&
                  (isClient || isFreelancer) && (
                    <div className="border-t border-white/[0.07] pt-4">
                      {renderRefundExplanation(index, milestone.reasonRef)}
                    </div>
                  )}
              </article>
            );
          })}
        </div>
      </section>

      {(transaction.hash || transaction.errorMessage || localError) && (
        <section className="space-y-3">
          {localError && (
            <p className="rounded-xl border border-rose-300/20 bg-rose-300/[0.05] p-3 text-sm text-rose-100" role="alert">
              {localError}
            </p>
          )}
          <TransactionFeedback
            errorMessage={transaction.errorMessage}
            hash={transaction.hash}
            isConfirmed={transaction.isConfirmed}
            isConfirming={transaction.isConfirming}
            isReverted={transaction.isReverted}
            isWalletPending={transaction.isWalletPending}
          />
        </section>
      )}
    </div>
  );
}
