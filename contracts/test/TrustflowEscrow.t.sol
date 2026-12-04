// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import { ERC20 } from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import { TrustflowEscrow } from "../src/TrustflowEscrow.sol";

interface Vm {
    struct Log {
        bytes32[] topics;
        bytes data;
        address emitter;
    }

    function prank(address sender) external;
    function expectRevert(bytes4 revertData) external;
    function warp(uint256 timestamp) external;
    function recordLogs() external;
    function getRecordedLogs() external returns (Log[] memory logs);
}

contract MockUSDC is ERC20 {
    constructor() ERC20("Mock USDC", "mUSDC") { }

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mint(address account, uint256 amount) external {
        _mint(account, amount);
    }
}

contract FeeOnTransferToken is ERC20 {
    constructor() ERC20("Fee Token", "FEE") { }

    function mint(address account, uint256 amount) external {
        _mint(account, amount);
    }

    function _update(address from, address to, uint256 value) internal override {
        if (from == address(0) || to == address(0) || value < 100) {
            super._update(from, to, value);
            return;
        }

        uint256 fee = value / 100;
        super._update(from, to, value - fee);
        super._update(from, address(0), fee);
    }
}

contract ReentrantToken is ERC20 {
    address private _escrowAddress;
    uint256 private _escrowId;
    uint256 private _targetMilestoneId;
    bool private _attackArmed;

    bool public reentrySucceeded;

    constructor() ERC20("Reentrant Token", "REENT") { }

    function mintToSelf(uint256 amount) external {
        _mint(address(this), amount);
    }

    function approveEscrow(address escrowAddress, uint256 amount) external {
        _approve(address(this), escrowAddress, amount);
    }

    function createEscrow(
        TrustflowEscrow escrow,
        address freelancer,
        TrustflowEscrow.MilestoneInput[] calldata milestones
    ) external returns (uint256) {
        return escrow.createEscrow(freelancer, keccak256("reentrancy test"), milestones);
    }

    function fundEscrow(TrustflowEscrow escrow, uint256 escrowId) external {
        escrow.fundEscrow(escrowId);
    }

    function approveMilestone(TrustflowEscrow escrow, uint256 escrowId, uint256 milestoneId)
        external
    {
        escrow.approveMilestone(escrowId, milestoneId);
    }

    function armReentry(address escrowAddress, uint256 escrowId, uint256 milestoneId) external {
        _escrowAddress = escrowAddress;
        _escrowId = escrowId;
        _targetMilestoneId = milestoneId;
        _attackArmed = true;
        reentrySucceeded = false;
    }

    function _update(address from, address to, uint256 value) internal override {
        super._update(from, to, value);

        if (_attackArmed && from == _escrowAddress) {
            _attackArmed = false;
            (reentrySucceeded,) = _escrowAddress.call(
                abi.encodeWithSelector(
                    TrustflowEscrow.approveMilestone.selector, _escrowId, _targetMilestoneId
                )
            );
        }
    }
}

