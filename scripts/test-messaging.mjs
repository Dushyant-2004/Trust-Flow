import test from "node:test";
import assert from "node:assert/strict";
import {
  DEAL_CURRENCY,
  canRespondToRequest,
  currentProposal,
  dateInputToIso,
  isChatRequestAction,
  isChatRequestStatus,
  isDealAgreed,
  isDealEscrowed,
  isObjectId,
  nextProposalVersion,
  toDateInputValue,
  validateChatRequestInput,
  validateDealTerms,
  validateMessageBody,
} from "../src/lib/messaging.ts";

const day = 24 * 60 * 60 * 1000;
const future = (days) => new Date(Date.now() + days * day).toISOString();
const dayOnly = (days) => future(days).slice(0, 10);

const milestone = {
  title: "Discovery",
  description: "Audit the existing product and agree on scope.",
  amount: "100",
  deadline: future(10),
};

const terms = {
  title: "Trustflow landing refresh",
  description: "Redesign the landing page and ship a responsive build.",
  budget: "100",
  currency: DEAL_CURRENCY,
  deadline: future(20),
  milestones: [milestone],
};

const deal = (overrides = {}) => ({
  status: "negotiating",
  proposals: [
    {
      ...terms,
      version: 1,
      authorRole: "client",
      createdAt: new Date().toISOString(),
    },
  ],
  clientConfirmedVersion: null,
  freelancerConfirmedVersion: null,
  escrow: null,
  ...overrides,
});

test("validates chat requests and rejects empty/short input", () => {
  const ok = validateChatRequestInput({
    title: "  Landing   refresh ",
    description: "Redesign the landing page and ship a responsive build.",
    initialMessage: "Hi! Are you free next week?",
    freelancerEmail: "attacker@example.com",
    clientWallet: "0x0000000000000000000000000000000000000001",
  });
  assert.equal(ok.ok, true);
  if (!ok.ok) return;
  assert.equal(ok.value.title, "Landing refresh");
  assert.equal("freelancerEmail" in ok.value, false);
  assert.equal("clientWallet" in ok.value, false);

  for (const bad of [
    { ...ok.value, title: "abc" },
    { ...ok.value, description: "short" },
    { ...ok.value, initialMessage: " " },
  ]) {
    assert.equal(validateChatRequestInput(bad).ok, false);
  }

  assert.equal(
    validateChatRequestInput({ title: 42, description: null }).ok,
    false,
  );
});

test("validates message bodies and caps length", () => {
  assert.equal(validateMessageBody({ body: "  hello  " }), "hello");
  assert.equal(validateMessageBody({ body: "multi\nline" }), "multi\nline");
  assert.equal(validateMessageBody({ body: "   " }), null);
  assert.equal(validateMessageBody({}), null);
  assert.equal(validateMessageBody({ body: 7 }), null);

  const long = validateMessageBody({ body: "x".repeat(5000) });
  assert.equal(long.length, 4000);
});

test("deal terms: milestone amounts must equal the budget exactly", () => {
  const valid = validateDealTerms(terms);
  assert.equal(valid.ok, true);

  const floating = validateDealTerms({
    ...terms,
    budget: "0.3",
    milestones: [
      { ...milestone, amount: "0.1" },
      { ...milestone, amount: "0.2" },
    ],
  });
  assert.equal(floating.ok, true);

  const mismatch = validateDealTerms({
    ...terms,
    budget: "100",
    milestones: [{ ...milestone, amount: "99.999999" }],
  });
  assert.equal(mismatch.ok, false);
  if (!mismatch.ok) assert.ok(mismatch.errors.budget);

  const zero = validateDealTerms({
    ...terms,
    milestones: [{ ...milestone, amount: "0" }],
  });
  assert.equal(zero.ok, false);
});

