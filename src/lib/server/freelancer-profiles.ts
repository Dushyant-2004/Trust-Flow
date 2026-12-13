import type { Filter } from "mongodb";
import type {
  FreelanceRateType,
  FreelancerProfile,
  FreelancerProfileInput,
} from "@/lib/freelancer-profile";
import {
  DIRECTORY_PAGE_SIZE,
  escapeRegex,
  type DirectoryFreelancer,
  type DirectoryQueryParams,
} from "@/lib/freelancer-directory";
import { getDb } from "@/lib/server/mongo";

/**
 * One profile per verified account. `_id` is the session email, so the profile
 * cannot be created for an email the caller does not control. The wallet is
 * always copied from the session, never from the request body.
 */
type FreelancerProfileDoc = {
  _id: string;
  username: string;
  /** Lowercased once so a unique index makes usernames case-insensitive. */
  usernameLower: string;
  avatarUrl: string;
  title: string;
  skills: string[];
  bio: string;
  rateType: FreelanceRateType;
  rateAmount: number;
  portfolioUrl: string;
  githubUrl: string;
  wallet: string;
  createdAt: Date;
  updatedAt: Date;
};

export type StoredFreelancerProfile = FreelancerProfile & {
  email: string;
  wallet: string;
  createdAt: string;
  updatedAt: string;
};

const COLLECTION = "freelancer_profiles";

