"use client";

import { useCallback, useState } from "react";
import {
  useAccount,
  useReadContract,
  useReadContracts,
  useWaitForTransactionReceipt,
  useWriteContract,
} from "wagmi";
import {
  type Address,
  type Hash,
  type Hex,
  zeroAddress,
} from "viem";
import { trustflowChain } from "@/lib/web3/config";
import {
  paymentTokenAbi,
  trustflowEscrowAbi,
} from "@/lib/web3/trustflow-escrow-abi";
import {
  trustflowContractAddress,
  trustflowContractError,
  trustflowReadAddress,
} from "@/lib/web3/trustflow-contract-config";
import { getTransactionErrorMessage } from "@/lib/web3/transaction-errors";

type MilestoneInput = {
  amount: bigint;
  deadline: bigint;
};

function getEscrowAddress() {
  if (trustflowContractError) throw new Error(trustflowContractError);
  if (!trustflowContractAddress) {
    throw new Error(
      "The escrow contract address is not configured. Set NEXT_PUBLIC_TRUSTFLOW_ESCROW_ADDRESS in .env.local.",
    );
  }
  return trustflowContractAddress;
}

export function useTrustflowTransactions() {
  const { address: accountAddress, chainId, isConnected } = useAccount();
  const { writeContractAsync, isPending, error: writeError, reset } = useWriteContract();
  const [hash, setHash] = useState<Hash>();
  const [actionError, setActionError] = useState<unknown>();
  const receiptQuery = useWaitForTransactionReceipt({
    hash,
    query: { enabled: Boolean(hash) },
  });

  const execute = async (action: () => Promise<Hash>) => {
    setActionError(undefined);
    if (trustflowContractError) {
      setActionError(new Error(trustflowContractError));
      return undefined;
    }
    if (!trustflowContractAddress) {
      setActionError(
        new Error(
          "The escrow contract address is not configured. Set NEXT_PUBLIC_TRUSTFLOW_ESCROW_ADDRESS in .env.local.",
        ),
      );
      return undefined;
    }
    if (!isConnected || !accountAddress) {
      setActionError(new Error("Connect your wallet before sending a transaction."));
      return undefined;
    }
    if (chainId !== trustflowChain.id) {
      setActionError(new Error("Switch your wallet to Arbitrum Sepolia first."));
      return undefined;
    }

    reset();
    setHash(undefined);
    try {
      const submittedHash = await action();
      setHash(submittedHash);
      return submittedHash;
    } catch (error) {
      setActionError(error);
      return undefined;
    }
  };

  const createEscrow = (
    freelancer: Address,
    projectRef: Hex,
    milestones: readonly MilestoneInput[],
  ) =>
    execute(() =>
      writeContractAsync({
        address: getEscrowAddress(),
        abi: trustflowEscrowAbi,
        functionName: "createEscrow",
        args: [freelancer, projectRef, milestones],
        chainId: trustflowChain.id,
      }),
    );

  const fundEscrow = (escrowId: bigint) =>
    execute(() =>
      writeContractAsync({
        address: getEscrowAddress(),
        abi: trustflowEscrowAbi,
        functionName: "fundEscrow",
        args: [escrowId],
        chainId: trustflowChain.id,
      }),
    );

  const cancelUnfundedEscrow = (escrowId: bigint) =>
    execute(() =>
      writeContractAsync({
        address: getEscrowAddress(),
        abi: trustflowEscrowAbi,
        functionName: "cancelUnfundedEscrow",
        args: [escrowId],
        chainId: trustflowChain.id,
      }),
    );

  const submitMilestone = (
    escrowId: bigint,
    milestoneId: bigint,
    deliverableRef: Hex,
  ) =>
    execute(() =>
      writeContractAsync({
        address: getEscrowAddress(),
        abi: trustflowEscrowAbi,
        functionName: "submitMilestone",
        args: [escrowId, milestoneId, deliverableRef],
        chainId: trustflowChain.id,
      }),
    );

  const approveMilestone = (escrowId: bigint, milestoneId: bigint) =>
    execute(() =>
      writeContractAsync({
        address: getEscrowAddress(),
        abi: trustflowEscrowAbi,
        functionName: "approveMilestone",
        args: [escrowId, milestoneId],
        chainId: trustflowChain.id,
      }),
    );

  const reclaimMilestone = (escrowId: bigint, milestoneId: bigint) =>
    execute(() =>
      writeContractAsync({
        address: getEscrowAddress(),
        abi: trustflowEscrowAbi,
        functionName: "reclaimMilestone",
        args: [escrowId, milestoneId],
        chainId: trustflowChain.id,
      }),
    );

  const proposeRefund = (escrowId: bigint, milestoneId: bigint, reasonRef: Hex) =>
    execute(() =>
      writeContractAsync({
        address: getEscrowAddress(),
        abi: trustflowEscrowAbi,
        functionName: "proposeRefund",
        args: [escrowId, milestoneId, reasonRef],
        chainId: trustflowChain.id,
      }),
    );

  const confirmRefund = (escrowId: bigint, milestoneId: bigint) =>
    execute(() =>
      writeContractAsync({
        address: getEscrowAddress(),
        abi: trustflowEscrowAbi,
        functionName: "confirmRefund",
        args: [escrowId, milestoneId],
        chainId: trustflowChain.id,
      }),
    );

  const cancelRefundProposal = (escrowId: bigint, milestoneId: bigint) =>
    execute(() =>
      writeContractAsync({
        address: getEscrowAddress(),
        abi: trustflowEscrowAbi,
        functionName: "cancelRefundProposal",
        args: [escrowId, milestoneId],
        chainId: trustflowChain.id,
      }),
    );

  const expireRefundProposal = (escrowId: bigint, milestoneId: bigint) =>
    execute(() =>
      writeContractAsync({
        address: getEscrowAddress(),
        abi: trustflowEscrowAbi,
        functionName: "expireRefundProposal",
        args: [escrowId, milestoneId],
        chainId: trustflowChain.id,
      }),
    );

  const approvePaymentToken = (tokenAddress: Address, amount: bigint) =>
    execute(() =>
      writeContractAsync({
        address: tokenAddress,
        abi: paymentTokenAbi,
        functionName: "approve",
        args: [getEscrowAddress(), amount],
        chainId: trustflowChain.id,
      }),
    );

  const isConfirmed =
    receiptQuery.isSuccess && receiptQuery.data?.status === "success";
  const isReverted =
    receiptQuery.isSuccess && receiptQuery.data?.status === "reverted";
  const error = actionError ?? writeError ?? receiptQuery.error;

  return {
    hash,
    receipt: receiptQuery.data,
    isWalletPending: isPending,
    isConfirming: Boolean(hash) && receiptQuery.isLoading,
    isConfirmed,
    isReverted,
    isError: Boolean(error) || isReverted,
    errorMessage: error
      ? getTransactionErrorMessage(error)
      : isReverted
        ? "The transaction was mined but reverted. No escrow state change was committed."
        : undefined,
    createEscrow,
    fundEscrow,
    cancelUnfundedEscrow,
    submitMilestone,
    approveMilestone,
    reclaimMilestone,
    proposeRefund,
    confirmRefund,
    cancelRefundProposal,
    expireRefundProposal,
    approvePaymentToken,
  };
}

