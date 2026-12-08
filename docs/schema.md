# Data Schemas

Both collections live in the `gov_tax` MongoDB database. Every document records
its government source so each fact is traceable.

## Collection: `jurisdictions`

One document per NY sales tax jurisdiction, extracted from
[Publication 718](https://www.tax.ny.gov/pdf/publications/sales/pub718.pdf).

| Field | Type | Description |
| --- | --- | --- |
| `_id` | string | 4-digit reporting code from Publication 718 (e.g., `"0181"`). Natural key — re-running the loader upserts instead of duplicating. |
| `name` | string | Cleaned jurisdiction name (`"Albany"`, `"New York City"`). |
| `type` | string | `"state"`, `"county"`, or `"city"`. |
| `aliases` | string[] | Other names Pub 718 lists under the same code (the NYC boroughs all map to code `8081`); included in the text index. |
| `parent_code` | string \| null | Reporting code of the containing county for cities, else `null`. |
| `mctd` | boolean | Whether the jurisdiction is in the Metropolitan Commuter Transportation District (the `*` footnote in the PDF). |
| `rates.combined` | number | Total rate as published (state + local + MCTD), in percent. |
| `rates.state` | number | NY state portion (4.0). |
| `rates.local` | number | Derived local portion: `combined - state - mctd`. |
| `rates.mctd` | number | 0.375 if `mctd`, else 0. |
| `source` | object | `{ document, url, retrieved_at }`. |
| `created_at` / `updated_at` | date | Set by the loader on insert / every upsert. |

**Validation** (enforced by `src/initdb.js` before any write): `_id` matches
`^\d{4}$`; `combined` within 4–9%; `local >= 0`; `state + local + mctd ===
combined`; repeated reporting codes collapse into one document with `aliases`.

**Indexes:** `{type: 1}`, `{parent_code: 1}`, `{"rates.combined": 1}`,
text index on `name`.

## Collection: `beverage_rules`

One document per beverage category in Tax Bulletin ST-65
([Beverages Sold by Food Stores](https://www.tax.ny.gov/pubs_and_bulls/tg_bulletins/st/beverages_sold_by_food_stores.htm)),
transcribed from the bulletin's taxable/exempt lists. Seed data:
`data/beverage_rules.json`.

| Field | Type | Description |
| --- | --- | --- |
| `_id` | string | Slug for the rule category (e.g., `"bottled-water"`). |
| `name` | string | The category as worded in the bulletin. |
| `taxable` | boolean | `true` = subject to sales tax, `false` = exempt. |
| `conditions` | string \| null | Qualifier that changes the status (e.g., "carbonation makes 100% juice taxable", "heated coffee is taxable"). |
| `keywords` | string[] | Product terms used by the text index to match a free-form product name to this rule. |
| `source` | object | `{ document: "TB-ST-65", url }`. |
| `created_at` / `updated_at` | date | Set by the loader. |

**Indexes:** text index over `name` + `keywords` (weighted toward
`keywords`), `{taxable: 1}`.

## How a lookup works

`taxService.lookupProductTax(product, jurisdiction)`:

1. Text-search `beverage_rules` for the product → `taxable` + `conditions`.
2. Resolve the jurisdiction (4-digit code, or text search by name) →
   `rates.combined`.
3. Applied rate = `rates.combined` if taxable, `0` if exempt.
