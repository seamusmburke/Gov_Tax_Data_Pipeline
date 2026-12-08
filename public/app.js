// Front end: product tax lookup + a filterable table of all jurisdictions.

// --- Product lookup (TB-ST-65 rules x Pub 718 rates) ---

const lookupForm = document.getElementById("lookup-form");
const lookupResult = document.getElementById("lookup-result");

lookupForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const params = new URLSearchParams({
    product: document.getElementById("product").value.trim(),
    jurisdiction: document.getElementById("jurisdiction").value.trim(),
  });
  const price = document.getElementById("price").value;
  if (price) params.set("price", price);

  lookupResult.hidden = false;
  lookupResult.className = "";
  lookupResult.textContent = "Looking up…";
  try {
    const res = await fetch(`api/tax?${params}`);
    const data = await res.json();
    if (!res.ok) {
      lookupResult.className = "error";
      lookupResult.textContent = data.error ?? res.statusText;
      return;
    }
    renderLookup(data);
  } catch (err) {
    lookupResult.className = "error";
    lookupResult.textContent = `Lookup failed: ${err.message}`;
  }
});

function renderLookup(data) {
  const { product, jurisdiction, applied_rate_percent, price } = data;
  lookupResult.className = product.taxable ? "taxable" : "exempt";

  const lines = [
    `<strong>${product.taxable ? "Taxable" : "Exempt"}</strong> — ${product.category} (${product.source})`,
    `${jurisdiction.name} (${jurisdiction.type}, code ${jurisdiction.code}): applied rate <strong>${applied_rate_percent}%</strong>` +
      (product.taxable
        ? ` = ${jurisdiction.rates.state}% state + ${jurisdiction.rates.local}% local` +
          (jurisdiction.rates.mctd ? ` + ${jurisdiction.rates.mctd}% MCTD` : "")
        : ""),
  ];
  if (product.conditions) lines.push(`<em>Note: ${product.conditions}</em>`);
  if (price) {
    lines.push(
      `$${price.subtotal.toFixed(2)} + $${price.tax.toFixed(2)} tax = <strong>$${price.total.toFixed(2)}</strong>`
    );
  }
  lookupResult.replaceChildren(
    ...lines.map((html) => {
      const p = document.createElement("p");
      p.innerHTML = html;
      return p;
    })
  );
}

// --- Jurisdiction rates table ---

const tbody = document.querySelector("#rates tbody");
const status = document.getElementById("status");
const searchInput = document.getElementById("search");
const typeSelect = document.getElementById("type");
const maxInput = document.getElementById("max");

let all = []; // full dataset, filtered client-side on each keystroke

function pct(n) {
  return `${n.toFixed(3).replace(/\.?0+$/, "")}%`;
}

function render(rows) {
  tbody.replaceChildren(
    ...rows.map((j) => {
      const tr = document.createElement("tr");
      const cells = [
        j.mctd ? `${j.name} *` : j.name,
        j.type,
        pct(j.rates.combined),
        pct(j.rates.state),
        pct(j.rates.local),
        j.rates.mctd ? pct(j.rates.mctd) : "—",
        j._id,
      ];
      for (const [i, text] of cells.entries()) {
        const td = document.createElement("td");
        td.textContent = text;
        if (i >= 2 && i <= 5) td.className = "num";
        tr.append(td);
      }
      return tr;
    })
  );
  status.textContent = `${rows.length} jurisdiction${rows.length === 1 ? "" : "s"}` +
    (rows.some((j) => j.mctd) ? " — * includes the 0.375% MCTD surcharge" : "");
}

function applyFilters() {
  const q = searchInput.value.trim().toLowerCase();
  const type = typeSelect.value;
  const max = maxInput.value === "" ? null : Number(maxInput.value);

  const rows = all.filter(
    (j) =>
      (!q || j.name.toLowerCase().includes(q)) &&
      (!type || j.type === type) &&
      (max === null || j.rates.combined <= max)
  );
  render(rows);
}

async function init() {
  status.textContent = "Loading…";
  try {
    const res = await fetch("api/rates");
    if (!res.ok) throw new Error((await res.json()).error ?? res.statusText);
    all = await res.json();
    render(all);
  } catch (err) {
    status.textContent = `Could not load rates: ${err.message}`;
    return;
  }

  for (const el of [searchInput, typeSelect, maxInput]) {
    el.addEventListener("input", applyFilters);
  }
  document.getElementById("filters").addEventListener("submit", (e) => e.preventDefault());
}

init();
