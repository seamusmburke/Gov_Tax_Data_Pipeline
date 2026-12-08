# CS-332 Government Tax Data Curation Pipeline — Project Context

## Project Goal
Extract New York sales tax rates and food/beverage exemption rules from official government sources, model them as JSON, load them into MongoDB (<500 ms query latency), and expose them via an ExpressJS MCP server.

## Data Sources
1. **NY Pub 718 (PDF):** Sales and Use Tax Rates by Jurisdiction (`data/pub718.pdf`)
2. **NY Tax Bulletin ST-65 (HTML):** Beverages Sold by Food Stores (`https://www.tax.ny.gov/pubs_and_bulls/tg_bulletins/st/beverages_sold_by_food_stores.htm`)

## Current Status & Milestones
- **Session 1 (Target: Complete):**
  - Extract NY Pub 718 9-column PDF table into `data/raw_tax_rates.csv` (`extract_pdf.py`) with fractional rates (e.g., 8 3/8) converted to floats.
  - Scrape ST-65 HTML into `data/beverage_exemptions.json` (`extract_html.py`).
  - Document JSON schemas in `schemas/tax_rate.schema.json` and `schemas/beverage_exemption.schema.json`.
  - Transform CSV to `data/tax_rates.json` (`transform_to_json.py`).
- **Session 2 (Next — Need to Catch Up):**
  - Initialize Node.js project (`mongodb`/`mongoose`, `dotenv`).
  - Write MongoDB Atlas seed script loading both JSON files with indexes on `jurisdiction_normalized` and `product_category`/`keywords` for <500 ms queries.
  - Build standalone `taxService.js` decoupled from Express.
- **Sessions 3–4 (Upcoming):**
  - Express `POST /mcp` endpoint with `zod` input schemas; verify with MCP Inspector and Desktop AI client.

## Expected Repository Checks
Please verify:
1. `extract_pdf.py` cleanly parses all jurisdictions and fractional rates in `data/raw_tax_rates.csv` with no dropped rows or malformed numbers.
2. `extract_html.py` accurately captures taxable vs. nontaxable beverage rules in `data/beverage_exemptions.json`.
3. `data/tax_rates.json` and `data/beverage_exemptions.json` strictly match their JSON schemas.
4. `.gitignore` excludes `venv/`, `node_modules/`, and `.env`.