export function useEscrowDetails(escrowId: bigint | undefined) {
  const enabled = Boolean(trustflowContractAddress && escrowId !== undefined);
  const escrowQuery = useReadContract({
    address: trustflowReadAddress,
    abi: trustflowEscrowAbi,
    functionName: "getEscrow",
    args: [escrowId ?? BigInt(0)],
    query: { enabled },
  });
  const milestoneCount = escrowQuery.data
    ? Number(escrowQuery.data.milestoneCount)
    : 0;
  const milestoneContracts = Array.from({ length: milestoneCount }, (_, index) => ({
    address: trustflowReadAddress,
    abi: trustflowEscrowAbi,
    functionName: "getMilestone" as const,
    args: [escrowId ?? BigInt(0), BigInt(index)] as const,
  }));
  const milestonesQuery = useReadContracts({
    contracts: milestoneContracts,
    query: { enabled: enabled && milestoneCount > 0 },
  });
  const refetchEscrow = escrowQuery.refetch;
  const refetchMilestones = milestonesQuery.refetch;
  const refetch = useCallback(async () => {
    await Promise.all([refetchEscrow(), refetchMilestones()]);
  }, [refetchEscrow, refetchMilestones]);

  return {
    escrow: escrowQuery.data,
    milestones: milestonesQuery.data,
    isLoading: escrowQuery.isLoading || (milestoneCount > 0 && milestonesQuery.isLoading),
    isError: escrowQuery.isError || milestonesQuery.isError,
    error: escrowQuery.error ?? milestonesQuery.error,
    refetch,
  };
}

