/** Controller: validate request input, call the model, shape the response. */
import * as jurisdictions from "../models/jurisdictions.js";

const TYPES = new Set(["state", "county", "city"]);

export async function listRates(req, res, next) {
  try {
    const { type, min, max } = req.query;
    if (type && !TYPES.has(type)) {
      return res.status(400).json({ error: `type must be one of: ${[...TYPES].join(", ")}` });
    }
    const minNum = min === undefined ? undefined : Number(min);
    const maxNum = max === undefined ? undefined : Number(max);
    if (minNum !== undefined && Number.isNaN(minNum)) {
      return res.status(400).json({ error: "min must be a number" });
    }
    if (maxNum !== undefined && Number.isNaN(maxNum)) {
      return res.status(400).json({ error: "max must be a number" });
    }
    res.json(await jurisdictions.list({ type, min: minNum, max: maxNum }));
  } catch (err) {
    next(err);
  }
}

export async function lookupRates(req, res, next) {
  try {
    const { name } = req.query;
    if (!name) return res.status(400).json({ error: "name query parameter is required" });
    res.json(await jurisdictions.lookup(name));
  } catch (err) {
    next(err);
  }
}

export async function getRate(req, res, next) {
  try {
    const doc = await jurisdictions.byCode(req.params.code);
    if (!doc) return res.status(404).json({ error: `no jurisdiction with code ${req.params.code}` });
    res.json(doc);
  } catch (err) {
    next(err);
  }
}

export async function getChildren(req, res, next) {
  try {
    res.json(await jurisdictions.childrenOf(req.params.code));
  } catch (err) {
    next(err);
  }
}
