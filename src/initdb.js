/**
 * Load the extracted datasets into MongoDB: jurisdiction rows from the
 * Publication 718 CSV, and beverage rules from data/beverage_rules.json.
 *
 * Idempotent: each jurisdiction's reporting code is its _id, so re-running
 * updates documents in place instead of creating duplicates.
 *
 * Usage:
 *     npm run initdb -- raw_tax_rates.csv --dry-run   # print, no DB
 *     npm run initdb                                  # write to Mongo
 */
import { readFile } from "node:fs/promises";

import { BEVERAGE_COLLECTION, COLLECTION, ensureIndexes, getClient, getDb } from "./db.js";
import { parseRate } from "./parseRate.js";

const STATE_RATE = 4.0;
const MCTD_RATE = 0.375; // 3/8% Metropolitan Commuter Transportation District surcharge
const SOURCE = {
  document: "Publication 718",
  url: "https://www.tax.ny.gov/pdf/publications/sales/pub718.pdf",
};

/** Minimal CSV parser — the pipeline's CSV has no quoted or embedded commas. */
function parseCsv(text) {
  const lines = text.trim().split(/\r?\n/);
  const headers = lines[0].split(",");
  return lines.slice(1).map((line) => {
    const cells = line.split(",");
    return Object.fromEntries(headers.map((h, i) => [h, cells[i] ?? ""]));
  });
}

/** '*Westchester – except *Mount Vernon (city) ...' -> { name: 'Westchester', mctd: true } */
function cleanName(raw) {
  raw = raw.trim();
  const mctd = raw.startsWith("*");
  let name = raw.split(/\s+[–-]\s+except\b/)[0]; // drop the "– except ..." tail
  name = name.replaceAll("*", "").trim();
  return { name, mctd };
}

function classify(name) {
  if (name === "New York State only") return "state";
  if (name.endsWith("(city)") || name === "New York City") return "city";
  return "county";
}

function toDocument(row, retrievedAt) {
  const { name, mctd } = cleanName(row.jurisdiction);
  const jtype = classify(name);
  const combined = parseRate(row.tax_rate);
  const mctdRate = mctd ? MCTD_RATE : 0.0;
  const local =
    jtype === "state"
      ? 0.0
      : Math.round((combined - STATE_RATE - mctdRate) * 1e4) / 1e4;
  const parent = row.parent_code;

  return {
    _id: row.reporting_code,
    name: name.replace(/\s*\(city\)$/, ""),
    type: jtype,
    parent_code: typeof parent === "string" && parent ? parent : null,
    mctd,
    rates: {
      combined,
      state: STATE_RATE,
      local,
      mctd: mctdRate,
    },
    source: { ...SOURCE, retrieved_at: retrievedAt },
  };
}

/** Return a list of problems (empty list = valid). */
function validate(doc) {
  const errors = [];
  const r = doc.rates;
  if (!/^\d{4}$/.test(doc._id)) errors.push(`bad reporting code '${doc._id}'`);
  if (r.combined === null || r.combined < 4.0 || r.combined > 9.0) {
    errors.push(`combined rate ${r.combined} outside 4-9%`);
  }
  if (r.local < 0) errors.push(`negative local rate ${r.local}`);
  if (Math.abs(r.state + r.local + r.mctd - r.combined) > 1e-9) {
    errors.push("state + local + mctd != combined");
  }
  return errors;
}

export async function buildDocuments(csvPath) {
  const rows = parseCsv(await readFile(csvPath, "utf8"));
  const retrievedAt = new Date().toISOString().replace(/\.\d{3}Z$/, "+00:00");
  const docs = [];
  const bad = [];
  for (const row of rows) {
    const doc = toDocument(row, retrievedAt);
    const errors = validate(doc);
    if (errors.length) bad.push([row.jurisdiction, errors]);
    else docs.push(doc);
  }

  const ids = new Set(docs.map((d) => d._id));
  if (ids.size !== docs.length) throw new Error("Duplicate reporting codes in input");
  for (const [name, errors] of bad) {
    console.log(`SKIPPED ${name}: ${errors.join("; ")}`);
  }
  return docs;
}

async function load(collection, docs) {
  const db = getDb();
  const now = new Date();
  const ops = docs.map(({ _id, ...fields }) => ({
    updateOne: {
      filter: { _id },
      update: {
        $set: { ...fields, updated_at: now },
        $setOnInsert: { created_at: now },
      },
      upsert: true,
    },
  }));
  const result = await db.collection(collection).bulkWrite(ops, { ordered: false });
  const total = await db.collection(collection).countDocuments({});
  console.log(
    `${collection}: inserted ${result.upsertedCount}, updated ${result.modifiedCount}, total: ${total}`
  );
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const csvPath = args.find((a) => !a.startsWith("--")) ?? "raw_tax_rates.csv";

  const docs = await buildDocuments(csvPath);
  console.log(`${docs.length} valid jurisdiction documents`);
  const rules = JSON.parse(await readFile("data/beverage_rules.json", "utf8"));
  console.log(`${rules.length} beverage rules (TB-ST-65)`);

  if (dryRun) {
    console.log(JSON.stringify(docs.slice(0, 3), null, 2));
  } else {
    await load(COLLECTION, docs);
    await load(BEVERAGE_COLLECTION, rules);
    await ensureIndexes(getDb());
    await getClient().close();
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
