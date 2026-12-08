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

    with pdfplumber.open(pdf_path) as pdf:
        first_page = pdf.pages[0]
        table = first_page.extract_table()

        for row in table:
            if not row:
                continue

            # Slice the 9-column row into three 3-column chunks: (0:3), (3:6), (6:9)
            for i in range(0, len(row), 3):
                chunk = row[i : i + 3]
                if len(chunk) < 3:
                    continue

                jurisdiction, raw_rate, code = chunk

                # Skip empty cells and repeated header rows
                if not jurisdiction or "Jurisdiction" in jurisdiction:
                    continue

                rate = parse_rate(raw_rate)
                if rate is None:
                    continue

                records.append({
                    "jurisdiction": " ".join(jurisdiction.split()),
                    "tax_rate": rate,
                    "reporting_code": code.strip() if code else "",
                })

    df = pd.DataFrame(records)
    df.to_csv(output_csv, index=False)
    print(f"Extracted {len(df)} jurisdictions to {output_csv}\n")
    print(df.head(10))


if __name__ == "__main__":
    extract_and_clean_pdf("data/pub718.pdf", "data/raw_tax_rates.csv")