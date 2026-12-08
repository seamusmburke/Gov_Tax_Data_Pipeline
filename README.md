# Gov_Tax_Data_Pipeline
From raw public records to a queryable API — a hands-on simulation of real-world data curation work.

This two-week team project simulates how information services companies turn public government data into structured, queryable products. Students will source tax rate/rule information from a government website, extract it from PDFs or HTML, model it as JSON, load it into a database, and expose it through an API so it can be rendered in an app or dashboard.

## The five-stage pipeline

| Stage | Where | What happens |
| --- | --- | --- |
| 1. Source | `docs/schema.md` | NY DTF Publication 718 (rates PDF) + Tax Bulletin ST-65 (beverage rules HTML) |
| 2. Extract | `extract_pdf.py` | pdfplumber pulls the Pub 718 table → `raw_tax_rates.csv`; TB-ST-65's taxable/exempt lists transcribed to `data/beverage_rules.json` |
| 3. Transform | `src/initdb.js`, `docs/schema.md` | Rows cleaned, classified (state/county/city), rates split into state/local/MCTD, validated against the documented JSON schema |
| 4. Store | `npm run initdb` | Idempotent upserts into MongoDB (`jurisdictions` + `beverage_rules`) with text/filter indexes for sub-500ms queries |
| 5. Serve | `server.js`, `src/mcp.js` | MCP tool endpoint at `POST /mcp` (Zod-validated tools) + REST API + HTML front end |

## Running it

Requires Node.js ≥ 24 and a MongoDB instance.

```bash
cp .env.example .env   # fill in MONGODB_URI / MONGODB_DB
npm install
npm run db:test        # optional: verify the connection
npm run initdb         # load Pub 718 rates + TB-ST-65 rules into MongoDB
npm run dev            # start http://localhost:3000
```

`npm run initdb -- raw_tax_rates.csv --dry-run` prints the documents without
touching the database.

### MCP tools (`POST /mcp`)

Query functions live in `src/taxService.js`, standalone from Express; the MCP
layer (`src/mcp.js`) registers them as tools with Zod input validation:

| Tool | Input | Returns |
| --- | --- | --- |
| `get_tax_rate` | `jurisdiction` (name or 4-digit code) | Combined rate + state/local/MCTD breakdown |
| `check_exemption` | `product` | Taxable or exempt per TB-ST-65, with conditions |
| `calculate_tax` | `product`, `jurisdiction`, optional `price` | Applied rate, tax amount, total, latency |

Verify with MCP Inspector: `npx @modelcontextprotocol/inspector`, transport
**Streamable HTTP**, URL `http://localhost:3000/mcp`. To let Claude Desktop
query it directly, add to `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "gov-tax-data": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "http://localhost:3000/mcp"]
    }
  }
}
```

### REST endpoints (used by the front end)

| Endpoint | Description |
| --- | --- |
| `GET /api/tax?product=&jurisdiction=&price=` | Tax treatment of a product in a jurisdiction (the acceptance-criteria lookup) |
| `GET /api/rates` | All jurisdictions; filters: `?type=state\|county\|city`, `?min=`, `?max=` |
| `GET /api/rates/lookup?name=albany` | Text search by jurisdiction name |
| `GET /api/rates/:code` | One jurisdiction by 4-digit reporting code |
| `GET /api/rates/:code/children` | Jurisdictions whose `parent_code` matches |

Schemas for both collections are documented in `docs/schema.md`. The original
Python loader lives in `pipeline/` (`python -m pipeline.load_mongo`); the
JavaScript pipeline in `src/` supersedes it.


