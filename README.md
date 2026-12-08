# Gov_Tax_Data_Pipeline
From raw public records to a queryable API — a hands-on simulation of real-world data curation work.

This two-week team project simulates how information services companies turn public government data into structured, queryable products. Students will source tax rate/rule information from a government website, extract it from PDFs or HTML, model it as JSON, load it into a database, and expose it through an API so it can be rendered in an app or dashboard.

## Pipeline stages

1. **Extract (Python)** — `extract_pdf.py` pulls the rate table out of
   [Publication 718](https://www.tax.ny.gov/pdf/publications/sales/pub718.pdf)
   with pdfplumber and writes `raw_tax_rates.csv`. (PDF table extraction stays
   in Python; the rate-parsing logic is also ported to `src/parseRate.js`.)
2. **Load (JavaScript)** — `npm run initdb` cleans each row, splits out the
   state / local / MCTD components, validates, and upserts into MongoDB
   (reporting code as `_id`, so re-running never duplicates).
3. **Serve (JavaScript)** — `npm run dev` starts an Express REST API plus an
   HTML front end at `http://localhost:3000`.

## Running the JavaScript version

Requires Node.js ≥ 24 and a MongoDB instance.

```bash
cp .env.example .env   # fill in MONGODB_URI / MONGODB_DB
npm install
npm run db:test        # optional: verify the connection
npm run initdb         # load raw_tax_rates.csv into MongoDB
npm run dev            # start the API + front end
```

`npm run initdb -- raw_tax_rates.csv --dry-run` prints the documents without
touching the database.

### API endpoints

| Endpoint | Description |
| --- | --- |
| `GET /api/rates` | All jurisdictions; filters: `?type=state\|county\|city`, `?min=`, `?max=` (combined rate) |
| `GET /api/rates/lookup?name=albany` | Text search by jurisdiction name |
| `GET /api/rates/:code` | One jurisdiction by 4-digit reporting code |
| `GET /api/rates/:code/children` | Jurisdictions whose `parent_code` matches |

The original Python loader lives in `pipeline/` (`python -m pipeline.load_mongo`);
the JavaScript port in `src/` is the equivalent and writes the same documents.


