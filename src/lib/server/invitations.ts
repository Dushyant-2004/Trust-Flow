import { ObjectId } from "mongodb";
import {
  INVITATION_CURRENCY,
  canTransitionInvitation,
  invitationActionRole,
  isInvitationAction,
  type InvitationAction,
  type InvitationCurrency,
  type InvitationInput,
  type InvitationMilestone,
  type InvitationStatus,
} from "@/lib/invitation";
import type { DbRole } from "@/lib/server/roles";
import { getFreelancerIdentityByUsername } from "@/lib/server/freelancer-profiles";
import { getDb } from "@/lib/server/mongo";

const COLLECTION = "invitations";
const OBJECT_ID_PATTERN = /^[0-9a-f]{24}$/i;

/**
 * An off-chain proposal from a client to a freelancer. Emails and wallets are
 * copied from verified server-side sessions/profiles, never from request input.
 */
type InvitationDoc = {
  _id: ObjectId;
  clientEmail: string;
  clientWallet: string;
  freelancerEmail: string;
  freelancerWallet: string;
  freelancerUsername: string;
  title: string;
  /** Lowercased title, used for the pending-duplicate unique index. */
  titleLower: string;
  description: string;
  budget: string;
  currency: InvitationCurrency;
  deadline: string;
  milestones: InvitationMilestone[];
  milestoneCount: number;
  status: InvitationStatus;
  createdAt: Date;
  updatedAt: Date;
};

/** Public list projection: no emails, wallets, or full milestone bodies. */
const LIST_PROJECTION = {
  title: 1,
  freelancerUsername: 1,
  budget: 1,
  currency: 1,
  deadline: 1,
  milestoneCount: 1,
  status: 1,
  createdAt: 1,
  updatedAt: 1,
} as const;

export type InvitationSummary = {
  id: string;
  title: string;
  freelancerUsername: string;
  budget: string;
  currency: InvitationCurrency;
  deadline: string;
  milestoneCount: number;
  status: InvitationStatus;
  createdAt: string;
  updatedAt: string;
};

export type InvitationDetail = InvitationSummary & {
  description: string;
  milestones: InvitationMilestone[];
  clientWallet: string;
  freelancerWallet: string;
};

