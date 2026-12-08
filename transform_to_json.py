import json
import pandas as pd


def normalize_jurisdiction(name):
    """Produce a clean lowercase lookup key without footnote markers."""
    return " ".join(str(name).replace("*", "").split()).lower()


def csv_to_seed_json(input_csv, output_json):
    df = pd.read_csv(input_csv, dtype={"reporting_code": str})
    df["reporting_code"] = df["reporting_code"].fillna("")
    records = []

    for _, row in df.iterrows():
        jurisdiction = " ".join(str(row["jurisdiction"]).replace("*", "").split())
        rate_pct = float(row["tax_rate"])
        reporting_code = str(row["reporting_code"]).strip()

        records.append({
            "jurisdiction": jurisdiction,
            "jurisdiction_normalized": normalize_jurisdiction(jurisdiction),
            "state": "NY",
            "tax_rate_percent": rate_pct,
            "tax_rate_decimal": round(rate_pct / 100, 6),
            "reporting_code": reporting_code,
            "source": "NY Pub 718",
        })

    with open(output_json, "w", encoding="utf-8") as f:
        json.dump(records, f, indent=2)

    print(f"Generated {len(records)} records in {output_json}")


if __name__ == "__main__":
    csv_to_seed_json("data/raw_tax_rates.csv", "data/tax_rates.json")
