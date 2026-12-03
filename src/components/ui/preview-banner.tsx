import { Info } from "lucide-react";

export function PreviewBanner() {
  return (
    <div
      className="flex items-start gap-3 rounded-xl border border-tf-line bg-tf-ink/[0.04] px-4 py-3.5"
      role="note"
    >
      <Info aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-tf-ink" />
      <p className="text-sm leading-6 text-tf-ink/90">
        Arbitrum Sepolia preview. Escrows, balances and milestones are read live
        from the deployed contract; everything is testnet, so never use real
        funds.
      </p>
    </div>
  );
}
