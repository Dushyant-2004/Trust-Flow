"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAccount } from "wagmi";
import { keccak256, toBytes, zeroHash } from "viem";
import { TransactionFeedback } from "@/components/web3/transaction-feedback";
import {
  formatDeadline,
  formatTokenAmount,
  getEscrowStatus,
  getMilestoneStatus,
  shortenHash,
} from "@/lib/web3/escrow-format";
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
};

export function OnchainEscrowDetail({ escrowId: rawEscrowId }: OnchainEscrowDetailProps) {
  const escrowId =
    /^[1-9]\d*$/.test(rawEscrowId) ? BigInt(rawEscrowId) : undefined;
  const account = useAccount();
  const details = useEscrowDetails(escrowId);
  const paymentToken = usePaymentToken();
  const transaction = useTrustflowTransactions();
  const [deliverableRefs, setDeliverableRefs] = useState<Record<number, string>>({});
  const [localError, setLocalError] = useState("");
  const refetchEscrow = details.refetch;
  const refetchBalance = paymentToken.refetchBalance;
  const refetchAllowance = paymentToken.refetchAllowance;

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
        Could not read this escrow or its payment token from Arbitrum Sepolia.
        Verify the escrow ID, deployed contract address, RPC, and network.
      </div>
    );
  }

  const escrow = details.escrow;
  const tokenDecimals = paymentToken.decimals;
  const lockedAmount =
    escrow.fundedAmount - escrow.releasedAmount - escrow.refundedAmount;
  const isClient =
    account.address?.toLowerCase() === escrow.client.toLowerCase();
  const isFreelancer =
    account.address?.toLowerCase() === escrow.freelancer.toLowerCase();
  const isWrongNetwork =
    account.isConnected && account.chainId !== trustflowChain.id;
  const isCreated = escrow.status === 0;
  const isActive = escrow.status === 1;
  const needsApproval =
    paymentToken.allowance === undefined ||
    paymentToken.allowance < escrow.totalAmount;
  const insufficientBalance =
    paymentToken.balance !== undefined &&
    paymentToken.balance < escrow.totalAmount;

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

  return (
    <div className="space-y-6">
      <Link
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-400 transition hover:text-white"
        href="/dashboard"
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
          and statuses. Human-readable project and milestone descriptions are
          not stored on-chain.
        </p>
      </section>

      {isClient && isCreated && (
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
            return (
              <article className="surface-card space-y-4 rounded-2xl p-4 sm:p-5" key={index}>
                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                  <div>
                    <h4 className="font-semibold text-white">Milestone {index + 1}</h4>
                    <p className="mt-1 text-sm text-slate-400">
                      Due {formatDeadline(milestone.deadline)}
                    </p>
                    {milestone.deliverableRef !== zeroHash && (
                      <p className="mt-2 break-all font-mono text-xs text-slate-500">
                        Deliverable reference hash: {shortenHash(milestone.deliverableRef)}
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
                      disabled={
                        !account.isConnected ||
                        isWrongNetwork ||
                        transaction.isWalletPending ||
                        transaction.isConfirming
                      }
                      onClick={() =>
                        void transaction.approveMilestone(escrowId, BigInt(index))
                      }
                      type="button"
                    >
                      Approve and release payment
                    </button>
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
