"use client";

import { useCallback, useRef, useState } from "react";
import {
  useAccount,
  useConnect,
  useDisconnect,
  useSwitchChain,
} from "wagmi";
import { metaMaskConnector, trustflowChain } from "@/lib/web3/config";
import { getNetworkName, getWalletErrorMessage, shortenAddress } from "./wallet-utils";

export function useTrustflowWallet() {
  const { address, chainId, isConnected, isConnecting } = useAccount();
  const { connectAsync, isPending: isConnectPending } = useConnect();
  const { disconnectAsync, isPending: isDisconnectPending } = useDisconnect();
  const { switchChainAsync, isPending: isSwitchingChain } = useSwitchChain();
  const [actionError, setActionError] = useState<string | null>(null);
  const connectInFlight = useRef(false);

  const connect = useCallback(async () => {
    if (connectInFlight.current) return;
    connectInFlight.current = true;
    setActionError(null);
    try {
      await connectAsync({ connector: metaMaskConnector });
    } catch (error) {
      setActionError(getWalletErrorMessage(error));
    } finally {
      connectInFlight.current = false;
    }
  }, [connectAsync]);

  const disconnect = useCallback(async () => {
    setActionError(null);
    try {
      await disconnectAsync();
    } catch (error) {
      setActionError(getWalletErrorMessage(error));
    }
  }, [disconnectAsync]);

  const switchNetwork = useCallback(async () => {
    setActionError(null);
    try {
      await switchChainAsync({ chainId: trustflowChain.id });
    } catch (error) {
      setActionError(getWalletErrorMessage(error));
    }
  }, [switchChainAsync]);

  return {
    address,
    shortAddress: address ? shortenAddress(address) : undefined,
    chainId,
    networkName: getNetworkName(chainId),
    isConnected,
    isConnecting: isConnecting || isConnectPending,
    isDisconnecting: isDisconnectPending,
    isSwitchingNetwork: isSwitchingChain,
    isWrongNetwork: isConnected && chainId !== trustflowChain.id,
    actionError,
    connect,
    disconnect,
    switchNetwork,
  };
}
