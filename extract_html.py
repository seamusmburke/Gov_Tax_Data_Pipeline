import json
import re
import requests
from bs4 import BeautifulSoup

URL = "https://www.tax.ny.gov/pubs_and_bulls/tg_bulletins/st/beverages_sold_by_food_stores.htm"


def clean_text(text):
    """Collapse extra whitespace and newlines into single spaces."""
    return re.sub(r"\s+", " ", text).strip()


def scrape_beverage_rules(url, output_json):
    response = requests.get(url, timeout=15)
    response.raise_for_status()
    soup = BeautifulSoup(response.text, "html.parser")
    main = soup.find("main") or soup

    rules = []
    sections = [
        ("Taxable beverages include", True),
        ("Nontaxable beverages include", False),
    ]

    for heading, is_taxable in sections:
        label = main.find(string=lambda s, h=heading: s and h in s)
        if not label:
            continue

        # Each heading sits in a table row followed by a row containing the <ul>
        ul = label.find_parent("tr").find_next_sibling("tr").find("ul")

        for li in ul.find_all("li", recursive=False):
            item_text = re.sub(r"(?:;\s*and|[;.])\s*$", "", clean_text(li.get_text()))
            if not item_text:
                continue

            short_name = re.split(r"[:(]", item_text)[0].strip().rstrip(".,;")
            words = [w.lower() for w in re.findall(r"[a-zA-Z]+", item_text) if len(w) > 2]

            rules.append({
                "product_category": short_name.lower(),
                "display_name": short_name,
                "taxable": is_taxable,
                "tax_exempt": not is_taxable,
                "rule_details": item_text,
                "keywords": list(dict.fromkeys(words)),
                "source_url": url,
            })

    with open(output_json, "w", encoding="utf-8") as f:
        json.dump(rules, f, indent=2)

    print(f"Saved {len(rules)} beverage rules to {output_json}")
    for r in rules[:5]:
        status = "EXEMPT" if r["tax_exempt"] else "TAXABLE"
        print(f" - [{status}] {r['display_name']}")


if __name__ == "__main__":
    scrape_beverage_rules(URL, "data/beverage_exemptions.json")
