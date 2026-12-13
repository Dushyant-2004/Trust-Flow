import test from "node:test";
import assert from "node:assert/strict";
import {
  INVITATION_CURRENCY,
  canTransitionInvitation,
  formatInvitationDate,
  invitationActionRole,
  isInvitationAction,
  isInvitationStatus,
  validateInvitationInput,
} from "../src/lib/invitation.ts";

const day = 24 * 60 * 60 * 1000;
const future = (days) => new Date(Date.now() + days * day).toISOString();

const baseMilestone = {
  title: "Discovery",
  description: "Audit the existing product and agree on scope.",
  amount: "100",
  deadline: future(10),
};

const base = {
  freelancerUsername: "dushy_dev",
  title: "Trustflow landing refresh",
  description: "Redesign the landing page and ship a responsive build.",
  budget: "100",
  currency: INVITATION_CURRENCY,
  deadline: future(20),
  milestones: [baseMilestone],
};

test("normalizes a valid invitation and ignores identity fields", () => {
  const result = validateInvitationInput({
    ...base,
    title: "  Trustflow   landing refresh ",
    budget: "0.3",
    milestones: [
      { ...baseMilestone, amount: "0.10" },
      { ...baseMilestone, title: "Build", amount: "0.2", deadline: future(15) },
    ],
    clientWallet: "0x0000000000000000000000000000000000000001",
    freelancerEmail: "attacker@example.com",
  });

  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.value.title, "Trustflow landing refresh");
  assert.equal(result.value.budget, "0.3");
  assert.equal(result.value.currency, "USDC");
  assert.deepEqual(
    result.value.milestones.map((milestone) => milestone.amount),
    ["0.1", "0.2"],
  );
  assert.equal(
    "clientWallet" in result.value || "freelancerEmail" in result.value,
    false,
    "identity fields are never taken from the payload",
  );
});

test("requires milestone amounts to add up to the budget exactly", () => {
  const mismatch = validateInvitationInput({
    ...base,
    budget: "100",
    milestones: [{ ...baseMilestone, amount: "99.999999" }],
  });
  assert.equal(mismatch.ok, false);
  if (!mismatch.ok) assert.ok(mismatch.errors.budget);

  const floatingPoint = validateInvitationInput({
    ...base,
    budget: "0.3",
    milestones: [
      { ...baseMilestone, amount: "0.1" },
      { ...baseMilestone, amount: "0.2" },
    ],
  });
  assert.equal(floatingPoint.ok, true);
});

test("rejects invalid budgets, amounts and milestone counts", () => {
  for (const budget of ["", "0", "-5", "abc", "1.0000001", "1000001"]) {
    const result = validateInvitationInput({ ...base, budget });
    assert.equal(result.ok, false, `budget ${budget}`);
    if (!result.ok) assert.ok(result.errors.budget);
  }

  const zeroMilestone = validateInvitationInput({
    ...base,
    milestones: [{ ...baseMilestone, amount: "0" }],
  });
  assert.equal(zeroMilestone.ok, false);

  const empty = validateInvitationInput({ ...base, milestones: [] });
  assert.equal(empty.ok, false);
  if (!empty.ok) assert.ok(empty.errors.milestones);

  const many = validateInvitationInput({
    ...base,
    milestones: Array.from({ length: 21 }, (_, index) => ({
      ...baseMilestone,
      amount: index === 0 ? "100" : "0.000001",
    })),
  });
  assert.equal(many.ok, false);
  if (!many.ok) assert.ok(many.errors.milestones);
});

test("validates deadlines: future, chronological and within the project", () => {
  const past = validateInvitationInput({
    ...base,
    milestones: [{ ...baseMilestone, deadline: new Date(Date.now() - day).toISOString() }],
  });
  assert.equal(past.ok, false);
  if (!past.ok) assert.ok(past.errors["milestones.0.deadline"]);

  const backwards = validateInvitationInput({
    ...base,
    milestones: [
      { ...baseMilestone, deadline: future(15) },
      { ...baseMilestone, title: "Build", amount: "0", deadline: future(5) },
    ],
  });
  assert.equal(backwards.ok, false);

  const pastProject = validateInvitationInput({
    ...base,
    deadline: new Date(Date.now() - day).toISOString(),
  });
  assert.equal(pastProject.ok, false);
  if (!pastProject.ok) assert.ok(pastProject.errors.deadline);

  const outsideProject = validateInvitationInput({
    ...base,
    deadline: future(5),
    milestones: [{ ...baseMilestone, deadline: future(10) }],
  });
  assert.equal(outsideProject.ok, false);
  if (!outsideProject.ok) assert.ok(outsideProject.errors["milestones.0.deadline"]);

  // Date-only deadlines (what the form submits) cover the end of the UTC day.
  const dayOnly = (days) =>
    new Date(Date.now() + days * day).toISOString().slice(0, 10);

  const dateOnly = validateInvitationInput({
    ...base,
    deadline: dayOnly(20),
    milestones: [{ ...baseMilestone, deadline: dayOnly(10) }],
  });
  assert.equal(dateOnly.ok, true);
  if (dateOnly.ok) {
    assert.match(dateOnly.value.milestones[0].deadline, /T23:59:59\.999Z$/);
    assert.match(dateOnly.value.deadline, /T23:59:59\.999Z$/);
  }

  const sameDay = validateInvitationInput({
    ...base,
    deadline: dayOnly(10),
    milestones: [{ ...baseMilestone, deadline: dayOnly(10) }],
  });
  assert.equal(sameDay.ok, true, "milestone may end on the project deadline day");

  const dateOnlyBackwards = validateInvitationInput({
    ...base,
    milestones: [
      { ...baseMilestone, deadline: dayOnly(15) },
      { ...baseMilestone, title: "Build", amount: "0", deadline: dayOnly(5) },
    ],
  });
  assert.equal(dateOnlyBackwards.ok, false);
});

test("validates text fields and the fixed escrow currency", () => {
  assert.equal(validateInvitationInput({ ...base, title: "abc" }).ok, false);
  assert.equal(validateInvitationInput({ ...base, description: "short" }).ok, false);
  assert.equal(
    validateInvitationInput({
      ...base,
      milestones: [{ ...baseMilestone, title: "x" }],
    }).ok,
    false,
  );
  assert.equal(
    validateInvitationInput({
      ...base,
      milestones: [{ ...baseMilestone, description: "short" }],
    }).ok,
    false,
  );

  const eth = validateInvitationInput({ ...base, currency: "ETH" });
  assert.equal(eth.ok, false);
  if (!eth.ok) assert.ok(eth.errors.currency);
});

test("enforces pending-only transitions and action roles", () => {
  assert.equal(canTransitionInvitation("pending"), true);
  for (const status of ["accepted", "rejected", "cancelled"]) {
    assert.equal(canTransitionInvitation(status), false, status);
  }

  assert.equal(invitationActionRole("accept"), "freelancer");
  assert.equal(invitationActionRole("reject"), "freelancer");
  assert.equal(invitationActionRole("cancel"), "client");

  for (const action of ["accept", "reject", "cancel"]) {
    assert.equal(isInvitationAction(action), true, action);
  }
  assert.equal(isInvitationAction("approve"), false);
  assert.equal(isInvitationStatus("pending"), true);
  assert.equal(isInvitationStatus("unknown"), false);
});

test("formats invitation timestamps deterministically in UTC", () => {
  assert.equal(
    formatInvitationDate("2026-12-31T10:30:00.000Z"),
    "2026-12-31 10:30 UTC",
  );
  assert.equal(formatInvitationDate("not a date"), "not a date");
});
