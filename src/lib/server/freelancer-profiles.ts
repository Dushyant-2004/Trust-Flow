import type {
  FreelanceRateType,
  FreelancerProfile,
  FreelancerProfileInput,
} from "@/lib/freelancer-profile";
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