contract TrustflowEscrowTest {
    Vm private constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));

    address private constant CLIENT = address(0x1001);
    address private constant FREELANCER = address(0x2002);
    address private constant OUTSIDER = address(0x3003);

    uint256 private constant FIRST_AMOUNT = 60e6;
    uint256 private constant SECOND_AMOUNT = 40e6;
    uint256 private constant TOTAL_AMOUNT = FIRST_AMOUNT + SECOND_AMOUNT;

    MockUSDC private token;
    TrustflowEscrow private escrow;

    function setUp() public {
        token = new MockUSDC();
        escrow = new TrustflowEscrow(token);
        token.mint(CLIENT, TOTAL_AMOUNT * 5);

        vm.prank(CLIENT);
        token.approve(address(escrow), type(uint256).max);
    }

    function testCreateFundSubmitAndApprovePaysExactlyOnce() public {
        uint256 escrowId = _createTwoMilestoneEscrow();
        _fund(escrowId);

        vm.prank(FREELANCER);
        escrow.submitMilestone(escrowId, 0, keccak256("first delivery"));

        vm.prank(CLIENT);
        escrow.approveMilestone(escrowId, 0);

        TrustflowEscrow.Milestone memory milestone = escrow.getMilestone(escrowId, 0);
        TrustflowEscrow.Escrow memory summary = escrow.getEscrow(escrowId);

        require(milestone.status == TrustflowEscrow.MilestoneStatus.Paid, "not paid");
        require(token.balanceOf(FREELANCER) == FIRST_AMOUNT, "wrong freelancer payment");
        require(summary.releasedAmount == FIRST_AMOUNT, "wrong released accounting");
        require(summary.unresolvedMilestones == 1, "wrong unresolved count");

        vm.expectRevert(TrustflowEscrow.InvalidMilestoneState.selector);
        vm.prank(CLIENT);
        escrow.approveMilestone(escrowId, 0);

        require(token.balanceOf(FREELANCER) == FIRST_AMOUNT, "paid twice");
    }

    function testOnlyFreelancerCanSubmitAndOnlyClientCanApprove() public {
        uint256 escrowId = _createTwoMilestoneEscrow();
        _fund(escrowId);

        vm.expectRevert(TrustflowEscrow.Unauthorized.selector);
        vm.prank(OUTSIDER);
        escrow.submitMilestone(escrowId, 0, keccak256("delivery"));

        vm.prank(FREELANCER);
        escrow.submitMilestone(escrowId, 0, keccak256("delivery"));

        vm.expectRevert(TrustflowEscrow.Unauthorized.selector);
        vm.prank(FREELANCER);
        escrow.approveMilestone(escrowId, 0);
    }

    function testOnlyClientCanFund() public {
        uint256 escrowId = _createTwoMilestoneEscrow();

        vm.expectRevert(TrustflowEscrow.Unauthorized.selector);
        vm.prank(OUTSIDER);
        escrow.fundEscrow(escrowId);

        _fund(escrowId);
        require(token.balanceOf(address(escrow)) == TOTAL_AMOUNT, "not fully funded");
    }

    function testCannotFundAfterEarliestMilestoneDeadline() public {
        uint256 firstDeadline = block.timestamp + 1 days;
        uint256 escrowId = _createTwoMilestoneEscrow();
        vm.warp(firstDeadline + 1);

        vm.expectRevert(TrustflowEscrow.DeadlinePassed.selector);
        vm.prank(CLIENT);
        escrow.fundEscrow(escrowId);

        TrustflowEscrow.Escrow memory summary = escrow.getEscrow(escrowId);
        require(summary.status == TrustflowEscrow.EscrowStatus.Created, "funding state persisted");
        require(summary.fundedAmount == 0, "funding amount persisted");
        require(token.balanceOf(address(escrow)) == 0, "tokens transferred");
    }

    function testCannotSubmitMilestoneAfterItsDeadline() public {
        uint64 deadline = uint64(block.timestamp + 1 days);
        TrustflowEscrow.MilestoneInput[] memory milestones =
            new TrustflowEscrow.MilestoneInput[](1);
        milestones[0] = TrustflowEscrow.MilestoneInput({ amount: TOTAL_AMOUNT, deadline: deadline });

        vm.prank(CLIENT);
        uint256 escrowId = escrow.createEscrow(FREELANCER, keccak256("late submission"), milestones);
        _fund(escrowId);
        vm.warp(uint256(deadline) + 1);

        vm.expectRevert(TrustflowEscrow.DeadlinePassed.selector);
        vm.prank(FREELANCER);
        escrow.submitMilestone(escrowId, 0, keccak256("late delivery"));

        require(
            escrow.getMilestone(escrowId, 0).status == TrustflowEscrow.MilestoneStatus.Pending,
            "late submission changed status"
        );
    }

    function testFundingAndSubmissionAreAllowedAtDeadline() public {
        uint64 deadline = uint64(block.timestamp + 1 days);
        TrustflowEscrow.MilestoneInput[] memory milestones =
            new TrustflowEscrow.MilestoneInput[](1);
        milestones[0] = TrustflowEscrow.MilestoneInput({ amount: TOTAL_AMOUNT, deadline: deadline });

        vm.prank(CLIENT);
        uint256 escrowId =
            escrow.createEscrow(FREELANCER, keccak256("deadline boundary"), milestones);
        vm.warp(deadline);

        _fund(escrowId);
        vm.prank(FREELANCER);
        escrow.submitMilestone(escrowId, 0, keccak256("on-time delivery"));

        require(
            escrow.getMilestone(escrowId, 0).status == TrustflowEscrow.MilestoneStatus.Submitted,
            "deadline boundary should be inclusive"
        );
    }

    function testTimelySubmissionCanBeApprovedAfterItsDeadline() public {
        uint64 deadline = uint64(block.timestamp + 1 days);
        TrustflowEscrow.MilestoneInput[] memory milestones =
            new TrustflowEscrow.MilestoneInput[](1);
        milestones[0] = TrustflowEscrow.MilestoneInput({ amount: TOTAL_AMOUNT, deadline: deadline });

        vm.prank(CLIENT);
        uint256 escrowId =
            escrow.createEscrow(FREELANCER, keccak256("late approval"), milestones);
        _fund(escrowId);
        vm.prank(FREELANCER);
        escrow.submitMilestone(escrowId, 0, keccak256("on-time delivery"));
        vm.warp(uint256(deadline) + 1);

        vm.prank(CLIENT);
        escrow.approveMilestone(escrowId, 0);

        require(
            escrow.getMilestone(escrowId, 0).status == TrustflowEscrow.MilestoneStatus.Paid,
            "timely submission not payable after deadline"
        );
        require(token.balanceOf(FREELANCER) == TOTAL_AMOUNT, "wrong freelancer payment");
    }

    function testRefundRequiresOtherPartyAndReturnsOnlyMilestoneAmount() public {
        uint256 escrowId = _createTwoMilestoneEscrow();
        _fund(escrowId);

        vm.prank(FREELANCER);
        escrow.submitMilestone(escrowId, 0, keccak256("first delivery"));

        vm.prank(CLIENT);
        escrow.proposeRefund(escrowId, 0, keccak256("refund reason"));

        vm.expectRevert(TrustflowEscrow.RefundProposerCannotConfirm.selector);
        vm.prank(CLIENT);
        escrow.confirmRefund(escrowId, 0);

        vm.expectRevert(TrustflowEscrow.Unauthorized.selector);
        vm.prank(OUTSIDER);
        escrow.confirmRefund(escrowId, 0);

        vm.prank(FREELANCER);
        escrow.confirmRefund(escrowId, 0);

        TrustflowEscrow.Milestone memory milestone = escrow.getMilestone(escrowId, 0);
        TrustflowEscrow.Escrow memory summary = escrow.getEscrow(escrowId);

        require(milestone.status == TrustflowEscrow.MilestoneStatus.Refunded, "not refunded");
        require(
            token.balanceOf(CLIENT) == TOTAL_AMOUNT * 5 - TOTAL_AMOUNT + FIRST_AMOUNT,
            "wrong refund"
        );
        require(summary.refundedAmount == FIRST_AMOUNT, "wrong refund accounting");
        require(summary.releasedAmount == 0, "unexpected release");
    }

    function testProposeRefundStoresReasonRefForThatMilestoneOnly() public {
        uint256 escrowId = _createTwoMilestoneEscrow();
        _fund(escrowId);

        bytes32 reason = keccak256("client requested scope rollback");

        vm.prank(CLIENT);
        escrow.proposeRefund(escrowId, 1, reason);

        TrustflowEscrow.Milestone memory proposed = escrow.getMilestone(escrowId, 1);
        require(proposed.reasonRef == reason, "reason not stored");
        require(
            proposed.status == TrustflowEscrow.MilestoneStatus.RefundProposed,
            "milestone not proposed"
        );
        require(
            escrow.getMilestone(escrowId, 0).reasonRef == bytes32(0),
            "reason leaked to another milestone"
        );

        vm.prank(FREELANCER);
        escrow.confirmRefund(escrowId, 1);

        require(
            token.balanceOf(CLIENT) == TOTAL_AMOUNT * 5 - TOTAL_AMOUNT + SECOND_AMOUNT,
            "confirmed refund paid the wrong amount"
        );
        require(
            escrow.getMilestone(escrowId, 0).status == TrustflowEscrow.MilestoneStatus.Pending,
            "confirmation changed the other milestone"
        );
        require(
            escrow.getMilestone(escrowId, 1).reasonRef == reason,
            "confirmation dropped the reason"
        );
    }

    function testProposeRefundRejectsEmptyReasonRef() public {
        uint256 escrowId = _createTwoMilestoneEscrow();
        _fund(escrowId);

        vm.expectRevert(TrustflowEscrow.InvalidReasonRef.selector);
        vm.prank(CLIENT);
        escrow.proposeRefund(escrowId, 0, bytes32(0));

        require(
            escrow.getMilestone(escrowId, 0).status == TrustflowEscrow.MilestoneStatus.Pending,
            "empty reason still proposed"
        );
    }

    function testReasonRefSurvivesConfirmation() public {
        uint256 escrowId = _createTwoMilestoneEscrow();
        _fund(escrowId);
        bytes32 reason = keccak256("scope cancelled by client");

        vm.prank(CLIENT);
        escrow.proposeRefund(escrowId, 0, reason);
        vm.prank(FREELANCER);
        escrow.confirmRefund(escrowId, 0);

        TrustflowEscrow.Milestone memory milestone = escrow.getMilestone(escrowId, 0);
        require(milestone.status == TrustflowEscrow.MilestoneStatus.Refunded, "not refunded");
        require(milestone.reasonRef == reason, "reason lost on confirmation");
    }

    function testReasonRefIsAssociatedPerEscrow() public {
        uint256 first = _createTwoMilestoneEscrow();
        uint256 second = _createTwoMilestoneEscrow();
        _fund(first);
        _fund(second);

        bytes32 firstReason = keccak256("first escrow reason");
        bytes32 secondReason = keccak256("second escrow reason");

        vm.prank(CLIENT);
        escrow.proposeRefund(first, 0, firstReason);
        vm.prank(CLIENT);
        escrow.proposeRefund(second, 0, secondReason);

        require(
            escrow.getMilestone(first, 0).reasonRef == firstReason, "first escrow reason wrong"
        );
        require(
            escrow.getMilestone(second, 0).reasonRef == secondReason, "second escrow reason wrong"
        );
    }

    function testRefundEventsKeepHistoricalReasonRefs() public {
        uint256 escrowId = _createTwoMilestoneEscrow();
        _fund(escrowId);
        bytes32 firstReason = keccak256("first proposal reason");
        bytes32 secondReason = keccak256("second proposal reason");

        vm.recordLogs();
        vm.prank(CLIENT);
        escrow.proposeRefund(escrowId, 0, firstReason);
        vm.prank(CLIENT);
        escrow.cancelRefundProposal(escrowId, 0);
        vm.prank(FREELANCER);
        escrow.proposeRefund(escrowId, 0, secondReason);

        Vm.Log[] memory logs = vm.getRecordedLogs();
        bytes32[] memory proposed = _reasonRefsFromLogs(
            logs, keccak256("RefundProposed(uint256,uint256,address,bytes32)"), escrowId, 0
        );
        bytes32[] memory cancelled = _reasonRefsFromLogs(
            logs, keccak256("RefundProposalCancelled(uint256,uint256,address,bytes32)"), escrowId, 0
        );

        require(proposed.length == 2, "proposal events missing");
        require(
            proposed[0] == firstReason && proposed[1] == secondReason, "proposal history lost"
        );
        require(
            cancelled.length == 1 && cancelled[0] == firstReason, "cancellation history lost"
        );
        require(
            escrow.getMilestone(escrowId, 0).reasonRef == secondReason,
            "state kept the old reason"
        );
    }

    function testExpiredProposalEventKeepsReasonRef() public {
        uint256 escrowId = _createTwoMilestoneEscrow();
        _fund(escrowId);
        bytes32 reason = keccak256("expired proposal reason");

        vm.prank(CLIENT);
        escrow.proposeRefund(escrowId, 0, reason);
        vm.warp(block.timestamp + escrow.REFUND_PROPOSAL_TIMEOUT());

        vm.recordLogs();
        escrow.expireRefundProposal(escrowId, 0);
        Vm.Log[] memory logs = vm.getRecordedLogs();
        bytes32[] memory expired = _reasonRefsFromLogs(
            logs, keccak256("RefundProposalExpired(uint256,uint256,address,bytes32)"), escrowId, 0
        );

        require(expired.length == 1 && expired[0] == reason, "expiry event lost the reason");
        require(escrow.getMilestone(escrowId, 0).reasonRef == reason, "expiry cleared the reason");
    }

    function testOnlyParticipantsCanProposeRefund() public {
        uint256 escrowId = _createTwoMilestoneEscrow();
        _fund(escrowId);

        vm.expectRevert(TrustflowEscrow.Unauthorized.selector);
        vm.prank(OUTSIDER);
        escrow.proposeRefund(escrowId, 0, keccak256("outsider reason"));
    }

    function testRefundedEventCarriesReasonRef() public {
        uint256 escrowId = _createTwoMilestoneEscrow();
        _fund(escrowId);
        bytes32 reason = keccak256("confirmed refund reason");

        vm.prank(CLIENT);
        escrow.proposeRefund(escrowId, 0, reason);

        vm.recordLogs();
        vm.prank(FREELANCER);
        escrow.confirmRefund(escrowId, 0);

        Vm.Log[] memory logs = vm.getRecordedLogs();
        bytes32 signature = keccak256("MilestoneRefunded(uint256,uint256,address,uint256,bytes32)");
        bool found;
        for (uint256 i; i < logs.length; ++i) {
            if (!_isRefundLog(logs[i], signature, escrowId, 0)) continue;
            bytes memory data = logs[i].data;
            bytes32 emittedReason;
            assembly {
                emittedReason := mload(add(data, 64))
            }
            require(emittedReason == reason, "refund event lost the reason");
            found = true;
        }
        require(found, "refund event missing");
    }

    function testProposerCanCancelRefundAndRestoreSubmittedStatus() public {
        uint256 escrowId = _createTwoMilestoneEscrow();
        _fund(escrowId);

        vm.prank(FREELANCER);
        escrow.submitMilestone(escrowId, 0, keccak256("first delivery"));
        vm.prank(CLIENT);
        escrow.proposeRefund(escrowId, 0, keccak256("refund reason"));

        vm.expectRevert(TrustflowEscrow.Unauthorized.selector);
        vm.prank(FREELANCER);
        escrow.cancelRefundProposal(escrowId, 0);

        vm.prank(CLIENT);
        escrow.cancelRefundProposal(escrowId, 0);

        TrustflowEscrow.Milestone memory milestone = escrow.getMilestone(escrowId, 0);
        require(
            milestone.status == TrustflowEscrow.MilestoneStatus.Submitted,
            "submitted status not restored"
        );
        require(milestone.reasonRef == keccak256("refund reason"), "cancelled proposal lost its reason");

        vm.prank(CLIENT);
        escrow.approveMilestone(escrowId, 0);
        require(token.balanceOf(FREELANCER) == FIRST_AMOUNT, "approval did not pay");
    }

    function testAnyoneCanExpireRefundProposalsAndRestorePreviousStatus() public {
        uint256 escrowId = _createTwoMilestoneEscrow();
        _fund(escrowId);
        vm.prank(FREELANCER);
        escrow.submitMilestone(escrowId, 1, keccak256("second delivery"));

        vm.prank(CLIENT);
        escrow.proposeRefund(escrowId, 0, keccak256("refund reason"));
        vm.prank(FREELANCER);
        escrow.proposeRefund(escrowId, 1, keccak256("refund reason"));

        vm.expectRevert(TrustflowEscrow.RefundProposalNotExpired.selector);
        vm.prank(OUTSIDER);
        escrow.expireRefundProposal(escrowId, 0);

        vm.warp(block.timestamp + escrow.REFUND_PROPOSAL_TIMEOUT());
        vm.prank(OUTSIDER);
        escrow.expireRefundProposal(escrowId, 0);
        vm.prank(OUTSIDER);
        escrow.expireRefundProposal(escrowId, 1);

        require(
            escrow.getMilestone(escrowId, 0).status == TrustflowEscrow.MilestoneStatus.Pending,
            "pending state not restored"
        );
        require(
            escrow.getMilestone(escrowId, 1).status == TrustflowEscrow.MilestoneStatus.Submitted,
            "submitted state not restored"
        );
        require(
            escrow.getMilestone(escrowId, 0).reasonRef == keccak256("refund reason")
                && escrow.getMilestone(escrowId, 1).reasonRef == keccak256("refund reason"),
            "expired proposals lost their reason"
        );
        require(token.balanceOf(address(escrow)) == TOTAL_AMOUNT, "proposal expiry moved funds");

        vm.prank(CLIENT);
        escrow.proposeRefund(escrowId, 0, keccak256("refund reason"));
        vm.expectRevert(TrustflowEscrow.RefundProposalNotExpired.selector);
        vm.prank(OUTSIDER);
        escrow.expireRefundProposal(escrowId, 0);
    }

    function testPaidMilestoneCannotBeRefunded() public {
        uint256 escrowId = _createTwoMilestoneEscrow();
        _fund(escrowId);

        vm.prank(FREELANCER);
        escrow.submitMilestone(escrowId, 0, keccak256("first delivery"));
        vm.prank(CLIENT);
        escrow.approveMilestone(escrowId, 0);

        vm.expectRevert(TrustflowEscrow.InvalidMilestoneState.selector);
        vm.prank(CLIENT);
        escrow.proposeRefund(escrowId, 0, keccak256("refund reason"));
    }

    function testAllRefundedMilestonesCancelEscrow() public {
        TrustflowEscrow.MilestoneInput[] memory milestones = new TrustflowEscrow.MilestoneInput[](1);
        milestones[0] = TrustflowEscrow.MilestoneInput({
            amount: TOTAL_AMOUNT, deadline: uint64(block.timestamp + 1 days)
        });

        vm.prank(CLIENT);
        uint256 escrowId =
            escrow.createEscrow(FREELANCER, keccak256("single milestone"), milestones);
        _fund(escrowId);

        vm.prank(CLIENT);
        escrow.proposeRefund(escrowId, 0, keccak256("refund reason"));
        vm.prank(FREELANCER);
        escrow.confirmRefund(escrowId, 0);

        TrustflowEscrow.Escrow memory summary = escrow.getEscrow(escrowId);
        require(summary.status == TrustflowEscrow.EscrowStatus.Cancelled, "not cancelled");
        require(token.balanceOf(address(escrow)) == 0, "funds remain");
    }

    function testFeeOnTransferTokenFundingRevertsAtomically() public {
        FeeOnTransferToken feeToken = new FeeOnTransferToken();
        TrustflowEscrow feeEscrow = new TrustflowEscrow(feeToken);
        feeToken.mint(CLIENT, 10_000);

        vm.prank(CLIENT);
        feeToken.approve(address(feeEscrow), 10_000);

        TrustflowEscrow.MilestoneInput[] memory milestones = new TrustflowEscrow.MilestoneInput[](1);
        milestones[0] = TrustflowEscrow.MilestoneInput({
            amount: 10_000, deadline: uint64(block.timestamp + 1 days)
        });

        vm.prank(CLIENT);
        uint256 escrowId = feeEscrow.createEscrow(FREELANCER, keccak256("fee token"), milestones);

        vm.expectRevert(TrustflowEscrow.IncorrectFundingAmount.selector);
        vm.prank(CLIENT);
        feeEscrow.fundEscrow(escrowId);

        TrustflowEscrow.Escrow memory summary = feeEscrow.getEscrow(escrowId);
        require(summary.status == TrustflowEscrow.EscrowStatus.Created, "funding state persisted");
        require(feeToken.balanceOf(CLIENT) == 10_000, "failed transfer was not reverted");
        require(feeToken.balanceOf(address(feeEscrow)) == 0, "escrow kept partial funds");
    }

    function testReentrantTokenCannotApproveAnotherMilestone() public {
        ReentrantToken reentrantToken = new ReentrantToken();
        TrustflowEscrow reentrantEscrow = new TrustflowEscrow(reentrantToken);
        reentrantToken.mintToSelf(TOTAL_AMOUNT);
        reentrantToken.approveEscrow(address(reentrantEscrow), TOTAL_AMOUNT);

        TrustflowEscrow.MilestoneInput[] memory milestones = new TrustflowEscrow.MilestoneInput[](2);
        milestones[0] = TrustflowEscrow.MilestoneInput({
            amount: FIRST_AMOUNT, deadline: uint64(block.timestamp + 1 days)
        });
        milestones[1] = TrustflowEscrow.MilestoneInput({
            amount: SECOND_AMOUNT, deadline: uint64(block.timestamp + 2 days)
        });
        uint256 escrowId = reentrantToken.createEscrow(reentrantEscrow, FREELANCER, milestones);
        reentrantToken.fundEscrow(reentrantEscrow, escrowId);

        vm.prank(FREELANCER);
        reentrantEscrow.submitMilestone(escrowId, 0, keccak256("first delivery"));
        vm.prank(FREELANCER);
        reentrantEscrow.submitMilestone(escrowId, 1, keccak256("second delivery"));

        reentrantToken.armReentry(address(reentrantEscrow), escrowId, 1);
        reentrantToken.approveMilestone(reentrantEscrow, escrowId, 0);

        require(!reentrantToken.reentrySucceeded(), "reentrant approval succeeded");
        require(
            reentrantToken.balanceOf(FREELANCER) == FIRST_AMOUNT,
            "reentry caused an additional payment"
        );
        require(
            reentrantEscrow.getMilestone(escrowId, 1).status
                == TrustflowEscrow.MilestoneStatus.Submitted,
            "reentry changed the second milestone"
        );
    }

    function testCancelUnfundedEscrowClosesDeadEscrow() public {
        uint256 escrowId = _createTwoMilestoneEscrow();
        vm.warp(block.timestamp + 2 days);

        vm.prank(CLIENT);
        escrow.cancelUnfundedEscrow(escrowId);

        require(
            escrow.getEscrow(escrowId).status == TrustflowEscrow.EscrowStatus.Cancelled,
            "unfunded escrow not cancelled"
        );
        require(token.balanceOf(address(escrow)) == 0, "cancelling moved funds");

        vm.expectRevert(TrustflowEscrow.InvalidEscrowState.selector);
        vm.prank(CLIENT);
        escrow.cancelUnfundedEscrow(escrowId);
    }

    function testCancelUnfundedEscrowRevertsAtOrBeforeDeadline() public {
        uint256 escrowId = _createTwoMilestoneEscrow();
        uint64 firstDeadline = escrow.getMilestone(escrowId, 0).deadline;

        vm.expectRevert(TrustflowEscrow.DeadlineNotPassed.selector);
        vm.prank(CLIENT);
        escrow.cancelUnfundedEscrow(escrowId);

        vm.warp(firstDeadline);

        vm.expectRevert(TrustflowEscrow.DeadlineNotPassed.selector);
        vm.prank(CLIENT);
        escrow.cancelUnfundedEscrow(escrowId);
    }

    function testCancelUnfundedEscrowIsClientOnly() public {
        uint256 escrowId = _createTwoMilestoneEscrow();
        vm.warp(block.timestamp + 2 days);

        vm.expectRevert(TrustflowEscrow.Unauthorized.selector);
        vm.prank(FREELANCER);
        escrow.cancelUnfundedEscrow(escrowId);

        vm.expectRevert(TrustflowEscrow.Unauthorized.selector);
        vm.prank(OUTSIDER);
        escrow.cancelUnfundedEscrow(escrowId);
    }

    function testCancelUnfundedEscrowRejectsFundedEscrow() public {
        uint256 escrowId = _createTwoMilestoneEscrow();
        _fund(escrowId);
        vm.warp(block.timestamp + 2 days);

        vm.expectRevert(TrustflowEscrow.InvalidEscrowState.selector);
        vm.prank(CLIENT);
        escrow.cancelUnfundedEscrow(escrowId);

        require(
            escrow.getEscrow(escrowId).status == TrustflowEscrow.EscrowStatus.Active,
            "funded escrow was cancelled"
        );
    }

    function testCompletedEscrowRejectsEveryTransition() public {
        uint256 escrowId = _createTwoMilestoneEscrow();
        _fund(escrowId);

        vm.prank(FREELANCER);
        escrow.submitMilestone(escrowId, 0, keccak256("first delivery"));
        vm.prank(CLIENT);
        escrow.approveMilestone(escrowId, 0);

        vm.prank(FREELANCER);
        escrow.submitMilestone(escrowId, 1, keccak256("second delivery"));
        vm.prank(CLIENT);
        escrow.approveMilestone(escrowId, 1);

        TrustflowEscrow.Escrow memory summary = escrow.getEscrow(escrowId);
        require(
            summary.status == TrustflowEscrow.EscrowStatus.Completed,
            "escrow did not complete"
        );
        require(summary.unresolvedMilestones == 0, "milestones left unresolved");
        require(summary.releasedAmount == TOTAL_AMOUNT, "wrong released total");
        require(token.balanceOf(address(escrow)) == 0, "funds left in escrow");

        vm.expectRevert(TrustflowEscrow.InvalidEscrowState.selector);
        vm.prank(FREELANCER);
        escrow.submitMilestone(escrowId, 0, keccak256("replay"));

        vm.expectRevert(TrustflowEscrow.InvalidEscrowState.selector);
        vm.prank(CLIENT);
        escrow.approveMilestone(escrowId, 0);

        vm.expectRevert(TrustflowEscrow.InvalidEscrowState.selector);
        vm.prank(CLIENT);
        escrow.proposeRefund(escrowId, 0, keccak256("refund reason"));

        vm.expectRevert(TrustflowEscrow.InvalidEscrowState.selector);
        vm.prank(CLIENT);
        escrow.confirmRefund(escrowId, 0);

        vm.expectRevert(TrustflowEscrow.InvalidEscrowState.selector);
        vm.prank(CLIENT);
        escrow.cancelUnfundedEscrow(escrowId);
    }

    /// @dev Mixed pay/refund paths must never release or refund more than was funded.
    function testFuzzAccountingNeverExceedsFunding(
        uint96 firstAmount,
        uint96 secondAmount,
        bool refundFirst
    ) public {
        uint256 amountA = (uint256(firstAmount) % 1_000_000e6) + 1;
        uint256 amountB = (uint256(secondAmount) % 1_000_000e6) + 1;
        token.mint(CLIENT, amountA + amountB);

        TrustflowEscrow.MilestoneInput[] memory milestones = new TrustflowEscrow.MilestoneInput[](2);
        milestones[0] = TrustflowEscrow.MilestoneInput({
            amount: amountA, deadline: uint64(block.timestamp + 1 days)
        });
        milestones[1] = TrustflowEscrow.MilestoneInput({
            amount: amountB, deadline: uint64(block.timestamp + 2 days)
        });

        vm.prank(CLIENT);
        uint256 escrowId = escrow.createEscrow(FREELANCER, keccak256("fuzz accounting"), milestones);
        _fund(escrowId);

        uint256 refundId = refundFirst ? 0 : 1;
        uint256 payId = refundFirst ? 1 : 0;

        vm.prank(CLIENT);
        escrow.proposeRefund(escrowId, refundId, keccak256("refund reason"));
        vm.prank(FREELANCER);
        escrow.confirmRefund(escrowId, refundId);

        vm.prank(FREELANCER);
        escrow.submitMilestone(escrowId, payId, keccak256("fuzz delivery"));
        vm.prank(CLIENT);
        escrow.approveMilestone(escrowId, payId);

        TrustflowEscrow.Escrow memory summary = escrow.getEscrow(escrowId);
        require(summary.totalAmount == amountA + amountB, "wrong total");
        require(summary.fundedAmount == summary.totalAmount, "wrong funding");
        require(
            summary.releasedAmount + summary.refundedAmount == summary.fundedAmount,
            "accounting does not reconcile"
        );
        require(summary.unresolvedMilestones == 0, "milestones left unresolved");
        require(
            summary.status == TrustflowEscrow.EscrowStatus.Completed,
            "escrow should complete"
        );
        require(token.balanceOf(address(escrow)) == 0, "escrow kept funds");
        require(token.balanceOf(FREELANCER) == amountA + amountB - summary.refundedAmount, "wrong payout");
    }

    /// @dev A refund proposal must stay open for the full timeout before anyone can clear it.
    function testFuzzRefundProposalExpiresOnlyAfterTimeout(uint32 wait) public {
        uint256 escrowId = _createTwoMilestoneEscrow();
        _fund(escrowId);

        vm.prank(CLIENT);
        escrow.proposeRefund(escrowId, 0, keccak256("refund reason"));

        uint64 proposedAt = uint64(block.timestamp);
        uint256 elapsed = uint256(wait) % 14 days;
        vm.warp(proposedAt + elapsed);

        if (elapsed < 7 days) {
            vm.expectRevert(TrustflowEscrow.RefundProposalNotExpired.selector);
            escrow.expireRefundProposal(escrowId, 0);
            require(
                escrow.getMilestone(escrowId, 0).status
                    == TrustflowEscrow.MilestoneStatus.RefundProposed,
                "proposal cleared early"
            );
            return;
        }

        escrow.expireRefundProposal(escrowId, 0);
        require(
            escrow.getMilestone(escrowId, 0).status == TrustflowEscrow.MilestoneStatus.Pending,
            "proposal did not restore the prior status"
        );
    }

    function testRejectsUnorderedMilestoneDeadlines() public {
        TrustflowEscrow.MilestoneInput[] memory milestones = new TrustflowEscrow.MilestoneInput[](2);
        milestones[0] = TrustflowEscrow.MilestoneInput({
            amount: FIRST_AMOUNT, deadline: uint64(block.timestamp + 2 days)
        });
        milestones[1] = TrustflowEscrow.MilestoneInput({
            amount: SECOND_AMOUNT, deadline: uint64(block.timestamp + 1 days)
        });

        vm.expectRevert(TrustflowEscrow.InvalidMilestoneOrder.selector);
        vm.prank(CLIENT);
        escrow.createEscrow(FREELANCER, keccak256("unordered"), milestones);
    }

    function testClientReclaimsUnsubmittedMilestonesAfterDeadline() public {
        uint256 escrowId = _createTwoMilestoneEscrow();
        _fund(escrowId);
        uint256 clientBalanceAfterFunding = token.balanceOf(CLIENT);

        vm.warp(block.timestamp + 3 days);

        vm.prank(CLIENT);
        escrow.reclaimMilestone(escrowId, 0);

        require(
            escrow.getMilestone(escrowId, 0).status == TrustflowEscrow.MilestoneStatus.Refunded,
            "milestone not refunded"
        );
        require(
            escrow.getEscrow(escrowId).status == TrustflowEscrow.EscrowStatus.Active,
            "escrow closed too early"
        );
        require(
            token.balanceOf(CLIENT) == clientBalanceAfterFunding + FIRST_AMOUNT,
            "first milestone not returned"
        );

        vm.prank(CLIENT);
        escrow.reclaimMilestone(escrowId, 1);

        TrustflowEscrow.Escrow memory summary = escrow.getEscrow(escrowId);
        require(summary.refundedAmount == TOTAL_AMOUNT, "wrong refunded total");
        require(summary.unresolvedMilestones == 0, "milestones left unresolved");
        require(
            summary.status == TrustflowEscrow.EscrowStatus.Cancelled,
            "all-reclaimed escrow should cancel"
        );
        require(token.balanceOf(address(escrow)) == 0, "escrow kept funds");
    }

    function testReclaimClearsCancelledRefundReason() public {
        uint256 escrowId = _createTwoMilestoneEscrow();
        _fund(escrowId);
        bytes32 reason = keccak256("abandoned refund reason");

        vm.prank(CLIENT);
        escrow.proposeRefund(escrowId, 0, reason);
        vm.prank(CLIENT);
        escrow.cancelRefundProposal(escrowId, 0);
        require(
            escrow.getMilestone(escrowId, 0).reasonRef == reason, "cancel lost the reason"
        );

        vm.warp(block.timestamp + 2 days);
        vm.prank(CLIENT);
        escrow.reclaimMilestone(escrowId, 0);

        TrustflowEscrow.Milestone memory milestone = escrow.getMilestone(escrowId, 0);
        require(
            milestone.status == TrustflowEscrow.MilestoneStatus.Refunded, "reclaim failed"
        );
        require(milestone.reasonRef == bytes32(0), "stale reason survived reclaim");
    }

    function testReclaimRequiresAPassedDeadline() public {
        uint256 escrowId = _createTwoMilestoneEscrow();
        _fund(escrowId);
        uint64 deadline = escrow.getMilestone(escrowId, 0).deadline;

        vm.expectRevert(TrustflowEscrow.DeadlineNotPassed.selector);
        vm.prank(CLIENT);
        escrow.reclaimMilestone(escrowId, 0);

        vm.warp(deadline);

        vm.expectRevert(TrustflowEscrow.DeadlineNotPassed.selector);
        vm.prank(CLIENT);
        escrow.reclaimMilestone(escrowId, 0);
    }

    function testReclaimRejectsSubmittedWork() public {
        uint256 escrowId = _createTwoMilestoneEscrow();
        _fund(escrowId);

        vm.prank(FREELANCER);
        escrow.submitMilestone(escrowId, 0, keccak256("on time"));
        vm.warp(block.timestamp + 2 days);

        vm.expectRevert(TrustflowEscrow.InvalidMilestoneState.selector);
        vm.prank(CLIENT);
        escrow.reclaimMilestone(escrowId, 0);

        require(
            escrow.getMilestone(escrowId, 0).status == TrustflowEscrow.MilestoneStatus.Submitted,
            "submitted work was clawed back"
        );
    }

    function testReclaimIsClientOnly() public {
        uint256 escrowId = _createTwoMilestoneEscrow();
        _fund(escrowId);
        vm.warp(block.timestamp + 2 days);

        vm.expectRevert(TrustflowEscrow.Unauthorized.selector);
        vm.prank(FREELANCER);
        escrow.reclaimMilestone(escrowId, 0);

        vm.expectRevert(TrustflowEscrow.Unauthorized.selector);
        vm.prank(OUTSIDER);
        escrow.reclaimMilestone(escrowId, 0);
    }

    function _reasonRefsFromLogs(
        Vm.Log[] memory logs,
        bytes32 signature,
        uint256 escrowId,
        uint256 milestoneId
    ) private pure returns (bytes32[] memory refs) {
        uint256 count;
        for (uint256 i; i < logs.length; ++i) {
            if (_isRefundLog(logs[i], signature, escrowId, milestoneId)) count++;
        }

        refs = new bytes32[](count);
        uint256 next;
        for (uint256 i; i < logs.length; ++i) {
            if (!_isRefundLog(logs[i], signature, escrowId, milestoneId)) continue;
            bytes memory data = logs[i].data;
            bytes32 value;
            assembly {
                value := mload(add(data, 32))
            }
            refs[next++] = value;
        }
    }

    function _isRefundLog(
        Vm.Log memory log,
        bytes32 signature,
        uint256 escrowId,
        uint256 milestoneId
    ) private pure returns (bool) {
        return log.topics.length == 4 && log.topics[0] == signature
            && uint256(log.topics[1]) == escrowId && uint256(log.topics[2]) == milestoneId;
    }

    function _createTwoMilestoneEscrow() private returns (uint256 escrowId) {
        TrustflowEscrow.MilestoneInput[] memory milestones = new TrustflowEscrow.MilestoneInput[](2);
        milestones[0] = TrustflowEscrow.MilestoneInput({
            amount: FIRST_AMOUNT, deadline: uint64(block.timestamp + 1 days)
        });
        milestones[1] = TrustflowEscrow.MilestoneInput({
            amount: SECOND_AMOUNT, deadline: uint64(block.timestamp + 2 days)
        });

        vm.prank(CLIENT);
        escrowId = escrow.createEscrow(FREELANCER, keccak256("two milestones"), milestones);
    }

    function _fund(uint256 escrowId) private {
        vm.prank(CLIENT);
        escrow.fundEscrow(escrowId);
    }
}
