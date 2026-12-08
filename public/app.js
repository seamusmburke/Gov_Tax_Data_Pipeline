// Front end: fetch jurisdictions from the API and render a filterable table.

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
