// "use client";

// import { useQuery } from "@tanstack/react-query";
// import { usePublicClient } from "wagmi";
// import { zeroHash, type Hash, type Hex } from "viem";
// import { classifyRefundEvent } from "@/lib/web3/escrow-format";
// import { trustflowEventAbi } from "@/lib/web3/trustflow-escrow-abi";
// import {
//   trustflowContractAddress,
//   trustflowDeployBlock,
//   trustflowDeployBlockError,
// } from "@/lib/web3/trustflow-contract-config";

// /** Turns an event-scan failure into a readable message, including config errors. */
// export function timelineErrorMessage(error: unknown, fallback: string) {
//   return error instanceof Error && error.message ? error.message : fallback;
// }

// /**
//  * Public Arbitrum Sepolia RPCs cap `eth_getLogs` at 100k blocks, and the chain
//  * has already moved past that since deployment, so the range is requested in
//  * windows instead of one call.
//  */
// const LOG_RANGE = BigInt(90_000);

// export type TimelineKind =
//   | "funded"
//   | "submitted"
//   | "approved"
//   | "paid"
//   | "refund-proposed"
//   | "refund-cancelled"
//   | "refund-expired"
//   | "refunded"
//   | "reclaimed"
//   | "completed"
//   | "cancelled";

// export type TimelineEvent = {
//   id: string;
//   kind: TimelineKind;
//   escrowId: bigint;
//   milestoneId?: bigint;
//   freelancer?: string;
//   amount?: bigint;
//   reasonRef?: Hex;
//   blockNumber: bigint;
//   logIndex: number;
//   timestamp: bigint;
//   txHash: Hash;
// };

// const asBig = (value: unknown) =>
//   typeof value === "bigint" ? value : BigInt(0);

// const asHex = (value: unknown): Hex | undefined =>
//   typeof value === "string" &&
//   /^0x[0-9a-fA-F]{64}$/.test(value) &&
//   value.toLowerCase() !== zeroHash
//     ? (value as Hex)
//     : undefined;

