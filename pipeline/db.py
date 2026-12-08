"""MongoDB connection helper.

Reads MONGODB_URI and MONGODB_DB from .env (never commit .env).
Run `python -m pipeline.db` to test your connection.
"""
import os
from functools import lru_cache

from dotenv import load_dotenv
from pymongo import ASCENDING, TEXT, MongoClient

load_dotenv()

COLLECTION = "jurisdictions"


@lru_cache(maxsize=1)
def get_client() -> MongoClient:
    """One shared client per process (MongoClient keeps its own connection pool)."""
    uri = os.getenv("MONGODB_URI")
    if not uri:
        raise RuntimeError("MONGODB_URI is not set. Copy .env.example to .env and fill it in.")
    return MongoClient(uri, serverSelectionTimeoutMS=5000)


def get_db():
    return get_client()[os.getenv("MONGODB_DB", "gov_tax")]


def ensure_indexes(db=None):
    """Indexes for the queries the API will run. Safe to call repeatedly."""
    db = db if db is not None else get_db()
    col = db[COLLECTION]
    col.create_index([("type", ASCENDING)])
    col.create_index([("parent_code", ASCENDING)])
    col.create_index([("rates.combined", ASCENDING)])
    col.create_index([("name", TEXT)])  # enables /api/rates/lookup?name=...


if __name__ == "__main__":
    get_client().admin.command("ping")
    db = get_db()
    print(f"Connected to MongoDB. Database: {db.name}")
    print(f"Collections: {db.list_collection_names()}")
