/**
 * MongoDB connection helper.
 *
 * Reads MONGODB_URI and MONGODB_DB from .env (never commit .env).
 * Run `npm run db:test` to test your connection.
 */
import "dotenv/config";
import { MongoClient } from "mongodb";
import { pathToFileURL } from "node:url";

export const COLLECTION = "jurisdictions";
export const BEVERAGE_COLLECTION = "beverage_rules";

let client = null;

/** One shared client per process (MongoClient keeps its own connection pool). */
export function getClient() {
  if (!client) {
    const uri = process.env.MONGODB_URI;
    if (!uri) {
      throw new Error("MONGODB_URI is not set. Copy .env.example to .env and fill it in.");
    }
    client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
  }
  return client;
}

export function getDb() {
  return getClient().db(process.env.MONGODB_DB || "gov_tax");
}

/** Indexes for the queries the API runs. Safe to call repeatedly. */
export async function ensureIndexes(db = getDb()) {
  const col = db.collection(COLLECTION);
  await col.createIndex({ type: 1 });
  await col.createIndex({ parent_code: 1 });
  await col.createIndex({ "rates.combined": 1 });
  // Jurisdiction lookup by name or alias (e.g. "Brooklyn" -> New York City)
  await col.createIndex({ name: "text", aliases: "text" });

  const bev = db.collection(BEVERAGE_COLLECTION);
  // Product-name matching: weight keyword hits above category-name hits
  await bev.createIndex(
    { keywords: "text", name: "text" },
    { weights: { keywords: 10, name: 3 } }
  );
  await bev.createIndex({ taxable: 1 });
}

// Connection test when run directly (`npm run db:test`)
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const db = getDb();
  await db.command({ ping: 1 });
  console.log(`Connected to MongoDB. Database: ${db.databaseName}`);
  console.log(`Collections: ${(await db.listCollections().toArray()).map((c) => c.name)}`);
  await getClient().close();
}