// /**
//  * Contract events from the deployment block to now: receipts for the history
//  * tables and a readable activity feed. Nothing is invented — if the RPC
//  * refuses the range the caller reports that instead of guessing.
//  */
// export function useEscrowTimeline(enabled: boolean) {
//   const client = usePublicClient();
//   return useQuery({
//     queryKey: ["trustflow-timeline", trustflowContractAddress],
//     enabled: enabled && Boolean(client && trustflowContractAddress),
//     retry: false,
//     staleTime: 30_000,
//     queryFn: async (): Promise<TimelineEvent[]> => {
//       if (!client || !trustflowContractAddress) return [];
//       // Never guess the start block: a later block would silently drop events.
//       const fromBlock = trustflowDeployBlock;
//       if (fromBlock === undefined) {
//         throw new Error(
//           trustflowDeployBlockError ??
//             "The escrow deployment block is not configured.",
//         );
//       }
//       const latest = await client.getBlockNumber();
//       const logs = [];
//       for (let from = fromBlock; from <= latest; from += LOG_RANGE) {
//         const to = from + LOG_RANGE - BigInt(1) > latest
//           ? latest
//           : from + LOG_RANGE - BigInt(1);
//         logs.push(
//           ...(await client.getContractEvents({
//             address: trustflowContractAddress,
//             abi: trustflowEventAbi,
//             fromBlock: from,
//             toBlock: to,
//           })),
//         );
//       }
//       const blockNumbers = [...new Set(logs.map((log) => log.blockNumber))];
//       const timestamps = new Map<bigint, bigint>();
//       await Promise.all(
//         blockNumbers.map(async (blockNumber) => {
//           const block = await client.getBlock({ blockNumber });
//           if (block.number !== null) timestamps.set(block.number, block.timestamp);
//         }),
//       );
//       return logs.flatMap((log): TimelineEvent[] => {
//         const args = log.args as unknown as Record<string, unknown>;
//         const base = {
//           id: `${log.transactionHash}-${log.logIndex}`,
//           escrowId: asBig(args.escrowId),
//           blockNumber: log.blockNumber,
//           logIndex: log.logIndex,
//           timestamp: timestamps.get(log.blockNumber) ?? BigInt(0),
//           txHash: log.transactionHash,
//         };
//         switch (log.eventName) {
//           case "EscrowFunded":
//             return [{ ...base, kind: "funded", amount: asBig(args.amount) }];
//           case "MilestoneSubmitted":
//             return [
//               { ...base, kind: "submitted", milestoneId: asBig(args.milestoneId) },
//             ];
//           case "MilestoneApproved":
//             return [
//               {
//                 ...base,
//                 kind: "approved",
//                 milestoneId: asBig(args.milestoneId),
//                 amount: asBig(args.amount),
//               },
//             ];
//           case "MilestonePaid":
//             return [
//               {
//                 ...base,
//                 kind: "paid",
//                 milestoneId: asBig(args.milestoneId),
//                 amount: asBig(args.amount),
//                 freelancer: String(args.freelancer ?? ""),
//               },
//             ];
//           case "RefundProposed":
//             return [
//               {
//                 ...base,
//                 kind: "refund-proposed",
//                 milestoneId: asBig(args.milestoneId),
//                 reasonRef: asHex(args.reasonRef),
//               },
//             ];
//           case "RefundProposalCancelled":
//             return [
//               {
//                 ...base,
//                 kind: "refund-cancelled",
//                 milestoneId: asBig(args.milestoneId),
//                 reasonRef: asHex(args.reasonRef),
//               },
//             ];
//           case "RefundProposalExpired":
//             return [
//               {
//                 ...base,
//                 kind: "refund-expired",
//                 milestoneId: asBig(args.milestoneId),
//                 reasonRef: asHex(args.reasonRef),
//               },
//             ];
//           case "MilestoneRefunded":
//             return [
//               {
//                 ...base,
//                 kind: classifyRefundEvent(asHex(args.reasonRef)),
//                 milestoneId: asBig(args.milestoneId),
//                 amount: asBig(args.amount),
//                 reasonRef: asHex(args.reasonRef),
//               },
//             ];
//           case "EscrowCompleted":
//             return [{ ...base, kind: "completed" }];
//           case "EscrowCancelled":
//             return [{ ...base, kind: "cancelled" }];
//           default:
//             return [];
//         }
//       });
//     },
//   });
// }

// export function timeAgo(seconds: bigint) {
//   if (!seconds) return "";
//   const diff = Math.max(0, Math.floor(Date.now() / 1000) - Number(seconds));
//   if (diff < 60) return "just now";
//   if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
//   if (diff < 86_400) return `${Math.floor(diff / 3600)}h ago`;
//   return `${Math.floor(diff / 86_400)}d ago`;
// }


"use client";

import { useQuery } from "@tanstack/react-query";
import { usePublicClient } from "wagmi";
import { zeroHash, type Hash, type Hex } from "viem";
import { classifyRefundEvent } from "@/lib/web3/escrow-format";
import { trustflowEventAbi } from "@/lib/web3/trustflow-escrow-abi";
import {
  trustflowContractAddress,
  trustflowDeployBlock,
  trustflowDeployBlockError,
} from "@/lib/web3/trustflow-contract-config";

/** Turns an event-scan failure into a readable message, including config errors. */
export function timelineErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}

/**
 * Public Arbitrum Sepolia RPCs cap `eth_getLogs` at 100k blocks, and the chain
 * has already moved past that since deployment, so the range is requested in
 * windows instead of one call.
 */
const LOG_RANGE = BigInt(90_000);

export type TimelineKind =
  | "funded"
  | "submitted"
  | "approved"
  | "paid"
  | "refund-proposed"
  | "refund-cancelled"
  | "refund-expired"
  | "refunded"
  | "reclaimed"
  | "unknown"
  | "completed"
  | "cancelled";

export type TimelineEvent = {
  id: string;
  kind: TimelineKind;
  escrowId: bigint;
  milestoneId?: bigint;
  freelancer?: string;
  amount?: bigint;
  reasonRef?: Hex;
  blockNumber: bigint;
  logIndex: number;
  timestamp: bigint;
  txHash: Hash;
};

