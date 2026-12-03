import type { Hex } from "viem";
import type { useUserEscrows } from "@/lib/web3/use-trustflow-contract";

export type WalletEscrow = ReturnType<typeof useUserEscrows>["escrows"][number];

export type MilestoneRow = {
  index: number;
  amount: bigint;
  deadline: bigint;
  status: number;
  deliverableRef: Hex;
  refundProposer: string;
};

/** Flattens the `getMilestone` results that `useUserEscrows` already loaded. */
export function readMilestones(escrow: WalletEscrow): MilestoneRow[] {
  return escrow.milestones.flatMap((entry, index) =>
    entry?.status === "success"
      ? [
          {
            index,
            amount: entry.result.amount,
            deadline: entry.result.deadline,
            status: entry.result.status,
            deliverableRef: entry.result.deliverableRef,
            refundProposer: entry.result.refundProposer,
          },
        ]
      : [],
  );
}
