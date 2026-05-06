let payload;

const state = {
  source: "pdf",
  offset: 0,
  limit: 100,
  sort: "amount_thousand_php",
  dir: "desc",
  total: 0,
};

const datasets = {
  pdf: {
    defaultSort: "amount_thousand_php",
    amountKey: "amount_thousand_php",
    amountPhpKey: "amount_php",
    search: ["project_name", "region", "allocation_district", "implemented_by", "released_to", "program_3", "program_4"],
    filters: {
      region: ["pdf_region", "region"],
      district: ["pdf_district", "allocation_district"],
      program2: ["pdf_program2", "program_2"],
      program3: ["pdf_program3", "program_3"],
      program4: ["pdf_program4", "program_4"],
      implemented_by: ["pdf_implemented_by", "implemented_by"],
    },
    amountKeys: new Set(["amount_thousand_php", "amount_php"]),
    scoreKeys: new Set(),
    projectKeys: new Set(["project_name"]),
    columns: [
      ["project_name", "Project"],
      ["amount_thousand_php", "Amount ('000)"],
      ["region", "Region"],
      ["allocation_district", "Allocation district"],
      ["program_3", "Program"],
      ["program_4", "Subprogram"],
      ["program_5", "Detail"],
      ["implemented_by", "Implemented by"],
      ["released_to", "Released to"],
      ["page_number", "Page"],
      ["source_pdf", "PDF"],
    ],
  },
  excel: {
    defaultSort: "AMT",
    amountKey: "AMT",
    amountPhpKey: "AMT_PHP",
    search: ["DSC", "UACS_OPER_DSC", "UACS_DIV_DSC", "UACS_OBJ_DSC", "PREXC_FPAP_ID"],
    filters: {
      region_id: ["excel_region_id", "UACS_REG_ID"],
      operating_unit: ["excel_operating_unit", "UACS_OPER_DSC"],
      division: ["excel_division", "UACS_DIV_DSC"],
      object: ["excel_object", "UACS_OBJ_DSC"],
      fund: ["excel_fund", "UACS_FUNDSUBCAT_DSC"],
    },
    amountKeys: new Set(["AMT", "AMT_PHP"]),
    scoreKeys: new Set(),
    projectKeys: new Set(["DSC"]),
    columns: [
      ["DSC", "DSC"],
      ["AMT", "AMT ('000)"],
      ["UACS_REG_ID", "UACS_REG_ID"],
      ["UACS_OPER_DSC", "UACS_OPER_DSC"],
      ["UACS_DIV_DSC", "UACS_DIV_DSC"],
      ["UACS_OBJ_DSC", "UACS_OBJ_DSC"],
      ["UACS_FUNDSUBCAT_DSC", "Fund"],
      ["PREXC_FPAP_ID", "PREXC_FPAP_ID"],
      ["source_row_number", "Source row"],
    ],
  },
  merged: {
    defaultSort: "combined_score",
    amountKey: "pdf_amount_thousand_php",
    amountPhpKey: "pdf_amount_php",
    search: ["pdf_project_name", "excel_DSC", "pdf_allocation_district", "pdf_implemented_by", "excel_UACS_OPER_DSC"],
    filters: {
      status: ["merged_status", "merge_status"],
      bucket: ["merged_bucket", "confidence_bucket"],
      region: ["merged_pdf_region", "pdf_region"],
      excel_region_id: ["merged_excel_region_id", "excel_UACS_REG_ID"],
      district: ["merged_district", "pdf_allocation_district"],
      implemented_by: ["merged_pdf_office", "pdf_implemented_by"],
      operating_unit: ["merged_excel_office", "excel_UACS_OPER_DSC"],
    },
    amountKeys: new Set(["pdf_amount_thousand_php", "excel_AMT", "amount_delta_thousand_php"]),
    scoreKeys: new Set(["combined_score", "name_score", "office_score", "region_score"]),
    projectKeys: new Set(["pdf_project_name", "excel_DSC"]),
    columns: [
      ["merge_status", "Status"],
      ["confidence_bucket", "Confidence"],
      ["combined_score", "Score"],
      ["name_score", "Name"],
      ["office_score", "Office"],
      ["region_score", "Region"],
      ["amount_delta_thousand_php", "Delta ('000)"],
      ["pdf_project_name", "PDF project"],
      ["excel_DSC", "Excel DSC"],
      ["pdf_amount_thousand_php", "PDF amount"],
      ["excel_AMT", "Excel AMT"],
      ["pdf_region", "PDF region"],
      ["pdf_allocation_district", "PDF district"],
      ["excel_UACS_REG_ID", "Excel region"],
      ["excel_UACS_OPER_DSC", "Excel operating unit"],
    ],
  },
};

