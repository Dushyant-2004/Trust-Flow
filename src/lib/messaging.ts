import { formatUnits, parseUnits } from "viem";

/**
 * Shared model for private client–freelancer chat, deal negotiation and the
 * escrow hand-off. Amounts are canonical USDC decimal strings (6 decimals) so
 * milestone sums are compared in integer micro-units, never floating point.
 */

export const DEAL_CURRENCY = "USDC" as const;
export const DEAL_CURRENCY_DECIMALS = 6;
export const MAX_DEAL_MILESTONES = 20;
export const MAX_DEAL_AMOUNT = 1_000_000;
export const MAX_DEAL_TITLE = 120;
export const MAX_DEAL_DESCRIPTION = 2_000;
export const MAX_DEAL_MILESTONE_TITLE = 80;
export const MAX_DEAL_MILESTONE_DESCRIPTION = 400;
export const MAX_MESSAGE_LENGTH = 4_000;
export const MAX_INITIAL_MESSAGE = 2_000;
export const MAX_DEAL_PROPOSALS = 50;

export type DealCurrency = typeof DEAL_CURRENCY;

export type Role = "client" | "freelancer";

export type ChatRequestStatus = "pending" | "accepted" | "rejected";
export const CHAT_REQUEST_STATUSES: readonly ChatRequestStatus[] = [
  "pending",
  "accepted",
  "rejected",
];

export function isChatRequestStatus(value: unknown): value is ChatRequestStatus {
  return CHAT_REQUEST_STATUSES.includes(value as ChatRequestStatus);
}

export const CHAT_REQUEST_ACTIONS = ["accept", "reject"] as const;
export type ChatRequestAction = (typeof CHAT_REQUEST_ACTIONS)[number];

export function isChatRequestAction(value: unknown): value is ChatRequestAction {
  return CHAT_REQUEST_ACTIONS.includes(value as ChatRequestAction);
}

/** Only a Pending request can be answered, and only by the freelancer. */
export function canRespondToRequest(status: ChatRequestStatus) {
  return status === "pending";
}

export type DealStatus = "negotiating" | "agreed" | "escrowed";

export type DealMilestone = {
  title: string;
  description: string;
  /** Canonical USDC decimal string, e.g. "1250.5". */
  amount: string;
  /** ISO timestamp covering the end of the chosen UTC day. */
  deadline: string;
};

export type DealTerms = {
  title: string;
  description: string;
  budget: string;
  currency: DealCurrency;
  deadline: string;
  milestones: DealMilestone[];
};

export type DealProposal = DealTerms & {
  version: number;
  authorRole: Role;
  /** ISO timestamp. */
  createdAt: string;
};

export type DealEscrowLink = {
  escrowId: string;
  txHash: string;
  linkedAt: string;
};

/** The description shown to both sides; server-derived, never client input. */
export type DealState = {
  status: DealStatus;
  proposals: DealProposal[];
  clientConfirmedVersion: number | null;
  freelancerConfirmedVersion: number | null;
  escrow: DealEscrowLink | null;
};

export type ConversationSummary = {
  id: string;
  title: string;
  freelancerUsername: string;
  peerLabel: string;
  /** Public username of the other participant, empty for older threads. */
  peerUsername: string;
  peerAvatarUrl: string;
  lastMessagePreview: string;
  lastMessageRole: Role;
  lastMessageAt: string;
  unread: number;
  dealStatus: DealStatus | null;
  hasAgreedDeal: boolean;
};

/** Escrowed deals are finished, so their threads move to Chat History. */
export function partitionConversations(conversations: ConversationSummary[]) {
  const active: ConversationSummary[] = [];
  const history: ConversationSummary[] = [];
  for (const conversation of conversations) {
    (conversation.dealStatus === "escrowed" ? history : active).push(conversation);
  }
  return { active, history };
}

export type ChatMessage = {
  id: string;
  role: Role;
  kind: "text" | "system";
  body: string;
  escrowId?: string;
  createdAt: string;
};

export type ChatRequestSummary = {
  id: string;
  title: string;
  description: string;
  initialMessage: string;
  freelancerUsername: string;
  /** Public client identity; empty on requests created before profiles. */
  clientName: string;
  clientUsername: string;
  clientAvatarUrl: string;
  status: ChatRequestStatus;
  createdAt: string;
  updatedAt: string;
  conversationId: string | null;
};

/** Unseen pending requests; drives the freelancer bell and the new-request toast. */
export type ChatRequestInbox = {
  unseen: number;
  latest: {
    id: string;
    clientName: string;
    clientUsername: string;
    clientAvatarUrl: string;
    title: string;
    description: string;
    initialMessage: string;
    createdAt: string;
  } | null;
};

/** Server-derived terms handed to `/create-escrow` for a confirmed deal. */
export type EscrowPrefill = {
  conversationId: string;
  title: string;
  description: string;
  budget: string;
  milestones: DealMilestone[];
  freelancerWallet: string;
  alreadyLinked: boolean;
  linkedEscrowId: string | null;
};

export type MessagingErrors = Record<string, string>;

export type Validation<T> =
  | { ok: true; value: T }
  | { ok: false; errors: MessagingErrors };

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const OBJECT_ID = /^[0-9a-f]{24}$/i;

export function isObjectId(value: string) {
  return OBJECT_ID.test(value);
}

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

/** Descriptions and messages keep line breaks; other control chars are stripped. */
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
    micros = parseUnits(raw, DEAL_CURRENCY_DECIMALS);
  } catch {
    return { ok: false };
  }
  const cap = BigInt(MAX_DEAL_AMOUNT) * BigInt(10 ** DEAL_CURRENCY_DECIMALS);
  if (micros <= BigInt(0) || micros > cap) return { ok: false };
  return {
    ok: true,
    value: formatUnits(micros, DEAL_CURRENCY_DECIMALS),
    micros,
  };
}