test("deal terms: 1–20 milestones and positive budgets only", () => {
  for (const budget of ["", "0", "-5", "abc", "1.0000001", "1000001"]) {
    assert.equal(validateDealTerms({ ...terms, budget }).ok, false, budget);
  }
  assert.equal(validateDealTerms({ ...terms, milestones: [] }).ok, false);

  const many = validateDealTerms({
    ...terms,
    milestones: Array.from({ length: 21 }, (_, index) => ({
      ...milestone,
      amount: index === 0 ? "100" : "0.000001",
    })),
  });
  assert.equal(many.ok, false);
});

test("deal terms: day-only deadlines are future, ordered and within project", () => {
  const valid = validateDealTerms({
    ...terms,
    deadline: dayOnly(20),
    milestones: [{ ...milestone, deadline: dayOnly(10) }],
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.match(valid.value.deadline, /T23:59:59\.999Z$/);
    assert.match(valid.value.milestones[0].deadline, /T23:59:59\.999Z$/);
  }

  const sameDay = validateDealTerms({
    ...terms,
    deadline: dayOnly(10),
    milestones: [{ ...milestone, deadline: dayOnly(10) }],
  });
  assert.equal(sameDay.ok, true);

  const backwards = validateDealTerms({
    ...terms,
    milestones: [
      { ...milestone, deadline: dayOnly(15) },
      { ...milestone, amount: "0", deadline: dayOnly(5) },
    ],
  });
  assert.equal(backwards.ok, false);

  const outside = validateDealTerms({
    ...terms,
    deadline: dayOnly(5),
    milestones: [{ ...milestone, deadline: dayOnly(10) }],
  });
  assert.equal(outside.ok, false);

  const past = validateDealTerms({ ...terms, deadline: dayOnly(-1) });
  assert.equal(past.ok, false);
});

test("agreement requires both confirmations on the current version", () => {
  const negotiating = deal({ clientConfirmedVersion: null });
  assert.equal(isDealAgreed(negotiating), false);
  assert.equal(currentProposal(negotiating)?.version, 1);

  const oneSided = deal({ clientConfirmedVersion: 1 });
  assert.equal(isDealAgreed(oneSided), false);

  const agreed = deal({ clientConfirmedVersion: 1, freelancerConfirmedVersion: 1 });
  assert.equal(isDealAgreed(agreed), true);
  assert.equal(isDealEscrowed(agreed), false);

  const stale = deal({
    clientConfirmedVersion: 1,
    freelancerConfirmedVersion: 1,
    proposals: [
      ...agreed.proposals,
      {
        ...terms,
        version: 2,
        authorRole: "freelancer",
        createdAt: new Date().toISOString(),
      },
    ],
  });
  assert.equal(isDealAgreed(stale), false, "new version invalidates confirmations");
  assert.equal(nextProposalVersion(stale), 3);

  const escrowed = deal({
    clientConfirmedVersion: 1,
    freelancerConfirmedVersion: 1,
    escrow: { escrowId: "3", txHash: "0x".padEnd(66, "a"), linkedAt: new Date().toISOString() },
  });
  assert.equal(isDealEscrowed(escrowed), true);
});

test("request transitions, action guards and id formats", () => {
  assert.equal(canRespondToRequest("pending"), true);
  assert.equal(canRespondToRequest("accepted"), false);
  assert.equal(canRespondToRequest("rejected"), false);
  assert.equal(isChatRequestStatus("pending"), true);
  assert.equal(isChatRequestStatus("cancelled"), false);
  assert.equal(isChatRequestAction("accept"), true);
  assert.equal(isChatRequestAction("cancel"), false);
  assert.equal(isObjectId("0123456789abcdef01234567"), true);
  assert.equal(isObjectId("../../etc/passwd"), false);
  assert.equal(isObjectId("0123456789ABCDEF01234567"), true);
});

test("date-only helpers round-trip with the server normalization", () => {
  assert.equal(toDateInputValue("2026-12-25T23:59:59.999Z"), "2026-12-25");
  assert.equal(dateInputToIso("2026-12-25"), "2026-12-25T23:59:59.999Z");
  assert.equal(dateInputToIso(""), "");
  assert.equal(dateInputToIso("not-a-date"), "");
});
