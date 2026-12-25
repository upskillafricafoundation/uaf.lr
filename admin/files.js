/* =========================================================
   UAF IMPACT — ADMIN: FILES & PDF REPORTS (v31)
   Central database list of all submitted Program Report PDFs
   and uploaded admin documents with search, filter, preview,
   upload, download, Excel/PDF export, and Super Admin delete.
   ========================================================= */
(() => {
  "use strict";
  const T = window.__uafTeam;
  if (!T) return;
  const { callApi, esc, fmtDateTime, field, badge, INPUT } = T;
  const toast = (m, t) => window.__uafToast && window.__uafToast(m, t);

  const S = { files: [], canUpload: false, canDelete: false, search: "", category: "", showUpload: false, page: 0 };
  let root = null, session = null;
  const $ = (s) => root.querySelector(s);

  function fmtSize(bytes) {
    const n = Number(bytes) || 0;
    if (!n) return "—";
    if (n < 1024) return n + " B";
    if (n < 1048576) return (n / 1024).toFixed(1) + " KB";
    return (n / 1048576).toFixed(2) + " MB";
  }

  async function render(container, sess) {
    root = container; session = sess;
    root.innerHTML = '<div class="admin-card"><p class="admin-muted">Loading admin files &amp; PDF reports…</p></div>';
    try {
      const r = await callApi("listAdminFiles", { token: session.token });
      if (!r.ok) {
        root.innerHTML = `<div class="admin-card"><h2>Files &amp; Reports</h2><p class="admin-error">${esc(r.error || "Could not load files.")}</p></div>`;
        return;
      }
      S.files = r.files || [];
      S.canUpload = !!r.canUpload;
      S.canDelete = !!r.canDelete;
      draw();
    } catch (e) {
      root.innerHTML = '<div class="admin-card"><h2>Files &amp; Reports</h2><p class="admin-error">Could not reach the server.</p></div>';
    }
  }

  function filtered() {
    const q = S.search.trim().toLowerCase();
    return S.files.filter((f) => {
      if (S.category && f.category !== S.category) return false;
      if (q && !(f.title + " " + f.fileName + " " + f.programTitle + " " + f.uploadedByName + " " + f.category).toLowerCase().includes(q)) return false;
      return true;
    });
  }

  function draw() {
    const cats = Array.from(new Set(S.files.map((f) => f.category).filter(Boolean))).sort();
    const list = filtered();
    const tools = window.__uafTools;
    const pg = tools ? tools.paginate(list, S.page, 10) : { slice: list, page: 0, pages: 1, total: list.length, from: list.length ? 1 : 0, to: list.length };

    const reportCount = S.files.filter((f) => f.category === "Program Report").length;
    const rows = pg.slice.map((f) => `
      <tr>
        <td>
          <div style="display:flex;align-items:center;gap:10px;">
            <span style="width:32px;height:32px;border-radius:8px;background:var(--uaf-red-050);color:var(--uaf-red-600);font-size:10.5px;font-weight:800;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">
              ${f.mimeType && f.mimeType.includes("pdf") ? "PDF" : "DOC"}
            </span>
            <div style="min-width:0;">
              <strong style="color:var(--uaf-navy-800);">${esc(f.title)}</strong>
              <div class="admin-muted" style="font-size:11.5px;">${esc(f.fileName)}</div>
            </div>
          </div>
        </td>
        <td>${badge(f.category || "Document", f.category === "Program Report" ? "blue" : "grey")}</td>
        <td>${esc(f.programTitle || "—")}</td>
        <td>${esc(f.uploadedByName || "—")}</td>
        <td style="white-space:nowrap;">${esc(fmtSize(f.sizeBytes))}</td>
        <td style="white-space:nowrap;">${esc(fmtDateTime(f.createdAt))}</td>
        <td style="white-space:nowrap;">
          <button type="button" class="btn btn--primary btn--sm" data-dl="${esc(f.fileId)}">Download</button>
          <button type="button" class="btn btn--outline btn--sm" data-prev="${esc(f.fileId)}">Preview</button>
          ${S.canDelete ? `<button type="button" class="btn btn--outline btn--sm" style="color:var(--red-700);" data-del="${esc(f.fileId)}">Delete</button>` : ""}
        </td>
      </tr>`).join("");

    root.innerHTML = `
      <div class="admin-card" style="margin-bottom:16px;">
        <div class="admin-module-header" style="margin-bottom:6px;">
          <div>
            <h2>Files &amp; Reports Archive</h2>
            <p class="admin-muted" style="margin:4px 0 0;">All PDF program results reports submitted by team members automatically appear here and are securely archived in Google Drive &amp; the database.</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${tools ? tools.exportButtonsHtml() : ""}
            ${S.canUpload ? '<button type="button" id="fl-toggle-up" class="btn btn--primary btn--sm">+ Upload File</button>' : ""}
          </div>
        </div>
      </div>

      <div class="admin-stats-grid">
        <div class="admin-stat-card"><div class="admin-stat-card__label">Total Files</div><div class="admin-stat-card__value">${S.files.length}</div></div>
        <div class="admin-stat-card"><div class="admin-stat-card__label">Program PDF Reports</div><div class="admin-stat-card__value" style="color:var(--uaf-red-600);">${reportCount}</div></div>
        <div class="admin-stat-card"><div class="admin-stat-card__label">Other Documents</div><div class="admin-stat-card__value">${S.files.length - reportCount}</div></div>
      </div>

      ${S.showUpload ? `
        <div class="admin-card" style="margin-bottom:16px;max-width:680px;border-top:4px solid var(--uaf-navy-800);">
          <h3 style="margin:0 0 12px;color:var(--uaf-navy-800);">Upload Document to Admin File List</h3>
          <div class="form-row-2">
            ${field("fu-title", "Document Title *", "")}
            <div class="form-field"><label for="fu-cat">Category</label>
              <select id="fu-cat">
                <option>General Document</option>
                <option>Program Report</option>
                <option>Financial Report</option>
                <option>Policy / MOU</option>
                <option>Field Evidence</option>
              </select></div>
          </div>
          <div class="form-field"><label for="fu-file">File (PDF, DOCX, XLSX, PNG/JPG — max 10 MB) *</label><input id="fu-file" type="file" /></div>
          ${field("fu-notes", "Notes (optional)", "")}
          <div id="fu-error" class="admin-error is-hidden"></div>
          <div style="display:flex;gap:8px;">
            <button type="button" id="fu-save" class="btn btn--primary">Upload &amp; Save</button>
            <button type="button" id="fu-cancel" class="btn btn--outline">Cancel</button>
          </div>
        </div>` : ""}

      <div class="admin-card" style="padding:16px;">
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">
          <input id="fl-search" placeholder="Search title, file name, program, uploader…" value="${esc(S.search)}" style="${INPUT}flex:1;min-width:180px;width:auto;" />
          <select id="fl-cat" style="${INPUT}width:auto;">
            <option value="">All categories</option>
            ${cats.map((c) => `<option ${S.category === c ? "selected" : ""}>${esc(c)}</option>`).join("")}
          </select>
          <button type="button" id="fl-refresh" class="btn btn--outline btn--sm">↻ Refresh</button>
        </div>

        ${rows ? `<div class="admin-table-wrap"><table class="admin-table">
          <thead><tr><th>Document</th><th>Category</th><th>Program</th><th>Submitted By</th><th>Size</th><th>Date</th><th>Actions</th></tr></thead>
          <tbody>${rows}</tbody>
        </table></div>` : '<p class="admin-muted">No files archived yet.</p>'}
        <div id="fl-pager"></div>
      </div>`;

    if (tools) {
      tools.attachPager($("#fl-pager"), pg, (next) => { S.page = next; draw(); });
      tools.bindExport(root, () => ({
        base: "UAF_Admin_Files_Index_" + tools.today(),
        title: "Admin Files & Reports Index",
        subtitle: "Archive Catalog",
        headers: ["Title", "File Name", "Category", "Program", "Submitted By", "Size", "Date"],
        rows: list.map((f) => [f.title, f.fileName, f.category, f.programTitle, f.uploadedByName, fmtSize(f.sizeBytes), fmtDateTime(f.createdAt)])
      }), (m, k) => toast(m, k));
    }

    const upT = $("#fl-toggle-up");
    if (upT) upT.addEventListener("click", () => { S.showUpload = !S.showUpload; draw(); });
    $("#fl-search").addEventListener("input", (e) => {
      S.search = e.target.value; S.page = 0;
      const p = e.target.selectionStart; draw();
      const el = $("#fl-search"); if (el) { el.focus(); el.setSelectionRange(p, p); }
    });
    $("#fl-cat").addEventListener("change", (e) => { S.category = e.target.value; S.page = 0; draw(); });
    $("#fl-refresh").addEventListener("click", () => render(root, session));

    const fuSave = $("#fu-save");
    if (fuSave) {
      $("#fu-cancel").addEventListener("click", () => { S.showUpload = false; draw(); });
      fuSave.addEventListener("click", async () => {
        const err = $("#fu-error"); err.classList.add("is-hidden");
        const title = $("#fu-title").value.trim();
        const file = $("#fu-file").files[0];
        if (!title || !file) { err.textContent = "Enter a title and choose a file."; err.classList.remove("is-hidden"); return; }
        fuSave.disabled = true; fuSave.textContent = "Uploading…";
        try {
          const b64 = await T.fileToBase64(file);
          const r = await callApi("uploadAdminFile", {
            token: session.token, title, category: $("#fu-cat").value,
            fileName: file.name, mimeType: file.type || "application/octet-stream",
            base64Data: b64, notes: $("#fu-notes").value
          });
          if (!r.ok) { err.textContent = r.error || "Upload failed."; err.classList.remove("is-hidden"); fuSave.disabled = false; fuSave.textContent = "Upload & Save"; return; }
          S.showUpload = false; toast("File uploaded to Admin Archive.", "success"); render(root, session);
        } catch (ex) {
          err.textContent = "Upload failed. Check connection."; err.classList.remove("is-hidden");
          fuSave.disabled = false; fuSave.textContent = "Upload & Save";
        }
      });
    }

    root.querySelectorAll("[data-dl]").forEach((btn) => btn.addEventListener("click", async () => {
      btn.disabled = true; btn.textContent = "…";
      const d = await callApi("downloadAdminFile", { token: session.token, fileId: btn.dataset.dl });
      btn.disabled = false; btn.textContent = "Download";
      if (d.ok) T.downloadBase64(d.base64, d.fileName, d.mimeType);
      else toast(d.error || "Download failed.", "error");
    }));

    root.querySelectorAll("[data-prev]").forEach((btn) => btn.addEventListener("click", async () => {
      btn.disabled = true;
      const d = await callApi("downloadAdminFile", { token: session.token, fileId: btn.dataset.prev });
      btn.disabled = false;
      if (!d.ok) return toast(d.error || "Preview failed.", "error");
      const bin = atob(d.base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const url = URL.createObjectURL(new Blob([bytes], { type: d.mimeType || "application/pdf" }));
      const ov = document.createElement("div");
      ov.className = "admin-modal-overlay";
      ov.innerHTML = `<div class="admin-modal admin-modal--wide" style="padding:16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <h3 style="margin:0;">${esc(d.fileName)}</h3>
          <button type="button" class="btn btn--outline btn--sm" data-close>✕ Close</button>
        </div>
        <iframe src="${url}" style="width:100%;height:70vh;border:1px solid var(--border);border-radius:8px;background:#fff;"></iframe>
      </div>`;
      document.body.appendChild(ov);
      const close = () => { URL.revokeObjectURL(url); ov.remove(); };
      ov.querySelector("[data-close]").addEventListener("click", close);
      ov.addEventListener("click", (e) => { if (e.target === ov) close(); });
    }));

    root.querySelectorAll("[data-del]").forEach((btn) => btn.addEventListener("click", async () => {
      if (!confirm("Permanently remove this file from the Admin File List and move it to Drive Trash?")) return;
      const r = await callApi("deleteAdminFile", { token: session.token, fileId: btn.dataset.del });
      toast(r.ok ? "File deleted." : (r.error || "Failed."), r.ok ? "success" : "error");
      if (r.ok) render(root, session);
    }));
  }

  window.__uafRegisterAdminModule && window.__uafRegisterAdminModule("files", render);
})();
