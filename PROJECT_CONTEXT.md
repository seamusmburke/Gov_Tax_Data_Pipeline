# CS-332 Government Tax Data Curation Pipeline — Project Context

## Project Goal
Extract New York sales tax rates and food/beverage exemption rules from official government sources, model them as JSON, load them into MongoDB (<500 ms query latency), and expose them via an ExpressJS MCP server.

## Data Sources
1. **NY Pub 718 (PDF):** Sales and Use Tax Rates by Jurisdiction (`data/pub718.pdf`)
2. **NY Tax Bulletin ST-65 (HTML):** Beverages Sold by Food Stores (`https://www.tax.ny.gov/pubs_and_bulls/tg_bulletins/st/beverages_sold_by_food_stores.htm`)

## Current Status & Milestones
- **Session 1 (Complete):**
  - Extract NY Pub 718 9-column PDF table into `data/raw_tax_rates.csv` (`extract_pdf.py`) with fractional rates (e.g., 8 3/8) converted to floats.
  - Scrape ST-65 HTML into `data/beverage_exemptions.json` (`extract_html.py`).
  - Document JSON schemas in `schemas/tax_rate.schema.json` and `schemas/beverage_exemption.schema.json` (MongoDB document schemas in `docs/schema.md`).
  - Transform CSV to `data/tax_rates.json` (`transform_to_json.py`).
- **Session 2 (Complete):**
  - Node.js project initialized (`mongodb` driver, `dotenv`, `express`, `zod`, MCP SDK).
  - `npm run initdb` (`src/initdb.js`) seeds MongoDB from `data/raw_tax_rates.csv` + `data/beverage_rules.json` with text/filter indexes; idempotent upserts keyed on reporting code. NYC borough rows collapse into code 8081 as searchable `aliases`; MCTD membership derived from the statutory list.
  - Standalone `src/taxService.js` decoupled from Express (shared by REST + MCP).
- **Session 3 (Complete):**
  - Express `POST /mcp` endpoint (`server.js` + `src/mcp.js`, Streamable HTTP, stateless) with Zod-validated tools: `get_tax_rate`, `check_exemption`, `calculate_tax`.
  - HTML front end in `public/` (product + jurisdiction lookup, rates table) over `GET /api/tax` and `GET /api/rates`.
- **Session 4 (To do):**
  - Verify edge cases and latency with MCP Inspector against the team Atlas database; integrate with a Desktop AI client; prepare the 5-minute demo.

## Dataset notes
- `data/beverage_exemptions.json` is the raw Session 1 extraction of TB-ST-65;
  `data/beverage_rules.json` is the curated version the loader seeds into
  MongoDB (hand-picked search keywords, slug `_id`s). Keep edits to rule
  content in sync, or consolidate once the team agrees on one file.

## Expected Repository Checks (verified 2026-12-09)
1. ✅ `data/raw_tax_rates.csv`: 85 rows, every rate a valid float, every reporting code 4 digits; loader validates all 77 unique jurisdictions (state + local + MCTD = combined, no dropped rows).
2. ✅ `data/beverage_exemptions.json` matches TB-ST-65 exactly: 11 taxable + 10 exempt categories, no taxable/tax_exempt contradictions.
3. ✅ `data/tax_rates.json` (85 entries) and `data/beverage_exemptions.json` (21 entries) carry every field their JSON schemas require.
4. ✅ `.gitignore` excludes `venv/`, `node_modules/`, `.env` (merged Node + Python sets).