/** Deadlines are day precision; a bare YYYY-MM-DD covers the end of the UTC day. */
function normalizeDeadline(value: unknown): Date | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const raw = value.trim();
  const date = DATE_ONLY.test(raw)
    ? new Date(`${raw}T23:59:59.999Z`)
    : new Date(raw);
  return Number.isFinite(date.getTime()) ? date : null;
}

/** Validates a chat request: title, short description and the first message. */
export function validateChatRequestInput(input: unknown): Validation<{
  title: string;
  description: string;
  initialMessage: string;
}> {
  const raw = asRecord(input);
  const errors: MessagingErrors = {};

  const title = cleanText(raw.title, MAX_DEAL_TITLE);
  if (title.length < 4) {
    errors.title = "Add a project title between 4 and 120 characters.";
  }

  const description = cleanMultiline(raw.description, MAX_DEAL_DESCRIPTION);
  if (description.length < 20) {
    errors.description = "Describe the project in at least 20 characters.";
  }

  const initialMessage = cleanMultiline(raw.initialMessage, MAX_INITIAL_MESSAGE);
  if (initialMessage.length < 2) {
    errors.initialMessage = "Write an opening message.";
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { title, description, initialMessage } };
}

/** Returns the cleaned message body, or null when it is empty/too long. */
export function validateMessageBody(input: unknown) {
  const raw = asRecord(input);
  const body = cleanMultiline(raw.body, MAX_MESSAGE_LENGTH);
  return body.length >= 1 ? body : null;
}

export function normalizeMessageText(value: unknown) {
  return cleanMultiline(value, MAX_MESSAGE_LENGTH);
}

/**
 * Validates a deal proposal/counteroffer. Identity fields (emails, wallets,
 * author) are never read from here: the server attaches them.
 */
export function validateDealTerms(input: unknown): Validation<DealTerms> {
  const raw = asRecord(input);
  const errors: MessagingErrors = {};

  const title = cleanText(raw.title, MAX_DEAL_TITLE);
  if (title.length < 4) {
    errors.title = "Add a project title between 4 and 120 characters.";
  }

  const description = cleanMultiline(raw.description, MAX_DEAL_DESCRIPTION);
  if (description.length < 20) {
    errors.description = "Describe the project in at least 20 characters.";
  }

  if (raw.currency !== undefined && raw.currency !== DEAL_CURRENCY) {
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
  if (rawMilestones.length < 1 || rawMilestones.length > MAX_DEAL_MILESTONES) {
    errors.milestones = "Add between 1 and 20 milestones.";
  }

  const milestones: DealMilestone[] = [];
  let milestoneTotal = BigInt(0);
  let previousDeadline = 0;

  rawMilestones.slice(0, MAX_DEAL_MILESTONES).forEach((item, index) => {
    const milestone = asRecord(item);
    const label = `milestones.${index}`;

    const milestoneTitle = cleanText(milestone.title, MAX_DEAL_MILESTONE_TITLE);
    if (milestoneTitle.length < 2) {
      errors[`${label}.title`] = "Add a milestone title between 2 and 80 characters.";
    }

    const milestoneDescription = cleanMultiline(
      milestone.description,
      MAX_DEAL_MILESTONE_DESCRIPTION,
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
      errors[`${label}.deadline`] =
        "Keep milestone deadlines within the project deadline.";
    }
    if (deadline) previousDeadline = deadline.getTime();

    if (
      amount.ok &&
      milestoneTitle.length >= 2 &&
      milestoneDescription.length >= 10 &&
      deadline
    ) {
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
    rawMilestones.length <= MAX_DEAL_MILESTONES &&
    milestoneTotal !== budget.micros
  ) {
    errors.budget = `Milestone amounts must add up exactly to the ${budget.value} USDC budget.`;
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  return {
    ok: true,
    value: {
      title,
      description,
      budget: budget.ok ? budget.value : "0",
      currency: DEAL_CURRENCY,
      deadline: projectDeadline ? projectDeadline.toISOString() : "",
      milestones,
    },
  };
}

export function currentProposal(deal: DealState | null) {
  return deal && deal.proposals.length > 0
    ? deal.proposals[deal.proposals.length - 1]
    : null;
}

/** True only when both sides confirmed the same, current proposal version. */
export function isDealAgreed(deal: DealState | null) {
  const current = currentProposal(deal);
  if (!deal || !current) return false;
  return (
    deal.clientConfirmedVersion === current.version &&
    deal.freelancerConfirmedVersion === current.version
  );
}

export function isDealEscrowed(deal: DealState | null) {
  return Boolean(deal?.escrow) && isDealAgreed(deal);
}

/** Bumps the version whenever terms change, invalidating older confirmations. */
export function nextProposalVersion(deal: DealState | null) {
  return (deal?.proposals.length ?? 0) + 1;
}

export function formatDealDate(iso: string) {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return iso;
  return `${date.toISOString().replace("T", " ").slice(0, 16)} UTC`;
}

export function formatDealDay(iso: string) {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return iso;
  return date.toISOString().slice(0, 10);
}

/** `YYYY-MM-DD` for a deadline, suitable for `<input type="date">`. */
export function toDateInputValue(iso: string) {
  return formatDealDay(iso);
}

/** Deadline value → UTC end-of-day ISO, matching server normalization. */
export function dateInputToIso(value: string) {
  if (!value) return "";
  const date = new Date(`${value}T23:59:59.999Z`);
  return Number.isFinite(date.getTime()) ? date.toISOString() : "";
}