function toStoredProfile(doc: FreelancerProfileDoc): StoredFreelancerProfile {
  return {
    email: doc._id,
    wallet: doc.wallet,
    username: doc.username,
    avatarUrl: doc.avatarUrl,
    title: doc.title,
    skills: doc.skills,
    bio: doc.bio,
    rateType: doc.rateType,
    rateAmount: doc.rateAmount,
    portfolioUrl: doc.portfolioUrl,
    githubUrl: doc.githubUrl,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export async function getFreelancerProfile(
  email: string,
): Promise<StoredFreelancerProfile | null> {
  const db = await getDb();
  const doc = await db
    .collection<FreelancerProfileDoc>(COLLECTION)
    .findOne({ _id: email });
  return doc ? toStoredProfile(doc) : null;
}

/**
 * Fields a public directory view may see. `_id` (the email), `usernameLower`,
 * and the wallet address stay in the database; the wallet is read only to
 * derive `walletVerified`.
 */
const PUBLIC_PROJECTION = {
  username: 1,
  avatarUrl: 1,
  title: 1,
  skills: 1,
  bio: 1,
  rateType: 1,
  rateAmount: 1,
  portfolioUrl: 1,
  githubUrl: 1,
  wallet: 1,
} as const;

type PublicProfileDoc = Pick<
  FreelancerProfileDoc,
  keyof typeof PUBLIC_PROJECTION
>;

function toDirectoryProfile(doc: PublicProfileDoc): DirectoryFreelancer {
  return {
    username: doc.username,
    avatarUrl: doc.avatarUrl,
    title: doc.title,
    skills: doc.skills,
    bio: doc.bio,
    rateType: doc.rateType,
    rateAmount: doc.rateAmount,
    portfolioUrl: doc.portfolioUrl,
    githubUrl: doc.githubUrl,
    // Profiles can only be saved from a wallet-verified session, so a stored
    // wallet is the server-side proof the badge claims.
    walletVerified: Boolean(doc.wallet),
  };
}

/** Builds the Mongo filter for already-validated directory parameters. */
function directoryFilter(
  params: DirectoryQueryParams,
): Filter<FreelancerProfileDoc> {
  const clauses: Filter<FreelancerProfileDoc>[] = [];

  if (params.q) {
    const pattern = escapeRegex(params.q);
    clauses.push({
      $or: [
        { username: { $regex: pattern, $options: "i" } },
        { title: { $regex: pattern, $options: "i" } },
      ],
    });
  }
  if (params.skill) {
    clauses.push({
      skills: { $regex: `^${escapeRegex(params.skill)}$`, $options: "i" },
    });
  }
  if (params.rateType) {
    clauses.push({ rateType: params.rateType });
  }
  if (params.rateMax !== undefined) {
    clauses.push({ rateAmount: { $lte: params.rateMax } });
  }

  return clauses.length > 0 ? { $and: clauses } : {};
}

export type DirectoryPage = {
  items: DirectoryFreelancer[];
  total: number;
  page: number;
  pageSize: number;
};

/** One page of public profiles. The email and wallet never leave the server. */
export async function listFreelancerDirectory(
  params: DirectoryQueryParams,
): Promise<DirectoryPage> {
  const db = await getDb();
  const collection = db.collection<FreelancerProfileDoc>(COLLECTION);
  const filter = directoryFilter(params);

  const total = await collection.countDocuments(filter);
  // Keep a shared link with an out-of-range page on the last real page.
  const page = Math.min(
    params.page,
    Math.max(1, Math.ceil(total / DIRECTORY_PAGE_SIZE)),
  );
  const docs = await collection
    .find(filter, { projection: PUBLIC_PROJECTION })
    .sort({ updatedAt: -1 })
    .skip((page - 1) * DIRECTORY_PAGE_SIZE)
    .limit(DIRECTORY_PAGE_SIZE)
    .toArray();

  return {
    items: docs.map(toDirectoryProfile),
    total,
    page,
    pageSize: DIRECTORY_PAGE_SIZE,
  };
}

/** Case-insensitive public lookup by the unique `usernameLower` index. */
export async function getPublicFreelancerProfile(
  username: string,
): Promise<DirectoryFreelancer | null> {
  const normalized = username.trim().toLowerCase();
  if (!normalized) return null;

  const db = await getDb();
  const doc = await db
    .collection<FreelancerProfileDoc>(COLLECTION)
    .findOne({ usernameLower: normalized }, { projection: PUBLIC_PROJECTION });
  return doc ? toDirectoryProfile(doc) : null;
}

/**
 * Server-only identity for an invitation target. The email is the profile `_id`
 * and the wallet was copied from a wallet-verified session at save time.
 */
export type FreelancerIdentity = {
  email: string;
  username: string;
  wallet: string;
};

export async function getFreelancerIdentityByUsername(
  username: string,
): Promise<FreelancerIdentity | null> {
  const normalized = username.trim().toLowerCase();
  if (!normalized) return null;

  const db = await getDb();
  const doc = await db
    .collection<FreelancerProfileDoc>(COLLECTION)
    .findOne(
      { usernameLower: normalized },
      { projection: { _id: 1, username: 1, wallet: 1 } },
    );
  return doc
    ? { email: doc._id, username: doc.username, wallet: doc.wallet }
    : null;
}

export type SaveProfileResult =
  | { ok: true; profile: StoredFreelancerProfile }
  | { ok: false; status: 409; error: string };

/** Creates or replaces the profile for the session email and wallet. */
export async function saveFreelancerProfile(input: {
  email: string;
  wallet: string;
  profile: FreelancerProfileInput;
}): Promise<SaveProfileResult> {
  const db = await getDb();
  const now = new Date();
  const collection = db.collection<FreelancerProfileDoc>(COLLECTION);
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

  try {
    const doc = await collection.findOneAndUpdate(
      { _id: input.email },
      {
        $set: {
          username: input.profile.username,
          usernameLower,
          avatarUrl: input.profile.avatarUrl,
          title: input.profile.title,
          skills: input.profile.skills,
          bio: input.profile.bio,
          rateType: input.profile.rateType,
          rateAmount: input.profile.rateAmount,
          portfolioUrl: input.profile.portfolioUrl,
          githubUrl: input.profile.githubUrl,
          wallet: input.wallet,
          updatedAt: now,
        },
        $setOnInsert: { createdAt: now },
      },
      { upsert: true, returnDocument: "after" },
    );

    if (!doc) throw new Error("Profile upsert returned no document.");
    return { ok: true, profile: toStoredProfile(doc) };
  } catch (error) {
    // The index is the real guard; the pre-check above only gives a nicer race.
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
