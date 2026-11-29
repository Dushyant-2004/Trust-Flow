import { toEventSelector, type Address, type TransactionReceipt } from "viem";

const escrowCreatedTopic = toEventSelector(
  "EscrowCreated(uint256,address,address,uint256,bytes32,uint256)",
);

export function getCreatedEscrowId(
  receipt: TransactionReceipt,
  contractAddress: Address,
) {
  const log = receipt.logs.find(
    (candidate) =>
      candidate.address.toLowerCase() === contractAddress.toLowerCase() &&
      candidate.topics[0] === escrowCreatedTopic,
  );
  const escrowIdTopic = log?.topics[1];
  return escrowIdTopic ? BigInt(escrowIdTopic) : undefined;
}
