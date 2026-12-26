/* =========================================================
   UAF IMPACT — ADMIN: RESOURCE & LOGISTICS MANAGEMENT (v36)
   NGO standard tabs:
     Overview | Inventory & Stock | Usage & Dispatch Paths |
     Staff & Deployment | Assets & Wealth Register
   ========================================================= */
(() => {
  "use strict";
  const T = window.__uafTeam;
  if (!T) return;
  const { callApi, esc, linkify, fmtDate, field, area, badge, INPUT } = T;
  const toast = (m, t) => window.__uafToast && window.__uafToast(m, t);

  const S = { tab: "overview", canManage: false, inventory: [], movements: [], staff: [], assets: [], summary: {}, form: null };
  let root = null, session = null;
  const $ = (s) => root.querySelector(s);
  const usd = (n) => "$" + (Number(n) || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  async function render(container, sess) {
    root = container; session = sess;
    root.innerHTML = '<div class="admin-card"><p class="admin-muted">Loading NGO Resource &amp; Logistics database…</p></div>';
    const r = await callApi("getLogisticsData", { token: session.token });
    if (!r.ok) {
      root.innerHTML = `<div class="admin-card"><h2>Resource &amp; Logistics</h2><p class="admin-error">${esc(r.error || "Could not load.")}</p></div>`;
      return;
    }
    S.canManage = !!r.canManage;
    S.inventory = r.inventory || [];
    S.movements = r.movements || [];
    S.staff = r.staff || [];
    S.assets = r.assets || [];
    S.summary = r.summary || {};
    draw();
  }

  function draw() {
    const tabs = [
      ["overview", "Overview"],
      ["inventory", `Inventory (${S.inventory.length})`],
      ["movements", `Usage & Paths (${S.movements.length})`],
      ["staff", `Staff (${S.staff.length})`],
      ["assets", `Assets & Wealth (${S.assets.length})`]
    ];
    root.innerHTML = `
      <div class="admin-card" style="margin-bottom:14px;">
        <div class="admin-module-header" style="margin-bottom:8px;">
          <div>
            <h2>Resource &amp; Logistics Management</h2>
            <p class="admin-muted" style="margin:3px 0 0;">Track NGO supplies, dispatch route paths, staff deployments, fixed assets &amp; organizational wealth value.</p>
          </div>
          ${S.canManage ? `<div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="btn btn--outline btn--sm" data-quick="inventory">+ Item</button>
            <button type="button" class="btn btn--primary btn--sm" data-quick="movement">+ Usage / Dispatch</button>
            <button type="button" class="btn btn--outline btn--sm" data-quick="staff">+ Staff</button>
            <button type="button" class="btn btn--outline btn--sm" data-quick="asset">+ Asset / Wealth</button>
          </div>` : ""}
        </div>
        <div class="uaf-tabs" style="margin-bottom:0;border-bottom:none;padding-bottom:0;">
          ${tabs.map((t) => `<button type="button" class="uaf-tab ${S.tab === t[0] ? "is-active" : ""}" data-ltab="${t[0]}">${t[1]}</button>`).join("")}
        </div>
      </div>
      <div id="lg-form-slot"></div>
      <div id="lg-body"></div>`;

    root.querySelectorAll("[data-ltab]").forEach((b) => b.addEventListener("click", () => { S.tab = b.dataset.ltab; S.form = null; draw(); }));
    root.querySelectorAll("[data-quick]").forEach((b) => b.addEventListener("click", () => {
      const k = b.dataset.quick;
      S.tab = k === "movement" ? "movements" : k === "asset" ? "assets" : k === "staff" ? "staff" : "inventory";
      S.form = { kind: k, data: {} };
      draw();
    }));

    if (S.form) drawForm();
    ({ overview: drawOverview, inventory: drawInventory, movements: drawMovements, staff: drawStaff, assets: drawAssets })[S.tab]();
  }

  function drawOverview() {
    const s = S.summary;
    const low = S.inventory.filter((x) => x.lowStock);
    $("#lg-body").innerHTML = `
      <div class="admin-stats-grid">
        <div class="admin-stat-card"><div class="admin-stat-card__label">Total Org Wealth (Stock + Assets)</div><div class="admin-stat-card__value" style="color:var(--green-700);">${usd(s.totalWealthUSD)}</div></div>
        <div class="admin-stat-card"><div class="admin-stat-card__label">Inventory Value</div><div class="admin-stat-card__value">${usd(s.stockValueUSD)}</div></div>
        <div class="admin-stat-card"><div class="admin-stat-card__label">Fixed Assets Value</div><div class="admin-stat-card__value">${usd(s.assetValueUSD)}</div></div>
        <div class="admin-stat-card"><div class="admin-stat-card__label">Low-Stock Alerts</div><div class="admin-stat-card__value" style="color:${s.lowStockCount ? "var(--uaf-red-600)" : "var(--ink-900)"};">${s.lowStockCount || 0}</div></div>
        <div class="admin-stat-card"><div class="admin-stat-card__label">Staff / Deployed</div><div class="admin-stat-card__value">${s.staffCount || 0} / ${s.deployedCount || 0}</div></div>
        <div class="admin-stat-card"><div class="admin-stat-card__label">In-Transit Dispatches</div><div class="admin-stat-card__value">${s.inTransitCount || 0}</div></div>
      </div>
      ${low.length ? `<div class="admin-card" style="border-left:4px solid var(--uaf-red-600);margin-bottom:14px;">
        <h3 style="margin:0 0 8px;color:var(--uaf-red-700);">⚠ Low-Stock Reorder Alerts (${low.length})</h3>
        ${low.map((x) => `<div style="font-size:13px;padding:4px 0;"><strong>${esc(x.name)}</strong> (${esc(x.itemCode)}) — Only <strong>${x.quantity} ${esc(x.unit)}</strong> left (Reorder at ${x.reorderLevel}) · ${esc(x.storageLocation || "Main Store")}</div>`).join("")}
      </div>` : ""}
      <div class="admin-card">
        <h3 style="margin:0 0 10px;color:var(--uaf-navy-800);">Recent Movements &amp; Dispatch Paths</h3>
        ${S.movements.slice(0, 6).length ? `<div class="admin-table-wrap"><table class="admin-table">
          <thead><tr><th>Date</th><th>Type</th><th>Item</th><th>Qty</th><th>Route Path</th><th>Staff / Receiver</th><th>Status</th></tr></thead>
          <tbody>${S.movements.slice(0, 6).map((m) => `<tr><td>${esc(fmtDate(m.date))}</td><td>${badge(m.type, "blue")}</td><td><strong>${esc(m.itemName)}</strong></td><td>${m.quantity}</td><td>${esc(m.routePath || "—")}</td><td>${esc([m.assignedStaff, m.receiver].filter(Boolean).join(" → ") || "—")}</td><td>${badge(m.status, m.status === "In Transit" ? "amber" : "green")}</td></tr>`).join("")}</tbody>
        </table></div>` : '<p class="admin-muted">No usage or dispatch logs recorded yet.</p>'}
      </div>`;
  }

  function drawInventory() {
    const tools = window.__uafTools;
    $("#lg-body").innerHTML = `<div class="admin-card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
        <h3 style="margin:0;color:var(--uaf-navy-800);">Inventory &amp; Supplies</h3>
        <div style="display:flex;gap:8px;">${tools ? tools.exportButtonsHtml() : ""}${S.canManage ? '<button type="button" id="lg-new-inv" class="btn btn--primary btn--sm">+ Add Item</button>' : ""}</div>
      </div>
      ${S.inventory.length ? `<div class="admin-table-wrap"><table class="admin-table">
        <thead><tr><th>Code</th><th>Item</th><th>Category</th><th>Qty</th><th>Unit Cost</th><th>Total Value</th><th>Location</th><th>Status</th>${S.canManage ? "<th></th>" : ""}</tr></thead>
        <tbody>${S.inventory.map((x) => `<tr>
          <td><code>${esc(x.itemCode)}</code></td>
          <td><strong>${esc(x.name)}</strong>${x.lowStock ? ` ${badge("Low Stock", "red")}` : ""}</td>
          <td>${esc(x.category)}</td>
          <td><strong>${x.quantity}</strong> ${esc(x.unit)}</td>
          <td>${usd(x.unitCostUSD)}</td>
          <td>${usd(x.totalValueUSD)}</td>
          <td>${esc(x.storageLocation || "—")}</td>
          <td>${badge(x.status, x.lowStock ? "red" : "green")}</td>
          ${S.canManage ? `<td style="white-space:nowrap;"><button type="button" class="btn btn--outline btn--sm" data-ei="${esc(x.id)}">Edit</button> <button type="button" class="btn btn--outline btn--sm" style="color:var(--red-700);" data-di="${esc(x.id)}">Del</button></td>` : ""}
        </tr>`).join("")}</tbody></table></div>` : '<p class="admin-muted">No inventory items yet.</p>'}
    </div>`;
    const bn = $("#lg-new-inv"); if (bn) bn.addEventListener("click", () => { S.form = { kind: "inventory", data: {} }; drawForm(); });
    root.querySelectorAll("[data-ei]").forEach((b) => b.addEventListener("click", () => { const it = S.inventory.find((x) => x.id === b.dataset.ei); if (it) { S.form = { kind: "inventory", id: it.id, data: it }; drawForm(); } }));
    root.querySelectorAll("[data-di]").forEach((b) => b.addEventListener("click", async () => { if (!confirm("Delete item?")) return; const r = await callApi("deleteLogisticsInventory", { token: session.token, id: b.dataset.di }); if (r.ok) render(root, session); }));
    if (tools) tools.bindExport(root, () => ({ base: "UAF_Logistics_Inventory_" + tools.today(), title: "Inventory & Supplies", headers: ["Code", "Name", "Category", "Qty", "Unit", "Unit Cost USD", "Total Value USD", "Location", "Condition"], rows: S.inventory.map((x) => [x.itemCode, x.name, x.category, x.quantity, x.unit, x.unitCostUSD, x.totalValueUSD, x.storageLocation, x.condition]) }), (m, k) => toast(m, k));
  }

  function drawMovements() {
    const tools = window.__uafTools;
    $("#lg-body").innerHTML = `<div class="admin-card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
        <h3 style="margin:0;color:var(--uaf-navy-800);">Usage, Dispatch &amp; Route Paths</h3>
        <div style="display:flex;gap:8px;">${tools ? tools.exportButtonsHtml() : ""}${S.canManage ? '<button type="button" id="lg-new-mov" class="btn btn--primary btn--sm">+ Record Movement</button>' : ""}</div>
      </div>
      ${S.movements.length ? `<div class="admin-table-wrap"><table class="admin-table">
        <thead><tr><th>Date</th><th>Type</th><th>Resource</th><th>Qty</th><th>From → To / Path</th><th>Program / Staff</th><th>Receiver</th><th>Status</th>${S.canManage ? "<th></th>" : ""}</tr></thead>
        <tbody>${S.movements.map((m) => `<tr>
          <td style="white-space:nowrap;">${esc(fmtDate(m.date))}</td>
          <td>${badge(m.type, m.type === "Stock In" || m.type === "Return" ? "green" : "blue")}</td>
          <td><strong>${esc(m.itemName)}</strong></td>
          <td>${m.quantity}</td>
          <td>${esc(m.routePath || `${m.fromLocation || "—"} → ${m.toLocation || "—"}`)}</td>
          <td>${esc([m.programRef, m.assignedStaff].filter(Boolean).join(" · ") || "—")}</td>
          <td>${esc(m.receiver || "—")}</td>
          <td>${badge(m.status, m.status === "In Transit" ? "amber" : "green")}</td>
          ${S.canManage ? `<td style="white-space:nowrap;">${m.status === "In Transit" ? `<button type="button" class="btn btn--success btn--sm" data-mdeliv="${esc(m.id)}">Mark Delivered</button> ` : ""}<button type="button" class="btn btn--outline btn--sm" style="color:var(--red-700);" data-dm="${esc(m.id)}">Del</button></td>` : ""}
        </tr>`).join("")}</tbody></table></div>` : '<p class="admin-muted">No usage or dispatch logs yet.</p>'}
    </div>`;
    const bn = $("#lg-new-mov"); if (bn) bn.addEventListener("click", () => { S.form = { kind: "movement", data: {} }; drawForm(); });
    root.querySelectorAll("[data-mdeliv]").forEach((b) => b.addEventListener("click", async () => { const r = await callApi("updateMovementStatus", { token: session.token, id: b.dataset.mdeliv, status: "Delivered" }); if (r.ok) { toast("Marked Delivered.", "success"); render(root, session); } }));
    root.querySelectorAll("[data-dm]").forEach((b) => b.addEventListener("click", async () => { if (!confirm("Delete movement log?")) return; const r = await callApi("deleteLogisticsMovement", { token: session.token, id: b.dataset.dm }); if (r.ok) render(root, session); }));
    if (tools) tools.bindExport(root, () => ({ base: "UAF_Logistics_Movements_" + tools.today(), title: "Usage & Dispatch Paths", headers: ["Date", "Type", "Item", "Qty", "From", "To", "Route Path", "Program", "Staff", "Receiver", "Status", "Notes"], rows: S.movements.map((m) => [m.date, m.type, m.itemName, m.quantity, m.fromLocation, m.toLocation, m.routePath, m.programRef, m.assignedStaff, m.receiver, m.status, m.notes]) }), (m, k) => toast(m, k));
  }

  function drawStaff() {
    $("#lg-body").innerHTML = `<div class="admin-card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
        <h3 style="margin:0;color:var(--uaf-navy-800);">Staff &amp; Field Deployment</h3>
        ${S.canManage ? '<button type="button" id="lg-new-stf" class="btn btn--primary btn--sm">+ Add Staff</button>' : ""}
      </div>
      ${S.staff.length ? `<div class="admin-table-wrap"><table class="admin-table">
        <thead><tr><th>Name</th><th>Role / Dept</th><th>Contact</th><th>Base</th><th>Current Deployment</th><th>Assigned Assets</th><th>Status</th>${S.canManage ? "<th></th>" : ""}</tr></thead>
        <tbody>${S.staff.map((x) => `<tr>
          <td><strong>${esc(x.name)}</strong></td>
          <td>${esc([x.roleTitle, x.department].filter(Boolean).join(" · ") || "—")}</td>
          <td>${linkify([x.email, x.phone].filter(Boolean).join(" · ") || "—")}</td>
          <td>${esc(x.baseLocation || "—")}</td>
          <td>${esc(x.currentDeployment || "—")}</td>
          <td>${esc(x.assignedAssets || "—")}</td>
          <td>${badge(x.status, x.status === "Deployed" ? "blue" : "green")}</td>
          ${S.canManage ? `<td style="white-space:nowrap;"><button type="button" class="btn btn--outline btn--sm" data-es="${esc(x.id)}">Edit</button> <button type="button" class="btn btn--outline btn--sm" style="color:var(--red-700);" data-ds="${esc(x.id)}">Del</button></td>` : ""}
        </tr>`).join("")}</tbody></table></div>` : '<p class="admin-muted">No staff deployment records yet.</p>'}
    </div>`;
    const bn = $("#lg-new-stf"); if (bn) bn.addEventListener("click", () => { S.form = { kind: "staff", data: {} }; drawForm(); });
    root.querySelectorAll("[data-es]").forEach((b) => b.addEventListener("click", () => { const it = S.staff.find((x) => x.id === b.dataset.es); if (it) { S.form = { kind: "staff", id: it.id, data: it }; drawForm(); } }));
    root.querySelectorAll("[data-ds]").forEach((b) => b.addEventListener("click", async () => { if (!confirm("Delete staff record?")) return; const r = await callApi("deleteLogisticsStaff", { token: session.token, id: b.dataset.ds }); if (r.ok) render(root, session); }));
  }

  function drawAssets() {
    const tools = window.__uafTools;
    $("#lg-body").innerHTML = `<div class="admin-card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
        <h3 style="margin:0;color:var(--uaf-navy-800);">Fixed Assets &amp; Organizational Wealth Register</h3>
        <div style="display:flex;gap:8px;">${tools ? tools.exportButtonsHtml() : ""}${S.canManage ? '<button type="button" id="lg-new-ast" class="btn btn--primary btn--sm">+ Add Asset / Wealth</button>' : ""}</div>
      </div>
      ${S.assets.length ? `<div class="admin-table-wrap"><table class="admin-table">
        <thead><tr><th>Tag</th><th>Asset / Reserve</th><th>Type</th><th>Value (USD)</th><th>Condition</th><th>Location</th><th>Custodian</th><th>Status</th>${S.canManage ? "<th></th>" : ""}</tr></thead>
        <tbody>${S.assets.map((x) => `<tr>
          <td><code>${esc(x.assetTag)}</code></td>
          <td><strong>${esc(x.name)}</strong>${x.serialNo ? `<div class="admin-muted" style="font-size:11px;">S/N: ${esc(x.serialNo)}</div>` : ""}</td>
          <td>${esc(x.assetType)}</td>
          <td style="font-weight:700;color:var(--green-700);">${usd(x.currentValueUSD || x.purchaseValueUSD)}</td>
          <td>${esc(x.condition)}</td>
          <td>${esc(x.location || "—")}</td>
          <td>${esc(x.custodian || "—")}</td>
          <td>${badge(x.status, "blue")}</td>
          ${S.canManage ? `<td style="white-space:nowrap;"><button type="button" class="btn btn--outline btn--sm" data-ea="${esc(x.id)}">Edit</button> <button type="button" class="btn btn--outline btn--sm" style="color:var(--red-700);" data-da="${esc(x.id)}">Del</button></td>` : ""}
        </tr>`).join("")}</tbody></table></div>` : '<p class="admin-muted">No fixed assets or wealth entries recorded yet.</p>'}
    </div>`;
    const bn = $("#lg-new-ast"); if (bn) bn.addEventListener("click", () => { S.form = { kind: "asset", data: {} }; drawForm(); });
    root.querySelectorAll("[data-ea]").forEach((b) => b.addEventListener("click", () => { const it = S.assets.find((x) => x.id === b.dataset.ea); if (it) { S.form = { kind: "asset", id: it.id, data: it }; drawForm(); } }));
    root.querySelectorAll("[data-da]").forEach((b) => b.addEventListener("click", async () => { if (!confirm("Delete asset?")) return; const r = await callApi("deleteLogisticsAsset", { token: session.token, id: b.dataset.da }); if (r.ok) render(root, session); }));
    if (tools) tools.bindExport(root, () => ({ base: "UAF_Assets_Wealth_Register_" + tools.today(), title: "Fixed Assets & Wealth Register", headers: ["Tag", "Name", "Type", "Serial No", "Purchase USD", "Current USD", "Condition", "Location", "Custodian", "Status"], rows: S.assets.map((x) => [x.assetTag, x.name, x.assetType, x.serialNo, x.purchaseValueUSD, x.currentValueUSD, x.condition, x.location, x.custodian, x.status]) }), (m, k) => toast(m, k));
  }

  function drawForm() {
    const slot = $("#lg-form-slot"), f = S.form, d = f.data || {};
    let html = "";
    if (f.kind === "inventory") {
      html = `<div class="admin-card" style="margin-bottom:14px;border-top:4px solid var(--uaf-navy-800);"><h3 style="margin:0 0 12px;">${f.id ? "Edit Inventory Item" : "Add Inventory Item"}</h3>
        <div class="form-row-3">${field("li-code", "Item Code", d.itemCode)}${field("li-name", "Item Name *", d.name)}${field("li-cat", "Category", d.category || "Supplies")}</div>
        <div class="form-row-3">${field("li-qty", "Quantity", d.quantity || 0, "number", 'min="0"')}${field("li-unit", "Unit", d.unit || "pcs")}${field("li-re", "Reorder Alert Level", d.reorderLevel || 0, "number", 'min="0"')}</div>
        <div class="form-row-3">${field("li-cost", "Unit Cost (USD)", d.unitCostUSD || 0, "number", 'step="0.01" min="0"')}${field("li-loc", "Storage Location", d.storageLocation)}${field("li-cond", "Condition", d.condition || "Good")}</div>
        ${area("li-notes", "Notes", d.notes, 2)}<div id="lg-err" class="admin-error is-hidden"></div>
        <div style="display:flex;gap:8px;"><button type="button" id="lg-save" class="btn btn--primary">Save Item</button><button type="button" id="lg-cancel" class="btn btn--outline">Cancel</button></div></div>`;
    } else if (f.kind === "movement") {
      const invOpts = ['<option value="">— Select Inventory Item —</option>'].concat(S.inventory.map((i) => `<option value="${esc(i.id)}">${esc(i.name)} (${i.quantity} ${esc(i.unit)} available)</option>`)).join("");
      html = `<div class="admin-card" style="margin-bottom:14px;border-top:4px solid var(--uaf-red-600);"><h3 style="margin:0 0 12px;">Record Usage, Stock In, Dispatch or Transfer</h3>
        <div class="form-row-3">${field("lm-date", "Date", new Date().toISOString().slice(0, 10), "date")}
          <div class="form-field"><label for="lm-type">Movement Type</label><select id="lm-type"><option>Issue / Usage</option><option>Dispatch</option><option>Stock In</option><option>Transfer</option><option>Return</option><option>Disposal / Loss</option></select></div>
          <div class="form-field"><label for="lm-item">Inventory Item</label><select id="lm-item">${invOpts}</select></div></div>
        <div class="form-row-3">${field("lm-iname", "Or Custom Item Name", "")}${field("lm-qty", "Quantity *", 1, "number", 'min="1"')}<div class="form-field"><label for="lm-st">Status</label><select id="lm-st"><option>Completed</option><option>In Transit</option><option>Delivered</option></select></div></div>
        <div class="form-row-3">${field("lm-from", "From Location", "")}${field("lm-to", "To Location", "")}${field("lm-path", "Route Path (e.g. Monrovia → Gbarnga)", "")}</div>
        <div class="form-row-3">${field("lm-prog", "Program / Project Ref", "")}${field("lm-staff", "Assigned Staff / Driver", "")}${field("lm-rec", "Receiver / School", "")}</div>
        ${area("lm-notes", "Notes / Waybill", "", 2)}<div id="lg-err" class="admin-error is-hidden"></div>
        <div style="display:flex;gap:8px;"><button type="button" id="lg-save" class="btn btn--primary">Record Movement</button><button type="button" id="lg-cancel" class="btn btn--outline">Cancel</button></div></div>`;
    } else if (f.kind === "staff") {
      html = `<div class="admin-card" style="margin-bottom:14px;border-top:4px solid var(--uaf-navy-800);"><h3 style="margin:0 0 12px;">${f.id ? "Edit Staff Deployment" : "Add Staff Record"}</h3>
        <div class="form-row-3">${field("ls-name", "Full Name *", d.name)}${field("ls-role", "Role / Title", d.roleTitle)}${field("ls-dept", "Department", d.department)}</div>
        <div class="form-row-3">${field("ls-phone", "Phone", d.phone)}${field("ls-email", "Email", d.email, "email")}<div class="form-field"><label for="ls-st">Status</label><select id="ls-st">${["Active", "Deployed", "On Leave", "Inactive"].map((s) => `<option ${(d.status || "Active") === s ? "selected" : ""}>${s}</option>`).join("")}</select></div></div>
        <div class="form-row-2">${field("ls-base", "Base Location", d.baseLocation)}${field("ls-dep", "Current Field Deployment", d.currentDeployment)}</div>
        ${field("ls-ast", "Assigned Assets / Equipment", d.assignedAssets)}${area("ls-notes", "Notes", d.notes, 2)}
        <div id="lg-err" class="admin-error is-hidden"></div>
        <div style="display:flex;gap:8px;"><button type="button" id="lg-save" class="btn btn--primary">Save Staff</button><button type="button" id="lg-cancel" class="btn btn--outline">Cancel</button></div></div>`;
    } else {
      html = `<div class="admin-card" style="margin-bottom:14px;border-top:4px solid var(--green-600);"><h3 style="margin:0 0 12px;">${f.id ? "Edit Asset / Wealth" : "Add Fixed Asset or Wealth Entry"}</h3>
        <div class="form-row-3">${field("la-tag", "Asset Tag", d.assetTag)}${field("la-name", "Asset / Reserve Name *", d.name)}<div class="form-field"><label for="la-type">Type</label><select id="la-type">${["Vehicle", "IT Equipment", "Generator / Power", "Furniture", "Land / Property", "Bank / Cash Reserve", "Other Equipment"].map((t) => `<option ${(d.assetType || "IT Equipment") === t ? "selected" : ""}>${t}</option>`).join("")}</select></div></div>
        <div class="form-row-3">${field("la-sn", "Serial / Account No.", d.serialNo)}${field("la-pv", "Purchase Value (USD)", d.purchaseValueUSD || 0, "number", 'step="0.01" min="0"')}${field("la-cv", "Current Value (USD)", d.currentValueUSD || d.purchaseValueUSD || 0, "number", 'step="0.01" min="0"')}</div>
        <div class="form-row-3">${field("la-cond", "Condition", d.condition || "Good")}${field("la-loc", "Location", d.location)}${field("la-cust", "Custodian", d.custodian)}</div>
        <div class="form-row-3">${field("la-pd", "Purchase Date", d.purchaseDate, "date")}${field("la-we", "Warranty Expiry", d.warrantyExpiry, "date")}${field("la-st", "Status", d.status || "In Use")}</div>
        ${area("la-notes", "Notes", d.notes, 2)}<div id="lg-err" class="admin-error is-hidden"></div>
        <div style="display:flex;gap:8px;"><button type="button" id="lg-save" class="btn btn--primary">Save Asset</button><button type="button" id="lg-cancel" class="btn btn--outline">Cancel</button></div></div>`;
    }
    slot.innerHTML = html;
    $("#lg-cancel").addEventListener("click", () => { S.form = null; slot.innerHTML = ""; });
    $("#lg-save").addEventListener("click", async () => {
      const err = $("#lg-err"); err.classList.add("is-hidden");
      let r;
      if (f.kind === "inventory") r = await callApi("saveLogisticsInventory", { token: session.token, id: f.id, itemCode: $("#li-code").value, name: $("#li-name").value, category: $("#li-cat").value, quantity: $("#li-qty").value, unit: $("#li-unit").value, reorderLevel: $("#li-re").value, unitCostUSD: $("#li-cost").value, storageLocation: $("#li-loc").value, condition: $("#li-cond").value, notes: $("#li-notes").value });
      else if (f.kind === "movement") r = await callApi("recordLogisticsMovement", { token: session.token, date: $("#lm-date").value, type: $("#lm-type").value, itemId: $("#lm-item").value, itemName: $("#lm-iname").value, quantity: $("#lm-qty").value, status: $("#lm-st").value, fromLocation: $("#lm-from").value, toLocation: $("#lm-to").value, routePath: $("#lm-path").value, programRef: $("#lm-prog").value, assignedStaff: $("#lm-staff").value, receiver: $("#lm-rec").value, notes: $("#lm-notes").value });
      else if (f.kind === "staff") r = await callApi("saveLogisticsStaff", { token: session.token, id: f.id, name: $("#ls-name").value, roleTitle: $("#ls-role").value, department: $("#ls-dept").value, phone: $("#ls-phone").value, email: $("#ls-email").value, status: $("#ls-st").value, baseLocation: $("#ls-base").value, currentDeployment: $("#ls-dep").value, assignedAssets: $("#ls-ast").value, notes: $("#ls-notes").value });
      else r = await callApi("saveLogisticsAsset", { token: session.token, id: f.id, assetTag: $("#la-tag").value, name: $("#la-name").value, assetType: $("#la-type").value, serialNo: $("#la-sn").value, purchaseValueUSD: $("#la-pv").value, currentValueUSD: $("#la-cv").value, condition: $("#la-cond").value, location: $("#la-loc").value, custodian: $("#la-cust").value, purchaseDate: $("#la-pd").value, warrantyExpiry: $("#la-we").value, status: $("#la-st").value, notes: $("#la-notes").value });
      if (!r.ok) { err.textContent = r.error || "Failed."; err.classList.remove("is-hidden"); return; }
      toast("Saved successfully.", "success");
      S.form = null; render(root, session);
    });
  }

  window.__uafRegisterAdminModule && window.__uafRegisterAdminModule("logistics", render);
})();
