import re
from fractions import Fraction
import pdfplumber
import pandas as pd

# Map Unicode fraction characters to their decimal values
UNICODE_FRACTIONS = {
    "⅛": 0.125,
    "¼": 0.25,
    "⅜": 0.375,
    "½": 0.5,
    "⅝": 0.625,
    "¾": 0.75,
    "⅞": 0.875,
}


def parse_rate(rate_str):
    """Convert strings like '8⅜', '8 3/8', or '8.875%' into a clean float."""
    if not rate_str:
        return None

    # Remove footnotes (*), percent signs, and extra whitespace/newlines
    cleaned = re.sub(r"[*%]", "", str(rate_str)).strip()
    cleaned = " ".join(cleaned.split())

    # 1. Handle Unicode fractions (e.g., "8⅜" -> 8 + 0.375)
    for sym, val in UNICODE_FRACTIONS.items():
        if sym in cleaned:
            whole = cleaned.replace(sym, "").strip()
            return (float(whole) if whole else 0.0) + val

    # 2. Handle standard fractions (e.g., "8 3/8" -> 8.375)
    if "/" in cleaned:
        parts = cleaned.split()
        if len(parts) == 2:
            return float(parts[0]) + float(Fraction(parts[1]))
        return float(Fraction(cleaned))

    # 3. Handle standard numbers (e.g., "8" or "8.5")
    try:
        return float(cleaned)
    except ValueError:
        return None


def extract_and_clean_pdf(pdf_path, output_csv):
    records = []
    nyc_aliases = []

    with pdfplumber.open(pdf_path) as pdf:
        for page in pdf.pages:
            table = page.extract_table()
            if not table:
                continue

            # Read each of the three 3-column sections (0:3, 3:6, 6:9) top to bottom
            for col in (0, 3, 6):
                pending_cities = []

                for row in table:
                    if not row or len(row) < col + 3:
                        continue

                    jurisdiction, raw_rate, code = row[col : col + 3]

                    if jurisdiction:
                        lines = [
                            " ".join(line.replace("*", "").split())
                            for line in jurisdiction.splitlines()
                            if line.strip()
                        ]
                        if not lines or "County or" in lines[0] or "Jurisdiction" in lines[0]:
                            continue

                        if "see New York City" in lines[0]:
                            nyc_aliases.append(lines[0].split(" – see New York City")[0].strip())
                            continue

                        name = lines[0]
                        if len(lines) > 1:
                            pending_cities = lines[1:]
                            if name.endswith("except"):
                                name = f"{name} {', '.join(pending_cities)}"
                    elif pending_cities:
                        # Merged city rows appear below the county with an empty name cell
                        name = pending_cities.pop(0)
                    else:
                        continue

                    rate = parse_rate(raw_rate)
                    if rate is None:
                        continue

                    records.append({
                        "jurisdiction": name,
                        "tax_rate": rate,
                        "reporting_code": code.strip() if code else "",
                    })

    # Copy New York City's rate and reporting code to the borough alias rows
    nyc = next((r for r in records if r["jurisdiction"] == "New York City"), None)
    if nyc:
        for alias in nyc_aliases:
            records.append({
                "jurisdiction": alias,
                "tax_rate": nyc["tax_rate"],
                "reporting_code": nyc["reporting_code"],
            })

    df = pd.DataFrame(records)
    df.to_csv(output_csv, index=False)
    print(f"Extracted {len(df)} jurisdictions to {output_csv}\n")
    print(df.head(10))


if __name__ == "__main__":
    extract_and_clean_pdf("data/pub718.pdf", "data/raw_tax_rates.csv")
