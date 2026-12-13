import { formatUnits, parseUnits } from "viem";

/**
 * Off-chain invitation terms. Amounts are canonical USDC decimal strings with
 * at most 6 decimals (USDC's precision), so the budget/milestone sum is checked
 * exactly through integer micro-units instead of floating point.
 */

export const INVITATION_CURRENCY = "USDC" as const;
export const INVITATION_CURRENCY_DECIMALS = 6;
export const MAX_INVITATION_MILESTONES = 20;
export const MAX_INVITATION_AMOUNT = 1_000_000;
export const MAX_INVITATION_TITLE = 120;
export const MAX_INVITATION_DESCRIPTION = 2_000;
export const MAX_MILESTONE_TITLE = 80;
export const MAX_MILESTONE_DESCRIPTION = 400;

export type InvitationCurrency = typeof INVITATION_CURRENCY;

export const INVITATION_STATUSES = [
  "pending",
  "accepted",
  "rejected",
  "cancelled",
] as const;

export type InvitationStatus = (typeof INVITATION_STATUSES)[number];

export const INVITATION_STATUS_LABELS: Record<InvitationStatus, string> = {
  pending: "Pending",
  accepted: "Accepted",
  rejected: "Rejected",
  cancelled: "Cancelled",
};

export function isInvitationStatus(value: unknown): value is InvitationStatus {
  return INVITATION_STATUSES.includes(value as InvitationStatus);
}

export const INVITATION_ACTIONS = ["accept", "reject", "cancel"] as const;

export type InvitationAction = (typeof INVITATION_ACTIONS)[number];

export function isInvitationAction(value: unknown): value is InvitationAction {
  return INVITATION_ACTIONS.includes(value as InvitationAction);
}

/** Which role may perform each action. Status transitions are always from Pending. */
export function invitationActionRole(
  action: InvitationAction,
): "client" | "freelancer" {
  return action === "cancel" ? "client" : "freelancer";
}

export function canTransitionInvitation(status: InvitationStatus) {
  return status === "pending";
}

export type InvitationMilestone = {
  title: string;
  description: string;
  /** Canonical USDC decimal string, e.g. "1250.5". */
  amount: string;
  /** ISO timestamp. */
  deadline: string;
};

export type InvitationInput = {
  /** Public TRUSTFLOW handle; the server resolves the profile, wallet and email. */
  freelancerUsername: string;
  title: string;
  description: string;
  /** Canonical USDC decimal string. */
  budget: string;
  currency: InvitationCurrency;
  /** ISO timestamp. */
  deadline: string;
  milestones: InvitationMilestone[];
};

export type InvitationErrors = Record<string, string>;

export type InvitationValidation =
  | { ok: true; value: InvitationInput }
  | { ok: false; errors: InvitationErrors };

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function cleanText(value: unknown, maxLength: number) {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

/** Descriptions keep line breaks; other control characters are stripped. */
function cleanMultiline(value: unknown, maxLength: number) {
  if (typeof value !== "string") return "";
  return value
    .replace(/\r\n/g, "\n")
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ")
    .trim()
    .slice(0, maxLength);
}

function normalizeAmount(
  value: unknown,
): { ok: true; value: string; micros: bigint } | { ok: false } {
  const raw =
    typeof value === "string"
      ? value.trim()
      : typeof value === "number"
        ? String(value)
        : "";
  if (!/^\d+(\.\d+)?$/.test(raw)) return { ok: false };

  let micros: bigint;
  try {
    micros = parseUnits(raw, INVITATION_CURRENCY_DECIMALS);
  } catch {
    // Too many decimals or out of range.
    return { ok: false };
  }
  if (micros <= BigInt(0) || micros > BigInt(MAX_INVITATION_AMOUNT) * BigInt(10 ** 6)) {
    return { ok: false };
  }
  return { ok: true, value: formatUnits(micros, INVITATION_CURRENCY_DECIMALS), micros };
}

function normalizeDeadline(value: unknown): Date | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const raw = value.trim();
  // Deadlines are day precision: a bare YYYY-MM-DD covers the end of that UTC
  // day, so a project/milestone due "today" is still valid.
  const date = /^\d{4}-\d{2}-\d{2}$/.test(raw)
    ? new Date(`${raw}T23:59:59.999Z`)
    : new Date(raw);
  return Number.isFinite(date.getTime()) ? date : null;
}

/**
 * Validates and normalizes an invitation payload. Unknown fields are ignored;
 * client/freelancer identities and wallets are resolved from the server, never
 * read from here.
 */
