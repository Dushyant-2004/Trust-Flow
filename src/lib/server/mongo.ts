import { MongoClient, type Db } from "mongodb";

/**
 * One client per process. Serverless/dev HMR re-imports modules, so the promise
 * is cached on `globalThis` to stop a new connection pool per reload.
 */
const cache = globalThis as typeof globalThis & {
  __trustflowMongoClient?: Promise<MongoClient>;
  __trustflowIndexes?: Promise<void>;
};

const DB_NAME = process.env.MONGODB_DB?.trim() || "trustflow";

export function isBackendConfigured() {
  return Boolean(process.env.MONGODB_URI?.trim());
}

function getClient() {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    throw new Error("MONGODB_URI is not configured.");
  }
  cache.__trustflowMongoClient ??= new MongoClient(uri, {
    // Fail fast: a request should never hang on an unreachable cluster.
    serverSelectionTimeoutMS: 5_000,
    connectTimeoutMS: 5_000,
    socketTimeoutMS: 15_000,
    maxPoolSize: 5,
    retryWrites: true,
    appName: "trustflow",
  }).connect();
  return cache.__trustflowMongoClient;
}

async function createIndexes(db: Db) {
  await Promise.all([
    // Single-use role challenges expire on their own.
    db.collection("role_nonces").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    // Rate-limit windows are disposable.
    db.collection("rate_limits").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    // Auth sessions and unused OTP codes expire on their own.
    db.collection("sessions").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection("email_otps").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    // One verified profile per wallet, but only once a wallet is linked.
    db.collection("users").createIndex({ wallet: 1 }, { unique: true, sparse: true }),
    // Usernames are unique regardless of casing.
    db
      .collection("freelancer_profiles")
      .createIndex({ usernameLower: 1 }, { unique: true }),
    // Client profiles: `_id` is the verified email, and usernames are unique
    // regardless of casing on the public `/clients/[username]` page.
    db.collection("client_profiles").createIndex({ usernameLower: 1 }, { unique: true }),
    // Chat inboxes, plus one Pending chat request per project title per pair.
    db.collection("chat_requests").createIndex({ clientEmail: 1, updatedAt: -1 }),
    db.collection("chat_requests").createIndex({ freelancerEmail: 1, updatedAt: -1 }),
    db.collection("chat_requests").createIndex(
      { clientEmail: 1, freelancerEmail: 1, titleLower: 1 },
      { unique: true, partialFilterExpression: { status: "pending" } },
    ),
    // One conversation per accepted request; inboxes sort by latest message.
    db
      .collection("conversations")
      .createIndex({ requestId: 1 }, { unique: true }),
    db.collection("conversations").createIndex({ clientEmail: 1, lastMessageAt: -1 }),
    db
      .collection("conversations")
      .createIndex({ freelancerEmail: 1, lastMessageAt: -1 }),
    db
      .collection("conversations")
      .createIndex({ "deal.escrow.escrowId": 1 }, { sparse: true }),
    // Thread pagination and unread marking.
    db.collection("messages").createIndex({ conversationId: 1, createdAt: -1 }),
    db
      .collection("messages")
      .createIndex({ conversationId: 1, senderRole: 1, readAt: 1 }),
  ]);
}

/**
 * Resolves the database and warms up the TTL indexes. Index creation is
 * best-effort: it is cleanup only (expiry is also checked in code), so a
 * permissions or naming quirk must never turn reads into 503s.
 */
export async function getDb(): Promise<Db> {
  const client = await getClient();
  const db = client.db(DB_NAME);

  if (!cache.__trustflowIndexes) {
    cache.__trustflowIndexes = createIndexes(db)
      .catch((error) => {
        console.warn(
          "trustflow: could not ensure TTL indexes —",
          error instanceof Error ? error.message : "unknown error",
        );
      })
      .then(() => undefined);
  }
  await cache.__trustflowIndexes;
  return db;
}