const $ = (id) => document.getElementById(id);

function formatNumber(value) {
  return Number(value || 0).toLocaleString("en-US");
}

function formatPhp(value) {
  return `PHP ${formatNumber(value)}`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function debounce(fn, delay = 200) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

function setOptions(select, values) {
  select.querySelectorAll("option:not(:first-child)").forEach((option) => option.remove());
  for (const value of values || []) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = value;
    select.appendChild(option);
  }
}

function activeConfig() {
  return datasets[state.source];
}

function renderTotals(summary) {
  $("totals").innerHTML = `
    <div class="total-card"><strong>${formatNumber(summary.pdf.count)}</strong><span>PDF rows</span></div>
    <div class="total-card"><strong>${formatPhp(summary.pdf.amount_php)}</strong><span>PDF amount</span></div>
    <div class="total-card"><strong>${formatNumber(summary.excel.count)}</strong><span>Excel rows</span></div>
    <div class="total-card"><strong>${formatPhp(summary.excel.amount_php)}</strong><span>Excel amount</span></div>
    <div class="total-card"><strong>${formatNumber(summary.merged.matched)}</strong><span>Merged matches</span></div>
    <div class="total-card"><strong>${formatNumber(summary.merged.unmatched_pdf)} / ${formatNumber(summary.merged.unmatched_excel)}</strong><span>Unmatched PDF / Excel</span></div>
  `;
}

function rowText(row, key) {
  return String(row[key] ?? "").toLowerCase();
}

function matchesFilters(row) {
  const config = activeConfig();
  const query = $("q").value.trim().toLowerCase();
  if (query && !config.search.some((key) => rowText(row, key).includes(query))) {
    return false;
  }
  for (const [, [inputId, key]] of Object.entries(config.filters)) {
    const value = $(inputId).value.trim().toLowerCase();
    if (value && !rowText(row, key).includes(value)) {
      return false;
    }
  }
  const minAmount = Number($("min_amount").value || Number.NEGATIVE_INFINITY);
  const maxAmount = Number($("max_amount").value || Number.POSITIVE_INFINITY);
  const amount = Number(row[config.amountKey] || 0);
  if (amount < minAmount || amount > maxAmount) {
    return false;
  }
  if (state.source === "merged") {
    const minScore = Number($("merged_min_score").value || Number.NEGATIVE_INFINITY);
    if (Number(row.combined_score || 0) < minScore) {
      return false;
    }
  }
  return true;
}

function filteredRows() {
  const rows = payload.rows[state.source].filter(matchesFilters);
  const direction = state.dir === "asc" ? 1 : -1;
  rows.sort((left, right) => {
    const a = left[state.sort];
    const b = right[state.sort];
    if (typeof a === "number" && typeof b === "number") {
      return (a - b) * direction;
    }
    return String(a ?? "").localeCompare(String(b ?? "")) * direction;
  });
  return rows;
}

function columns() {
  return activeConfig().columns;
}

function renderHeader() {
  const cells = columns().map(([key, label]) => {
    const marker = state.sort === key ? (state.dir === "asc" ? " ASC" : " DESC") : "";
    return `<th><button type="button" data-sort="${key}">${escapeHtml(label + marker)}</button></th>`;
  });
  $("thead").innerHTML = `<tr>${cells.join("")}</tr>`;
  document.querySelectorAll("th button").forEach((button) => {
    button.addEventListener("click", () => {
      const key = button.dataset.sort;
      if (state.sort === key) {
        state.dir = state.dir === "asc" ? "desc" : "asc";
      } else {
        state.sort = key;
        state.dir = key.includes("amount") || key.includes("AMT") || key.includes("score") ? "desc" : "asc";
      }
      state.offset = 0;
      loadRows();
    });
  });
}

