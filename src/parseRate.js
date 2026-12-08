/**
 * Rate-string parsing. (JS port of parse_rate in extract_pdf.py)
 *
 * The PDF table extraction itself stays in Python (pdfplumber has no JS
 * equivalent); this module ports the cleaning logic so the loader can
 * handle raw rate strings like "8⅜", "8 3/8", or "8.875%".
 */

// Map Unicode fraction characters to their decimal values
const UNICODE_FRACTIONS = {
  "⅛": 0.125,
  "¼": 0.25,
  "⅜": 0.375,
  "½": 0.5,
  "⅝": 0.625,
  "¾": 0.75,
  "⅞": 0.875,
};

function parseFraction(str) {
  const [num, den] = str.split("/").map(Number);
  return num / den;
}

/** Convert strings like '8⅜', '8 3/8', or '8.875%' into a clean float, or null. */
export function parseRate(rateStr) {
  if (rateStr === null || rateStr === undefined || rateStr === "") return null;

  // Remove footnotes (*), percent signs, and extra whitespace/newlines
  let cleaned = String(rateStr).replace(/[*%]/g, "").trim();
  cleaned = cleaned.split(/\s+/).join(" ");

  // 1. Handle Unicode fractions (e.g., "8⅜" -> 8 + 0.375)
  for (const [sym, val] of Object.entries(UNICODE_FRACTIONS)) {
    if (cleaned.includes(sym)) {
      const whole = cleaned.replace(sym, "").trim();
      return (whole ? Number(whole) : 0) + val;
    }
  }

  // 2. Handle standard fractions (e.g., "8 3/8" -> 8.375)
  if (cleaned.includes("/")) {
    const parts = cleaned.split(" ");
    if (parts.length === 2) return Number(parts[0]) + parseFraction(parts[1]);
    return parseFraction(cleaned);
  }

  // 3. Handle standard numbers (e.g., "8" or "8.5")
  const n = Number(cleaned);
  return Number.isNaN(n) ? null : n;
}
