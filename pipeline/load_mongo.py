"""Stage 4: load jurisdiction rows from the extracted CSV into MongoDB.

Idempotent: each jurisdiction's reporting code is its _id, so re-running
updates documents in place instead of creating duplicates.

Usage:
    python -m pipeline.load_mongo raw_tax_rates.csv --dry-run   # print, no DB
    python -m pipeline.load_mongo raw_tax_rates.csv             # write to Mongo
"""
import argparse
import json
import re
from datetime import datetime, timezone

import pandas as pd
from pymongo import UpdateOne

from pipeline.db import COLLECTION, ensure_indexes, get_db

STATE_RATE = 4.0
MCTD_RATE = 0.375  # 3/8% Metropolitan Commuter Transportation District surcharge
SOURCE = {
    "document": "Publication 718",
    "url": "https://www.tax.ny.gov/pdf/publications/sales/pub718.pdf",
}


def clean_name(raw: str) -> tuple[str, bool]:
    """'*Westchester – except *Mount Vernon (city) ...' -> ('Westchester', True)."""
    raw = raw.strip()
    mctd = raw.startswith("*")
    name = re.split(r"\s+[–-]\s+except\b", raw)[0]  # drop the "– except ..." tail
    name = name.replace("*", "").strip()
    return name, mctd


def classify(name: str) -> str:
    if name == "New York State only":
        return "state"
    if name.endswith("(city)") or name == "New York City":
        return "city"
    return "county"


def to_document(row: dict, retrieved_at: str) -> dict:
    name, mctd = clean_name(row["jurisdiction"])
    jtype = classify(name)
    combined = float(row["tax_rate"])
    mctd_rate = MCTD_RATE if mctd else 0.0
    local = 0.0 if jtype == "state" else round(combined - STATE_RATE - mctd_rate, 4)
    parent = row.get("parent_code")

    return {
        "_id": row["reporting_code"],
        "name": re.sub(r"\s*\(city\)$", "", name),
        "type": jtype,
        "parent_code": parent if isinstance(parent, str) and parent else None,
        "mctd": mctd,
        "rates": {
            "combined": combined,
            "state": STATE_RATE,
            "local": local,
            "mctd": mctd_rate,
        },
        "source": {**SOURCE, "retrieved_at": retrieved_at},
    }


def validate(doc: dict) -> list[str]:
    """Return a list of problems (empty list = valid)."""
    errors = []
    r = doc["rates"]
    if not re.fullmatch(r"\d{4}", doc["_id"]):
        errors.append(f"bad reporting code {doc['_id']!r}")
    if not 4.0 <= r["combined"] <= 9.0:
        errors.append(f"combined rate {r['combined']} outside 4–9%")
    if r["local"] < 0:
        errors.append(f"negative local rate {r['local']}")
    if abs(r["state"] + r["local"] + r["mctd"] - r["combined"]) > 1e-9:
        errors.append("state + local + mctd != combined")
    return errors


def build_documents(csv_path: str) -> list[dict]:
    # dtype=str keeps leading zeros: "0021" would otherwise become 21
    df = pd.read_csv(csv_path, dtype={"reporting_code": str, "parent_code": str})
    retrieved_at = datetime.now(timezone.utc).isoformat(timespec="seconds")
    docs, bad = [], []
    for row in df.to_dict("records"):
        doc = to_document(row, retrieved_at)
        errors = validate(doc)
        if errors:
            bad.append((row["jurisdiction"], errors))
        else:
            docs.append(doc)

    ids = [d["_id"] for d in docs]
    if len(ids) != len(set(ids)):
        raise ValueError("Duplicate reporting codes in input")
    for name, errors in bad:
        print(f"SKIPPED {name}: {'; '.join(errors)}")
    return docs


def load(docs: list[dict]) -> None:
    db = get_db()
    now = datetime.now(timezone.utc)
    ops = [
        UpdateOne(
            {"_id": d["_id"]},
            {"$set": {**{k: v for k, v in d.items() if k != "_id"}, "updated_at": now},
             "$setOnInsert": {"created_at": now}},
            upsert=True,
        )
        for d in docs
    ]
    result = db[COLLECTION].bulk_write(ops, ordered=False)
    ensure_indexes(db)
    print(f"Inserted {result.upserted_count}, updated {result.modified_count}, "
          f"total in collection: {db[COLLECTION].count_documents({})}")


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("csv_path", nargs="?", default="data/raw_tax_rates.csv")
    parser.add_argument("--dry-run", action="store_true", help="print documents, skip DB")
    args = parser.parse_args()

    docs = build_documents(args.csv_path)
    print(f"{len(docs)} valid documents")
    if args.dry_run:
        print(json.dumps(docs[:3], indent=2))
    else:
        load(docs)


if __name__ == "__main__":
    main()
