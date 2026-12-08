/** Controller: validate request input, call taxService, shape the response. */
import * as taxService from "../taxService.js";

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
    res.json(await taxService.listJurisdictions({ type, min: minNum, max: maxNum }));
  } catch (err) {
    next(err);
  }
}

export async function lookupRates(req, res, next) {
  try {
    const { name } = req.query;
    if (!name) return res.status(400).json({ error: "name query parameter is required" });
    res.json(await taxService.searchJurisdictions(name));
  } catch (err) {
    next(err);
  }
}

export async function getRate(req, res, next) {
  try {
    const doc = await taxService.getJurisdiction(req.params.code);
    if (!doc) return res.status(404).json({ error: `no jurisdiction with code ${req.params.code}` });
    res.json(doc);
  } catch (err) {
    next(err);
  }
}

export async function getChildren(req, res, next) {
  try {
    res.json(await taxService.childrenOf(req.params.code));
  } catch (err) {
    next(err);
  }
}

/** GET /api/tax?product=...&jurisdiction=...&price=... — the front end's lookup. */
export async function lookupTax(req, res, next) {
  try {
    const { product, jurisdiction, price } = req.query;
    if (!product || !jurisdiction) {
      return res.status(400).json({ error: "product and jurisdiction query parameters are required" });
    }
    const priceNum = price === undefined || price === "" ? undefined : Number(price);
    if (priceNum !== undefined && (Number.isNaN(priceNum) || priceNum <= 0)) {
      return res.status(400).json({ error: "price must be a positive number" });
    }
    const result = await taxService.lookupProductTax({ product, jurisdiction, price: priceNum });
    if (result.error) return res.status(404).json(result);
    res.json(result);
  } catch (err) {
    next(err);
  }
}
