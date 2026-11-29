import type { Hash } from "viem";
import { getTransactionExplorerUrl } from "@/lib/web3/trustflow-contract-config";

type TransactionFeedbackProps = {
  hash?: Hash;
  isWalletPending: boolean;
  isConfirming: boolean;
  isConfirmed: boolean;
  isReverted: boolean;
  errorMessage?: string;
};

export function TransactionFeedback({
  hash,
  isWalletPending,
  isConfirming,
  isConfirmed,
  isReverted,
  errorMessage,
}: TransactionFeedbackProps) {
  if (!hash && !isWalletPending && !errorMessage) return null;

  const statusText = isConfirmed
    ? "Confirmed on Arbitrum Sepolia"
    : isReverted
      ? "Transaction reverted"
      : isConfirming
        ? "Waiting for confirmation"
        : isWalletPending
          ? "Confirm this transaction in your wallet"
          : "Transaction failed";

  return (
    <div
      aria-live="polite"
      className={`rounded-xl border p-3 text-sm ${
        isConfirmed
          ? "border-emerald-300/20 bg-emerald-300/[0.06] text-emerald-100"
          : errorMessage || isReverted
            ? "border-rose-300/20 bg-rose-300/[0.06] text-rose-100"
            : "border-indigo-300/20 bg-indigo-300/[0.06] text-indigo-100"
      }`}
      role={errorMessage || isReverted ? "alert" : "status"}
    >
      <p className="font-medium">{statusText}</p>
      {errorMessage && <p className="mt-1 text-xs leading-5">{errorMessage}</p>}
      {hash && (
        <p className="mt-1 break-all font-mono text-xs">
          Hash:{" "}
          <a
            className="underline underline-offset-2"
            href={getTransactionExplorerUrl(hash)}
            rel="noreferrer"
            target="_blank"
          >
            {hash}
          </a>
        </p>
      )}
    </div>
  );
}