function toSummary(doc: InvitationDoc): InvitationSummary {
  return {
    id: doc._id.toHexString(),
    title: doc.title,
    freelancerUsername: doc.freelancerUsername,
    budget: doc.budget,
    currency: doc.currency,
    deadline: doc.deadline,
    milestoneCount: doc.milestoneCount,
    status: doc.status,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

function toDetail(doc: InvitationDoc): InvitationDetail {
  return {
    ...toSummary(doc),
    description: doc.description,
    milestones: doc.milestones,
    clientWallet: doc.clientWallet,
    freelancerWallet: doc.freelancerWallet,
  };
}

export type CreateInvitationResult =
  | { ok: true; invitation: InvitationDetail }
  | { ok: false; status: number; error: string };

/** Creates a Pending invitation for a known freelancer profile. */
export async function createInvitation(input: {
  clientEmail: string;
  clientWallet: string;
  invitation: InvitationInput;
}): Promise<CreateInvitationResult> {
  const freelancer = await getFreelancerIdentityByUsername(
    input.invitation.freelancerUsername,
  );
  if (!freelancer) {
    return {
      ok: false,
      status: 404,
      error: "That freelancer profile could not be found.",
    };
  }
  if (
    freelancer.email === input.clientEmail ||
    freelancer.wallet.toLowerCase() === input.clientWallet.toLowerCase()
  ) {
    return { ok: false, status: 400, error: "You cannot invite yourself." };
  }
  if (!freelancer.wallet) {
    return {
      ok: false,
      status: 409,
      error: "This freelancer has not verified a wallet yet.",
    };
  }

  const db = await getDb();
  const collection = db.collection<InvitationDoc>(COLLECTION);
  const titleLower = input.invitation.title.toLowerCase();
  const duplicate = await collection.findOne(
    {
      clientEmail: input.clientEmail,
      freelancerEmail: freelancer.email,
      titleLower,
      status: "pending",
    },
    { projection: { _id: 1 } },
  );
  if (duplicate) {
    return {
      ok: false,
      status: 409,
      error:
        "You already have a pending invitation for this project with this freelancer.",
    };
  }

  const now = new Date();
  const doc: InvitationDoc = {
    _id: new ObjectId(),
    clientEmail: input.clientEmail,
    clientWallet: input.clientWallet,
    freelancerEmail: freelancer.email,
    freelancerWallet: freelancer.wallet,
    freelancerUsername: freelancer.username,
    title: input.invitation.title,
    titleLower,
    description: input.invitation.description,
    budget: input.invitation.budget,
    currency: INVITATION_CURRENCY,
    deadline: input.invitation.deadline,
    milestones: input.invitation.milestones,
    milestoneCount: input.invitation.milestones.length,
    status: "pending",
    createdAt: now,
    updatedAt: now,
  };

  try {
    await collection.insertOne(doc);
  } catch (error) {
    // The partial unique index is the race-proof guard; the check above only
    // gives a friendlier message on the common path.
    if (isDuplicateKey(error)) {
      return {
        ok: false,
        status: 409,
        error:
          "You already have a pending invitation for this project with this freelancer.",
      };
    }
    throw error;
  }

  return { ok: true, invitation: toDetail(doc) };
}

export async function listClientInvitations(
  clientEmail: string,
): Promise<InvitationSummary[]> {
  const db = await getDb();
  const docs = await db
    .collection<InvitationDoc>(COLLECTION)
    .find({ clientEmail }, { projection: LIST_PROJECTION })
    .sort({ updatedAt: -1 })
    .limit(200)
    .toArray();
  return docs.map(toSummary);
}

export async function listFreelancerInvitations(
  freelancerEmail: string,
): Promise<InvitationSummary[]> {
  const db = await getDb();
  const docs = await db
    .collection<InvitationDoc>(COLLECTION)
    .find({ freelancerEmail }, { projection: LIST_PROJECTION })
    .sort({ updatedAt: -1 })
    .limit(200)
    .toArray();
  return docs.map(toSummary);
}

/** Returns the invitation only when `email` is one of its two participants. */
export async function getInvitationForParticipant(
  email: string,
  id: string,
): Promise<InvitationDetail | null> {
  if (!OBJECT_ID_PATTERN.test(id)) return null;

  const db = await getDb();
  const doc = await db
    .collection<InvitationDoc>(COLLECTION)
    .findOne({
      _id: new ObjectId(id),
      $or: [{ clientEmail: email }, { freelancerEmail: email }],
    });
  return doc ? toDetail(doc) : null;
}

export type TransitionInvitationResult =
  | { ok: true; invitation: InvitationDetail }
  | { ok: false; status: number; error: string };

const TARGET_STATUS: Record<InvitationAction, InvitationStatus> = {
  accept: "accepted",
  reject: "rejected",
  cancel: "cancelled",
};

/**
 * Accept/reject (freelancer) or cancel (client). Ownership, role and the
 * Pending-only rule are enforced here, and the update filter repeats the
 * status/owner check so two concurrent requests cannot both win.
 */
export async function transitionInvitation(input: {
  id: string;
  email: string;
  role: DbRole;
  action: InvitationAction;
}): Promise<TransitionInvitationResult> {
  if (!isInvitationAction(input.action)) {
    return { ok: false, status: 400, error: "Unknown invitation action." };
  }
  if (invitationActionRole(input.action) !== input.role) {
    return {
      ok: false,
      status: 403,
      error: "This action is not available to your account.",
    };
  }
  if (!OBJECT_ID_PATTERN.test(input.id)) {
    return { ok: false, status: 404, error: "Invitation not found." };
  }

  const db = await getDb();
  const collection = db.collection<InvitationDoc>(COLLECTION);
  const invitationId = new ObjectId(input.id);
  const doc = await collection.findOne({ _id: invitationId });
  if (!doc) {
    return { ok: false, status: 404, error: "Invitation not found." };
  }

  const ownerField = input.role === "client" ? "clientEmail" : "freelancerEmail";
  if (doc[ownerField] !== input.email) {
    return {
      ok: false,
      status: 403,
      error: "You do not have access to this invitation.",
    };
  }
  if (!canTransitionInvitation(doc.status)) {
    return {
      ok: false,
      status: 409,
      error: `This invitation is already ${doc.status}.`,
    };
  }

  const updated = await collection.findOneAndUpdate(
    {
      _id: invitationId,
      status: "pending",
      [ownerField]: input.email,
    },
    { $set: { status: TARGET_STATUS[input.action], updatedAt: new Date() } },
    { returnDocument: "after" },
  );
  if (!updated) {
    return {
      ok: false,
      status: 409,
      error:
        "This invitation changed while you were acting on it. Reload and try again.",
    };
  }

  return { ok: true, invitation: toDetail(updated) };
}

function isDuplicateKey(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
}