export function validateInvitationInput(input: unknown): InvitationValidation {
  const raw = asRecord(input);
  const errors: InvitationErrors = {};

  const freelancerUsername = cleanText(raw.freelancerUsername, 24);
  if (!freelancerUsername) {
    errors.freelancerUsername = "Choose a freelancer to invite.";
  }

  const title = cleanText(raw.title, MAX_INVITATION_TITLE);
  if (title.length < 4) {
    errors.title = "Add a project title between 4 and 120 characters.";
  }

  const description = cleanMultiline(raw.description, MAX_INVITATION_DESCRIPTION);
  if (description.length < 20) {
    errors.description = "Describe the project in at least 20 characters.";
  }

  if (raw.currency !== undefined && raw.currency !== INVITATION_CURRENCY) {
    errors.currency = "TRUSTFLOW escrows settle in USDC.";
  }

  const budget = normalizeAmount(raw.budget);
  if (!budget.ok) {
    errors.budget = "Enter a budget between 0 and 1,000,000 USDC.";
  }

  const projectDeadline = normalizeDeadline(raw.deadline);
  if (!projectDeadline) {
    errors.deadline = "Choose the project deadline.";
  } else if (projectDeadline.getTime() <= Date.now()) {
    errors.deadline = "The project deadline must be in the future.";
  }

  const rawMilestones = Array.isArray(raw.milestones) ? raw.milestones : [];
  if (rawMilestones.length < 1 || rawMilestones.length > MAX_INVITATION_MILESTONES) {
    errors.milestones = "Add between 1 and 20 milestones.";
  }

  const milestones: InvitationMilestone[] = [];
  let milestoneTotal = BigInt(0);
  let previousDeadline = 0;

  rawMilestones.slice(0, MAX_INVITATION_MILESTONES).forEach((item, index) => {
    const milestone = asRecord(item);
    const label = `milestones.${index}`;

    const milestoneTitle = cleanText(milestone.title, MAX_MILESTONE_TITLE);
    if (milestoneTitle.length < 2) {
      errors[`${label}.title`] = "Add a milestone title between 2 and 80 characters.";
    }

    const milestoneDescription = cleanMultiline(
      milestone.description,
      MAX_MILESTONE_DESCRIPTION,
    );
    if (milestoneDescription.length < 10) {
      errors[`${label}.description`] =
        "Describe this milestone in at least 10 characters.";
    }

    const amount = normalizeAmount(milestone.amount);
    if (!amount.ok) {
      errors[`${label}.amount`] = "Enter a milestone amount above 0.";
    } else {
      milestoneTotal += amount.micros;
    }

    const deadline = normalizeDeadline(milestone.deadline);
    if (!deadline) {
      errors[`${label}.deadline`] = "Choose this milestone's deadline.";
    } else if (deadline.getTime() <= Date.now()) {
      errors[`${label}.deadline`] = "The milestone deadline must be in the future.";
    } else if (deadline.getTime() < previousDeadline) {
      errors[`${label}.deadline`] = "Milestones must be in chronological order.";
    } else if (projectDeadline && deadline.getTime() > projectDeadline.getTime()) {
      errors[`${label}.deadline`] = "Keep milestone deadlines within the project deadline.";
    }
    if (deadline) previousDeadline = deadline.getTime();

    if (amount.ok && milestoneTitle.length >= 2 && milestoneDescription.length >= 10 && deadline) {
      milestones.push({
        title: milestoneTitle,
        description: milestoneDescription,
        amount: amount.value,
        deadline: deadline.toISOString(),
      });
    }
  });

  if (
    budget.ok &&
    rawMilestones.length > 0 &&
    rawMilestones.length <= MAX_INVITATION_MILESTONES &&
    milestoneTotal !== budget.micros
  ) {
    errors.budget = `Milestone amounts must add up exactly to the ${budget.value} USDC budget.`;
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  return {
    ok: true,
    value: {
      freelancerUsername,
      title,
      description,
      budget: budget.ok ? budget.value : "0",
      currency: INVITATION_CURRENCY,
      deadline: projectDeadline ? projectDeadline.toISOString() : "",
      milestones,
    },
  };
}

/** Deterministic date formatting (UTC) for server-rendered pages and lists. */
export function formatInvitationDate(iso: string) {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return iso;
  return `${date.toISOString().replace("T", " ").slice(0, 16)} UTC`;
}

/** Date-only variant, used for the project deadline. */
export function formatInvitationDay(iso: string) {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return iso;
  return date.toISOString().slice(0, 10);
}
