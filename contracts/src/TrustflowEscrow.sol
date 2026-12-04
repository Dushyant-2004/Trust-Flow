// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import { IERC20 } from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import { SafeERC20 } from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import { ReentrancyGuard } from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title TRUSTFLOW milestone escrow
/// @notice Holds one configured ERC-20 token for milestone-based client/freelancer agreements.
/// @dev Client approval pays a submitted milestone atomically. Refunds require both parties.
contract TrustflowEscrow is ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint256 public constant MAX_MILESTONES = 20;
    uint256 public constant REFUND_PROPOSAL_TIMEOUT = 7 days;

    enum EscrowStatus {
        Created,
        Active,
        Completed,
        Cancelled
    }

    enum MilestoneStatus {
        Pending,
        Submitted,
        RefundProposed,
        Paid,
        Refunded
    }

    /// @notice Input milestone definition supplied when an escrow is created.
    struct MilestoneInput {
        uint256 amount;
        uint64 deadline;
    }

    /// @notice Stored escrow summary and cumulative accounting.
    struct Escrow {
        address client;
        address freelancer;
        uint256 totalAmount;
        uint256 fundedAmount;
        uint256 releasedAmount;
        uint256 refundedAmount;
        uint256 milestoneCount;
        uint256 unresolvedMilestones;
        uint256 paidMilestones;
        bytes32 projectRef;
        EscrowStatus status;
    }

    /// @notice Stored milestone status and payment terms.
    struct Milestone {
        uint256 amount;
        uint64 deadline;
        bytes32 deliverableRef;
        address refundProposer;
        MilestoneStatus status;
        MilestoneStatus statusBeforeRefund;
        uint64 refundProposedAt;
        bytes32 reasonRef;
    }

    /// @notice The only token this deployment can hold or transfer.
    IERC20 public immutable paymentToken;

    /// @notice ID assigned to the next escrow.
    uint256 public nextEscrowId = 1;

    mapping(uint256 escrowId => Escrow escrow) private _escrows;
    mapping(uint256 escrowId => mapping(uint256 milestoneId => Milestone milestone)) private
        _milestones;

    error InvalidAddress();
    error InvalidToken();
    error InvalidFreelancer();
    error InvalidMilestoneCount();
    error InvalidMilestone();
    error InvalidMilestoneAmount();
    error InvalidDeadline();
    error DeadlinePassed();
    error DeadlineNotPassed();
    error InvalidMilestoneOrder();
    error InvalidDeliverableRef();
    error InvalidReasonRef();
    error InvalidEscrowId();
    error InvalidEscrowState();
    error InvalidMilestoneState();
    error Unauthorized();
    error RefundProposerCannotConfirm();
    error RefundProposalNotExpired();
    error IncorrectFundingAmount();
    error InsufficientEscrowBalance();

    event EscrowCreated(
        uint256 indexed escrowId,
        address indexed client,
        address indexed freelancer,
        uint256 totalAmount,
        bytes32 projectRef,
        uint256 milestoneCount
    );
    event EscrowFunded(
        uint256 indexed escrowId, address indexed client, address indexed token, uint256 amount
    );
    event MilestoneSubmitted(
        uint256 indexed escrowId, uint256 indexed milestoneId, bytes32 deliverableRef
    );
    event MilestoneApproved(
        uint256 indexed escrowId,
        uint256 indexed milestoneId,
        address indexed client,
        uint256 amount
    );
    event MilestonePaid(
        uint256 indexed escrowId,
        uint256 indexed milestoneId,
        address indexed freelancer,
        uint256 amount
    );
    event RefundProposed(
        uint256 indexed escrowId,
        uint256 indexed milestoneId,
        address indexed proposer,
        bytes32 reasonRef
    );
    event RefundProposalCancelled(
        uint256 indexed escrowId,
        uint256 indexed milestoneId,
        address indexed proposer,
        bytes32 reasonRef
    );
    event RefundProposalExpired(
        uint256 indexed escrowId,
        uint256 indexed milestoneId,
        address indexed proposer,
        bytes32 reasonRef
    );
    event MilestoneRefunded(
        uint256 indexed escrowId,
        uint256 indexed milestoneId,
        address indexed client,
        uint256 amount,
        bytes32 reasonRef
    );
    event EscrowCompleted(uint256 indexed escrowId);
    event EscrowCancelled(uint256 indexed escrowId);

    /// @param paymentToken_ Trusted ERC-20 token address for this deployment.
    /// @dev Reverts on the zero address and on EOAs, so a deployment can never point at a
    /// non-token or at an address that cannot answer `balanceOf`.
    constructor(IERC20 paymentToken_) {
        address tokenAddress = address(paymentToken_);
        if (tokenAddress == address(0)) revert InvalidAddress();
        if (tokenAddress.code.length == 0) revert InvalidToken();

        paymentToken = paymentToken_;
    }

    /// @notice Creates an escrow with fixed milestone amounts and deadlines.
    /// @dev The caller becomes the client. Milestone amounts define the total.
    /// @param freelancer_ Wallet that can submit work and receive approved payments.
    /// @param projectRef_ Off-chain project metadata reference or its content hash.
    /// @param milestones_ Non-empty milestone definitions with non-decreasing future deadlines.
    /// @return escrowId Newly assigned escrow ID.
    function createEscrow(
        address freelancer_,
        bytes32 projectRef_,
        MilestoneInput[] calldata milestones_
    ) external returns (uint256 escrowId) {
        if (freelancer_ == address(0)) {
            revert InvalidAddress();
        }
        if (freelancer_ == msg.sender) revert InvalidFreelancer();

        uint256 milestoneCount = milestones_.length;
        if (milestoneCount == 0 || milestoneCount > MAX_MILESTONES) {
            revert InvalidMilestoneCount();
        }

        uint256 totalAmount;
        uint64 previousDeadline;

        for (uint256 i; i < milestoneCount; ++i) {
            MilestoneInput calldata input = milestones_[i];
            if (input.amount == 0) revert InvalidMilestoneAmount();
            if (input.deadline <= block.timestamp) revert InvalidDeadline();
            if (i > 0 && input.deadline < previousDeadline) {
                revert InvalidMilestoneOrder();
            }

            totalAmount += input.amount;
            previousDeadline = input.deadline;
        }

        escrowId = nextEscrowId++;
        Escrow storage escrow = _escrows[escrowId];
        escrow.client = msg.sender;
        escrow.freelancer = freelancer_;
        escrow.totalAmount = totalAmount;
        escrow.milestoneCount = milestoneCount;
        escrow.unresolvedMilestones = milestoneCount;
        escrow.projectRef = projectRef_;
        escrow.status = EscrowStatus.Created;

        for (uint256 i; i < milestoneCount; ++i) {
            MilestoneInput calldata input = milestones_[i];
            _milestones[escrowId][i] = Milestone({
                amount: input.amount,
                deadline: input.deadline,
                deliverableRef: bytes32(0),
                refundProposer: address(0),
                status: MilestoneStatus.Pending,
                statusBeforeRefund: MilestoneStatus.Pending,
                refundProposedAt: 0,
                reasonRef: bytes32(0)
            });
        }

        emit EscrowCreated(
            escrowId, msg.sender, freelancer_, totalAmount, projectRef_, milestoneCount
        );
    }

    /// @notice Deposits the exact full amount for a created escrow.
    /// @dev Must be funded by the earliest milestone deadline. Fee-on-transfer tokens are rejected.
    /// @param escrowId Escrow to fund.
    function fundEscrow(uint256 escrowId) external nonReentrant {
        Escrow storage escrow = _getEscrow(escrowId);
        if (msg.sender != escrow.client) revert Unauthorized();
        if (escrow.status != EscrowStatus.Created) revert InvalidEscrowState();
        if (block.timestamp > _milestones[escrowId][0].deadline) revert DeadlinePassed();

        uint256 amount = escrow.totalAmount;
        uint256 balanceBefore = paymentToken.balanceOf(address(this));

        escrow.fundedAmount = amount;
        escrow.status = EscrowStatus.Active;

        paymentToken.safeTransferFrom(escrow.client, address(this), amount);

        uint256 balanceAfter = paymentToken.balanceOf(address(this));
        if (balanceAfter < balanceBefore || balanceAfter - balanceBefore != amount) {
            revert IncorrectFundingAmount();
        }

        emit EscrowFunded(escrowId, escrow.client, address(paymentToken), amount);
    }

    /// @notice Cancels an escrow that was never funded once its first deadline has passed.
    /// @dev Without this an unfunded escrow would sit in `Created` forever, because every
    /// other transition requires the `Active` state. No tokens are held at this point.
    /// @param escrowId Escrow to close.
    function cancelUnfundedEscrow(uint256 escrowId) external {
        Escrow storage escrow = _getEscrow(escrowId);
        if (msg.sender != escrow.client) revert Unauthorized();
        if (escrow.status != EscrowStatus.Created) revert InvalidEscrowState();
        if (block.timestamp <= _milestones[escrowId][0].deadline) revert DeadlineNotPassed();

        escrow.status = EscrowStatus.Cancelled;

        emit EscrowCancelled(escrowId);
    }

    /// @notice Submits a deliverable reference for a pending milestone by its deadline.
    /// @param escrowId Escrow containing the milestone.
    /// @param milestoneId Zero-based milestone index.
    /// @param deliverableRef_ Off-chain deliverable reference or its content hash.
    function submitMilestone(uint256 escrowId, uint256 milestoneId, bytes32 deliverableRef_)
        external
    {
        Escrow storage escrow = _getEscrow(escrowId);
        if (msg.sender != escrow.freelancer) revert Unauthorized();
        if (escrow.status != EscrowStatus.Active) revert InvalidEscrowState();
        if (deliverableRef_ == bytes32(0)) revert InvalidDeliverableRef();

        Milestone storage milestone = _getMilestone(escrowId, escrow, milestoneId);
        if (milestone.status != MilestoneStatus.Pending) revert InvalidMilestoneState();
        if (block.timestamp > milestone.deadline) revert DeadlinePassed();

        milestone.deliverableRef = deliverableRef_;
        milestone.status = MilestoneStatus.Submitted;

        emit MilestoneSubmitted(escrowId, milestoneId, deliverableRef_);
    }

    /// @notice Approves submitted work and pays its milestone amount to the freelancer.
    /// @dev Approval and payment are atomic; only explicit client approval releases funds.
    /// @param escrowId Escrow containing the milestone.
    /// @param milestoneId Zero-based milestone index.
    function approveMilestone(uint256 escrowId, uint256 milestoneId) external nonReentrant {
        Escrow storage escrow = _getEscrow(escrowId);
        if (msg.sender != escrow.client) revert Unauthorized();
        if (escrow.status != EscrowStatus.Active) revert InvalidEscrowState();

        Milestone storage milestone = _getMilestone(escrowId, escrow, milestoneId);
        if (milestone.status != MilestoneStatus.Submitted) revert InvalidMilestoneState();

        uint256 amount = milestone.amount;
        _ensureAvailableBalance(escrow, amount);

        milestone.status = MilestoneStatus.Paid;
        escrow.releasedAmount += amount;
        escrow.paidMilestones += 1;
        escrow.unresolvedMilestones -= 1;
        bool isFinal = _updateFinalStatus(escrow);

        paymentToken.safeTransfer(escrow.freelancer, amount);

        emit MilestoneApproved(escrowId, milestoneId, escrow.client, amount);
        emit MilestonePaid(escrowId, milestoneId, escrow.freelancer, amount);
        if (isFinal) emit EscrowCompleted(escrowId);
    }

    /// @notice Proposes a mutual refund for an unpaid milestone.
    /// @dev Either participant may propose; no funds move until the other agrees.
    /// @param escrowId Escrow containing the milestone.
    /// @param milestoneId Zero-based milestone index.
    /// @param reasonRef_ Non-zero keccak256 hash of the normalized off-chain refund
    /// explanation. The explanation itself is never stored on-chain.
    function proposeRefund(uint256 escrowId, uint256 milestoneId, bytes32 reasonRef_)
        external
    {
        Escrow storage escrow = _getEscrow(escrowId);
        if (msg.sender != escrow.client && msg.sender != escrow.freelancer) {
            revert Unauthorized();
        }
        if (escrow.status != EscrowStatus.Active) revert InvalidEscrowState();
        if (reasonRef_ == bytes32(0)) revert InvalidReasonRef();

        Milestone storage milestone = _getMilestone(escrowId, escrow, milestoneId);
        if (
            milestone.status != MilestoneStatus.Pending
                && milestone.status != MilestoneStatus.Submitted
        ) {
            revert InvalidMilestoneState();
        }

        milestone.statusBeforeRefund = milestone.status;
        milestone.status = MilestoneStatus.RefundProposed;
        milestone.refundProposer = msg.sender;
        milestone.refundProposedAt = uint64(block.timestamp);
        milestone.reasonRef = reasonRef_;

        emit RefundProposed(escrowId, milestoneId, msg.sender, reasonRef_);
    }

    /// @notice Confirms a refund proposal and returns that milestone's funds to the client.
    /// @dev Only the participant who did not propose the refund may confirm it.
    /// @param escrowId Escrow containing the milestone.
    /// @param milestoneId Zero-based milestone index.
    function confirmRefund(uint256 escrowId, uint256 milestoneId) external nonReentrant {
        Escrow storage escrow = _getEscrow(escrowId);
        if (msg.sender != escrow.client && msg.sender != escrow.freelancer) {
            revert Unauthorized();
        }
        if (escrow.status != EscrowStatus.Active) revert InvalidEscrowState();

        Milestone storage milestone = _getMilestone(escrowId, escrow, milestoneId);
        if (milestone.status != MilestoneStatus.RefundProposed) {
            revert InvalidMilestoneState();
        }
        if (msg.sender == milestone.refundProposer) revert RefundProposerCannotConfirm();

        uint256 amount = milestone.amount;
        _ensureAvailableBalance(escrow, amount);

        milestone.status = MilestoneStatus.Refunded;
        milestone.refundProposer = address(0);
        milestone.refundProposedAt = 0;
        escrow.refundedAmount += amount;
        escrow.unresolvedMilestones -= 1;
        bool isFinal = _updateFinalStatus(escrow);

        paymentToken.safeTransfer(escrow.client, amount);

        emit MilestoneRefunded(escrowId, milestoneId, escrow.client, amount, milestone.reasonRef);
        if (isFinal) {
            if (escrow.paidMilestones == 0) {
                emit EscrowCancelled(escrowId);
            } else {
                emit EscrowCompleted(escrowId);
            }
        }
    }

    /// @notice Cancels a pending refund proposal and restores the milestone's prior status.
    /// @param escrowId Escrow containing the milestone.
    /// @param milestoneId Zero-based milestone index.
    function cancelRefundProposal(uint256 escrowId, uint256 milestoneId) external {
        Escrow storage escrow = _getEscrow(escrowId);
        if (escrow.status != EscrowStatus.Active) revert InvalidEscrowState();

        Milestone storage milestone = _getMilestone(escrowId, escrow, milestoneId);
        if (milestone.status != MilestoneStatus.RefundProposed) {
            revert InvalidMilestoneState();
        }
        if (msg.sender != milestone.refundProposer) revert Unauthorized();

        milestone.status = milestone.statusBeforeRefund;
        milestone.refundProposer = address(0);
        milestone.refundProposedAt = 0;

        emit RefundProposalCancelled(escrowId, milestoneId, msg.sender, milestone.reasonRef);
    }

    /// @notice Clears a refund proposal that has remained unresolved for seven days.
    /// @dev Anyone may call this; it restores the prior milestone status and moves no funds.
    /// @param escrowId Escrow containing the milestone.
    /// @param milestoneId Zero-based milestone index.
    function expireRefundProposal(uint256 escrowId, uint256 milestoneId) external {
        Escrow storage escrow = _getEscrow(escrowId);
        if (escrow.status != EscrowStatus.Active) revert InvalidEscrowState();

        Milestone storage milestone = _getMilestone(escrowId, escrow, milestoneId);
        if (milestone.status != MilestoneStatus.RefundProposed) {
            revert InvalidMilestoneState();
        }
        if (
            block.timestamp
                < uint256(milestone.refundProposedAt) + REFUND_PROPOSAL_TIMEOUT
        ) {
            revert RefundProposalNotExpired();
        }

        address proposer = milestone.refundProposer;
        milestone.status = milestone.statusBeforeRefund;
        milestone.refundProposer = address(0);
        milestone.refundProposedAt = 0;

        emit RefundProposalExpired(escrowId, milestoneId, proposer, milestone.reasonRef);
    }

    /// @notice Returns an unsubmitted milestone's funds to the client after its deadline.
    /// @dev Client-only. Eligibility is `Pending` plus a passed deadline, so work the
    /// freelancer submitted on time can never be clawed back. Mirrors a refund payout.
    /// @param escrowId Escrow containing the milestone.
    /// @param milestoneId Zero-based milestone index.
    function reclaimMilestone(uint256 escrowId, uint256 milestoneId) external nonReentrant {
        Escrow storage escrow = _getEscrow(escrowId);
        if (msg.sender != escrow.client) revert Unauthorized();
        if (escrow.status != EscrowStatus.Active) revert InvalidEscrowState();

        Milestone storage milestone = _getMilestone(escrowId, escrow, milestoneId);
        if (milestone.status != MilestoneStatus.Pending) revert InvalidMilestoneState();
        if (block.timestamp <= milestone.deadline) revert DeadlineNotPassed();

        uint256 amount = milestone.amount;
        _ensureAvailableBalance(escrow, amount);

        milestone.status = MilestoneStatus.Refunded;
        // A reclaim is not a mutual refund. Drop any stale reason left by an
        // earlier cancelled/expired proposal so the UI cannot show it as one.
        milestone.reasonRef = bytes32(0);
        escrow.refundedAmount += amount;
        escrow.unresolvedMilestones -= 1;
        bool isFinal = _updateFinalStatus(escrow);

        paymentToken.safeTransfer(escrow.client, amount);

        emit MilestoneRefunded(escrowId, milestoneId, escrow.client, amount, milestone.reasonRef);
        if (isFinal) {
            if (escrow.paidMilestones == 0) {
                emit EscrowCancelled(escrowId);
            } else {
                emit EscrowCompleted(escrowId);
            }
        }
    }

    /// @notice Returns an escrow's summary and accounting values.
    /// @param escrowId Escrow to read.
    function getEscrow(uint256 escrowId) external view returns (Escrow memory) {
        return _getEscrow(escrowId);
    }

    /// @notice Returns one milestone's status and terms.
    /// @param escrowId Escrow containing the milestone.
    /// @param milestoneId Zero-based milestone index.
    function getMilestone(uint256 escrowId, uint256 milestoneId)
        external
        view
        returns (Milestone memory)
    {
        Escrow storage escrow = _getEscrow(escrowId);
        return _getMilestone(escrowId, escrow, milestoneId);
    }

    function _getEscrow(uint256 escrowId) private view returns (Escrow storage escrow) {
        escrow = _escrows[escrowId];
        if (escrow.client == address(0)) revert InvalidEscrowId();
    }

    function _getMilestone(uint256 escrowId, Escrow storage escrow, uint256 milestoneId)
        private
        view
        returns (Milestone storage milestone)
    {
        if (milestoneId >= escrow.milestoneCount) revert InvalidMilestone();
        milestone = _milestones[escrowId][milestoneId];
    }

    /// @dev Marks an escrow terminal when every milestone has been paid or refunded.
    function _updateFinalStatus(Escrow storage escrow) private returns (bool isFinal) {
        if (escrow.unresolvedMilestones != 0) return false;

        if (escrow.paidMilestones == 0) {
            escrow.status = EscrowStatus.Cancelled;
        } else {
            escrow.status = EscrowStatus.Completed;
        }
        return true;
    }

    /// @dev Ensures a release or refund cannot exceed the remaining funded balance.
    function _ensureAvailableBalance(Escrow storage escrow, uint256 amount) private view {
        if (escrow.releasedAmount + escrow.refundedAmount + amount > escrow.fundedAmount) {
            revert InsufficientEscrowBalance();
        }
    }
}
