import { MongoClient, type Collection } from "mongodb";
import type { EscrowMetadata } from "@/lib/escrow-metadata";

/** `_id` is the projectRef: unique and indexed for free, no extra index needed. */
export type BriefDocument = {
  _id: string;
  metadata: EscrowMetadata;
  createdAt: Date;
  updatedAt: Date;
};

/**
 * One client per process. Serverless/dev HMR re-imports modules, so the promise
 * is cached on `globalThis` to stop a new connection pool per reload.
 */
const cache = globalThis as typeof globalThis & {
  __trustflowMongoClient?: Promise<MongoClient>;
};

function getClient() {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    throw new Error("MONGODB_URI is not configured.");
  }
  cache.__trustflowMongoClient ??= new MongoClient(uri, {
    // Fail fast: a request should not hang on an unreachable cluster.
    serverSelectionTimeoutMS: 5_000,
  }).connect();
  return cache.__trustflowMongoClient;
}

export async function getBriefCollection(): Promise<Collection<BriefDocument>> {
  const client = await getClient();
  const dbName = process.env.MONGODB_DB?.trim() || "trustflow";
  return client.db(dbName).collection<BriefDocument>("briefs");
}
