/* =========================================================
   UAF IMPACT — ADMIN: FINANCE & REQUISITIONS MODULE (v36)
   Sub-tabs: Overview | Income | Expenses | Requisitions | Approved Queue
   Registers both "finance" and standalone "requisitions" routes so
   Requisitions can be assigned independently from Finance ledger.
   ========================================================= */
(() => {
  "use strict";
  const T = window.__uafTeam;
  if (!T) return;
  const { callApi, esc, linkify, fmtDate, fmtDateTime, field, area, badge, INPUT } = T;
  const toast = (m, t) => window.__uafToast && window.__uafToast(m, t);

  const CURRENCIES = ["USD", "LRD", "EUR", "GBP"];
  const S = {
    tab: "overview", overview: null, income: [], expenses: [], requisitions: [],
    reqFilter: "all", form: null, edModal: null, deliverModal: null, search: ""
  };
  let root = null, session = null;
  const $ = (s) => root.querySelector(s);

  const money = (cur, n) => `${cur || "USD"} ${(Number(n) || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  function reqKind(st) {
    const s = String(st || "").toUpperCase();
    if (s === "APPROVED" || s === "DELIVERED") return "green";
    if (s === "SUBMITTED") return "blue";
    if (s === "ADJUSTMENT_REQUESTED") return "amber";
    if (s === "REJECTED") return "red";
    return "grey";
  }

  async function loadAll() {
    root.innerHTML = '<div class="admin-card"><p class="admin-muted">Loading finance &amp; requisitions from database…</p></div>';
    const ov = await callApi("getFinanceOverview", { token: session.token });
    if (!ov.ok) {
      root.innerHTML = `<div class="admin-card"><h2>Finance &amp; Requisitions</h2><p class="admin-error">${esc(ov.error || "Could not load.")}</p></div>`;
      return;
    }
    S.overview = ov;
    const reqs = [callApi("listRequisitions", { token: session.token })];
    if (ov.canViewLedger) {
      reqs.push(callApi("listIncome", { token: session.token }));
      reqs.push(callApi("listExpenses", { token: session.token }));
    }
    const res = await Promise.all(reqs);
    S.requisitions = (res[0] && res[0].ok) ? (res[0].requisitions || []) : [];
    S.income = (ov.canViewLedger && res[1] && res[1].ok) ? (res[1].income || []) : [];
    S.expenses = (ov.canViewLedger && res[2] && res[2].ok) ? (res[2].expenses || []) : [];

    // Ensure valid tab for user permissions
    if (!ov.canViewLedger && (S.tab === "income" || S.tab === "expenses" || S.tab === "overview")) {
      S.tab = "requisitions";
    }
    draw();
  }

  function render(container, sess, defaultTab) {
    root = container; session = sess;
    if (defaultTab) S.tab = defaultTab;
    loadAll();
  }

  function draw() {
    const ov = S.overview || {};
    const tabs = [];
    if (ov.canViewLedger) tabs.push(["overview", "Overview"], ["income", `Income (${S.income.length})`], ["expenses", `Expenses (${S.expenses.length})`]);
    tabs.push(["requisitions", `Requisitions (${S.requisitions.length})`]);
    if (ov.canViewLedger || ov.canApproveReq) {
      const appCount = S.requisitions.filter((q) => q.status === "APPROVED").length;
      tabs.push(["approved", `Approved Queue (${appCount})`]);
    }
    if (!tabs.some((t) => t[0] === S.tab)) S.tab = tabs[0][0];

    root.innerHTML = `
      <div class="admin-card" style="margin-bottom:14px;">
        <div class="admin-module-header" style="margin-bottom:8px;">
          <div>
            <h2>Finance &amp; Requisitions</h2>
            <p class="admin-muted" style="margin:3px 0 0;">Manage income, expenses, and ED-approved funding requisitions. Once approved by the Executive Director, requisitions lock automatically and move to the Admin &amp; Finance delivery queue.</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${ov.canManage ? '<button type="button" id="fn-add-inc" class="btn btn--outline btn--sm">+ Income</button><button type="button" id="fn-add-exp" class="btn btn--outline btn--sm">+ Expense</button>' : ""}
            ${ov.canSubmitReq ? '<button type="button" id="fn-add-req" class="btn btn--primary btn--sm">+ New Requisition</button>' : ""}
          </div>
        </div>
        <div class="uaf-tabs" style="margin-bottom:0;border-bottom:none;padding-bottom:0;">
          ${tabs.map((t) => `<button type="button" class="uaf-tab ${S.tab === t[0] ? "is-active" : ""}" data-ftab="${t[0]}">${t[1]}</button>`).join("")}
        </div>
      </div>
      <div id="fn-form-slot"></div>
      <div id="fn-body"></div>`;

    root.querySelectorAll("[data-ftab]").forEach((b) => b.addEventListener("click", () => { S.tab = b.dataset.ftab; S.form = null; draw(); }));
    const bi = $("#fn-add-inc"); if (bi) bi.addEventListener("click", () => { S.tab = "income"; S.form = { kind: "income", data: {} }; draw(); });
    const be = $("#fn-add-exp"); if (be) be.addEventListener("click", () => { S.tab = "expenses"; S.form = { kind: "expense", data: {} }; draw(); });
    const br = $("#fn-add-req"); if (br) br.addEventListener("click", () => { S.tab = "requisitions"; S.form = { kind: "req", data: {} }; draw(); });

    if (S.form) drawForm();
    if (S.tab === "overview") drawOverview();
    else if (S.tab === "income") drawIncome();
    else if (S.tab === "expenses") drawExpenses();
    else if (S.tab === "approved") drawRequisitions(true);
    else drawRequisitions(false);
  }

  function drawOverview() {
    const ov = S.overview;
    const usdIn = (ov.incomeTotals && ov.incomeTotals.USD) || 0;
    const usdOut = (ov.expenseTotals && ov.expenseTotals.USD) || 0;
    const bal = Math.round((usdIn - usdOut) * 100) / 100;
    const extraCurrencies = Array.from(new Set(Object.keys(ov.incomeTotals || {}).concat(Object.keys(ov.expenseTotals || {})))).filter((c) => c !== "USD");

    $("#fn-body").innerHTML = `
      <div class="admin-stats-grid">
        <div class="admin-stat-card"><div class="admin-stat-card__label">Total Income (USD)</div><div class="admin-stat-card__value" style="color:var(--green-700);">${money("USD", usdIn)}</div></div>
        <div class="admin-stat-card"><div class="admin-stat-card__label">Total Expenses (USD)</div><div class="admin-stat-card__value" style="color:var(--uaf-red-600);">${money("USD", usdOut)}</div></div>
        <div class="admin-stat-card"><div class="admin-stat-card__label">Net Balance (USD)</div><div class="admin-stat-card__value" style="color:${bal < 0 ? "var(--uaf-red-600)" : "var(--uaf-navy-800)"};">${money("USD", bal)}</div></div>
        <div class="admin-stat-card"><div class="admin-stat-card__label">Pending Requisitions</div><div class="admin-stat-card__value">${ov.reqCounts.submitted}</div></div>
        <div class="admin-stat-card"><div class="admin-stat-card__label">Approved Awaiting Delivery</div><div class="admin-stat-card__value" style="color:var(--green-700);">${ov.reqCounts.approved}</div></div>
      </div>
      ${extraCurrencies.length ? `<div class="admin-card" style="margin-bottom:14px;"><h4 style="margin:0 0 8px;">Other Currencies</h4>${extraCurrencies.map((c) => {
        const i = (ov.incomeTotals && ov.incomeTotals[c]) || 0;
        const o = (ov.expenseTotals && ov.expenseTotals[c]) || 0;
        return `<p style="margin:4px 0;font-size:13.5px;"><strong>${c}:</strong> Income ${money(c, i)} · Expenses ${money(c, o)} · Net <strong>${money(c, i - o)}</strong></p>`;
      }).join("")}</div>` : ""}
      <div class="admin-card">
        <h3 style="margin:0 0 10px;color:var(--uaf-navy-800);">Requisition Pipeline Summary</h3>
        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          ${badge(`Submitted: ${ov.reqCounts.submitted}`, "blue")}
          ${badge(`Adjustment Requested: ${ov.reqCounts.adjustment}`, "amber")}
          ${badge(`Approved (Locked): ${ov.reqCounts.approved}`, "green")}
          ${badge(`Delivered: ${ov.reqCounts.delivered}`, "green")}
          ${badge(`Rejected: ${ov.reqCounts.rejected}`, "red")}
        </div>
      </div>`;
  }

  function drawIncome() {
    const canM = S.overview.canManage;
    const tools = window.__uafTools;
    $("#fn-body").innerHTML = `
      <div class="admin-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
          <h3 style="margin:0;color:var(--uaf-navy-800);">Income Ledger</h3>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${tools ? tools.exportButtonsHtml() : ""}
            ${canM ? '<button type="button" id="inc-new" class="btn btn--primary btn--sm">+ Record Income</button>' : ""}
          </div>
        </div>
        ${S.income.length ? `<div class="admin-table-wrap"><table class="admin-table">
          <thead><tr><th>Date</th><th>Amount</th><th>Source</th><th>Account / Location Saved</th><th>Category</th><th>Note</th><th>By</th>${canM ? "<th></th>" : ""}</tr></thead>
          <tbody>${S.income.map((x) => `<tr>
            <td style="white-space:nowrap;">${esc(fmtDate(x.date))}</td>
            <td style="white-space:nowrap;font-weight:700;color:var(--green-700);">${money(x.currency, x.amount)}</td>
            <td><strong>${esc(x.source)}</strong>${x.referenceNo ? `<div class="admin-muted" style="font-size:11px;">Ref: ${esc(x.referenceNo)}</div>` : ""}</td>
            <td>${esc(x.accountLocation || "—")}</td>
            <td>${badge(x.category || "Income", "blue")}</td>
            <td style="max-width:240px;">${linkify(x.note || "—")}</td>
            <td>${esc(x.recordedBy)}</td>
            ${canM ? `<td style="white-space:nowrap;"><button type="button" class="btn btn--outline btn--sm" data-edit-inc="${esc(x.id)}">Edit</button> <button type="button" class="btn btn--outline btn--sm" style="color:var(--red-700);" data-del-inc="${esc(x.id)}">Del</button></td>` : ""}
          </tr>`).join("")}</tbody></table></div>` : '<p class="admin-muted">No income records yet.</p>'}
      </div>`;

    const bn = $("#inc-new"); if (bn) bn.addEventListener("click", () => { S.form = { kind: "income", data: {} }; drawForm(); });
    root.querySelectorAll("[data-edit-inc]").forEach((b) => b.addEventListener("click", () => {
      const it = S.income.find((x) => x.id === b.dataset.editInc);
      if (it) { S.form = { kind: "income", id: it.id, data: it }; drawForm(); }
    }));
    root.querySelectorAll("[data-del-inc]").forEach((b) => b.addEventListener("click", async () => {
      if (!confirm("Delete this income entry?")) return;
      const r = await callApi("deleteIncome", { token: session.token, id: b.dataset.delInc });
      toast(r.ok ? "Income deleted." : (r.error || "Failed."), r.ok ? "success" : "error");
      if (r.ok) loadAll();
    }));
    if (tools) tools.bindExport(root, () => ({
      base: "UAF_Income_Ledger_" + tools.today(), title: "Income Ledger",
      headers: ["Date", "Currency", "Amount", "Source", "Account / Location", "Category", "Ref", "Note", "Recorded By"],
      rows: S.income.map((x) => [x.date, x.currency, x.amount, x.source, x.accountLocation, x.category, x.referenceNo, x.note, x.recordedBy])
    }), (m, k) => toast(m, k));
  }

  function drawExpenses() {
    const canM = S.overview.canManage;
    const tools = window.__uafTools;
    $("#fn-body").innerHTML = `
      <div class="admin-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
          <h3 style="margin:0;color:var(--uaf-navy-800);">Expenses Ledger</h3>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${tools ? tools.exportButtonsHtml() : ""}
            ${canM ? '<button type="button" id="exp-new" class="btn btn--primary btn--sm">+ Record Expense</button>' : ""}
          </div>
        </div>
        ${S.expenses.length ? `<div class="admin-table-wrap"><table class="admin-table">
          <thead><tr><th>Date</th><th>Amount</th><th>Purpose</th><th>Receiver</th><th>Withdrawn From</th><th>Category</th><th>Note / Receipt</th>${canM ? "<th></th>" : ""}</tr></thead>
          <tbody>${S.expenses.map((x) => `<tr>
            <td style="white-space:nowrap;">${esc(fmtDate(x.date))}</td>
            <td style="white-space:nowrap;font-weight:700;color:var(--uaf-red-600);">${money(x.currency, x.amount)}</td>
            <td><strong>${esc(x.purpose)}</strong>${x.requisitionId ? `<div class="admin-muted" style="font-size:11px;">Req: ${esc(x.requisitionId)}</div>` : ""}</td>
            <td>${esc(x.receiver || "—")}</td>
            <td>${esc(x.withdrawnFrom || "—")}</td>
            <td>${badge(x.category || "Expense", "grey")}</td>
            <td style="max-width:240px;">${linkify(x.note || "")}${x.receiptUrl ? `<div><a href="${esc(x.receiptUrl)}" target="_blank" rel="noopener noreferrer" class="uaf-ext-link">View Receipt</a></div>` : (!x.note ? "—" : "")}</td>
            ${canM ? `<td style="white-space:nowrap;"><button type="button" class="btn btn--outline btn--sm" data-edit-exp="${esc(x.id)}">Edit</button> <button type="button" class="btn btn--outline btn--sm" style="color:var(--red-700);" data-del-exp="${esc(x.id)}">Del</button></td>` : ""}
          </tr>`).join("")}</tbody></table></div>` : '<p class="admin-muted">No expense records yet.</p>'}
      </div>`;

    const bn = $("#exp-new"); if (bn) bn.addEventListener("click", () => { S.form = { kind: "expense", data: {} }; drawForm(); });
    root.querySelectorAll("[data-edit-exp]").forEach((b) => b.addEventListener("click", () => {
      const it = S.expenses.find((x) => x.id === b.dataset.editExp);
      if (it) { S.form = { kind: "expense", id: it.id, data: it }; drawForm(); }
    }));
    root.querySelectorAll("[data-del-exp]").forEach((b) => b.addEventListener("click", async () => {
      if (!confirm("Delete this expense entry?")) return;
      const r = await callApi("deleteExpense", { token: session.token, id: b.dataset.delExp });
      toast(r.ok ? "Expense deleted." : (r.error || "Failed."), r.ok ? "success" : "error");
      if (r.ok) loadAll();
    }));
    if (tools) tools.bindExport(root, () => ({
      base: "UAF_Expenses_Ledger_" + tools.today(), title: "Expenses Ledger",
      headers: ["Date", "Currency", "Amount", "Purpose", "Receiver", "Withdrawn From", "Category", "Requisition ID", "Note", "Recorded By"],
      rows: S.expenses.map((x) => [x.date, x.currency, x.amount, x.purpose, x.receiver, x.withdrawnFrom, x.category, x.requisitionId, x.note, x.recordedBy])
    }), (m, k) => toast(m, k));
  }

  function drawRequisitions(approvedOnly) {
    const ov = S.overview;
    const list = S.requisitions.filter((q) => {
      if (approvedOnly) return q.status === "APPROVED" || q.status === "DELIVERED";
      if (S.reqFilter !== "all" && q.status !== S.reqFilter) return false;
      return true;
    });

    $("#fn-body").innerHTML = `
      <div class="admin-card" style="margin-bottom:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
          <h3 style="margin:0;color:var(--uaf-navy-800);">${approvedOnly ? "Approved Requisitions & Delivery Queue" : "Funding Requisitions"}</h3>
          ${!approvedOnly && ov.canSubmitReq ? '<button type="button" id="req-new-btn" class="btn btn--primary btn--sm">+ New Requisition</button>' : ""}
        </div>
        ${!approvedOnly ? `<div class="admin-filter-bar" style="margin-bottom:0;">
          ${[["all", "All"], ["SUBMITTED", "Submitted"], ["ADJUSTMENT_REQUESTED", "Needs Adjustment"], ["APPROVED", "Approved (Locked)"], ["DELIVERED", "Delivered"], ["REJECTED", "Rejected"]]
            .map((f) => `<button type="button" class="admin-filter-btn ${S.reqFilter === f[0] ? "is-active" : ""}" data-rf="${f[0]}">${f[1]}</button>`).join("")}
        </div>` : '<p class="admin-muted" style="margin:0;">Requests approved by the Executive Director are permanently locked against editing and ready for Admin &amp; Finance delivery.</p>'}
      </div>

      ${list.length ? list.map((q) => {
        const isLocked = q.status === "APPROVED" || q.status === "DELIVERED";
        const isOwner = q.requestedByUserId === ov.meUserId || (ov.meEmail && q.requestedByEmail === ov.meEmail);
        const canEdit = !isLocked && (isOwner || ov.canApproveReq);
        const canED = ov.canApproveReq && (q.status === "SUBMITTED" || q.status === "ADJUSTMENT_REQUESTED");
        const canDeliver = ov.canManage && q.status === "APPROVED";

        return `<div class="admin-card" style="margin-bottom:12px;border-left:4px solid ${q.status === "APPROVED" ? "var(--green-600)" : q.status === "ADJUSTMENT_REQUESTED" ? "var(--amber-600)" : q.status === "REJECTED" ? "var(--red-600)" : "var(--uaf-navy-800)"};">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;">
            <div>
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <strong style="font-size:15.5px;color:var(--uaf-navy-800);">${esc(q.purpose)}</strong>
                ${badge(q.status.replace(/_/g, " "), reqKind(q.status))}
                ${isLocked ? badge("🔒 Locked", "grey") : ""}
              </div>
              <div class="admin-muted" style="font-size:12px;margin-top:4px;">
                Requested by <strong>${esc(q.requestedByName)}</strong> · Date: ${esc(fmtDate(q.date))} · Account: <strong>${esc(q.account || "—")}</strong> ${q.revisionCount ? `· Rev ${q.revisionCount}` : ""}
              </div>
            </div>
            <div style="font-size:20px;font-weight:800;color:var(--uaf-navy-800);white-space:nowrap;">${money(q.currency, q.amount)}</div>
          </div>
          ${q.note ? `<div style="margin-top:8px;font-size:13px;line-height:1.5;">${linkify(q.note)}</div>` : ""}
          ${q.edFeedback ? `<div style="margin-top:10px;padding:10px 12px;background:${q.status === "ADJUSTMENT_REQUESTED" ? "var(--amber-050)" : q.status === "REJECTED" ? "var(--red-050)" : "var(--green-050)"};border-radius:8px;font-size:12.5px;">
            <strong>Executive Director Feedback (${esc(q.edActionBy || "ED")} · ${esc(fmtDateTime(q.edActionAt))}):</strong> ${linkify(q.edFeedback)}
          </div>` : ""}
          ${q.status === "DELIVERED" ? `<div style="margin-top:8px;padding:8px 12px;background:var(--uaf-navy-050);border-radius:8px;font-size:12.5px;">
            <strong>Delivered by ${esc(q.deliveredBy)} on ${esc(fmtDateTime(q.deliveredAt))}</strong>${q.deliveryNote ? ` — ${linkify(q.deliveryNote)}` : ""}
          </div>` : ""}

          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;padding-top:10px;border-top:1px solid var(--border);align-items:center;">
            ${canEdit ? `<button type="button" class="btn btn--outline btn--sm" data-edit-req="${esc(q.id)}">✎ Edit &amp; Resend</button>` : ""}
            ${canED ? `
              <input type="text" placeholder="ED feedback / reason…" data-ed-fb="${esc(q.id)}" style="${INPUT}flex:1;min-width:180px;padding:6px 10px;" />
              <button type="button" class="btn btn--success btn--sm" data-ed-act="APPROVED" data-rid="${esc(q.id)}">✓ Approve &amp; Lock</button>
              <button type="button" class="btn btn--outline btn--sm" data-ed-act="ADJUSTMENT_REQUESTED" data-rid="${esc(q.id)}">↩ Request Adjustment</button>
              <button type="button" class="btn btn--outline btn--sm" style="color:var(--red-700);" data-ed-act="REJECTED" data-rid="${esc(q.id)}">✕ Reject</button>` : ""}
            ${canDeliver ? `
              <input type="text" placeholder="Delivery note / reference…" data-deliv-note="${esc(q.id)}" style="${INPUT}flex:1;min-width:160px;padding:6px 10px;" />
              <button type="button" class="btn btn--primary btn--sm" data-deliver="${esc(q.id)}">✓ Mark Delivered &amp; Log Expense</button>` : ""}
          </div>
        </div>`;
      }).join("") : '<div class="admin-card"><p class="admin-muted">No requisitions match this view.</p></div>'}`;

    const rn = $("#req-new-btn"); if (rn) rn.addEventListener("click", () => { S.form = { kind: "req", data: {} }; drawForm(); });
    root.querySelectorAll("[data-rf]").forEach((b) => b.addEventListener("click", () => { S.reqFilter = b.dataset.rf; drawRequisitions(false); }));
    root.querySelectorAll("[data-edit-req]").forEach((b) => b.addEventListener("click", () => {
      const it = S.requisitions.find((x) => x.id === b.dataset.editReq);
      if (it) { S.form = { kind: "req", id: it.id, data: it }; drawForm(); }
    }));
    root.querySelectorAll("[data-ed-act]").forEach((b) => b.addEventListener("click", async () => {
      const id = b.dataset.rid;
      const fbEl = root.querySelector(`[data-ed-fb="${id}"]`);
      const feedback = fbEl ? fbEl.value.trim() : "";
      if (b.dataset.edAct !== "APPROVED" && !feedback) {
        toast("Please type feedback before requesting adjustment or rejecting.", "error");
        return;
      }
      if (b.dataset.edAct === "APPROVED" && !confirm("Approve and permanently LOCK this requisition? Once approved, it cannot be edited again and moves to Admin & Finance for delivery.")) return;
      b.disabled = true;
      const r = await callApi("edActionRequisition", { token: session.token, id, decision: b.dataset.edAct, feedback });
      toast(r.ok ? "ED decision saved & requester notified." : (r.error || "Failed."), r.ok ? "success" : "error");
      if (r.ok) loadAll(); else b.disabled = false;
    }));
    root.querySelectorAll("[data-deliver]").forEach((b) => b.addEventListener("click", async () => {
      const id = b.dataset.deliver;
      const noteEl = root.querySelector(`[data-deliv-note="${id}"]`);
      if (!confirm("Mark this ED-approved requisition as DELIVERED and automatically log it in Expenses?")) return;
      b.disabled = true;
      const r = await callApi("deliverRequisition", { token: session.token, id, deliveryNote: noteEl ? noteEl.value.trim() : "", recordExpense: true });
      toast(r.ok ? "Requisition delivered & expense recorded!" : (r.error || "Failed."), r.ok ? "success" : "error");
      if (r.ok) loadAll(); else b.disabled = false;
    }));
  }

  function drawForm() {
    const slot = $("#fn-form-slot");
    if (!slot || !S.form) return;
    const f = S.form, d = f.data || {};
    const curOpts = CURRENCIES.map((c) => `<option ${(d.currency || "USD") === c ? "selected" : ""}>${c}</option>`).join("");
    let html = "";
    if (f.kind === "income") {
      html = `<div class="admin-card" style="margin-bottom:14px;border-top:4px solid var(--green-600);">
        <h3 style="margin:0 0 12px;">${f.id ? "Edit Income Entry" : "Record Income"}</h3>
        <div class="form-row-3">
          ${field("fi-date", "Date *", d.date || new Date().toISOString().slice(0, 10), "date")}
          <div class="form-field"><label for="fi-cur">Currency</label><select id="fi-cur">${curOpts}</select></div>
          ${field("fi-amt", "Amount *", d.amount || "", "number", 'step="0.01" min="0"')}
        </div>
        <div class="form-row-2">
          ${field("fi-src", "Source (Donor / Grant / Event) *", d.source)}
          ${field("fi-acc", "Account / Location Saved", d.accountLocation)}
        </div>
        <div class="form-row-2">
          ${field("fi-cat", "Category", d.category || "Donation / Grant")}
          ${field("fi-ref", "Reference / Receipt No.", d.referenceNo)}
        </div>
        ${area("fi-note", "Note / Details", d.note, 2)}
        <div id="fn-ferr" class="admin-error is-hidden"></div>
        <div style="display:flex;gap:8px;"><button type="button" id="fn-fsave" class="btn btn--primary">Save Income</button><button type="button" id="fn-fcancel" class="btn btn--outline">Cancel</button></div>
      </div>`;
    } else if (f.kind === "expense") {
      html = `<div class="admin-card" style="margin-bottom:14px;border-top:4px solid var(--uaf-red-600);">
        <h3 style="margin:0 0 12px;">${f.id ? "Edit Expense Entry" : "Record Expense"}</h3>
        <div class="form-row-3">
          ${field("fe-date", "Date *", d.date || new Date().toISOString().slice(0, 10), "date")}
          <div class="form-field"><label for="fe-cur">Currency</label><select id="fe-cur">${curOpts}</select></div>
          ${field("fe-amt", "Amount *", d.amount || "", "number", 'step="0.01" min="0"')}
        </div>
        <div class="form-row-2">
          ${field("fe-purp", "Purpose *", d.purpose)}
          ${field("fe-rec", "Receiver / Payee", d.receiver)}
        </div>
        <div class="form-row-3">
          ${field("fe-from", "Withdrawn From (Account / Cash Box)", d.withdrawnFrom)}
          ${field("fe-cat", "Category", d.category || "Operations")}
          ${field("fe-ref", "Reference No.", d.referenceNo)}
        </div>
        ${field("fe-rurl", "Receipt Link (optional URL)", d.receiptUrl)}
        ${area("fe-note", "Note / Details", d.note, 2)}
        <div id="fn-ferr" class="admin-error is-hidden"></div>
        <div style="display:flex;gap:8px;"><button type="button" id="fn-fsave" class="btn btn--primary">Save Expense</button><button type="button" id="fn-fcancel" class="btn btn--outline">Cancel</button></div>
      </div>`;
    } else {
      html = `<div class="admin-card" style="margin-bottom:14px;border-top:4px solid var(--uaf-navy-800);">
        <h3 style="margin:0 0 12px;">${f.id ? "Edit & Resend Requisition" : "Submit New Funding Requisition"}</h3>
        <p class="admin-muted" style="margin:0 0 12px;">Submits to <strong>Admin &amp; Finance</strong> and the <strong>Executive Director (Super Admin)</strong>. Once approved by the ED, this requisition locks automatically.</p>
        <div class="form-row-3">
          ${field("fr-date", "Date *", d.date || new Date().toISOString().slice(0, 10), "date")}
          <div class="form-field"><label for="fr-cur">Currency</label><select id="fr-cur">${curOpts}</select></div>
          ${field("fr-amt", "Amount Requested *", d.amount || "", "number", 'step="0.01" min="0"')}
        </div>
        <div class="form-row-2">
          ${field("fr-purp", "Purpose *", d.purpose)}
          ${field("fr-acc", "Account / Mobile Money / Bank Details", d.account)}
        </div>
        ${area("fr-note", "Justification / Note", d.note, 3)}
        <div id="fn-ferr" class="admin-error is-hidden"></div>
        <div style="display:flex;gap:8px;"><button type="button" id="fn-fsave" class="btn btn--primary">${f.id ? "Resend to ED & Finance" : "Submit Requisition"}</button><button type="button" id="fn-fcancel" class="btn btn--outline">Cancel</button></div>
      </div>`;
    }
    slot.innerHTML = html;
    slot.scrollIntoView({ behavior: "smooth", block: "nearest" });
    $("#fn-fcancel").addEventListener("click", () => { S.form = null; slot.innerHTML = ""; });
    $("#fn-fsave").addEventListener("click", async () => {
      const err = $("#fn-ferr"); err.classList.add("is-hidden");
      let r;
      if (f.kind === "income") {
        r = await callApi("saveIncome", { token: session.token, id: f.id, date: $("#fi-date").value, currency: $("#fi-cur").value, amount: $("#fi-amt").value, source: $("#fi-src").value, accountLocation: $("#fi-acc").value, category: $("#fi-cat").value, referenceNo: $("#fi-ref").value, note: $("#fi-note").value });
      } else if (f.kind === "expense") {
        r = await callApi("saveExpense", { token: session.token, id: f.id, date: $("#fe-date").value, currency: $("#fe-cur").value, amount: $("#fe-amt").value, purpose: $("#fe-purp").value, receiver: $("#fe-rec").value, withdrawnFrom: $("#fe-from").value, category: $("#fe-cat").value, referenceNo: $("#fe-ref").value, receiptUrl: $("#fe-rurl").value, note: $("#fe-note").value });
      } else {
        const act = f.id ? "updateRequisition" : "createRequisition";
        r = await callApi(act, { token: session.token, id: f.id, date: $("#fr-date").value, currency: $("#fr-cur").value, amount: $("#fr-amt").value, purpose: $("#fr-purp").value, account: $("#fr-acc").value, note: $("#fr-note").value });
      }
      if (!r.ok) { err.textContent = r.error || "Failed to save."; err.classList.remove("is-hidden"); return; }
      toast("Saved successfully.", "success");
      S.form = null;
      loadAll();
    });
  }

  window.__uafRegisterAdminModule && window.__uafRegisterAdminModule("finance", (c, s) => render(c, s));
  window.__uafRegisterAdminModule && window.__uafRegisterAdminModule("requisitions", (c, s) => render(c, s, "requisitions"));
})();