export function usePaymentToken() {
  const { address: accountAddress } = useAccount();
  const contractEnabled = Boolean(trustflowContractAddress);
  const tokenQuery = useReadContract({
    address: trustflowReadAddress,
    abi: trustflowEscrowAbi,
    functionName: "paymentToken",
    query: { enabled: contractEnabled, staleTime: Number.POSITIVE_INFINITY },
  });
  const tokenAddress = tokenQuery.data;
  const tokenReadAddress = tokenAddress ?? zeroAddress;
  const tokenEnabled = Boolean(tokenAddress);
  const decimalsQuery = useReadContract({
    address: tokenReadAddress,
    abi: paymentTokenAbi,
    functionName: "decimals",
    query: { enabled: tokenEnabled, staleTime: Number.POSITIVE_INFINITY },
  });
  const symbolQuery = useReadContract({
    address: tokenReadAddress,
    abi: paymentTokenAbi,
    functionName: "symbol",
    query: { enabled: tokenEnabled, staleTime: Number.POSITIVE_INFINITY },
  });
  const balanceQuery = useReadContract({
    address: tokenReadAddress,
    abi: paymentTokenAbi,
    functionName: "balanceOf",
    args: [accountAddress ?? zeroAddress],
    query: { enabled: tokenEnabled && Boolean(accountAddress) },
  });
  const allowanceQuery = useReadContract({
    address: tokenReadAddress,
    abi: paymentTokenAbi,
    functionName: "allowance",
    args: [accountAddress ?? zeroAddress, trustflowReadAddress],
    query: {
      enabled: tokenEnabled && Boolean(accountAddress) && contractEnabled,
    },
  });

  return {
    tokenAddress,
    decimals: decimalsQuery.data,
    symbol: symbolQuery.data,
    balance: balanceQuery.data,
    allowance: allowanceQuery.data,
    isLoading: tokenQuery.isLoading || decimalsQuery.isLoading || symbolQuery.isLoading,
    isError:
      tokenQuery.isError ||
      decimalsQuery.isError ||
      symbolQuery.isError ||
      balanceQuery.isError ||
      allowanceQuery.isError,
    error:
      tokenQuery.error ??
      decimalsQuery.error ??
      symbolQuery.error ??
      balanceQuery.error ??
      allowanceQuery.error,
    refetchBalance: balanceQuery.refetch,
    refetchAllowance: allowanceQuery.refetch,
  };
}

export function useUserEscrows() {
  const { address: accountAddress } = useAccount();
  const enabled = Boolean(trustflowContractAddress);
  const nextIdQuery = useReadContract({
    address: trustflowReadAddress,
    abi: trustflowEscrowAbi,
    functionName: "nextEscrowId",
    query: { enabled },
  });
  const count = nextIdQuery.data ? Number(nextIdQuery.data - BigInt(1)) : 0;
  const contracts = Array.from({ length: count }, (_, index) => ({
    address: trustflowReadAddress,
    abi: trustflowEscrowAbi,
    functionName: "getEscrow" as const,
    args: [BigInt(index + 1)] as const,
  }));
  const escrowsQuery = useReadContracts({
    contracts,
    query: { enabled: enabled && nextIdQuery.isSuccess && count > 0 },
  });
  const accountEscrows =
    accountAddress && escrowsQuery.data
      ? escrowsQuery.data.flatMap((result, index) => {
          if (result.status !== "success") return [];
          const escrow = result.result;
          if (
            escrow.client.toLowerCase() !== accountAddress.toLowerCase() &&
            escrow.freelancer.toLowerCase() !== accountAddress.toLowerCase()
          ) {
            return [];
          }
          return [{ id: BigInt(index + 1), ...escrow }];
        })
      : [];
  const milestoneContracts = accountEscrows.flatMap((escrow) =>
    Array.from({ length: Number(escrow.milestoneCount) }, (_, index) => ({
      address: trustflowReadAddress,
      abi: trustflowEscrowAbi,
      functionName: "getMilestone" as const,
      args: [escrow.id, BigInt(index)] as const,
    })),
  );
  const milestonesQuery = useReadContracts({
    contracts: milestoneContracts,
    query: { enabled: enabled && accountEscrows.length > 0 },
  });
  type UserEscrow = (typeof accountEscrows)[number];
  type MilestoneResult = NonNullable<typeof milestonesQuery.data>[number] | undefined;
  const groupedEscrows = accountEscrows.reduce<{
    offset: number;
    escrows: Array<UserEscrow & { milestones: MilestoneResult[] }>;
  }>(
    (state, escrow) => {
      const count = Number(escrow.milestoneCount);
      const milestones = Array.from({ length: count }, (_, index) => {
        const result = milestonesQuery.data?.[state.offset + index];
        return result;
      });
      return {
        offset: state.offset + count,
        escrows: [...state.escrows, { ...escrow, milestones }],
      };
    },
    { offset: 0, escrows: [] },
  );
  const escrows = groupedEscrows.escrows;

  return {
    escrows,
    isLoading:
      nextIdQuery.isLoading ||
      (count > 0 && escrowsQuery.isLoading) ||
      (accountEscrows.length > 0 && milestonesQuery.isLoading),
    isError:
      nextIdQuery.isError || escrowsQuery.isError || milestonesQuery.isError,
    error: nextIdQuery.error ?? escrowsQuery.error ?? milestonesQuery.error,
    refetch: async () => {
      await Promise.all([
        nextIdQuery.refetch(),
        escrowsQuery.refetch(),
        milestonesQuery.refetch(),
      ]);
    },
  };
}
