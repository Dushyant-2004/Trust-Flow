import { createConfig, http } from "wagmi";
import { arbitrumSepolia } from "wagmi/chains";
import { injected } from "wagmi/connectors";

export const trustflowChain = arbitrumSepolia;
export const metaMaskConnector = injected({ target: "metaMask" });

export const wagmiConfig = createConfig({
  chains: [trustflowChain],
  connectors: [metaMaskConnector],
  ssr: true,
  transports: {
    [trustflowChain.id]: http(
      process.env.NEXT_PUBLIC_ARBITRUM_SEPOLIA_RPC_URL || undefined,
    ),
  },
});