const asBig = (value: unknown) =>
  typeof value === "bigint" ? value : BigInt(0);

const asHex = (value: unknown): Hex | undefined =>
  typeof value === "string" &&
  /^0x[0-9a-fA-F]{64}$/.test(value) &&
  value.toLowerCase() !== zeroHash
    ? (value as Hex)
    : undefined;

/**
 * Contract events from the deployment block to now: receipts for the history
 * tables and a readable activity feed. Nothing is invented — if the RPC
 * refuses the range the caller reports that instead of guessing.
 */
export function useEscrowTimeline(enabled: boolean) {
  const client = usePublicClient();
  return useQuery({
    queryKey: ["trustflow-timeline", trustflowContractAddress],
    enabled: enabled && Boolean(client && trustflowContractAddress),
    retry: false,
    staleTime: 30_000,
    queryFn: async (): Promise<TimelineEvent[]> => {
      if (!client || !trustflowContractAddress) return [];

      // Never guess the start block: a later block would silently drop events.
      const fromBlock = trustflowDeployBlock;
      if (fromBlock === undefined) {
        throw new Error(
          trustflowDeployBlockError ??
            "The escrow deployment block is not configured.",
        );
      }

      const latest = await client.getBlockNumber();
      const logs = [];

      for (let from = fromBlock; from <= latest; from += LOG_RANGE) {
        const to =
          from + LOG_RANGE - BigInt(1) > latest
            ? latest
            : from + LOG_RANGE - BigInt(1);

        logs.push(
          ...(await client.getContractEvents({
            address: trustflowContractAddress,
            abi: trustflowEventAbi,
            fromBlock: from,
            toBlock: to,
          })),
        );
      }

      const blockNumbers = [...new Set(logs.map((log) => log.blockNumber))];
      const timestamps = new Map<bigint, bigint>();

      await Promise.all(
        blockNumbers.map(async (blockNumber) => {
          const block = await client.getBlock({ blockNumber });
          if (block.number !== null) {
            timestamps.set(block.number, block.timestamp);
          }
        }),
      );

      return logs.flatMap((log): TimelineEvent[] => {
        const args = log.args as unknown as Record<string, unknown>;

        const base = {
          id: `${log.transactionHash}-${log.logIndex}`,
          escrowId: asBig(args.escrowId),
          blockNumber: log.blockNumber,
          logIndex: log.logIndex,
          timestamp: timestamps.get(log.blockNumber) ?? BigInt(0),
          txHash: log.transactionHash,
        };

        switch (log.eventName) {
          case "EscrowFunded":
            return [{ ...base, kind: "funded", amount: asBig(args.amount) }];

          case "MilestoneSubmitted":
            return [
              {
                ...base,
                kind: "submitted",
                milestoneId: asBig(args.milestoneId),
              },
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
                reasonRef: asHex(args.reasonRef),
              },
            ];

          case "RefundProposalCancelled":
            return [
              {
                ...base,
                kind: "refund-cancelled",
                milestoneId: asBig(args.milestoneId),
                reasonRef: asHex(args.reasonRef),
              },
            ];

          case "RefundProposalExpired":
            return [
              {
                ...base,
                kind: "refund-expired",
                milestoneId: asBig(args.milestoneId),
                reasonRef: asHex(args.reasonRef),
              },
            ];

          case "MilestoneRefunded":
            return [
              {
                ...base,
                kind: classifyRefundEvent(asHex(args.reasonRef)),
                milestoneId: asBig(args.milestoneId),
                amount: asBig(args.amount),
                reasonRef: asHex(args.reasonRef),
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

export function timeAgo(seconds: bigint) {
  if (!seconds) return "";

  const diff = Math.max(0, Math.floor(Date.now() / 1000) - Number(seconds));

  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86_400) return `${Math.floor(diff / 3600)}h ago`;

  return `${Math.floor(diff / 86_400)}d ago`;
}