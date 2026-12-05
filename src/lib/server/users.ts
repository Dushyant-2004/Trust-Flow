import { getDb } from "@/lib/server/mongo";
import type { DbRole } from "@/lib/server/roles";

type UserDoc = {
  /** Normalized email address: one profile per verified account. */
  _id: string;
  emailVerifiedAt: Date;
  roles: DbRole[];
  wallet?: string;
  walletVerifiedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
};

/** Creates the profile on first verification, or refreshes it on return. */
export async function markEmailVerified(email: string, role: DbRole) {
  const now = new Date();
  const db = await getDb();
  await db.collection<UserDoc>("users").updateOne(
    { _id: email },
    {
      $set: { emailVerifiedAt: now, updatedAt: now },
      $setOnInsert: { createdAt: now },
      $addToSet: { roles: role },
    },
    { upsert: true },
  );
}

/** The email that already owns this wallet, if any. */
export async function findWalletOwner(address: string) {
  const db = await getDb();
  return db
    .collection<UserDoc>("users")
    .findOne({ wallet: address }, { projection: { _id: 1 } });
}

/** Binds the verified wallet to the profile. A unique index prevents sharing. */
export async function linkWallet(email: string, address: string) {
  const db = await getDb();
  await db.collection<UserDoc>("users").updateOne(
    { _id: email },
    {
      $set: {
        wallet: address,
        walletVerifiedAt: new Date(),
        updatedAt: new Date(),
      },
    },
  );
}

export function isDuplicateWallet(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
}
