/* =========================================================
   UAF IMPACT — ADMIN: PROGRAMS / PROJECTS, ASSIGNMENTS,
   EXPECTATIONS FORM, ACTUAL RESULTS REPORTING & PDFs (v31)
   ---------------------------------------------------------
   - Super Admin / MANAGE_PROGRAMS: create/edit/delete programs
     with expectations, expected outcome, start/end dates, phases,
     targets, budget, location, priority, and assigned user.
   - Assigned member: opens assigned program, fills structured
     Actual Results Report against every set expectation, submits
     to DB + auto-generates PDF saved into Admin File List.
   - Preserves legacy Impact Data log & date-range PDF export.
   ========================================================= */
(() => {
  "use strict";
  const T = window.__uafTeam;
  if (!T) return;
  const { callApi, esc, can, fmtDate, fmtDateTime, field, area, badge, INPUT, SMALL_BTN } = T;
  const toast = (m, t) => window.__uafToast && window.__uafToast(m, t);

  const PROJ_STATUSES = ["Planned", "Active", "In Progress", "Submitted", "Completed", "On Hold"];
  const PRIORITIES = ["Low", "Medium", "High", "Critical"];
  const ACH_STATUSES = ["In Progress", "Partially Achieved", "Achieved", "Exceeded", "Delayed", "Not Started"];
  const PHASE_STATUSES = ["Planned", "In Progress", "Completed", "On Hold"];

  const S = {
    programs: [], impact: [], reports: [], assignees: [],
    canManage: false, canImpact: false, meUserId: "", meEmail: "",
    filter: "all", search: "",
    selected: null, detailTab: "overview",
    activePhaseKey: "",
    phaseState: {}, // keyed by `${programId}::${phaseKey}` -> { reportId, reportFile, phaseEvidence, expEvidence: { [eid]: [] } }
    form: null, expDraft: [], phaseDraft: [],
    msg: ""
  };
  let root = null, session = null;
  const $ = (s) => root.querySelector(s);

  function statusKind(st) {
    const s = String(st || "").toLowerCase();
    if (s.includes("complet") || s.includes("approv") || s.includes("achiev") || s.includes("exceed")) return "green";
    if (s.includes("submit") || s.includes("active") || s.includes("review")) return "blue";
    if (s.includes("progress") || s.includes("partial") || s.includes("hold")) return "amber";
    if (s.includes("delay") || s.includes("revis") || s.includes("critical")) return "red";
    return "grey";
  }

  function isAssignedToMe(p) {
    if (!p) return false;
    if (p.assignedUserId && S.meUserId && p.assignedUserId === S.meUserId) return true;
    if (p.assignedUserEmail && S.meEmail && p.assignedUserEmail.toLowerCase() === S.meEmail.toLowerCase()) return true;
    return false;
  }

  async function render(container, sess) {
    root = container; session = sess;
    root.innerHTML = '<div class="admin-card"><p class="admin-muted">Loading programs &amp; projects…</p></div>';
    try {
      const reqs = [
        callApi("listPrograms", { token: session.token }),
        callApi("listImpact", { token: session.token }),
        callApi("listProgramReports", { token: session.token })
      ];
      if (can(session, "MANAGE_PROGRAMS")) reqs.push(callApi("listProgramAssignees", { token: session.token }));
      const res = await Promise.all(reqs);
      const p = res[0], i = res[1], rp = res[2], as = res[3];
      if (!p.ok) {
        root.innerHTML = `<div class="admin-card"><h2>UAF Programs</h2><p class="admin-error">${esc(p.error || "Could not load.")}</p></div>`;
        return;
      }
      S.programs = p.programs || [];
      S.canManage = !!p.canManage;
      S.canImpact = !!p.canImpact;
      S.meUserId = p.meUserId || "";
      S.meEmail = p.meEmail || "";
      S.impact = (i && i.ok) ? (i.impact || []) : [];
      S.reports = (rp && rp.ok) ? (rp.reports || []) : [];
      if (as && as.ok) S.assignees = as.users || [];

      if (S.selected && S.programs.some((x) => x.id === S.selected)) drawDetail();
      else { S.selected = null; drawList(); }
    } catch (e) {
      root.innerHTML = '<div class="admin-card"><h2>UAF Programs</h2><p class="admin-error">Could not reach the server.</p></div>';
    }
  }

  const flash = () => S.msg ? `<div class="admin-flash admin-flash--success">${esc(S.msg)}</div>` : "";

  /* ================= LIST VIEW ================= */
  function drawList() {
    S.selected = null;
    const assignedCount = S.programs.filter(isAssignedToMe).length;
    const activeCount = S.programs.filter((p) => p.projectStatus === "Active" || p.projectStatus === "In Progress").length;
    const q = S.search.trim().toLowerCase();

    const filtered = S.programs.filter((p) => {
      if (S.filter === "mine" && !isAssignedToMe(p)) return false;
      if (S.filter === "active" && p.projectStatus !== "Active" && p.projectStatus !== "In Progress") return false;
      if (S.filter === "planned" && p.projectStatus !== "Planned") return false;
      if (S.filter === "completed" && p.projectStatus !== "Completed" && p.projectStatus !== "Submitted") return false;
      if (q && !(p.title + " " + p.shortCode + " " + p.assignedUserName + " " + p.location + " " + p.description).toLowerCase().includes(q)) return false;
      return true;
    });

    const cards = filtered.map((p) => {
      const mine = isAssignedToMe(p);
      const rptCount = S.reports.filter((r) => r.programId === p.id).length;
      const reached = S.impact.filter((x) => x.programId === p.id).reduce((a, x) => a + x.maleReached + x.femaleReached, 0);
      return `
        <article class="prog-card ${mine ? "prog-card--assigned" : ""}">
          <div class="prog-card__head">
            <div>
              <h3 class="prog-card__title">${esc(p.title)}</h3>
              <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:6px;">
                ${p.shortCode ? badge(p.shortCode, "blue") : ""}
                ${badge(p.projectStatus || "Active", statusKind(p.projectStatus))}
                ${p.priority === "Critical" || p.priority === "High" ? badge(p.priority, "red") : ""}
                ${mine ? badge("Assigned to You", "red") : ""}
                ${p.status === "ACTIVE" ? badge("Public", "green") : badge("Internal", "grey")}
              </div>
            </div>
          </div>
          ${p.description ? `<p class="admin-muted" style="margin:0;font-size:12.5px;">${esc(p.description).slice(0, 150)}${p.description.length > 150 ? "…" : ""}</p>` : ""}
          <div class="prog-card__meta">
            <div>
              <div class="prog-card__meta-label">Assigned To</div>
              <div class="prog-card__meta-val">${p.assignedUserName ? esc(p.assignedUserName) : '<span class="admin-muted">Unassigned</span>'}</div>
            </div>
            <div>
              <div class="prog-card__meta-label">Timeline</div>
              <div class="prog-card__meta-val">${p.startDate ? esc(fmtDate(p.startDate)) : "—"} → ${p.endDate ? esc(fmtDate(p.endDate)) : "—"}</div>
            </div>
            <div>
              <div class="prog-card__meta-label">Expectations / Phases</div>
              <div class="prog-card__meta-val">${(p.expectations || []).length} expectations · ${(p.phases || []).length} phases</div>
            </div>
            <div>
              <div class="prog-card__meta-label">Reports / Reached</div>
              <div class="prog-card__meta-val">${rptCount} report(s) · ${reached} reached</div>
            </div>
          </div>
          <div class="prog-card__actions">
            <button type="button" class="btn btn--primary btn--sm" data-act="view" data-id="${esc(p.id)}">Open Plan</button>
            <button type="button" class="btn btn--outline btn--sm" data-act="report" data-id="${esc(p.id)}">Submit Report</button>
            ${S.canManage ? `
              <button type="button" class="btn btn--outline btn--sm" data-act="edit" data-id="${esc(p.id)}">Edit</button>
              <button type="button" class="btn btn--outline btn--sm" style="color:var(--red-700);" data-act="delete" data-id="${esc(p.id)}">Delete</button>` : ""}
          </div>
        </article>`;
    }).join("");

    root.innerHTML = `
      <div class="admin-card" style="margin-bottom:16px;">
        <div class="admin-module-header" style="margin-bottom:6px;">
          <div>
            <h2>Programs &amp; Projects</h2>
            <p class="admin-muted" style="margin:4px 0 0;">${S.canManage
              ? "Create programs with expectations, dates, phases, targets, and assign responsibility to team members. Submitted reports auto-save as PDFs in Files & Reports."
              : "View programs assigned to you, review expectations, and submit actual results reports directly to admin."}</p>
          </div>
          ${S.canManage ? '<button type="button" id="pg-new" class="btn btn--primary">+ Create Program / Project</button>' : ""}
        </div>
      </div>

      ${flash()}

      <div class="admin-stats-grid">
        <div class="admin-stat-card"><div class="admin-stat-card__label">Total Programs</div><div class="admin-stat-card__value">${S.programs.length}</div></div>
        <div class="admin-stat-card"><div class="admin-stat-card__label">Assigned to Me</div><div class="admin-stat-card__value" style="color:var(--uaf-red-600);">${assignedCount}</div></div>
        <div class="admin-stat-card"><div class="admin-stat-card__label">Active / In Progress</div><div class="admin-stat-card__value">${activeCount}</div></div>
        <div class="admin-stat-card"><div class="admin-stat-card__label">Submitted Reports</div><div class="admin-stat-card__value" style="color:var(--green-700);">${S.reports.length}</div></div>
      </div>

      <div class="admin-card" style="margin-bottom:16px;padding:14px 16px;">
        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;justify-content:space-between;">
          <div class="admin-filter-bar" style="margin-bottom:0;">
            ${[
              ["all", "All"],
              ["mine", `Assigned to Me (${assignedCount})`],
              ["active", "Active"],
              ["planned", "Planned"],
              ["completed", "Submitted / Completed"]
            ].map((f) => `<button type="button" class="admin-filter-btn ${S.filter === f[0] ? "is-active" : ""}" data-filter="${f[0]}">${f[1]}</button>`).join("")}
          </div>
          <input id="pg-search" placeholder="Search programs, assignee, location…" value="${esc(S.search)}" style="${INPUT}max-width:260px;padding:7px 12px;" />
        </div>
      </div>

      ${S.form ? formHtml() : ""}

      <div class="prog-grid">${cards || '<div class="admin-card" style="grid-column:1/-1;"><p class="admin-muted">No programs match this view yet.</p></div>'}</div>`;
    S.msg = "";

    const n = $("#pg-new");
    if (n) n.addEventListener("click", () => {
      S.form = { mode: "new", data: { projectStatus: "Active", priority: "Medium", status: "ACTIVE" } };
      S.expDraft = [{ title: "", metric: "", targetValue: "", unit: "" }];
      S.phaseDraft = [{ name: "Phase 1: Planning", startDate: "", endDate: "", status: "Planned", deliverables: "" }];
      drawList();
      const fe = $("#pf-card"); if (fe) fe.scrollIntoView({ behavior: "smooth" });
    });

    root.querySelectorAll("[data-filter]").forEach((b) => b.addEventListener("click", () => { S.filter = b.dataset.filter; drawList(); }));
    const sr = $("#pg-search");
    if (sr) sr.addEventListener("input", (e) => {
      S.search = e.target.value;
      const pos = e.target.selectionStart;
      drawList();
      const el = $("#pg-search"); if (el) { el.focus(); el.setSelectionRange(pos, pos); }
    });
    root.querySelectorAll("button[data-act]").forEach((b) => b.addEventListener("click", () => onListAction(b.dataset.act, b.dataset.id)));
    wireForm();
  }

  async function onListAction(act, id) {
    const p = S.programs.find((x) => x.id === id);
    if (!p) return;
    if (act === "view") { S.selected = id; S.detailTab = "overview"; S.form = null; drawDetail(); }
    if (act === "report") { S.selected = id; S.detailTab = "submit"; S.form = null; drawDetail(); }
    if (act === "edit") {
      S.form = { mode: "edit", id, data: p };
      S.expDraft = (p.expectations && p.expectations.length) ? p.expectations.map((e) => Object.assign({}, e)) : [{ title: "", metric: "", targetValue: "", unit: "" }];
      S.phaseDraft = (p.phases && p.phases.length) ? p.phases.map((ph) => Object.assign({}, ph)) : [];
      drawList();
      const fe = $("#pf-card"); if (fe) fe.scrollIntoView({ behavior: "smooth" });
    }
    if (act === "delete") {
      if (!confirm(`Delete "${p.title}"? Previously archived PDF reports remain in Files & Reports.`)) return;
      const r = await callApi("deleteProgram", { token: session.token, programId: id });
      toast(r.ok ? "Program deleted." : (r.error || "Failed."), r.ok ? "success" : "error");
      render(root, session);
    }
  }

  /* ================= CREATE / EDIT PROGRAM FORM ================= */
  function renderExpRows() {
    return S.expDraft.map((e, i) => `
      <div class="builder-row builder-row--exp" data-exp-idx="${i}">
        <div class="form-field" style="margin:0;"><label>Expectation / Deliverable ${i + 1}</label>
          <input type="text" class="exp-title" value="${esc(e.title || "")}" placeholder="e.g. Enroll out-of-school children" /></div>
        <div class="form-field" style="margin:0;"><label>Indicator / Metric</label>
          <input type="text" class="exp-metric" value="${esc(e.metric || "")}" placeholder="e.g. # Children enrolled" /></div>
        <div class="form-field" style="margin:0;"><label>Target</label>
          <input type="text" class="exp-target" value="${esc(e.targetValue || "")}" placeholder="e.g. 100" /></div>
        <div class="form-field" style="margin:0;"><label>Unit</label>
          <input type="text" class="exp-unit" value="${esc(e.unit || "")}" placeholder="students" /></div>
        <button type="button" class="btn btn--outline btn--sm" data-rm-exp="${i}" style="color:var(--red-700);height:38px;" title="Remove">✕</button>
      </div>`).join("");
  }

  function renderPhaseRows() {
    return S.phaseDraft.map((ph, i) => `
      <div class="builder-row builder-row--phase" data-ph-idx="${i}">
        <div class="form-field" style="margin:0;"><label>Phase Name</label>
          <input type="text" class="ph-name" value="${esc(ph.name || "")}" placeholder="e.g. Phase 1: Baseline" /></div>
        <div class="form-field" style="margin:0;"><label>Start Date</label>
          <input type="date" class="ph-start" value="${esc(ph.startDate || "")}" /></div>
        <div class="form-field" style="margin:0;"><label>End Date</label>
          <input type="date" class="ph-end" value="${esc(ph.endDate || "")}" /></div>
        <div class="form-field" style="margin:0;"><label>Status</label>
          <select class="ph-status">${PHASE_STATUSES.map((s) => `<option ${ph.status === s ? "selected" : ""}>${s}</option>`).join("")}</select></div>
        <button type="button" class="btn btn--outline btn--sm" data-rm-ph="${i}" style="color:var(--red-700);height:38px;" title="Remove">✕</button>
        <div class="form-field" style="margin:0;grid-column:1/-1;"><label>Key Deliverables / Activities</label>
          <input type="text" class="ph-deliv" value="${esc(ph.deliverables || "")}" placeholder="Brief summary of deliverables for this phase" /></div>
      </div>`).join("");
  }

  function syncDraftsFromDom() {
    root.querySelectorAll("[data-exp-idx]").forEach((rowEl) => {
      const i = Number(rowEl.dataset.expIdx);
      if (S.expDraft[i]) {
        S.expDraft[i].title = rowEl.querySelector(".exp-title").value;
        S.expDraft[i].metric = rowEl.querySelector(".exp-metric").value;
        S.expDraft[i].targetValue = rowEl.querySelector(".exp-target").value;
        S.expDraft[i].unit = rowEl.querySelector(".exp-unit").value;
      }
    });
    root.querySelectorAll("[data-ph-idx]").forEach((rowEl) => {
      const i = Number(rowEl.dataset.phIdx);
      if (S.phaseDraft[i]) {
        S.phaseDraft[i].name = rowEl.querySelector(".ph-name").value;
        S.phaseDraft[i].startDate = rowEl.querySelector(".ph-start").value;
        S.phaseDraft[i].endDate = rowEl.querySelector(".ph-end").value;
        S.phaseDraft[i].status = rowEl.querySelector(".ph-status").value;
        S.phaseDraft[i].deliverables = rowEl.querySelector(".ph-deliv").value;
      }
    });
  }

  function formHtml() {
    const d = S.form.data || {};
    const assigneeOpts = ['<option value="">— Unassigned —</option>'].concat(
      S.assignees.map((u) => `<option value="${esc(u.userId)}" data-name="${esc(u.name)}" data-email="${esc(u.email)}" ${d.assignedUserId === u.userId ? "selected" : ""}>${esc(u.name)} (${esc(u.email)} · ${esc(u.role.replace(/_/g, " "))})</option>`)
    ).join("");

    return `
      <div class="admin-card" id="pf-card" style="margin-bottom:18px;border-top:4px solid var(--uaf-navy-800);">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
          <h3 style="margin:0;font-size:18px;color:var(--uaf-navy-800);">${S.form.mode === "edit" ? "Edit Program / Project" : "Create New Program / Project"}</h3>
          <button type="button" id="pf-close" class="btn btn--outline btn--sm">✕ Close</button>
        </div>

        <h4 style="margin:0 0 10px;font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:var(--ink-500);">1. Core Details &amp; Assignment</h4>
        <div class="form-row-2">
          ${field("pf-title", "Program / Project Title *", d.title)}
          ${field("pf-code", "Short Code (e.g. NIC-2026)", d.shortCode)}
        </div>
        <div class="form-row-3">
          <div class="form-field"><label for="pf-assignee">Assign Responsible User</label>
            <select id="pf-assignee">${assigneeOpts}</select></div>
          <div class="form-field"><label for="pf-pstatus">Project Status</label>
            <select id="pf-pstatus">${PROJ_STATUSES.map((s) => `<option ${(d.projectStatus || "Active") === s ? "selected" : ""}>${s}</option>`).join("")}</select></div>
          <div class="form-field"><label for="pf-priority">Priority</label>
            <select id="pf-priority">${PRIORITIES.map((s) => `<option ${(d.priority || "Medium") === s ? "selected" : ""}>${s}</option>`).join("")}</select></div>
        </div>
        <div class="form-row-3">
          ${field("pf-start", "Start Date", d.startDate, "date")}
          ${field("pf-end", "End Date / Deadline", d.endDate, "date")}
          ${field("pf-location", "Location / County", d.location)}
        </div>
        <div class="form-row-3">
          ${field("pf-cat", "Public Tag (e.g. Flagship)", d.category)}
          ${field("pf-budget", "Budget / Resources (optional)", d.budget)}
          ${field("pf-order", "Display Order (1 = first)", d.displayOrder || "", "number")}
        </div>

        <h4 style="margin:16px 0 10px;font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:var(--ink-500);">2. Targets, Expected Outcome &amp; Description</h4>
        <div class="form-row-2">
          ${field("pf-target", "Target Beneficiaries", d.targetBeneficiaries)}
          ${field("pf-tsum", "Target Summary (e.g. 500 children across 10 schools)", d.targetSummary)}
        </div>
        ${area("pf-desc", "Description / Introduction", d.description, 2)}
        ${area("pf-outcome", "Expected Outcome / Success Criteria *", d.expectedOutcome, 3)}
        ${area("pf-obj", "Objectives", d.objectives, 2)}
        ${area("pf-details", "Other Important Project Details", d.details, 3)}

        <div style="display:flex;justify-content:space-between;align-items:center;margin:18px 0 8px;">
          <h4 style="margin:0;font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:var(--ink-500);">3. Expectations (Used to Build the Actual Results Report Form)</h4>
          <button type="button" id="pf-add-exp" class="btn btn--outline btn--sm">+ Add Expectation</button>
        </div>
        <div id="pf-exp-list">${renderExpRows() || '<p class="admin-muted">Click "+ Add Expectation" to define measurable expectations.</p>'}</div>

        <div style="display:flex;justify-content:space-between;align-items:center;margin:18px 0 8px;">
          <h4 style="margin:0;font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:var(--ink-500);">4. Project Phases &amp; Schedule</h4>
          <button type="button" id="pf-add-ph" class="btn btn--outline btn--sm">+ Add Phase</button>
        </div>
        <div id="pf-ph-list">${renderPhaseRows() || '<p class="admin-muted">No phases added yet.</p>'}</div>

        <div style="display:flex;gap:18px;flex-wrap:wrap;margin:12px 0;">
          <label style="display:flex;gap:8px;align-items:center;font-size:13px;">
            <input type="checkbox" id="pf-public" ${!d.status || d.status === "ACTIVE" ? "checked" : ""} /> Show on public website
          </label>
          <label style="display:flex;gap:8px;align-items:center;font-size:13px;">
            <input type="checkbox" id="pf-notify" checked /> Email assigned user about this assignment
          </label>
        </div>

        <div id="pf-error" class="admin-error is-hidden"></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" id="pf-save" class="btn btn--primary">Save Program / Project</button>
          <button type="button" id="pf-cancel" class="btn btn--outline">Cancel</button>
        </div>
      </div>`;
  }

  function wireForm() {
    const save = $("#pf-save");
    if (!save) return;
    const close = () => { S.form = null; S.selected ? drawDetail() : drawList(); };
    $("#pf-cancel").addEventListener("click", close);
    const cl = $("#pf-close"); if (cl) cl.addEventListener("click", close);

    const rerenderExp = () => {
      $("#pf-exp-list").innerHTML = renderExpRows() || '<p class="admin-muted">No expectations yet.</p>';
      root.querySelectorAll("[data-rm-exp]").forEach((b) => b.addEventListener("click", () => {
        syncDraftsFromDom();
        S.expDraft.splice(Number(b.dataset.rmExp), 1);
        rerenderExp();
      }));
    };
    const rerenderPh = () => {
      $("#pf-ph-list").innerHTML = renderPhaseRows() || '<p class="admin-muted">No phases added yet.</p>';
      root.querySelectorAll("[data-rm-ph]").forEach((b) => b.addEventListener("click", () => {
        syncDraftsFromDom();
        S.phaseDraft.splice(Number(b.dataset.rmPh), 1);
        rerenderPh();
      }));
    };
    $("#pf-add-exp").addEventListener("click", () => {
      syncDraftsFromDom();
      S.expDraft.push({ title: "", metric: "", targetValue: "", unit: "" });
      rerenderExp();
    });
    $("#pf-add-ph").addEventListener("click", () => {
      syncDraftsFromDom();
      S.phaseDraft.push({ name: "Phase " + (S.phaseDraft.length + 1), startDate: "", endDate: "", status: "Planned", deliverables: "" });
      rerenderPh();
    });
    root.querySelectorAll("[data-rm-exp]").forEach((b) => b.addEventListener("click", () => {
      syncDraftsFromDom(); S.expDraft.splice(Number(b.dataset.rmExp), 1); rerenderExp();
    }));
    root.querySelectorAll("[data-rm-ph]").forEach((b) => b.addEventListener("click", () => {
      syncDraftsFromDom(); S.phaseDraft.splice(Number(b.dataset.rmPh), 1); rerenderPh();
    }));

    save.addEventListener("click", async () => {
      syncDraftsFromDom();
      const err = $("#pf-error"); err.classList.add("is-hidden");
      const sel = $("#pf-assignee");
      const opt = sel && sel.selectedOptions[0];
      const payload = {
        token: session.token,
        title: $("#pf-title").value,
        shortCode: $("#pf-code").value,
        category: $("#pf-cat").value,
        description: $("#pf-desc").value,
        expectedOutcome: $("#pf-outcome").value,
        targetBeneficiaries: $("#pf-target").value,
        targetSummary: $("#pf-tsum").value,
        objectives: $("#pf-obj").value,
        details: $("#pf-details").value,
        startDate: $("#pf-start").value,
        endDate: $("#pf-end").value,
        location: $("#pf-location").value,
        budget: $("#pf-budget").value,
        priority: $("#pf-priority").value,
        projectStatus: $("#pf-pstatus").value,
        displayOrder: $("#pf-order").value,
        status: $("#pf-public").checked ? "ACTIVE" : "DRAFT",
        notifyAssignee: $("#pf-notify").checked,
        assignedUserId: sel ? sel.value : "",
        assignedUserName: opt && opt.dataset ? (opt.dataset.name || "") : "",
        assignedUserEmail: opt && opt.dataset ? (opt.dataset.email || "") : "",
        expectations: S.expDraft.filter((e) => (e.title || "").trim()),
        phases: S.phaseDraft.filter((ph) => (ph.name || "").trim())
      };
      save.disabled = true; save.textContent = "Saving…";
      try {
        let r;
        if (S.form.mode === "edit") { payload.programId = S.form.id; r = await callApi("updateProgram", payload); }
        else r = await callApi("createProgram", payload);
        if (!r.ok) {
          err.textContent = r.error || "Failed to save program.";
          err.classList.remove("is-hidden");
          save.disabled = false; save.textContent = "Save Program / Project";
          return;
        }
        toast("Program saved successfully.", "success");
        S.msg = "Program saved.";
        S.form = null;
        render(root, session);
      } catch (ex) {
        err.textContent = "Could not reach server.";
        err.classList.remove("is-hidden");
        save.disabled = false; save.textContent = "Save Program / Project";
      }
    });
  }

  /* ================= PROGRAM DETAIL VIEW ================= */
  function drawDetail() {
    const p = S.programs.find((x) => x.id === S.selected);
    if (!p) { drawList(); return; }
    const progReports = S.reports.filter((r) => r.programId === p.id);
    const progImpact = S.impact.filter((x) => x.programId === p.id);
    const canSubmit = S.canManage || isAssignedToMe(p) || can(session, "SUBMIT_PROGRAM_REPORT");

    const tabBtns = [
      ["overview", "Overview & Plan"],
      ...(canSubmit ? [["submit", "Submit Actual Results Report"]] : []),
      ["reports", `Submitted Reports (${progReports.length})`],
      ["financial", "Financial Record"],
      ["impact", `Legacy Impact Log (${progImpact.length})`]
    ];
    if (!tabBtns.some((t) => t[0] === S.detailTab)) S.detailTab = "overview";

    root.innerHTML = `
      <div class="admin-card" style="margin-bottom:14px;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;margin-bottom:12px;">
          <div>
            <button type="button" id="pd-back" class="btn btn--outline btn--sm" style="margin-bottom:10px;">← All Programs</button>
            <h2 style="margin:0;color:var(--uaf-navy-800);">${esc(p.title)} ${p.shortCode ? `<span class="admin-muted">· ${esc(p.shortCode)}</span>` : ""}</h2>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">
              ${badge(p.projectStatus || "Active", statusKind(p.projectStatus))}
              ${badge("Priority: " + (p.priority || "Medium"), p.priority === "High" || p.priority === "Critical" ? "red" : "blue")}
              ${p.assignedUserName ? badge("Responsible: " + p.assignedUserName, "blue") : badge("Unassigned", "grey")}
              ${p.status === "ACTIVE" ? badge("Public Site", "green") : badge("Internal Only", "grey")}
            </div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${S.canManage ? '<button type="button" id="pd-edit" class="btn btn--outline btn--sm">Edit Plan</button>' : ""}
          </div>
        </div>
        ${flash()}
        <div class="uaf-tabs" style="margin-bottom:0;border-bottom:none;padding-bottom:0;">
          ${tabBtns.map((t) => `<button type="button" class="uaf-tab ${S.detailTab === t[0] ? "is-active" : ""}" data-dtab="${t[0]}">${t[1]}</button>`).join("")}
        </div>
      </div>

      ${S.form ? formHtml() : ""}
      <div id="pd-body"></div>`;
    S.msg = "";

    $("#pd-back").addEventListener("click", () => { S.selected = null; S.form = null; drawList(); });
    const ed = $("#pd-edit");
    if (ed) ed.addEventListener("click", () => {
      S.form = { mode: "edit", id: p.id, data: p };
      S.expDraft = (p.expectations || []).map((e) => Object.assign({}, e));
      S.phaseDraft = (p.phases || []).map((ph) => Object.assign({}, ph));
      drawDetail();
    });
    wireForm();
    root.querySelectorAll("[data-dtab]").forEach((b) => b.addEventListener("click", () => { S.detailTab = b.dataset.dtab; drawDetail(); }));

    if (S.detailTab === "overview") renderOverview(p);
    else if (S.detailTab === "submit") renderSubmitForm(p);
    else if (S.detailTab === "reports") renderReportsTab(p, progReports);
    else if (S.detailTab === "financial") renderFinancialTab(p);
    else renderImpactTab(p, progImpact);
  }

  function renderOverview(p) {
    const exps = p.expectations || [];
    const phases = p.phases || [];
    const sec = (t, v) => `<div style="margin-bottom:14px;"><h4 style="margin:0 0 4px;font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:var(--ink-500);">${t}</h4><div style="white-space:pre-wrap;font-size:13.5px;line-height:1.55;">${esc(v || "—")}</div></div>`;

    $("#pd-body").innerHTML = `
      <div class="admin-stats-grid">
        <div class="admin-stat-card"><div class="admin-stat-card__label">Start Date</div><div class="admin-stat-card__value" style="font-size:18px;">${esc(fmtDate(p.startDate) || "—")}</div></div>
        <div class="admin-stat-card"><div class="admin-stat-card__label">End Date</div><div class="admin-stat-card__value" style="font-size:18px;">${esc(fmtDate(p.endDate) || "—")}</div></div>
        <div class="admin-stat-card"><div class="admin-stat-card__label">Location</div><div class="admin-stat-card__value" style="font-size:18px;">${esc(p.location || "—")}</div></div>
        <div class="admin-stat-card"><div class="admin-stat-card__label">Budget / Resources</div><div class="admin-stat-card__value" style="font-size:18px;">${esc(p.budget || "—")}</div></div>
      </div>

      <div class="admin-card" style="margin-bottom:14px;">
        <h3 style="margin:0 0 12px;color:var(--uaf-navy-800);">Project Plan &amp; Expected Outcome</h3>
        ${sec("Assigned Responsibility", p.assignedUserName ? `${p.assignedUserName}${p.assignedUserEmail ? " (" + p.assignedUserEmail + ")" : ""}` : "Not yet assigned")}
        ${sec("Description", p.description)}
        ${sec("Expected Outcome", p.expectedOutcome)}
        ${sec("Objectives", p.objectives)}
        ${sec("Target Beneficiaries", p.targetBeneficiaries)}
        ${sec("Target Summary", p.targetSummary)}
        ${sec("Other Important Project Details", p.details)}
      </div>

      <div class="admin-card" style="margin-bottom:14px;">
        <h3 style="margin:0 0 10px;color:var(--uaf-navy-800);">Set Expectations (${exps.length})</h3>
        ${exps.length ? `<div class="admin-table-wrap"><table class="admin-table">
          <thead><tr><th>#</th><th>Expectation / Deliverable</th><th>Indicator / Metric</th><th>Expected Target</th></tr></thead>
          <tbody>${exps.map((e, i) => `<tr><td>${i + 1}</td><td><strong>${esc(e.title)}</strong></td><td>${esc(e.metric || "—")}</td><td>${esc([e.targetValue, e.unit].filter(Boolean).join(" ") || "—")}</td></tr>`).join("")}</tbody>
        </table></div>` : '<p class="admin-muted">No structured expectations set yet. Click "Edit Plan" to add expectations.</p>'}
      </div>

      <div class="admin-card">
        <h3 style="margin:0 0 10px;color:var(--uaf-navy-800);">Project Phases (${phases.length})</h3>
        ${phases.length ? `<div class="admin-table-wrap"><table class="admin-table">
          <thead><tr><th>Phase</th><th>Start</th><th>End</th><th>Status</th><th>Key Deliverables</th></tr></thead>
          <tbody>${phases.map((ph) => `<tr><td><strong>${esc(ph.name)}</strong></td><td>${esc(fmtDate(ph.startDate) || "—")}</td><td>${esc(fmtDate(ph.endDate) || "—")}</td><td>${badge(ph.status || "Planned", statusKind(ph.status))}</td><td>${esc(ph.deliverables || "—")}</td></tr>`).join("")}</tbody>
        </table></div>` : '<p class="admin-muted">No project phases defined yet.</p>'}
      </div>`;
  }

  /* ---- ACTUAL RESULTS REPORT BY PHASES (Save Draft + Submit per Phase + File & Evidence Uploads) ---- */
  function getProgramPhasesList(p) {
    const raw = Array.isArray(p.phases) ? p.phases.filter((ph) => ph && ph.name) : [];
    if (raw.length) {
      return raw.map((ph, idx) => ({
        key: ph.id || ("ph_" + (idx + 1)),
        id: ph.id || ("ph_" + (idx + 1)),
        name: ph.name,
        startDate: ph.startDate || "",
        endDate: ph.endDate || "",
        status: ph.status || "Planned",
        deliverables: ph.deliverables || ""
      }));
    }
    return [{
      key: "overall",
      id: "overall",
      name: "Overall Program Report",
      startDate: p.startDate || "",
      endDate: p.endDate || "",
      status: p.projectStatus || "Active",
      deliverables: p.expectedOutcome || ""
    }];
  }

  function findLatestReportForPhase(p, phase) {
    const matches = S.reports.filter((r) => {
      if (r.programId !== p.id) return false;
      if (r.phaseId && phase.id && r.phaseId === phase.id) return true;
      if (r.phase && phase.name && r.phase.toLowerCase() === phase.name.toLowerCase()) return true;
      if (!r.phase && phase.key === "overall") return true;
      return false;
    });
    if (!matches.length) return null;
    // Prefer DRAFT or REVISION_NEEDED first so user can continue editing effortlessly
    const draft = matches.find((r) => r.status === "DRAFT" || r.status === "REVISION_NEEDED");
    return draft || matches[0];
  }

  function fmtBytes(n) {
    const b = Number(n) || 0;
    if (!b) return "";
    if (b < 1024) return b + " B";
    if (b < 1048576) return (b / 1024).toFixed(1) + " KB";
    return (b / 1048576).toFixed(2) + " MB";
  }

  function ensurePhaseUploadState(p, phase, existing) {
    const skey = `${p.id}::${phase.key}`;
    if (!S.phaseState[skey]) {
      const expEvidence = {};
      if (existing && Array.isArray(existing.results)) {
        existing.results.forEach((r) => {
          if (r.expectationId && Array.isArray(r.evidenceFiles) && r.evidenceFiles.length) {
            expEvidence[r.expectationId] = r.evidenceFiles.slice();
          }
        });
      }
      S.phaseState[skey] = {
        reportId: (existing && (existing.status === "DRAFT" || existing.status === "REVISION_NEEDED")) ? existing.reportId : "",
        reportFile: (existing && existing.reportFileId) ? {
          driveFileId: existing.reportFileId,
          driveUrl: existing.reportFileUrl || "",
          fileName: existing.reportFileName || "report_file",
          mimeType: existing.reportFileMime || "application/octet-stream"
        } : null,
        phaseEvidence: (existing && Array.isArray(existing.evidenceFiles)) ? existing.evidenceFiles.slice() : [],
        expEvidence
      };
    }
    return S.phaseState[skey];
  }

  function fileChipHtml(f, removeAttr, idx) {
    const sizeTxt = f.sizeBytes ? ` (${fmtBytes(f.sizeBytes)})` : "";
    const linkStart = f.driveUrl ? `<a href="${esc(f.driveUrl)}" target="_blank" rel="noopener" style="color:inherit;text-decoration:underline;">` : "<span>";
    const linkEnd = f.driveUrl ? "</a>" : "</span>";
    return `<span class="uaf-file-chip">
      📎 ${linkStart}${esc(f.fileName || "file")}${linkEnd}<small>${esc(sizeTxt)}</small>
      <button type="button" class="uaf-file-chip__rm" ${removeAttr}="${idx}" title="Remove attachment" aria-label="Remove">&times;</button>
    </span>`;
  }

  async function uploadSelectedFile(file, opts) {
    if (file.size > 10 * 1024 * 1024) {
      return { ok: false, error: `"${file.name}" is larger than 10 MB.` };
    }
    const base64Data = await T.fileToBase64(file);
    return callApi("uploadReportAttachment", Object.assign({
      token: session.token,
      fileName: file.name,
      mimeType: file.type || "application/octet-stream",
      base64Data
    }, opts));
  }

  function renderSubmitForm(p) {
    const phases = getProgramPhasesList(p);
    if (!S.activePhaseKey || !phases.some((ph) => ph.key === S.activePhaseKey)) {
      // Pick first phase with a draft, else first unsubmitted phase, else first phase
      const withDraft = phases.find((ph) => {
        const ex = findLatestReportForPhase(p, ph);
        return ex && (ex.status === "DRAFT" || ex.status === "REVISION_NEEDED");
      });
      const unsub = phases.find((ph) => !findLatestReportForPhase(p, ph));
      S.activePhaseKey = (withDraft || unsub || phases[0]).key;
    }

    const activePhase = phases.find((ph) => ph.key === S.activePhaseKey) || phases[0];
    const existing = findLatestReportForPhase(p, activePhase);
    const upState = ensurePhaseUploadState(p, activePhase, existing);

    const exps = (p.expectations && p.expectations.length)
      ? p.expectations
      : [{ id: "exp_general", title: "Overall Program Expectation", metric: "Outcome achieved", targetValue: p.targetSummary || "Complete", unit: "" }];

    const resultMap = {};
    if (existing && Array.isArray(existing.results)) {
      existing.results.forEach((r) => {
        if (r.expectationId) resultMap[r.expectationId] = r;
        else if (r.title) resultMap[r.title] = r;
      });
    }

    const completedCount = phases.filter((ph) => {
      const ex = findLatestReportForPhase(p, ph);
      return ex && (ex.status === "SUBMITTED" || ex.status === "APPROVED" || ex.status === "REVIEWED");
    }).length;

    const phasePillsHtml = phases.map((ph, idx) => {
      const ex = findLatestReportForPhase(p, ph);
      const stLabel = ex ? ex.status.replace(/_/g, " ") : "Not Started";
      const stKind = ex ? statusKind(ex.status) : "grey";
      const isAct = ph.key === activePhase.key;
      return `
        <button type="button" class="phase-pill ${isAct ? "is-active" : ""}" data-phase-key="${esc(ph.key)}">
          <span class="phase-pill__num">${idx + 1}</span>
          <span class="phase-pill__text">
            <span class="phase-pill__name">${esc(ph.name)}</span>
            <span class="phase-pill__status">${badge(stLabel, stKind)}</span>
          </span>
        </button>`;
    }).join("");

    $("#pd-body").innerHTML = `
      <div class="admin-card" style="margin-bottom:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
          <div>
            <h3 style="margin:0;color:var(--uaf-navy-800);">Report by Phases</h3>
            <p class="admin-muted" style="margin:3px 0 0;">Select a phase below to record results, upload a report file or evidence files, <strong>Save Draft</strong> anytime, and <strong>Submit Phase Report</strong> when ready.</p>
          </div>
          ${badge(`${completedCount} / ${phases.length} phase(s) submitted`, completedCount === phases.length ? "green" : "blue")}
        </div>
        <div class="phase-pill-strip">${phasePillsHtml}</div>
      </div>

      <div class="admin-card phase-report-card" style="border-top:4px solid var(--uaf-red-600);">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;margin-bottom:14px;">
          <div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <h3 style="margin:0;color:var(--uaf-navy-800);">${esc(activePhase.name)}</h3>
              ${existing ? badge(existing.status.replace(/_/g, " "), statusKind(existing.status)) : badge("New Phase Report", "grey")}
            </div>
            <div class="admin-muted" style="font-size:12px;margin-top:4px;">
              ${activePhase.startDate || activePhase.endDate ? `Schedule: <strong>${esc(fmtDate(activePhase.startDate) || "—")}</strong> to <strong>${esc(fmtDate(activePhase.endDate) || "—")}</strong> · ` : ""}
              ${activePhase.deliverables ? `Deliverables: ${esc(activePhase.deliverables)}` : ""}
            </div>
            ${existing && existing.status === "DRAFT" ? `<div class="admin-muted" style="font-size:11.5px;margin-top:4px;color:var(--amber-600);">Editing saved draft (${esc(existing.reportId)}) — last updated ${esc(fmtDateTime(existing.updatedAt || existing.createdAt))}.</div>` : ""}
            ${existing && existing.status === "REVISION_NEEDED" && existing.reviewerNotes ? `<div class="admin-error" style="margin-top:8px;margin-bottom:0;"><strong>Revision requested (${esc(existing.reviewedBy)}):</strong> ${esc(existing.reviewerNotes)}</div>` : ""}
          </div>
        </div>

        <div class="form-row-3">
          ${field("sr-date", "Report Date", (existing && existing.reportDate) || new Date().toISOString().slice(0, 10), "date")}
          ${field("sr-period", "Reporting Period (e.g. Month 1 / Q1 2026)", (existing && existing.reportingPeriod) || "")}
          <div class="form-field"><label for="sr-overall">Phase Status</label>
            <select id="sr-overall">${PROJ_STATUSES.map((s) => `<option ${((existing && existing.overallStatus) || "In Progress") === s ? "selected" : ""}>${s}</option>`).join("")}</select></div>
        </div>
        <div class="form-row-3">
          ${field("sr-location", "Location / Community", (existing && existing.location) || p.location || "")}
          ${field("sr-female", "Females Reached", existing ? String(existing.femaleReached) : "0", "number", 'min="0"')}
          ${field("sr-male", "Males Reached", existing ? String(existing.maleReached) : "0", "number", 'min="0"')}
        </div>

        <!-- Upload File as Report -->
        <div class="uaf-upload-box" style="margin:14px 0 18px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
            <div>
              <strong style="font-size:13.5px;color:var(--uaf-navy-800);">📄 Upload File as Phase Report (Optional)</strong>
              <div class="admin-muted" style="font-size:12px;">Upload a prepared report file (PDF, Word, Excel, CSV, or image — max 10 MB) as this phase's report document. You can upload a file instead of or alongside the form below.</div>
            </div>
            <label class="btn btn--outline btn--sm" style="cursor:pointer;margin:0;">
              Choose Report File
              <input type="file" id="sr-report-file" accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.ppt,.pptx,.png,.jpg,.jpeg,.webp" style="display:none;" />
            </label>
          </div>
          <div id="sr-report-file-status" class="admin-muted" style="font-size:12px;margin-top:8px;">
            ${upState.reportFile ? fileChipHtml(upState.reportFile, "data-rm-rfile", "0") : "No report file uploaded for this phase yet."}
          </div>
        </div>

        <h4 style="margin:18px 0 10px;font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:var(--uaf-navy-800);">Record Actual Results &amp; Evidence Against Set Expectations</h4>
        <div id="sr-exp-rows">
          ${exps.map((e, i) => {
            const eid = e.id || ("exp_" + i);
            const prev = resultMap[eid] || resultMap[e.title] || {};
            const evFiles = upState.expEvidence[eid] || [];
            return `
            <div class="expect-report-card" data-srexp="${i}" data-eid="${esc(eid)}" data-title="${esc(e.title)}" data-metric="${esc(e.metric || "")}" data-target="${esc(e.targetValue || "")}" data-unit="${esc(e.unit || "")}">
              <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
                <div>
                  <strong style="font-size:14px;color:var(--uaf-navy-800);">${i + 1}. ${esc(e.title)}</strong>
                  ${e.metric ? `<div class="admin-muted" style="font-size:12px;">Metric: ${esc(e.metric)}</div>` : ""}
                </div>
                <div>${badge("Expected: " + ([e.targetValue, e.unit].filter(Boolean).join(" ") || "N/A"), "blue")}</div>
              </div>
              <div class="form-row-3">
                <div class="form-field" style="margin:0;"><label>Actual Result</label>
                  <input type="text" class="sr-actual" value="${esc(prev.actualValue || "")}" placeholder="Enter actual result achieved" /></div>
                <div class="form-field" style="margin:0;"><label>Achievement Status</label>
                  <select class="sr-status">${ACH_STATUSES.map((s) => `<option ${(prev.achievedStatus || "In Progress") === s ? "selected" : ""}>${s}</option>`).join("")}</select></div>
                <div class="form-field" style="margin:0;"><label>Evidence Notes / Remarks</label>
                  <input type="text" class="sr-notes" value="${esc(prev.notes || "")}" placeholder="Brief notes or variance reason" /></div>
              </div>
              <div class="uaf-exp-ev-bar">
                <label class="btn btn--outline btn--sm" style="cursor:pointer;margin:0;padding:4px 10px;font-size:11.5px;">
                  📎 Upload Evidence
                  <input type="file" class="sr-exp-ev-input" data-eid="${esc(eid)}" data-etitle="${esc(e.title)}" multiple accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.png,.jpg,.jpeg,.webp" style="display:none;" />
                </label>
                <div class="uaf-chip-list" data-ev-list="${esc(eid)}">
                  ${evFiles.map((ef, j) => fileChipHtml(ef, `data-rm-expev="${esc(eid)}" data-idx`, j)).join("")}
                </div>
              </div>
            </div>`;
          }).join("")}
        </div>

        <!-- Phase-Level Supporting Evidence Upload -->
        <div class="uaf-upload-box" style="margin:14px 0 18px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
            <div>
              <strong style="font-size:13.5px;color:var(--uaf-navy-800);">📎 Phase Supporting Evidence Files (Optional)</strong>
              <div class="admin-muted" style="font-size:12px;">Upload attendance sheets, photos, receipts, signed forms, or additional evidence (max 10 MB per file).</div>
            </div>
            <label class="btn btn--outline btn--sm" style="cursor:pointer;margin:0;">
              + Add Evidence File(s)
              <input type="file" id="sr-phase-ev-input" multiple accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.png,.jpg,.jpeg,.webp" style="display:none;" />
            </label>
          </div>
          <div id="sr-phase-ev-list" class="uaf-chip-list" style="margin-top:8px;">
            ${upState.phaseEvidence.length ? upState.phaseEvidence.map((ef, j) => fileChipHtml(ef, "data-rm-phev", j)).join("") : '<span class="admin-muted" style="font-size:12px;">No general evidence files attached yet.</span>'}
          </div>
        </div>

        ${area("sr-summary", "Phase Executive Summary / Highlights", (existing && existing.summaryNotes) || "", 3)}
        <div class="form-row-2">
          ${area("sr-challenges", "Challenges Encountered", (existing && existing.challenges) || "", 3)}
          ${area("sr-lessons", "Lessons Learned", (existing && existing.lessonsLearned) || "", 3)}
        </div>
        ${area("sr-next", "Recommended Next Steps", (existing && existing.nextSteps) || "", 2)}

        <label style="display:flex;gap:8px;align-items:center;font-size:13px;margin:8px 0 14px;">
          <input type="checkbox" id="sr-mark" /> Mark entire program status as <strong>Submitted</strong> when submitting this phase
        </label>

        <div id="sr-error" class="admin-error is-hidden"></div>
        <div class="phase-actions-bar">
          <button type="button" id="sr-save-draft" class="btn btn--outline">💾 Save Draft (${esc(activePhase.name)})</button>
          <button type="button" id="sr-submit" class="btn btn--primary">✓ Submit Phase Report &amp; Save PDF</button>
        </div>
      </div>`;

    // Wire phase switcher
    root.querySelectorAll("[data-phase-key]").forEach((btn) => {
      btn.addEventListener("click", () => {
        S.activePhaseKey = btn.dataset.phaseKey;
        renderSubmitForm(p);
      });
    });

    // Wire remove buttons helper
    function wireChipRemovers() {
      root.querySelectorAll("[data-rm-rfile]").forEach((b) => {
        b.addEventListener("click", () => {
          upState.reportFile = null;
          $("#sr-report-file-status").innerHTML = "No report file uploaded for this phase yet.";
        });
      });
      root.querySelectorAll("[data-rm-phev]").forEach((b) => {
        b.addEventListener("click", () => {
          upState.phaseEvidence.splice(Number(b.dataset.rmPhev), 1);
          $("#sr-phase-ev-list").innerHTML = upState.phaseEvidence.length
            ? upState.phaseEvidence.map((ef, j) => fileChipHtml(ef, "data-rm-phev", j)).join("")
            : '<span class="admin-muted" style="font-size:12px;">No general evidence files attached yet.</span>';
          wireChipRemovers();
        });
      });
      root.querySelectorAll("[data-rm-expev]").forEach((b) => {
        b.addEventListener("click", () => {
          const eid = b.dataset.rmExpev;
          const idx = Number(b.dataset.idx);
          if (upState.expEvidence[eid]) {
            upState.expEvidence[eid].splice(idx, 1);
            const box = root.querySelector(`[data-ev-list="${eid}"]`);
            if (box) box.innerHTML = upState.expEvidence[eid].map((ef, j) => fileChipHtml(ef, `data-rm-expev="${esc(eid)}" data-idx`, j)).join("");
            wireChipRemovers();
          }
        });
      });
    }
    wireChipRemovers();

    // Wire Upload File as Report
    const rfInput = $("#sr-report-file");
    if (rfInput) {
      rfInput.addEventListener("change", async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const stEl = $("#sr-report-file-status");
        stEl.innerHTML = `<span class="admin-muted">Uploading "${esc(file.name)}" to Drive…</span>`;
        try {
          const res = await uploadSelectedFile(file, {
            programId: p.id, kind: "report", phase: activePhase.name, reportId: upState.reportId || ""
          });
          if (!res.ok) {
            stEl.innerHTML = `<span style="color:var(--red-700);font-weight:600;">${esc(res.error || "Upload failed.")}</span>`;
            return;
          }
          upState.reportFile = res.file;
          stEl.innerHTML = fileChipHtml(res.file, "data-rm-rfile", "0");
          wireChipRemovers();
          toast("Report file uploaded & saved to Admin Files.", "success");
        } catch (err) {
          stEl.innerHTML = '<span style="color:var(--red-700);">Could not upload report file.</span>';
        }
        rfInput.value = "";
      });
    }

    // Wire Per-Expectation Evidence Uploads
    root.querySelectorAll(".sr-exp-ev-input").forEach((inp) => {
      inp.addEventListener("change", async (e) => {
        const files = Array.from(e.target.files || []);
        if (!files.length) return;
        const eid = inp.dataset.eid;
        const etitle = inp.dataset.etitle;
        if (!upState.expEvidence[eid]) upState.expEvidence[eid] = [];
        const box = root.querySelector(`[data-ev-list="${eid}"]`);
        for (const file of files) {
          const holder = document.createElement("span");
          holder.className = "admin-muted";
          holder.style.fontSize = "11.5px";
          holder.textContent = `Uploading ${file.name}…`;
          if (box) box.appendChild(holder);
          try {
            const res = await uploadSelectedFile(file, {
              programId: p.id, kind: "evidence", phase: activePhase.name,
              expectationId: eid, expectationTitle: etitle, reportId: upState.reportId || ""
            });
            holder.remove();
            if (res.ok) {
              upState.expEvidence[eid].push(res.file);
              toast(`Evidence uploaded: ${file.name}`, "success");
            } else {
              toast(res.error || `Failed to upload ${file.name}`, "error");
            }
          } catch (_) {
            holder.remove();
            toast(`Failed to upload ${file.name}`, "error");
          }
        }
        if (box) box.innerHTML = upState.expEvidence[eid].map((ef, j) => fileChipHtml(ef, `data-rm-expev="${esc(eid)}" data-idx`, j)).join("");
        wireChipRemovers();
        inp.value = "";
      });
    });

    // Wire Phase-Level Supporting Evidence Upload
    const peInput = $("#sr-phase-ev-input");
    if (peInput) {
      peInput.addEventListener("change", async (e) => {
        const files = Array.from(e.target.files || []);
        if (!files.length) return;
        const listEl = $("#sr-phase-ev-list");
        listEl.insertAdjacentHTML("beforeend", '<span class="admin-muted" id="pe-uploading" style="font-size:12px;">Uploading evidence…</span>');
        for (const file of files) {
          try {
            const res = await uploadSelectedFile(file, {
              programId: p.id, kind: "evidence", phase: activePhase.name, reportId: upState.reportId || ""
            });
            if (res.ok) {
              upState.phaseEvidence.push(res.file);
              toast(`Evidence uploaded: ${file.name}`, "success");
            } else {
              toast(res.error || `Failed to upload ${file.name}`, "error");
            }
          } catch (_) {
            toast(`Failed to upload ${file.name}`, "error");
          }
        }
        listEl.innerHTML = upState.phaseEvidence.length
          ? upState.phaseEvidence.map((ef, j) => fileChipHtml(ef, "data-rm-phev", j)).join("")
          : '<span class="admin-muted" style="font-size:12px;">No general evidence files attached yet.</span>';
        wireChipRemovers();
        peInput.value = "";
      });
    }

    // Shared save / submit handler for the active phase
    async function savePhaseReport(saveAsDraft) {
      const err = $("#sr-error"); err.classList.add("is-hidden");
      const draftBtn = $("#sr-save-draft");
      const submitBtn = $("#sr-submit");

      const results = [];
      let anyActual = false;
      root.querySelectorAll("[data-srexp]").forEach((card) => {
        const eid = card.dataset.eid;
        const actual = card.querySelector(".sr-actual").value.trim();
        if (actual) anyActual = true;
        results.push({
          expectationId: eid,
          title: card.dataset.title,
          metric: card.dataset.metric,
          targetValue: card.dataset.target,
          unit: card.dataset.unit,
          actualValue: actual,
          achievedStatus: card.querySelector(".sr-status").value,
          notes: card.querySelector(".sr-notes").value.trim(),
          evidenceFiles: upState.expEvidence[eid] || []
        });
      });

      // On final submit, require EITHER an uploaded report file OR actual results entered
      if (!saveAsDraft && !upState.reportFile && !anyActual) {
        err.textContent = "Please either enter at least one Actual Result OR upload a Report File before submitting this phase.";
        err.classList.remove("is-hidden");
        return;
      }

      draftBtn.disabled = true; submitBtn.disabled = true;
      if (saveAsDraft) draftBtn.textContent = "Saving Draft…";
      else submitBtn.textContent = "Submitting & Generating PDF…";

      try {
        const r = await callApi(saveAsDraft ? "saveProgramReportDraft" : "submitProgramReport", {
          token: session.token,
          programId: p.id,
          reportId: upState.reportId || "",
          phaseId: activePhase.id,
          phase: activePhase.name,
          reportDate: $("#sr-date").value,
          reportingPeriod: $("#sr-period").value,
          location: $("#sr-location").value,
          overallStatus: $("#sr-overall").value,
          femaleReached: $("#sr-female").value,
          maleReached: $("#sr-male").value,
          summaryNotes: $("#sr-summary").value,
          challenges: $("#sr-challenges").value,
          lessonsLearned: $("#sr-lessons").value,
          nextSteps: $("#sr-next").value,
          markProgramSubmitted: !saveAsDraft && $("#sr-mark").checked,
          saveAsDraft,
          reportFile: upState.reportFile || null,
          evidenceFiles: upState.phaseEvidence || [],
          results
        });

        if (!r.ok) {
          err.textContent = r.error || (saveAsDraft ? "Could not save draft." : "Failed to submit report.");
          err.classList.remove("is-hidden");
          draftBtn.disabled = false; submitBtn.disabled = false;
          draftBtn.textContent = `💾 Save Draft (${activePhase.name})`;
          submitBtn.textContent = "✓ Submit Phase Report & Save PDF";
          return;
        }

        if (saveAsDraft) {
          upState.reportId = r.reportId || upState.reportId;
          toast(`Draft saved for ${activePhase.name}.`, "success");
          S.msg = `Draft saved for "${activePhase.name}" in the database. You can continue anytime or switch to another phase.`;
          S.detailTab = "submit";
          render(root, session);
        } else {
          // Clear draft state for this phase after successful final submission
          delete S.phaseState[`${p.id}::${activePhase.key}`];
          if (r.base64 && r.fileName) T.downloadBase64(r.base64, r.fileName, "application/pdf");
          toast(r.pdfGenerated ? `Phase report submitted & PDF archived!` : `Phase report submitted to database.`, "success");
          S.msg = r.pdfGenerated
            ? `"${activePhase.name}" report submitted! PDF "${r.fileName}" has been archived in Files & Reports and downloaded.`
            : `"${activePhase.name}" report submitted to the database.`;
          S.detailTab = "reports";
          render(root, session);
        }
      } catch (e) {
        err.textContent = "Could not reach server. Please try again.";
        err.classList.remove("is-hidden");
        draftBtn.disabled = false; submitBtn.disabled = false;
        draftBtn.textContent = `💾 Save Draft (${activePhase.name})`;
        submitBtn.textContent = "✓ Submit Phase Report & Save PDF";
      }
    }

    $("#sr-save-draft").addEventListener("click", () => savePhaseReport(true));
    $("#sr-submit").addEventListener("click", () => savePhaseReport(false));
  }

  /* ---- SUBMITTED REPORTS & DRAFTS LIST ---- */
  function renderReportsTab(p, progReports) {
    if (!progReports.length) {
      $("#pd-body").innerHTML = '<div class="admin-card"><p class="admin-muted">No phase drafts or reports have been saved for this program yet.</p></div>';
      return;
    }

    const canEditReport = S.canManage || isAssignedToMe(p) || can(session, "SUBMIT_PROGRAM_REPORT");

    const fileBtn = (driveId, fileName, label, isPrimary) =>
      `<button type="button" class="btn ${isPrimary ? "btn--primary" : "btn--outline"} btn--sm" data-dl-file="${esc(driveId)}" data-dl-name="${esc(fileName || "file")}">${label}</button>`;

    $("#pd-body").innerHTML = progReports.map((r) => {
      const expEvidence = [];
      (r.results || []).forEach((it) => {
        (it.evidenceFiles || []).forEach((ef) => expEvidence.push(Object.assign({}, ef, { _for: it.title })));
      });
      const allEv = (r.evidenceFiles || []).concat(expEvidence);

      return `
      <div class="admin-card" style="margin-bottom:14px;${r.status === "DRAFT" ? "border-left:4px solid var(--amber-600);" : ""}">
        <div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:flex-start;margin-bottom:10px;">
          <div>
            <strong style="font-size:15px;color:var(--uaf-navy-800);">${esc(r.phase || "Overall Report")} ${r.reportingPeriod ? `· ${esc(r.reportingPeriod)}` : ""} — ${esc(fmtDate(r.reportDate))}</strong>
            <div class="admin-muted" style="font-size:12px;margin-top:2px;">
              By <strong>${esc(r.submittedByName)}</strong> (${esc(r.submittedByEmail)}) · Reached: <strong>${r.maleReached + r.femaleReached}</strong> (F: ${r.femaleReached} / M: ${r.maleReached})
            </div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            ${badge(r.status.replace(/_/g, " "), statusKind(r.status))}
            ${canEditReport && (r.status === "DRAFT" || r.status === "REVISION_NEEDED") ? `<button type="button" class="btn btn--outline btn--sm" data-edit-phase="${esc(r.phaseId || "")}" data-edit-pname="${esc(r.phase || "")}">✎ ${r.status === "DRAFT" ? "Continue Draft" : "Revise Phase"}</button>` : ""}
            ${r.pdfFileId ? fileBtn(r.pdfFileId, r.pdfFileName, "⬇ System PDF", true) : ""}
            ${r.reportFileId ? fileBtn(r.reportFileId, r.reportFileName, "📄 Uploaded Report", false) : ""}
          </div>
        </div>

        ${Array.isArray(r.results) && r.results.length ? `
          <div class="admin-table-wrap" style="margin-bottom:10px;"><table class="admin-table">
            <thead><tr><th>Expectation</th><th>Expected</th><th>Actual Result</th><th>Status</th><th>Notes / Evidence</th></tr></thead>
            <tbody>${r.results.map((it) => `<tr>
              <td><strong>${esc(it.title)}</strong></td>
              <td>${esc([it.targetValue, it.unit].filter(Boolean).join(" ") || "—")}</td>
              <td><strong>${esc(it.actualValue || "—")}</strong></td>
              <td>${badge(it.achievedStatus || "—", statusKind(it.achievedStatus))}</td>
              <td>
                ${esc(it.notes || "")}
                ${(it.evidenceFiles && it.evidenceFiles.length) ? `<div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:4px;">${it.evidenceFiles.map((ef) => fileBtn(ef.driveFileId, ef.fileName, "📎 " + ef.fileName.slice(0, 22), false)).join("")}</div>` : (!it.notes ? "—" : "")}
              </td>
            </tr>`).join("")}</tbody>
          </table></div>` : ""}

        ${allEv.length ? `
          <div style="margin:8px 0;padding:10px 12px;background:var(--surface-alt);border:1px solid var(--border);border-radius:8px;">
            <div style="font-size:11.5px;font-weight:700;text-transform:uppercase;color:var(--ink-500);margin-bottom:6px;">Attached Evidence Files (${allEv.length})</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              ${allEv.map((ef) => fileBtn(ef.driveFileId, ef.fileName, "📎 " + (ef._for ? "[" + ef._for.slice(0, 14) + "] " : "") + ef.fileName, false)).join("")}
            </div>
          </div>` : ""}

        ${r.summaryNotes ? `<p style="font-size:13px;margin:6px 0;"><strong>Summary:</strong> ${esc(r.summaryNotes)}</p>` : ""}
        ${r.challenges ? `<p style="font-size:13px;margin:6px 0;"><strong>Challenges:</strong> ${esc(r.challenges)}</p>` : ""}
        ${r.lessonsLearned ? `<p style="font-size:13px;margin:6px 0;"><strong>Lessons Learned:</strong> ${esc(r.lessonsLearned)}</p>` : ""}
        ${r.nextSteps ? `<p style="font-size:13px;margin:6px 0;"><strong>Next Steps:</strong> ${esc(r.nextSteps)}</p>` : ""}
        ${r.reviewerNotes ? `<div style="margin-top:8px;padding:8px 12px;background:var(--uaf-navy-050);border-radius:6px;font-size:12.5px;"><strong>Admin Review (${esc(r.reviewedBy)}):</strong> ${esc(r.reviewerNotes)}</div>` : ""}
        ${S.canManage && r.status !== "DRAFT" ? `
          <div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--border);display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <input type="text" placeholder="Reviewer comment (optional)" data-rv-note="${esc(r.reportId)}" style="${INPUT}flex:1;min-width:180px;padding:6px 10px;" value="${esc(r.reviewerNotes || "")}" />
            <button type="button" class="btn btn--success btn--sm" data-rv="APPROVED" data-rid="${esc(r.reportId)}">Approve</button>
            <button type="button" class="btn btn--outline btn--sm" data-rv="REVISION_NEEDED" data-rid="${esc(r.reportId)}">Request Revision</button>
          </div>` : ""}
      </div>`;
    }).join("");

    root.querySelectorAll("[data-edit-phase]").forEach((btn) => btn.addEventListener("click", () => {
      const phases = getProgramPhasesList(p);
      const match = phases.find((ph) =>
        (btn.dataset.editPhase && ph.id === btn.dataset.editPhase) ||
        (btn.dataset.editPname && ph.name.toLowerCase() === btn.dataset.editPname.toLowerCase())
      ) || phases[0];
      S.activePhaseKey = match.key;
      S.detailTab = "submit";
      delete S.phaseState[`${p.id}::${match.key}`];
      drawDetail();
    }));

    root.querySelectorAll("[data-dl-file]").forEach((btn) => btn.addEventListener("click", async () => {
      const orig = btn.textContent;
      btn.disabled = true; btn.textContent = "…";
      const filesRes = await callApi("listAdminFiles", { token: session.token, programId: p.id });
      const match = filesRes.ok && (filesRes.files || []).find((f) => f.driveFileId === btn.dataset.dlFile);
      if (match) {
        const d = await callApi("downloadAdminFile", { token: session.token, fileId: match.fileId });
        if (d.ok) T.downloadBase64(d.base64, d.fileName, d.mimeType);
        else toast(d.error || "Could not download file.", "error");
      } else {
        toast("Open Files & Reports to download this file.", "error");
      }
      btn.disabled = false; btn.textContent = orig;
    }));

    root.querySelectorAll("[data-rv]").forEach((btn) => btn.addEventListener("click", async () => {
      const rid = btn.dataset.rid;
      const noteEl = root.querySelector(`[data-rv-note="${rid}"]`);
      const r = await callApi("reviewProgramReport", { token: session.token, reportId: rid, status: btn.dataset.rv, reviewerNotes: noteEl ? noteEl.value : "" });
      toast(r.ok ? "Report review saved." : (r.error || "Failed."), r.ok ? "success" : "error");
      if (r.ok) render(root, session);
    }));
  }

  /* ---- LEGACY IMPACT DATA TAB (Preserved 100%) ---- */
  function renderImpactTab(p, rows) {
    const male = rows.reduce((a, x) => a + x.maleReached, 0);
    const female = rows.reduce((a, x) => a + x.femaleReached, 0);
    const canImpact = S.canImpact || S.canManage;

    $("#pd-body").innerHTML = `
      <div class="admin-card" style="margin-bottom:14px;">
        <h3 style="margin:0 0 4px;">Legacy Impact Entries</h3>
        <p class="admin-muted">Total reached: <strong>${male + female}</strong> (Female ${female} · Male ${male})</p>
        ${rows.length ? `<div class="admin-table-wrap"><table class="admin-table">
          <thead><tr><th>Date</th><th>Location</th><th>Female</th><th>Male</th><th>Avg age</th><th>Direct impact</th><th>Indirect impact</th><th></th></tr></thead>
          <tbody>${rows.map((x) => `<tr>
            <td>${esc(fmtDate(x.date))}</td><td>${esc(x.location)}</td>
            <td>${x.femaleReached}</td><td>${x.maleReached}</td><td>${esc(x.averageAge)}</td>
            <td>${esc(x.directImpact)}</td><td>${esc(x.indirectImpact)}</td>
            <td>${canImpact ? `<button type="button" class="btn btn--outline btn--sm" style="color:var(--red-700);" data-del-imp="${esc(x.id)}">Delete</button>` : ""}</td></tr>`).join("")}
          </tbody></table></div>` : '<p class="admin-muted">No impact entries yet.</p>'}
      </div>

      ${canImpact ? `<div class="admin-card" style="margin-bottom:14px;max-width:760px;">
        <h3 style="margin:0 0 10px;">Add Impact Entry</h3>
        <div class="form-row-2">
          ${field("im-date", "Date", new Date().toISOString().slice(0, 10), "date")}
          ${field("im-loc", "Location")}
        </div>
        <div class="form-row-3">
          ${field("im-f", "Females reached", "", "number", 'min="0"')}
          ${field("im-m", "Males reached", "", "number", 'min="0"')}
          ${field("im-age", "Average age")}
        </div>
        ${area("im-direct", "Direct impact", "", 2)}
        ${area("im-indirect", "Indirect impact", "", 2)}
        <div id="im-error" class="admin-error is-hidden"></div>
        <button type="button" id="im-add" class="btn btn--primary">Add Entry</button>
      </div>` : ""}

      <div class="admin-card" style="max-width:760px;">
        <h3 style="margin:0 0 6px;">Date-Range Impact PDF Report</h3>
        <p class="admin-muted">Leave dates empty to include all impact records.</p>
        <div class="form-row-2">
          <div class="form-field"><label for="rp-start">From</label><input id="rp-start" type="date" /></div>
          <div class="form-field"><label for="rp-end">To</label><input id="rp-end" type="date" /></div>
        </div>
        <label style="display:flex;gap:8px;align-items:center;font-size:13px;margin-bottom:10px;">
          <input type="checkbox" id="rp-save" checked /> Also save a copy in Admin Files &amp; Reports
        </label>
        <div id="rp-error" class="admin-error is-hidden"></div>
        <button type="button" id="rp-go" class="btn btn--primary">Download Impact PDF</button>
      </div>`;

    root.querySelectorAll("[data-del-imp]").forEach((b) => b.addEventListener("click", async () => {
      if (!confirm("Delete this impact entry?")) return;
      const r = await callApi("deleteImpact", { token: session.token, impactId: b.dataset.delImp });
      toast(r.ok ? "Entry deleted." : (r.error || "Failed."), r.ok ? "success" : "error");
      render(root, session);
    }));

    const add = $("#im-add");
    if (add) add.addEventListener("click", async () => {
      const err = $("#im-error"); err.classList.add("is-hidden");
      const r = await callApi("addImpact", {
        token: session.token, programId: p.id, date: $("#im-date").value, location: $("#im-loc").value,
        femaleReached: $("#im-f").value, maleReached: $("#im-m").value, averageAge: $("#im-age").value,
        directImpact: $("#im-direct").value, indirectImpact: $("#im-indirect").value
      });
      if (!r.ok) { err.textContent = r.error || "Failed."; err.classList.remove("is-hidden"); return; }
      toast("Impact entry added.", "success");
      render(root, session);
    });

    $("#rp-go").addEventListener("click", async (e) => {
      const btn = e.target, err = $("#rp-error");
      err.classList.add("is-hidden");
      btn.disabled = true; btn.textContent = "Building PDF…";
      try {
        const r = await callApi("generateProgramPdfReport", {
          token: session.token, programId: p.id,
          startDate: $("#rp-start").value, endDate: $("#rp-end").value,
          saveToFiles: $("#rp-save").checked
        });
        if (r.ok) {
          T.downloadBase64(r.base64, r.fileName, "application/pdf");
          toast("PDF generated.", "success");
        } else { err.textContent = r.error || "Could not build report."; err.classList.remove("is-hidden"); }
      } catch (ex) { err.textContent = "Couldn't reach the server."; err.classList.remove("is-hidden"); }
      btn.disabled = false; btn.textContent = "Download Impact PDF";
    });
  }

  /* ---- PROJECT FINANCIAL RECORD TAB (Approved Budget vs Actual + Letterhead + Signatures) ---- */
  async function renderFinancialTab(p) {
    const bodyEl = $("#pd-body");
    bodyEl.innerHTML = '<div class="admin-card"><p class="admin-muted">Loading project financial records…</p></div>';
    const res = await callApi("listProgramFinancials", { token: session.token, programId: p.id });
    const records = (res && res.ok) ? (res.records || []) : [];
    const latest = records.find((r) => r.status === "DRAFT") || records[0] || null;

    const finState = {
      recordId: (latest && latest.status === "DRAFT") ? latest.recordId : "",
      currency: (latest && latest.currency) || "USD",
      approved: (latest && Array.isArray(latest.approvedBudget) && latest.approvedBudget.length)
        ? latest.approvedBudget.map((x) => Object.assign({}, x))
        : [{ amount: "", purpose: "", justification: "" }],
      actual: (latest && Array.isArray(latest.actualExpenses) && latest.actualExpenses.length)
        ? latest.actualExpenses.map((x) => Object.assign({}, x))
        : [{ amount: "", purpose: "", date: new Date().toISOString().slice(0, 10) }],
      financeOfficerName: (latest && latest.financeOfficerName) || "",
      edName: (latest && latest.edName) || "",
      notes: (latest && latest.notes) || ""
    };

    const fmtMoney = (cur, n) => `${cur} ${(Number(n) || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const numVal = (v) => Number(String(v == null ? "" : v).replace(/[,$\s]/g, "")) || 0;

    function syncFinFromDom() {
      const cEl = $("#pf-fin-cur"); if (cEl) finState.currency = cEl.value;
      const foEl = $("#pf-fin-fo"); if (foEl) finState.financeOfficerName = foEl.value;
      const edEl = $("#pf-fin-ed"); if (edEl) finState.edName = edEl.value;
      const nEl = $("#pf-fin-notes"); if (nEl) finState.notes = nEl.value;
      bodyEl.querySelectorAll("[data-bf-row]").forEach((tr) => {
        const i = Number(tr.dataset.bfRow);
        if (finState.approved[i]) {
          finState.approved[i].amount = tr.querySelector(".bf-amt").value;
          finState.approved[i].purpose = tr.querySelector(".bf-purp").value;
          finState.approved[i].justification = tr.querySelector(".bf-just").value;
        }
      });
      bodyEl.querySelectorAll("[data-af-row]").forEach((tr) => {
        const i = Number(tr.dataset.afRow);
        if (finState.actual[i]) {
          finState.actual[i].amount = tr.querySelector(".af-amt").value;
          finState.actual[i].purpose = tr.querySelector(".af-purp").value;
          finState.actual[i].date = tr.querySelector(".af-date").value;
        }
      });
    }

    function updateTotals() {
      const cur = finState.currency || "USD";
      const tApp = Math.round(finState.approved.reduce((s, x) => s + numVal(x.amount), 0) * 100) / 100;
      const tAct = Math.round(finState.actual.reduce((s, x) => s + numVal(x.amount), 0) * 100) / 100;
      const varAmt = Math.round((tApp - tAct) * 100) / 100;
      const a1 = $("#fin-tot-app"), a2 = $("#fin-tot-act"), a3 = $("#fin-tot-var");
      if (a1) a1.textContent = fmtMoney(cur, tApp);
      if (a2) a2.textContent = fmtMoney(cur, tAct);
      if (a3) { a3.textContent = fmtMoney(cur, varAmt); a3.style.color = varAmt < 0 ? "var(--uaf-red-600)" : "var(--green-700)"; }
      const foPreview = $("#sig-fo-preview"), edPreview = $("#sig-ed-preview");
      if (foPreview) foPreview.textContent = finState.financeOfficerName || "______________________";
      if (edPreview) edPreview.textContent = finState.edName || "______________________";
    }

    function drawFin() {
      const cur = finState.currency || "USD";
      const tApp = Math.round(finState.approved.reduce((s, x) => s + numVal(x.amount), 0) * 100) / 100;
      const tAct = Math.round(finState.actual.reduce((s, x) => s + numVal(x.amount), 0) * 100) / 100;
      const varAmt = Math.round((tApp - tAct) * 100) / 100;

      const historyHtml = records.length ? `
        <div class="admin-card" style="margin-top:16px;">
          <h3 style="margin:0 0 10px;color:var(--uaf-navy-800);">Saved Drafts &amp; Submitted Financial Records (${records.length})</h3>
          <div class="admin-table-wrap"><table class="admin-table">
            <thead><tr><th>Record ID</th><th>Status</th><th>Approved Budget</th><th>Actual Spent</th><th>Variance</th><th>Updated</th><th>Actions</th></tr></thead>
            <tbody>${records.map((rec) => `<tr>
              <td><code>${esc(rec.recordId)}</code></td>
              <td>${badge(rec.status, statusKind(rec.status))}</td>
              <td><strong>${fmtMoney(rec.currency, rec.totalApproved)}</strong></td>
              <td style="color:var(--uaf-red-600);font-weight:700;">${fmtMoney(rec.currency, rec.totalActual)}</td>
              <td style="font-weight:700;color:${rec.variance < 0 ? "var(--uaf-red-600)" : "var(--green-700)"};">${fmtMoney(rec.currency, rec.variance)}</td>
              <td style="white-space:nowrap;">${esc(fmtDateTime(rec.updatedAt || rec.createdAt))}</td>
              <td style="white-space:nowrap;">
                <button type="button" class="btn btn--outline btn--sm" data-fin-dl="${esc(rec.recordId)}">⬇ PDF</button>
                ${rec.status === "DRAFT" ? `<button type="button" class="btn btn--primary btn--sm" data-fin-load="${esc(rec.recordId)}">Edit Draft</button>` : ""}
              </td>
            </tr>`).join("")}</tbody>
          </table></div>
        </div>` : "";

      bodyEl.innerHTML = `
        <div class="admin-card uaf-letterhead-wrap" style="padding:0;overflow:hidden;">
          <!-- Official UAF Letterhead Preview Banner -->
          <div class="uaf-letterhead">
            <img src="assets/uaf-logo.png?v=35" alt="UAF Logo" class="uaf-letterhead__logo" />
            <div class="uaf-letterhead__brand">
              <div class="uaf-letterhead__title">Upskill Africa Foundation (UAF)</div>
              <div class="uaf-letterhead__motto">Motto: Inclusive Education for All</div>
            </div>
            <div class="uaf-letterhead__contact">
              <div><a href="https://www.upskillafrica.org" target="_blank" rel="noopener noreferrer">www.upskillafrica.org</a></div>
              <div><a href="mailto:upskillafrica.lr@gmail.com">upskillafrica.lr@gmail.com</a></div>
              <div>WhatsApp: +231(0)889541712 · Tel: +231770044011</div>
              <div>Booker's Town, Pipeline, Paynesville, Liberia</div>
            </div>
          </div>
          <div class="uaf-letterhead__bar"><span></span><span></span></div>

          <div style="padding:20px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:14px;">
              <div>
                <h3 style="margin:0;color:var(--uaf-navy-800);">Project Financial Record — ${esc(p.title)}</h3>
                <p class="admin-muted" style="margin:3px 0 0;">${finState.recordId ? `Editing draft <code>${esc(finState.recordId)}</code>` : "New financial record"} · Official UAF letterhead PDF generated automatically on download &amp; submission.</p>
              </div>
              <div class="form-field" style="margin:0;min-width:110px;">
                <label for="pf-fin-cur">Currency</label>
                <select id="pf-fin-cur">${["USD", "LRD", "EUR", "GBP"].map((c) => `<option ${finState.currency === c ? "selected" : ""}>${c}</option>`).join("")}</select>
              </div>
            </div>

            <div class="admin-stats-grid" style="margin-bottom:18px;">
              <div class="admin-stat-card"><div class="admin-stat-card__label">Total Approved Budget</div><div class="admin-stat-card__value" id="fin-tot-app" style="color:var(--uaf-navy-800);">${fmtMoney(cur, tApp)}</div></div>
              <div class="admin-stat-card"><div class="admin-stat-card__label">Total Actual Spent</div><div class="admin-stat-card__value" id="fin-tot-act" style="color:var(--uaf-red-600);">${fmtMoney(cur, tAct)}</div></div>
              <div class="admin-stat-card"><div class="admin-stat-card__label">Remaining Balance / Variance</div><div class="admin-stat-card__value" id="fin-tot-var" style="color:${varAmt < 0 ? "var(--uaf-red-600)" : "var(--green-700)"};">${fmtMoney(cur, varAmt)}</div></div>
            </div>

            <!-- Table 1: Approved Budget -->
            <div style="display:flex;justify-content:space-between;align-items:center;margin:16px 0 8px;">
              <h4 style="margin:0;font-size:13px;text-transform:uppercase;letter-spacing:.04em;color:var(--uaf-navy-800);">1. Approved Budget Details</h4>
              <button type="button" id="bf-add-row" class="btn btn--outline btn--sm">+ Add Budget Line</button>
            </div>
            <div class="admin-table-wrap" style="margin-bottom:18px;"><table class="admin-table">
              <thead><tr><th style="width:36px;">#</th><th style="width:150px;">Amount (${cur})</th><th>Purpose</th><th>Justification</th><th style="width:48px;"></th></tr></thead>
              <tbody>${finState.approved.map((it, i) => `<tr data-bf-row="${i}">
                <td>${i + 1}</td>
                <td><input type="number" step="0.01" min="0" class="bf-amt" value="${esc(it.amount || "")}" style="${INPUT}padding:6px 8px;" placeholder="0.00" /></td>
                <td><input type="text" class="bf-purp" value="${esc(it.purpose || "")}" style="${INPUT}padding:6px 8px;" placeholder="Budget line item purpose" /></td>
                <td><input type="text" class="bf-just" value="${esc(it.justification || "")}" style="${INPUT}padding:6px 8px;" placeholder="Reason / justification" /></td>
                <td><button type="button" class="btn btn--outline btn--sm" data-bf-rm="${i}" style="color:var(--red-700);padding:4px 8px;">✕</button></td>
              </tr>`).join("")}</tbody>
            </table></div>

            <!-- Table 2: Actual Expenditures -->
            <div style="display:flex;justify-content:space-between;align-items:center;margin:16px 0 8px;">
              <h4 style="margin:0;font-size:13px;text-transform:uppercase;letter-spacing:.04em;color:var(--uaf-red-700);">2. Actual Expenditures</h4>
              <button type="button" id="af-add-row" class="btn btn--outline btn--sm">+ Add Actual Line</button>
            </div>
            <div class="admin-table-wrap" style="margin-bottom:18px;"><table class="admin-table">
              <thead><tr><th style="width:36px;">#</th><th style="width:150px;">Amount (${cur})</th><th>Purpose</th><th style="width:165px;">Date</th><th style="width:48px;"></th></tr></thead>
              <tbody>${finState.actual.map((it, i) => `<tr data-af-row="${i}">
                <td>${i + 1}</td>
                <td><input type="number" step="0.01" min="0" class="af-amt" value="${esc(it.amount || "")}" style="${INPUT}padding:6px 8px;" placeholder="0.00" /></td>
                <td><input type="text" class="af-purp" value="${esc(it.purpose || "")}" style="${INPUT}padding:6px 8px;" placeholder="What was spent" /></td>
                <td><input type="date" class="af-date" value="${esc(it.date || "")}" style="${INPUT}padding:6px 8px;" /></td>
                <td><button type="button" class="btn btn--outline btn--sm" data-af-rm="${i}" style="color:var(--red-700);padding:4px 8px;">✕</button></td>
              </tr>`).join("")}</tbody>
            </table></div>

            ${area("pf-fin-notes", "Financial Notes / Remarks", finState.notes, 2)}

            <!-- Official Signatures Block -->
            <div class="uaf-sig-grid">
              <div class="uaf-sig-box">
                <div class="uaf-sig-title">Prepared &amp; Verified By (Finance Officer)</div>
                ${field("pf-fin-fo", "Finance Officer Name", finState.financeOfficerName)}
                <div class="uaf-sig-line"></div>
                <div class="admin-muted" style="font-size:11.5px;">Signature &amp; Date — <span id="sig-fo-preview">${esc(finState.financeOfficerName || "______________________")}</span></div>
              </div>
              <div class="uaf-sig-box">
                <div class="uaf-sig-title">Approved By (Executive Director)</div>
                ${field("pf-fin-ed", "Executive Director Name", finState.edName)}
                <div class="uaf-sig-line"></div>
                <div class="admin-muted" style="font-size:11.5px;">Signature &amp; Date — <span id="sig-ed-preview">${esc(finState.edName || "______________________")}</span></div>
              </div>
            </div>

            <div id="fin-err" class="admin-error is-hidden" style="margin-top:12px;"></div>
            <div class="phase-actions-bar" style="margin-top:14px;">
              <button type="button" id="fin-save-draft" class="btn btn--outline">💾 Save Draft</button>
              <button type="button" id="fin-dl-pdf" class="btn btn--outline">⬇ Download Letterhead PDF</button>
              <button type="button" id="fin-submit" class="btn btn--primary">✓ Submit Financial Record (Admin &amp; Email)</button>
            </div>
          </div>

          <div class="uaf-letterhead__foot">
            <a href="https://www.upskillafrica.org" target="_blank" rel="noopener noreferrer">www.upskillafrica.org</a> ·
            +231770044011 · +231(0)889541712 ·
            <a href="mailto:upskillafrica.lr@gmail.com">upskillafrica.lr@gmail.com</a> · UpSkill Africa Foundation
          </div>
        </div>
        ${historyHtml}`;

      // Wire dynamic inputs for live totals
      $("#pf-fin-cur").addEventListener("change", () => { syncFinFromDom(); drawFin(); });
      bodyEl.querySelectorAll(".bf-amt,.af-amt,#pf-fin-fo,#pf-fin-ed").forEach((el) => el.addEventListener("input", () => { syncFinFromDom(); updateTotals(); }));
      $("#bf-add-row").addEventListener("click", () => { syncFinFromDom(); finState.approved.push({ amount: "", purpose: "", justification: "" }); drawFin(); });
      $("#af-add-row").addEventListener("click", () => { syncFinFromDom(); finState.actual.push({ amount: "", purpose: "", date: new Date().toISOString().slice(0, 10) }); drawFin(); });
      bodyEl.querySelectorAll("[data-bf-rm]").forEach((b) => b.addEventListener("click", () => { syncFinFromDom(); finState.approved.splice(Number(b.dataset.bfRm), 1); if (!finState.approved.length) finState.approved.push({ amount: "", purpose: "", justification: "" }); drawFin(); }));
      bodyEl.querySelectorAll("[data-af-rm]").forEach((b) => b.addEventListener("click", () => { syncFinFromDom(); finState.actual.splice(Number(b.dataset.afRm), 1); if (!finState.actual.length) finState.actual.push({ amount: "", purpose: "", date: new Date().toISOString().slice(0, 10) }); drawFin(); }));

      async function persistFin(saveAsDraft) {
        syncFinFromDom();
        const err = $("#fin-err"); err.classList.add("is-hidden");
        const btn = saveAsDraft ? $("#fin-save-draft") : $("#fin-submit");
        const orig = btn.textContent;
        btn.disabled = true; btn.textContent = saveAsDraft ? "Saving Draft…" : "Submitting & Building PDF…";
        const r = await callApi("saveProgramFinancial", {
          token: session.token, programId: p.id, recordId: finState.recordId,
          currency: finState.currency, approvedBudget: finState.approved, actualExpenses: finState.actual,
          financeOfficerName: finState.financeOfficerName, edName: finState.edName, notes: finState.notes,
          saveAsDraft
        });
        btn.disabled = false; btn.textContent = orig;
        if (!r.ok) { err.textContent = r.error || "Failed."; err.classList.remove("is-hidden"); return; }
        if (r.base64 && r.fileName) T.downloadBase64(r.base64, r.fileName, "application/pdf");
        toast(saveAsDraft ? "Financial record draft saved." : "Financial record submitted, archived to Files & emailed!", "success");
        renderFinancialTab(p);
      }

      $("#fin-save-draft").addEventListener("click", () => persistFin(true));
      $("#fin-submit").addEventListener("click", () => {
        if (!confirm("Submit this Project Financial Record? A signed UAF Letterhead PDF will be saved to Admin Files and emailed to upskillafrica.lr@gmail.com.")) return;
        persistFin(false);
      });
      $("#fin-dl-pdf").addEventListener("click", async (e) => {
        syncFinFromDom();
        const btn = e.target, orig = btn.textContent;
        btn.disabled = true; btn.textContent = "Building PDF…";
        const r = await callApi("generateProgramFinancialPdf", {
          token: session.token, programId: p.id, currency: finState.currency,
          approvedBudget: finState.approved, actualExpenses: finState.actual,
          financeOfficerName: finState.financeOfficerName, edName: finState.edName, notes: finState.notes
        });
        btn.disabled = false; btn.textContent = orig;
        if (r.ok && r.base64) { T.downloadBase64(r.base64, r.fileName, "application/pdf"); toast("PDF downloaded.", "success"); }
        else toast(r.error || "Could not generate PDF.", "error");
      });

      bodyEl.querySelectorAll("[data-fin-dl]").forEach((b) => b.addEventListener("click", async () => {
        b.disabled = true;
        const r = await callApi("generateProgramFinancialPdf", { token: session.token, programId: p.id, recordId: b.dataset.finDl });
        b.disabled = false;
        if (r.ok && r.base64) T.downloadBase64(r.base64, r.fileName, "application/pdf");
        else toast(r.error || "PDF download failed.", "error");
      }));
      bodyEl.querySelectorAll("[data-fin-load]").forEach((b) => b.addEventListener("click", () => {
        const rec = records.find((x) => x.recordId === b.dataset.finLoad);
        if (!rec) return;
        finState.recordId = rec.recordId; finState.currency = rec.currency;
        finState.approved = rec.approvedBudget.length ? rec.approvedBudget.map((x) => Object.assign({}, x)) : [{ amount: "", purpose: "", justification: "" }];
        finState.actual = rec.actualExpenses.length ? rec.actualExpenses.map((x) => Object.assign({}, x)) : [{ amount: "", purpose: "", date: "" }];
        finState.financeOfficerName = rec.financeOfficerName || ""; finState.edName = rec.edName || ""; finState.notes = rec.notes || "";
        drawFin();
      }));
    }

    drawFin();
  }

  window.__uafRegisterAdminModule && window.__uafRegisterAdminModule("programs", render);
})();
