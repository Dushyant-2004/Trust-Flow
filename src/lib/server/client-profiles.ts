import type {
  ClientProfile,
  ClientProfileInput,
  PublicClientProfile,
} from "@/lib/client-profile";
import { getDb } from "@/lib/server/mongo";

/**
 * One profile per verified client account. `_id` is the session email, so a
 * profile cannot be created for an address the caller does not control. No
 * wallet is stored here: chat requests already copy it from the session and a
 * public profile never needs it.
 */
type ClientProfileDoc = {
  _id: string;
  username: string;
  /** Lowercased once so a unique index makes usernames case-insensitive. */
  usernameLower: string;
  fullName: string;
  avatarUrl: string;
  title: string;
  bio: string;
  company: string;
  industry: string;
  location: string;
  websiteUrl: string;
  linkedinUrl: string;
  createdAt: Date;
  updatedAt: Date;
};

export type StoredClientProfile = ClientProfile & {
  email: string;
  createdAt: string;
};

const COLLECTION = "client_profiles";

function toStoredProfile(doc: ClientProfileDoc): StoredClientProfile {
  return {
    email: doc._id,
    username: doc.username,
    fullName: doc.fullName,
    avatarUrl: doc.avatarUrl,
    title: doc.title,
    bio: doc.bio,
    company: doc.company,
    industry: doc.industry,
    location: doc.location,
    websiteUrl: doc.websiteUrl,
    linkedinUrl: doc.linkedinUrl,
    updatedAt: doc.updatedAt.toISOString(),
    createdAt: doc.createdAt.toISOString(),
  };
}

/** `_id` is the email, so this is the identity lookup index. */
export async function getClientProfile(
  email: string,
): Promise<StoredClientProfile | null> {
  const db = await getDb();
  const doc = await db.collection<ClientProfileDoc>(COLLECTION).findOne({ _id: email });
  return doc ? toStoredProfile(doc) : null;
}

/** Public fields only; the email, `usernameLower` and timestamps stay in Mongo. */
const PUBLIC_PROJECTION = {
  username: 1,
  fullName: 1,
  avatarUrl: 1,
  title: 1,
  bio: 1,
  company: 1,
  industry: 1,
  location: 1,
  websiteUrl: 1,
  linkedinUrl: 1,
} as const;

type PublicProfileDoc = Pick<ClientProfileDoc, keyof typeof PUBLIC_PROJECTION>;

function toPublicProfile(doc: PublicProfileDoc): PublicClientProfile {
  return {
    username: doc.username,
    fullName: doc.fullName,
    avatarUrl: doc.avatarUrl,
    title: doc.title,
    bio: doc.bio,
    company: doc.company,
    industry: doc.industry,
    location: doc.location,
    websiteUrl: doc.websiteUrl,
    linkedinUrl: doc.linkedinUrl,
  };
}

/** Case-insensitive public lookup by the unique `usernameLower` index. */
export async function getPublicClientProfile(
  username: string,
): Promise<PublicClientProfile | null> {
  const normalized = username.trim().toLowerCase();
  if (!normalized) return null;

  const db = await getDb();
  const doc = await db
    .collection<ClientProfileDoc>(COLLECTION)
    .findOne({ usernameLower: normalized }, { projection: PUBLIC_PROJECTION });
  return doc ? toPublicProfile(doc) : null;
}

/** Compact identity copied onto chat requests and conversations. */
export type ClientIdentity = {
  username: string;
  fullName: string;
  avatarUrl: string;
};

export async function getClientIdentity(
  email: string,
): Promise<ClientIdentity | null> {
  const profile = await getClientProfile(email);
  if (!profile) return null;
  return {
    username: profile.username,
    fullName: profile.fullName,
    avatarUrl: profile.avatarUrl,
  };
}

export type SaveClientProfileResult =
  | { ok: true; profile: StoredClientProfile }
  | { ok: false; status: 409; error: string };

/**
 * Creates or updates the profile for the session email. Optional fields that
 * arrive as `undefined` keep the stored value, so a partial update cannot
 * silently clear a company, link or photo.
 */
export async function saveClientProfile(input: {
  email: string;
  profile: ClientProfileInput;
}): Promise<SaveClientProfileResult> {
  const db = await getDb();
  const now = new Date();
  const collection = db.collection<ClientProfileDoc>(COLLECTION);
  const usernameLower = input.profile.username.toLowerCase();

  const taken = await collection.findOne(
    { usernameLower, _id: { $ne: input.email } },
    { projection: { _id: 1 } },
  );
  if (taken) {
    return {
      ok: false,
      status: 409,
      error: "That TRUSTFLOW username is already taken.",
    };
  }

  const existing = await collection.findOne({ _id: input.email });

  try {
    const doc = await collection.findOneAndUpdate(
      { _id: input.email },
      {
        $set: {
          username: input.profile.username,
          usernameLower,
          fullName: input.profile.fullName,
          title: input.profile.title,
          bio: input.profile.bio,
          avatarUrl: input.profile.avatarUrl ?? existing?.avatarUrl ?? "",
          company: input.profile.company ?? existing?.company ?? "",
          industry: input.profile.industry ?? existing?.industry ?? "",
          location: input.profile.location ?? existing?.location ?? "",
          websiteUrl: input.profile.websiteUrl ?? existing?.websiteUrl ?? "",
          linkedinUrl: input.profile.linkedinUrl ?? existing?.linkedinUrl ?? "",
          updatedAt: now,
        },
        $setOnInsert: { createdAt: now },
      },
      { upsert: true, returnDocument: "after" },
    );

    if (!doc) throw new Error("Profile upsert returned no document.");
    return { ok: true, profile: toStoredProfile(doc) };
  } catch (error) {
    // The unique index is the real guard; the check above only avoids a race.
    if (isDuplicateKey(error)) {
      return {
        ok: false,
        status: 409,
        error: "That TRUSTFLOW username is already taken.",
      };
    }
    throw error;
  }
}

function isDuplicateKey(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
}
