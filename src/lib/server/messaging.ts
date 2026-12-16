import { ObjectId } from "mongodb";
import {
  verifyAndLinkEscrow,
  verifyEscrowLinkRequest,
} from "@/lib/escrow-link";
import {
  MAX_DEAL_PROPOSALS,
  currentProposal,
  isChatRequestAction,
  isDealAgreed,
  isObjectId,
  nextProposalVersion,
  type ChatMessage,
  type ChatRequestAction,
  type ChatRequestInbox,
  type ChatRequestStatus,
  type ChatRequestSummary,
  type ConversationSummary,
  type DealProposal,
  type DealState,
  type DealTerms,
  type EscrowPrefill,
  type Role,
} from "@/lib/messaging";
import { getClientIdentity } from "@/lib/server/client-profiles";
import { getFreelancerIdentityByUsername } from "@/lib/server/freelancer-profiles";
import {
  escrowContractAddress,
  readEscrowCreationEvidence,
  readEscrowTerms,
  readPaymentTokenDecimals,
} from "@/lib/server/escrow-chain";
import { getDb } from "@/lib/server/mongo";

const REQUESTS = "chat_requests";
const CONVERSATIONS = "conversations";
const MESSAGES = "messages";

type ChatRequestDoc = {
  _id: ObjectId;
  clientEmail: string;
  clientWallet: string;
  /** Public identity snapshot; absent on requests created before profiles. */
  clientName?: string;
  clientUsername?: string;
  clientAvatarUrl?: string;
  freelancerEmail: string;
  freelancerWallet: string;
  freelancerUsername: string;
  title: string;
  titleLower: string;
  description: string;
  initialMessage: string;
  status: ChatRequestStatus;
  conversationId: ObjectId | null;
  /** When the freelancer first opened the requests page with this request pending. */
  seenAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

type DealDoc = {
  status: DealState["status"];
  proposals: DealProposal[];
  clientConfirmedVersion: number | null;
  freelancerConfirmedVersion: number | null;
  escrow: { escrowId: string; txHash: string; linkedAt: Date } | null;
};

type ConversationDoc = {
  _id: ObjectId;
  requestId: ObjectId;
  title: string;
  clientEmail: string;
  clientWallet: string;
  /** Public identity snapshot; absent on threads created before profiles. */
  clientName?: string;
  clientUsername?: string;
  clientAvatarUrl?: string;
  freelancerEmail: string;
  freelancerWallet: string;
  freelancerUsername: string;
  lastMessageAt: Date;
  lastMessagePreview: string;
  lastMessageRole: Role;
  unreadClient: number;
  unreadFreelancer: number;
  deal: DealDoc | null;
  createdAt: Date;
  updatedAt: Date;
};

type MessageDoc = {
  _id: ObjectId;
  conversationId: ObjectId;
  senderRole: Role;
  kind: "text" | "system";
  body: string;
  escrowId?: string;
  createdAt: Date;
  readAt: Date | null;
};

type Failure = { ok: false; status: number; error: string };

function fail(status: number, error: string): Failure {
  return { ok: false, status, error };
}

function roleField(role: Role) {
  return role === "client"
    ? ({ email: "clientEmail", wallet: "clientWallet", unread: "unreadClient" } as const)
    : ({
        email: "freelancerEmail",
        wallet: "freelancerWallet",
        unread: "unreadFreelancer",
      } as const);
}

function otherRole(role: Role): Role {
  return role === "client" ? "freelancer" : "client";
}

function toDealState(deal: DealDoc | null): DealState | null {
  if (!deal) return null;
  return {
    status: deal.status,
    proposals: deal.proposals,
    clientConfirmedVersion: deal.clientConfirmedVersion,
    freelancerConfirmedVersion: deal.freelancerConfirmedVersion,
    escrow: deal.escrow
      ? {
          escrowId: deal.escrow.escrowId,
          txHash: deal.escrow.txHash,
          linkedAt: deal.escrow.linkedAt.toISOString(),
        }
      : null,
  };
}

function toMessage(doc: MessageDoc): ChatMessage {
  return {
    id: doc._id.toHexString(),
    role: doc.senderRole,
    kind: doc.kind,
    body: doc.body,
    ...(doc.escrowId ? { escrowId: doc.escrowId } : {}),
    createdAt: doc.createdAt.toISOString(),
  };
}

function toSummary(doc: ConversationDoc, role: Role): ConversationSummary {
  return {
    id: doc._id.toHexString(),
    title: doc.title,
    freelancerUsername: doc.freelancerUsername,
    peerLabel:
      role === "client"
        ? `@${doc.freelancerUsername}`
        : doc.clientName || "Client",
    peerUsername:
      role === "client" ? doc.freelancerUsername : (doc.clientUsername ?? ""),
    peerAvatarUrl: role === "client" ? "" : (doc.clientAvatarUrl ?? ""),
    lastMessagePreview: doc.lastMessagePreview,
    lastMessageRole: doc.lastMessageRole,
    lastMessageAt: doc.lastMessageAt.toISOString(),
    unread: role === "client" ? doc.unreadClient : doc.unreadFreelancer,
    dealStatus: doc.deal?.status ?? null,
    hasAgreedDeal:
      doc.deal?.status === "agreed" || doc.deal?.status === "escrowed",
  };
}

function toRequestSummary(doc: ChatRequestDoc): ChatRequestSummary {
  return {
    id: doc._id.toHexString(),
    title: doc.title,
    description: doc.description,
    initialMessage: doc.initialMessage,
    freelancerUsername: doc.freelancerUsername,
    clientName: doc.clientName ?? "",
    clientUsername: doc.clientUsername ?? "",
    clientAvatarUrl: doc.clientAvatarUrl ?? "",
    status: doc.status,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
    conversationId: doc.conversationId ? doc.conversationId.toHexString() : null,
  };
}

/* ------------------------------- requests ------------------------------- */

export async function createChatRequest(input: {
  clientEmail: string;
  clientWallet: string;
  freelancerUsername: string;
  title: string;
  description: string;
  initialMessage: string;
}): Promise<
  { ok: true; request: ChatRequestSummary } | Failure
> {
  const freelancer = await getFreelancerIdentityByUsername(
    input.freelancerUsername,
  );
  if (!freelancer) {
    return fail(404, "That freelancer profile could not be found.");
  }
  if (
    freelancer.email === input.clientEmail ||
    freelancer.wallet.toLowerCase() === input.clientWallet.toLowerCase()
  ) {
    return fail(400, "You cannot start a chat with yourself.");
  }
  if (!freelancer.wallet) {
    return fail(409, "This freelancer has not verified a wallet yet.");
  }

  // Every request carries the client's public identity; without a profile there
  // is nothing for the freelancer to see.
  const identity = await getClientIdentity(input.clientEmail);
  if (!identity) {
    return fail(
      403,
      "Complete your client profile before sending chat requests.",
    );
  }

  const db = await getDb();
  const requests = db.collection<ChatRequestDoc>(REQUESTS);
  const titleLower = input.title.toLowerCase();

  const duplicate = await requests.findOne(
    {
      clientEmail: input.clientEmail,
      freelancerEmail: freelancer.email,
      titleLower,
      status: "pending",
    },
    { projection: { _id: 1 } },
  );
  if (duplicate) {
    return fail(
      409,
      "You already have a pending chat request for this project with this freelancer.",
    );
  }

  const now = new Date();
  const doc: ChatRequestDoc = {
    _id: new ObjectId(),
    clientEmail: input.clientEmail,
    clientWallet: input.clientWallet,
    clientName: identity.fullName,
    clientUsername: identity.username,
    clientAvatarUrl: identity.avatarUrl,
    freelancerEmail: freelancer.email,
    freelancerWallet: freelancer.wallet,
    freelancerUsername: freelancer.username,
    title: input.title,
    titleLower,
    description: input.description,
    initialMessage: input.initialMessage,
    status: "pending",
    conversationId: null,
    seenAt: null,
    createdAt: now,
    updatedAt: now,
  };

  try {
    await requests.insertOne(doc);
  } catch (error) {
    if (isDuplicateKey(error)) {
      return fail(
        409,
        "You already have a pending chat request for this project with this freelancer.",
      );
    }
    throw error;
  }

  return { ok: true, request: toRequestSummary(doc) };
}

export async function listClientRequests(email: string) {
  const db = await getDb();
  const docs = await db
    .collection<ChatRequestDoc>(REQUESTS)
    .find({ clientEmail: email })
    .sort({ updatedAt: -1 })
    .limit(50)
    .toArray();
  return docs.map(toRequestSummary);
}

export async function listFreelancerRequests(email: string) {
  const db = await getDb();
  const docs = await db
    .collection<ChatRequestDoc>(REQUESTS)
    .find({ freelancerEmail: email })
    .sort({ updatedAt: -1 })
    .limit(50)
    .toArray();
  return docs.map(toRequestSummary);
}

/**
 * Pending requests the freelancer has never opened. Drives the bell badge and
 * the new-request popup; `{ seenAt: null }` also matches docs written before
 * the field existed, so old pending requests still announce themselves once.
 */
export async function getFreelancerRequestInbox(
  email: string,
): Promise<ChatRequestInbox> {
  const db = await getDb();
  const docs = await db
    .collection<ChatRequestDoc>(REQUESTS)
    .find({ freelancerEmail: email, status: "pending", seenAt: null })
    .sort({ createdAt: -1 })
    .limit(50)
    .toArray();
  const latest = docs[0];

  return {
    unseen: docs.length,
    latest: latest
      ? {
          id: latest._id.toHexString(),
          clientName: latest.clientName ?? "",
          clientUsername: latest.clientUsername ?? "",
          clientAvatarUrl: latest.clientAvatarUrl ?? "",
          title: latest.title,
          description: latest.description,
          initialMessage: latest.initialMessage,
          createdAt: latest.createdAt.toISOString(),
        }
      : null,
  };
}

/** Opening the requests page acknowledges every still-pending request. */
export async function markFreelancerRequestsSeen(email: string) {
  await (await getDb())
    .collection<ChatRequestDoc>(REQUESTS)
    .updateMany(
      { freelancerEmail: email, status: "pending", seenAt: null },
      { $set: { seenAt: new Date() } },
    );
}

/**
 * Accepting creates the private conversation. Rejecting leaves it out, so a
 * rejected request can never open a thread. The status filter repeats the
 * owner/state check so concurrent responses cannot both win.
 */
export async function respondToRequest(input: {
  id: string;
  email: string;
  action: ChatRequestAction;
}): Promise<{ ok: true; conversationId: string | null } | Failure> {
  if (!isChatRequestAction(input.action)) {
    return fail(400, "Unknown request action.");
  }
  if (!isObjectId(input.id)) return fail(404, "Chat request not found.");

  const db = await getDb();
  const requests = db.collection<ChatRequestDoc>(REQUESTS);
  const id = new ObjectId(input.id);
  const doc = await requests.findOne({ _id: id });
  if (!doc) return fail(404, "Chat request not found.");
  if (doc.freelancerEmail !== input.email) {
    return fail(403, "You do not have access to this request.");
  }

  if (doc.status === "accepted") {
    // Retry after a dropped response: make sure the conversation exists.
    const conversationId = await ensureConversation(doc);
    return { ok: true, conversationId };
  }
  if (doc.status !== "pending") {
    return fail(409, `This request is already ${doc.status}.`);
  }

  const status: ChatRequestStatus = input.action === "accept" ? "accepted" : "rejected";
  const updated = await requests.findOneAndUpdate(
    { _id: id, freelancerEmail: input.email, status: "pending" },
    { $set: { status, updatedAt: new Date() } },
    { returnDocument: "after" },
  );
  if (!updated) {
    return fail(409, "This request changed while you were responding. Reload and try again.");
  }
  if (status !== "accepted") return { ok: true, conversationId: null };

  const conversationId = await ensureConversation(updated);
  return { ok: true, conversationId };
}

/** Unique `requestId` makes this idempotent under concurrent accepts. */
async function ensureConversation(doc: ChatRequestDoc) {
  const db = await getDb();
  const conversations = db.collection<ConversationDoc>(CONVERSATIONS);
  const now = new Date();
  const conversationId =
    doc.conversationId ?? new ObjectId();

  const existing = await conversations.findOne(
    { requestId: doc._id },
    { projection: { _id: 1 } },
  );
  if (existing) {
    if (!doc.conversationId) {
      await db
        .collection<ChatRequestDoc>(REQUESTS)
        .updateOne({ _id: doc._id }, { $set: { conversationId: existing._id } });
    }
    return existing._id.toHexString();
  }

  const conversation: ConversationDoc = {
    _id: conversationId,
    requestId: doc._id,
    title: doc.title,
    clientEmail: doc.clientEmail,
    clientWallet: doc.clientWallet,
    clientName: doc.clientName,
    clientUsername: doc.clientUsername,
    clientAvatarUrl: doc.clientAvatarUrl,
    freelancerEmail: doc.freelancerEmail,
    freelancerWallet: doc.freelancerWallet,
    freelancerUsername: doc.freelancerUsername,
    lastMessageAt: now,
    lastMessagePreview: doc.initialMessage.slice(0, 160),
    lastMessageRole: "client",
    unreadClient: 0,
    unreadFreelancer: 1,
    deal: null,
    createdAt: now,
    updatedAt: now,
  };

  try {
    await conversations.insertOne(conversation);
  } catch (error) {
    if (!isDuplicateKey(error)) throw error;
    const raced = await conversations.findOne(
      { requestId: doc._id },
      { projection: { _id: 1 } },
    );
    if (!raced) throw error;
    return raced._id.toHexString();
  }

  // The client's opening message becomes the first message in the thread.
  await db.collection<MessageDoc>(MESSAGES).insertOne({
    _id: new ObjectId(),
    conversationId,
    senderRole: "client",
    kind: "text",
    body: doc.initialMessage,
    createdAt: now,
    readAt: null,
  });

  await db
    .collection<ChatRequestDoc>(REQUESTS)
    .updateOne({ _id: doc._id }, { $set: { conversationId } });

  return conversationId.toHexString();
}

/* ----------------------------- conversations ----------------------------- */

async function findConversationFor(email: string, id: string) {
  if (!isObjectId(id)) return null;
  const db = await getDb();
  return db.collection<ConversationDoc>(CONVERSATIONS).findOne({
    _id: new ObjectId(id),
    $or: [{ clientEmail: email }, { freelancerEmail: email }],
  });
}

export function conversationRole(doc: {
  clientEmail: string;
  freelancerEmail: string;
}, email: string): Role | null {
  if (doc.clientEmail === email) return "client";
  if (doc.freelancerEmail === email) return "freelancer";
  return null;
}

export async function listConversations(
  email: string,
  role: Role,
): Promise<ConversationSummary[]> {
  const db = await getDb();
  const docs = await db
    .collection<ConversationDoc>(CONVERSATIONS)
    .find({ [roleField(role).email]: email })
    .sort({ lastMessageAt: -1 })
    .limit(100)
    .toArray();
  return docs.map((doc) => toSummary(doc, role));
}

export type ConversationDetail = {
  summary: ConversationSummary;
  deal: DealState | null;
  clientWallet: string;
  freelancerWallet: string;
};

export async function getConversationForParticipant(
  email: string,
  id: string,
): Promise<ConversationDetail | null> {
  const doc = await findConversationFor(email, id);
  if (!doc) return null;
  const role = conversationRole(doc, email);
  if (!role) return null;
  return {
    summary: toSummary(doc, role),
    deal: toDealState(doc.deal),
    clientWallet: doc.clientWallet,
    freelancerWallet: doc.freelancerWallet,
  };
}

export async function listMessages(input: {
  email: string;
  id: string;
  after?: string;
  before?: string;
  limit?: number;
}): Promise<
  | {
      ok: true;
      messages: ChatMessage[];
      deal: DealState | null;
      role: Role;
      /** True when an older page of this thread may still exist. */
      hasMore: boolean;
    }
  | Failure
> {
  const doc = await findConversationFor(input.email, input.id);
  if (!doc) return fail(404, "Conversation not found.");
  const role = conversationRole(doc, input.email);
  if (!role) return fail(404, "Conversation not found.");

  const limit = Math.min(Math.max(input.limit ?? 50, 1), 100);
  const filter: Record<string, unknown> = { conversationId: doc._id };
  const after = input.after ? new Date(input.after) : null;
  if (after && Number.isFinite(after.getTime())) {
    filter.createdAt = { $gt: after };
  }
  const before = input.before ? new Date(input.before) : null;
  if (before && Number.isFinite(before.getTime())) {
    filter.createdAt = { $lt: before };
  }

  const db = await getDb();
  const docs = await db
    .collection<MessageDoc>(MESSAGES)
    .find(filter)
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray();

  const messages = docs.reverse().map(toMessage);

  // Reading the thread marks the other side's messages as read.
  const now = new Date();
  await db.collection<MessageDoc>(MESSAGES).updateMany(
    { conversationId: doc._id, senderRole: otherRole(role), readAt: null },
    { $set: { readAt: now } },
  );
  await db
    .collection<ConversationDoc>(CONVERSATIONS)
    .updateOne({ _id: doc._id }, { $set: { [roleField(role).unread]: 0 } });

  return {
    ok: true,
    messages,
    deal: toDealState(doc.deal),
    role,
    hasMore: docs.length === limit,
  };
}

export async function sendMessage(input: {
  email: string;
  id: string;
  body: string;
}): Promise<{ ok: true; message: ChatMessage; deal: DealState | null } | Failure> {
  const doc = await findConversationFor(input.email, input.id);
  if (!doc) return fail(404, "Conversation not found.");
  const role = conversationRole(doc, input.email);
  if (!role) return fail(404, "Conversation not found.");

  const now = new Date();
  const message: MessageDoc = {
    _id: new ObjectId(),
    conversationId: doc._id,
    senderRole: role,
    kind: "text",
    body: input.body,
    createdAt: now,
    readAt: null,
  };
  const db = await getDb();
  await db.collection<MessageDoc>(MESSAGES).insertOne(message);
  await db.collection<ConversationDoc>(CONVERSATIONS).updateOne(
    { _id: doc._id },
    {
      $set: {
        lastMessageAt: now,
        lastMessagePreview: input.body.slice(0, 160),
        lastMessageRole: role,
        updatedAt: now,
      },
      $inc: { [roleField(otherRole(role)).unread]: 1 },
    },
  );

  return { ok: true, message: toMessage(message), deal: toDealState(doc.deal) };
}

/* -------------------------------- deals --------------------------------- */

async function appendSystemMessage(
  conversationId: ObjectId,
  body: string,
  role: Role,
  metadata?: { escrowId: string },
) {
  const now = new Date();
  const db = await getDb();
  await db.collection<MessageDoc>(MESSAGES).insertOne({
    _id: new ObjectId(),
    conversationId,
    senderRole: role,
    kind: "system",
    body,
    ...(metadata ? { escrowId: metadata.escrowId } : {}),
    createdAt: now,
    readAt: null,
  });
  await db.collection<ConversationDoc>(CONVERSATIONS).updateOne(
    { _id: conversationId },
    {
      $set: {
        lastMessageAt: now,
        lastMessagePreview: body.slice(0, 160),
        lastMessageRole: role,
        updatedAt: now,
      },
    },
  );
}

/**
 * A new proposal or counteroffer appends a version and clears both
 * confirmations, so any earlier agreement is invalidated by construction.
 */
export async function proposeDeal(input: {
  email: string;
  id: string;
  terms: DealTerms;
}): Promise<{ ok: true; deal: DealState } | Failure> {
  const doc = await findConversationFor(input.email, input.id);
  if (!doc) return fail(404, "Conversation not found.");
  const role = conversationRole(doc, input.email);
  if (!role) return fail(404, "Conversation not found.");
  if (role === "client" && !(await getClientIdentity(input.email))) {
    return fail(403, "Complete your client profile before proposing deals.");
  }
  if (doc.deal?.escrow) {
    return fail(409, "This deal is already linked to an escrow.");
  }
  if (doc.deal && doc.deal.proposals.length >= MAX_DEAL_PROPOSALS) {
    return fail(409, "This deal has reached its proposal limit. Start a new conversation.");
  }

  const proposal: DealProposal = {
    ...input.terms,
    version: nextProposalVersion(toDealState(doc.deal)),
    authorRole: role,
    createdAt: new Date().toISOString(),
  };

  // A first proposal has to create the deal object; later ones append to it.
  const update = doc.deal
    ? {
        $push: { "deal.proposals": proposal },
        $set: {
          "deal.status": "negotiating",
          "deal.clientConfirmedVersion": null,
          "deal.freelancerConfirmedVersion": null,
          updatedAt: new Date(),
        },
      }
    : {
        $set: {
          deal: {
            status: "negotiating",
            proposals: [proposal],
            clientConfirmedVersion: null,
            freelancerConfirmedVersion: null,
            escrow: null,
          } satisfies DealDoc,
          updatedAt: new Date(),
        },
      };

  const updated = await (await getDb())
    .collection<ConversationDoc>(CONVERSATIONS)
    .findOneAndUpdate(
      {
        _id: doc._id,
        ...(doc.deal
          ? { "deal.status": { $ne: "escrowed" } }
          : { deal: null }),
      },
      update,
      { returnDocument: "after" },
    );
  if (!updated?.deal) return fail(409, "The deal changed while you were proposing. Reload.");

  const verb = proposal.version === 1 ? "proposed" : "sent counteroffer v";
  const actor =
    role === "client" ? doc.clientName || "Client" : "Freelancer";
  await appendSystemMessage(
    doc._id,
    `${actor} ${verb}${proposal.version === 1 ? " a deal" : `${proposal.version}`} · ${proposal.budget} USDC · ${proposal.milestones.length} milestone${proposal.milestones.length === 1 ? "" : "s"}`,
    role,
  );

  return { ok: true, deal: toDealState(updated.deal)! };
}

export async function confirmDeal(input: {
  email: string;
  id: string;
}): Promise<{ ok: true; deal: DealState; agreed: boolean } | Failure> {
  const doc = await findConversationFor(input.email, input.id);
  if (!doc) return fail(404, "Conversation not found.");
  const role = conversationRole(doc, input.email);
  if (!role) return fail(404, "Conversation not found.");
  const deal = toDealState(doc.deal);
  const current = currentProposal(deal);
  if (!deal || !current) return fail(409, "There is no proposal to confirm yet.");
  if (deal.escrow) return fail(409, "This deal is already linked to an escrow.");

  const field =
    role === "client" ? "clientConfirmedVersion" : "freelancerConfirmedVersion";
  await (await getDb())
    .collection<ConversationDoc>(CONVERSATIONS)
    .updateOne({ _id: doc._id }, { $set: { [`deal.${field}`]: current.version } });

  const fresh = await findConversationFor(input.email, input.id);
  if (!fresh?.deal) return fail(409, "The deal changed while you were confirming. Reload.");
  const freshDeal = toDealState(fresh.deal)!;
  const agreed = isDealAgreed(freshDeal);

  if (agreed && fresh.deal.status !== "agreed") {
    await (await getDb())
      .collection<ConversationDoc>(CONVERSATIONS)
      .updateOne(
        { _id: doc._id, "deal.status": "negotiating" },
        { $set: { "deal.status": "agreed", updatedAt: new Date() } },
      );
    await appendSystemMessage(
      doc._id,
      `Agreement confirmed on proposal v${current.version}`,
      role,
    );
  }

  return {
    ok: true,
    deal: { ...freshDeal, status: agreed ? "agreed" : "negotiating" },
    agreed,
  };
}

/**
 * Links the on-chain escrow after the client's transaction is confirmed.
 *
 * Nothing is taken from the request body: the agreed terms come from Mongo and
 * the escrow terms, payment token and creation receipt come from Arbitrum
 * Sepolia. The link is stored only when every one of them agrees.
 */
export async function linkEscrow(input: {
  email: string;
  id: string;
  escrowId: string;
  txHash: string;
}): Promise<{ ok: true; deal: DealState } | Failure> {
  const doc = await findConversationFor(input.email, input.id);
  if (!doc) return fail(404, "Conversation not found.");

  const deal = toDealState(doc.deal);
  // Keeps the original response order: format, authorization, idempotent retry,
  // then the agreement gate, before any chain or database work.
  const request = verifyEscrowLinkRequest({
    email: input.email,
    clientEmail: doc.clientEmail,
    escrowId: input.escrowId,
    txHash: input.txHash,
    dealAgreed: isDealAgreed(deal),
    existing: deal?.escrow
      ? { escrowId: deal.escrow.escrowId, txHash: deal.escrow.txHash }
      : null,
  });
  if (!request.ok) return request;
  if (request.alreadyLinked) return { ok: true, deal: deal! };

  const current = deal ? currentProposal(deal) : null;
  if (!current) return fail(409, "There is no agreed proposal to link.");

  if (!escrowContractAddress) {
    return fail(503, "The escrow contract is not configured on this deployment.");
  }

  // The write is only reachable from inside `verifyAndLinkEscrow` after every
  // chain check passed, so a failed verification cannot create a link.
  const stored: { updated: ConversationDoc | null } = { updated: null };
  const result = await verifyAndLinkEscrow({
    email: input.email,
    clientEmail: doc.clientEmail,
    escrowId: input.escrowId,
    txHash: input.txHash,
    clientWallet: doc.clientWallet,
    freelancerWallet: doc.freelancerWallet,
    dealAgreed: isDealAgreed(deal),
    existing: deal?.escrow
      ? { escrowId: deal.escrow.escrowId, txHash: deal.escrow.txHash }
      : null,
    terms: current,
    deps: {
      escrowAddress: escrowContractAddress,
      readTerms: readEscrowTerms,
      readDecimals: readPaymentTokenDecimals,
      readEvidence: readEscrowCreationEvidence,
      store: async () => {
        const now = new Date();
        stored.updated = await (await getDb())
          .collection<ConversationDoc>(CONVERSATIONS)
          .findOneAndUpdate(
            {
              _id: doc._id,
              "deal.escrow": null,
              "deal.status": "agreed",
              // Re-checks the agreed version, so a proposal that landed while
              // the chain was read cannot be linked to older terms.
              "deal.clientConfirmedVersion": current.version,
              "deal.freelancerConfirmedVersion": current.version,
            },
            {
              $set: {
                "deal.escrow": {
                  escrowId: input.escrowId,
                  txHash: input.txHash,
                  linkedAt: now,
                },
                "deal.status": "escrowed",
                updatedAt: now,
              },
            },
            { returnDocument: "after" },
          );
        return Boolean(stored.updated?.deal);
      },
    },
  });
  if (!result.ok) return result;
  if (result.alreadyLinked) return { ok: true, deal: deal! };

  const updated = stored.updated;
  if (!updated?.deal) {
    return fail(409, "The deal changed while linking the escrow. Reload.");
  }

  await appendSystemMessage(
    doc._id,
    "Client created the escrow",
    "client",
    { escrowId: input.escrowId },
  );

  return { ok: true, deal: toDealState(updated.deal)! };
}

/** Server-side prefill for `/create-escrow`; the browser never supplies it. */
export async function getEscrowPrefill(
  email: string,
  conversationId: string,
): Promise<EscrowPrefill | null> {
  const doc = await findConversationFor(email, conversationId);
  if (!doc || doc.clientEmail !== email) return null;
  const deal = toDealState(doc.deal);
  if (!deal || !isDealAgreed(deal)) return null;
  const current = currentProposal(deal);
  if (!current) return null;

  return {
    conversationId: doc._id.toHexString(),
    title: current.title,
    description: current.description,
    budget: current.budget,
    milestones: current.milestones.map((milestone) => ({
      title: milestone.title,
      description: milestone.description,
      amount: milestone.amount,
      deadline: milestone.deadline,
    })),
    freelancerWallet: doc.freelancerWallet,
    alreadyLinked: Boolean(deal.escrow),
    linkedEscrowId: deal.escrow?.escrowId ?? null,
  };
}

/**
 * Copies a saved client profile onto existing requests and threads so a name or
 * photo change shows up everywhere without rewriting history.
 */
export async function syncClientIdentity(input: {
  email: string;
  username: string;
  fullName: string;
  avatarUrl: string;
}) {
  const db = await getDb();
  const fields = {
    clientName: input.fullName,
    clientUsername: input.username,
    clientAvatarUrl: input.avatarUrl,
  } as const;
  await Promise.all([
    db.collection(REQUESTS).updateMany({ clientEmail: input.email }, { $set: fields }),
    db
      .collection(CONVERSATIONS)
      .updateMany({ clientEmail: input.email }, { $set: fields }),
  ]);
}

function isDuplicateKey(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
}
