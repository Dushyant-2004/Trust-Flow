import type { Collection } from "mongodb";
import type { EscrowMetadata } from "@/lib/escrow-metadata";
import { getDb } from "@/lib/server/mongo";

/** `_id` is the projectRef: unique and indexed for free, no extra index needed. */
export type BriefDocument = {
  _id: string;
  metadata: EscrowMetadata;
  createdAt: Date;
  updatedAt: Date;
};

export async function getBriefCollection(): Promise<Collection<BriefDocument>> {
  const db = await getDb();
  return db.collection<BriefDocument>("briefs");
}
