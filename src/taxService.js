/**
 * taxService: all database query functions, standalone from Express.
 *
 * Every function here can be called from the REST controllers, the MCP
 * tools, or a plain `node` script — nothing in this file knows about HTTP.
 */
import { BEVERAGE_COLLECTION, COLLECTION, getDb } from "./db.js";

function jurisdictions() {
  return getDb().collection(COLLECTION);
}

function beverageRules() {
  return getDb().collection(BEVERAGE_COLLECTION);
}

/** List jurisdictions, optionally filtered by type and combined-rate range. */
export async function listJurisdictions({ type, min, max } = {}) {
  const filter = {};
  if (type) filter.type = type;
  if (min !== undefined || max !== undefined) {
    filter["rates.combined"] = {};
    if (min !== undefined) filter["rates.combined"].$gte = min;
    if (max !== undefined) filter["rates.combined"].$lte = max;
  }
  return jurisdictions().find(filter).sort({ name: 1 }).toArray();
}

/** One jurisdiction by its 4-digit reporting code (_id). */
export async function getJurisdiction(code) {
  return jurisdictions().findOne({ _id: code });
}

/** Jurisdictions whose parent_code matches (e.g., cities within a county). */
export async function childrenOf(code) {
  return jurisdictions().find({ parent_code: code }).sort({ name: 1 }).toArray();
}

/** Text search jurisdictions by name, best matches first. */
export async function searchJurisdictions(name) {
  return jurisdictions()
    .find({ $text: { $search: name } }, { projection: { score: { $meta: "textScore" } } })
    .sort({ score: { $meta: "textScore" } })
    .toArray();
}

/**
 * Resolve a user-supplied jurisdiction (a 4-digit code or a name like
 * "albany" / "New York City") to a single document, or null.
 */
export async function findJurisdiction(codeOrName) {
  const q = String(codeOrName).trim();
  if (/^\d{4}$/.test(q)) return getJurisdiction(q);

  const matches = await searchJurisdictions(q);
  if (matches.length > 0) return matches[0];
  // Fallback for partial names text search misses (e.g., "Westch")
  const prefix = { $regex: `^${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, $options: "i" };
  return jurisdictions().findOne({ $or: [{ name: prefix }, { aliases: prefix }] });
}

/**
 * Match a free-form product name ("sparkling apple cider") to a beverage
 * rule from TB-ST-65. Returns { rule, alternates } — rule is null when
 * nothing matches.
 */
export async function checkExemption(product) {
  const matches = await beverageRules()
    .find(
      { $text: { $search: String(product) } },
      { projection: { score: { $meta: "textScore" } } }
    )
    .sort({ score: { $meta: "textScore" } })
    .limit(3)
    .toArray();
  return { rule: matches[0] ?? null, alternates: matches.slice(1) };
}

/**
 * The end-to-end lookup behind the acceptance criteria: the sales tax
 * treatment of a food/beverage product in a given NY jurisdiction,
 * optionally applied to a price.
 */
export async function lookupProductTax({ product, jurisdiction, price }) {
  const [{ rule, alternates }, juris] = await Promise.all([
    checkExemption(product),
    findJurisdiction(jurisdiction),
  ]);

  if (!juris) return { error: `No NY jurisdiction matched '${jurisdiction}'` };
  if (!rule) {
    return {
      error: `No TB-ST-65 beverage rule matched '${product}'`,
      jurisdiction: summarizeJurisdiction(juris),
    };
  }

  const appliedRate = rule.taxable ? juris.rates.combined : 0;
  const result = {
    product: {
      query: product,
      category: rule.name,
      taxable: rule.taxable,
      conditions: rule.conditions,
      source: rule.source.document,
    },
    jurisdiction: summarizeJurisdiction(juris),
    applied_rate_percent: appliedRate,
    alternate_categories: alternates.map((a) => a.name),
  };

  if (price !== undefined && price !== null) {
    const tax = Math.round(price * appliedRate) / 100;
    result.price = { subtotal: price, tax, total: Math.round((price + tax) * 100) / 100 };
  }
  return result;
}

function summarizeJurisdiction(j) {
  return { code: j._id, name: j.name, type: j.type, rates: j.rates };
}