function renderRows(rows) {
  const config = activeConfig();
  if (!rows.length) {
    $("tbody").innerHTML = `<tr><td colspan="${columns().length}" class="empty">No matching rows.</td></tr>`;
    return;
  }
  $("tbody").innerHTML = rows.map((row) => {
    const cells = columns().map(([key]) => {
      const value = row[key];
      if (config.scoreKeys.has(key)) {
        return `<td class="number">${value == null ? "-" : Number(value).toFixed(3)}</td>`;
      }
      if (config.amountKeys.has(key)) {
        return `<td class="number">${value == null ? "-" : formatNumber(value)}</td>`;
      }
      if (config.projectKeys.has(key)) {
        return `<td class="project">${escapeHtml(value || "-")}</td>`;
      }
      return `<td>${escapeHtml(value || "-")}</td>`;
    });
    return `<tr>${cells.join("")}</tr>`;
  }).join("");
}

function loadRows() {
  state.limit = Number($("limit").value);
  renderHeader();
  const rows = filteredRows();
  state.total = rows.length;
  const pageRows = rows.slice(state.offset, state.offset + state.limit);
  renderRows(pageRows);
  const totalPhp = rows.reduce((sum, row) => sum + Number(row[activeConfig().amountPhpKey] || 0), 0);
  const first = state.total ? state.offset + 1 : 0;
  const last = Math.min(state.offset + state.limit, state.total);
  $("status").textContent = `${formatNumber(state.total)} rows - ${formatPhp(totalPhp)}`;
  $("pageInfo").textContent = `${formatNumber(first)}-${formatNumber(last)} of ${formatNumber(state.total)}`;
  $("prevBtn").disabled = state.offset <= 0;
  $("nextBtn").disabled = state.offset + state.limit >= state.total;
}

function switchSource(source) {
  state.source = source;
  state.offset = 0;
  state.sort = datasets[source].defaultSort;
  state.dir = "desc";
  document.querySelectorAll(".tab").forEach((button) => {
    button.classList.toggle("active", button.dataset.source === source);
  });
  document.querySelectorAll(".source-filters").forEach((section) => {
    section.classList.toggle("hidden", !section.classList.contains(`${source}-filters`));
  });
  $("q").placeholder = source === "excel" ? "Search DSC, UACS fields, PREXC" : "Search project, district, office";
  loadRows();
}

function csvEscape(value) {
  const text = String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function exportCsv() {
  const rows = filteredRows();
  const keys = columns().map(([key]) => key);
  const csv = [keys.join(","), ...rows.map((row) => keys.map((key) => csvEscape(row[key])).join(","))].join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${state.source}-rows.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

async function init() {
  $("status").textContent = "Loading data...";
  payload = await fetch("./data/dashboard-data.json").then((response) => response.json());
  renderTotals(payload.summary);
  setOptions($("pdf_region"), payload.facets.pdf.region);
  setOptions($("pdf_program2"), payload.facets.pdf.program_2);
  setOptions($("pdf_program3"), payload.facets.pdf.program_3);
  setOptions($("excel_region_id"), payload.facets.excel.region_id);
  setOptions($("excel_object"), payload.facets.excel.object);
  setOptions($("excel_fund"), payload.facets.excel.fund);
  setOptions($("merged_status"), payload.facets.merged.status);
  setOptions($("merged_bucket"), payload.facets.merged.bucket);
  setOptions($("merged_pdf_region"), payload.facets.merged.pdf_region);
  setOptions($("merged_excel_region_id"), payload.facets.merged.excel_region_id);

  document.querySelectorAll(".tab").forEach((button) => {
    button.addEventListener("click", () => switchSource(button.dataset.source));
  });
  const refresh = debounce(() => {
    state.offset = 0;
    loadRows();
  });
  document.querySelectorAll("input, select").forEach((input) => {
    input.addEventListener("input", refresh);
    input.addEventListener("change", refresh);
  });
  $("prevBtn").addEventListener("click", () => {
    state.offset = Math.max(0, state.offset - state.limit);
    loadRows();
  });
  $("nextBtn").addEventListener("click", () => {
    state.offset += state.limit;
    loadRows();
  });
  $("exportBtn").addEventListener("click", exportCsv);
  loadRows();
}

init().catch((error) => {
  $("status").textContent = error.message;
});
