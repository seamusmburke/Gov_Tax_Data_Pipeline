/** Model: all MongoDB queries for the jurisdictions collection. */
import { COLLECTION, getDb } from "../db.js";

function col() {
  return getDb().collection(COLLECTION);
}

/** List jurisdictions, optionally filtered by type and combined-rate range. */
export async function list({ type, min, max } = {}) {
  const filter = {};
  if (type) filter.type = type;
  if (min !== undefined || max !== undefined) {
    filter["rates.combined"] = {};
    if (min !== undefined) filter["rates.combined"].$gte = min;
    if (max !== undefined) filter["rates.combined"].$lte = max;
  }
  return col().find(filter).sort({ name: 1 }).toArray();
}

/** One jurisdiction by its 4-digit reporting code (_id). */
export async function byCode(code) {
  return col().findOne({ _id: code });
}

/** Jurisdictions whose parent_code matches (e.g., cities within a county). */
export async function childrenOf(code) {
  return col().find({ parent_code: code }).sort({ name: 1 }).toArray();
}

/** Text search on the name index (the lookup endpoint from db.js). */
export async function lookup(name) {
  return col()
    .find({ $text: { $search: name } }, { projection: { score: { $meta: "textScore" } } })
    .sort({ score: { $meta: "textScore" } })
    .toArray();
}
