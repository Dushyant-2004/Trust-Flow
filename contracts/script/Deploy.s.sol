// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import { IERC20 } from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import { TrustflowEscrow } from "../src/TrustflowEscrow.sol";

/// @dev Minimal cheatcode surface used by this script. The repository avoids a
/// forge-std dependency so tests and scripts share the same lightweight setup.
interface Vm {
    function envOr(string calldata name, address defaultValue) external view returns (address);
    function envOr(string calldata name, bool defaultValue) external view returns (bool);
    function startBroadcast() external;
    function stopBroadcast() external;
}

/// @title Deploy the TRUSTFLOW escrow contract
/// @notice Deploys `TrustflowEscrow` with the configured ERC-20 payment token.
/// @dev Run through `npm run deploy:sepolia` so the wrapper validates the RPC,
/// chain, token, and signer before invoking this script.
contract Deploy {
    Vm private constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));

    /// @dev Circle USDC on Arbitrum Sepolia. Testnet only; no monetary value.
    address private constant DEFAULT_PAYMENT_TOKEN = 0x75faf114eafb1BDbe2F0316DF893fd58CE46AA4d;

    event TrustflowEscrowDeployed(
        address indexed escrow, address indexed paymentToken, address indexed deployer
    );

    function run() external returns (TrustflowEscrow escrow) {
        address paymentToken = vm.envOr("PAYMENT_TOKEN_ADDRESS", DEFAULT_PAYMENT_TOKEN);
        require(paymentToken != address(0), "Deploy: payment token is not configured");

        // The wrapper sets DRY_RUN=true for simulation runs, which need no signer.
        bool dryRun = vm.envOr("DRY_RUN", false);
        if (!dryRun) vm.startBroadcast();
        escrow = new TrustflowEscrow(IERC20(paymentToken));
        if (!dryRun) vm.stopBroadcast();

        emit TrustflowEscrowDeployed(address(escrow), paymentToken, msg.sender);
    }
}
