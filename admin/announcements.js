/* =========================================================
   UAF IMPACT — ADMIN: ANNOUNCEMENTS & COMMENTS (v36)
   Replaces the "Partners" tab in the Admin Portal.
   - Assigned users (POST_ANNOUNCEMENT) & Super Admin post/edit/delete
   - ALL authenticated users view announcements & post comments saved
     under each post with commenter name and date.
   ========================================================= */
(() => {
  "use strict";
  const T = window.__uafTeam;
  if (!T) return;
  const { callApi, esc, linkify, fmtDateTime, field, area, badge, INPUT } = T;
  const toast = (m, t) => window.__uafToast && window.__uafToast(m, t);

  const S = { posts: [], canPost: false, meUserId: "", form: null, filterCat: "" };
  let root = null, session = null;
  const $ = (s) => root.querySelector(s);

  async function render(container, sess) {
    root = container; session = sess;
    root.innerHTML = '<div class="admin-card"><p class="admin-muted">Loading announcements…</p></div>';
    const r = await callApi("listAnnouncements", { token: session.token });
    if (!r.ok) {
      root.innerHTML = `<div class="admin-card"><h2>Announcements</h2><p class="admin-error">${esc(r.error || "Could not load.")}</p></div>`;
      return;
    }
    S.posts = r.announcements || [];
    S.canPost = !!r.canPost;
    S.meUserId = r.meUserId || "";
    draw();
  }

  function prioKind(p) {
    if (p === "Urgent") return "red";
    if (p === "Important") return "amber";
    return "blue";
  }

  function draw() {
    const cats = Array.from(new Set(S.posts.map((p) => p.category).filter(Boolean))).sort();
    const list = S.filterCat ? S.posts.filter((p) => p.category === S.filterCat) : S.posts;
    const f = S.form, d = f ? f.data : {};

    root.innerHTML = `
      <div class="admin-card" style="margin-bottom:14px;">
        <div class="admin-module-header" style="margin-bottom:6px;">
          <div>
            <h2>Team Announcements</h2>
            <p class="admin-muted" style="margin:3px 0 0;">Official updates for all UAF team members. Everyone can read and comment below each announcement.</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            ${cats.length ? `<select id="an-cat-filter" style="${INPUT}width:auto;padding:6px 10px;"><option value="">All categories</option>${cats.map((c) => `<option ${S.filterCat === c ? "selected" : ""}>${esc(c)}</option>`).join("")}</select>` : ""}
            ${S.canPost ? '<button type="button" id="an-new" class="btn btn--primary btn--sm">+ Post Announcement</button>' : ""}
          </div>
        </div>
      </div>

      ${f ? `<div class="admin-card" style="margin-bottom:14px;border-top:4px solid var(--uaf-navy-800);">
        <h3 style="margin:0 0 12px;color:var(--uaf-navy-800);">${f.id ? "Edit Announcement" : "New Announcement"}</h3>
        ${field("af-title", "Title *", d.title)}
        <div class="form-row-3">
          ${field("af-cat", "Category", d.category || "General")}
          <div class="form-field"><label for="af-prio">Priority</label>
            <select id="af-prio">${["Normal", "Important", "Urgent"].map((p) => `<option ${(d.priority || "Normal") === p ? "selected" : ""}>${p}</option>`).join("")}</select></div>
          <div class="form-field" style="justify-content:flex-end;">
            <label style="display:flex;gap:8px;align-items:center;cursor:pointer;padding:10px 0;">
              <input type="checkbox" id="af-pin" ${d.pinned ? "checked" : ""} /> Pin to top
            </label>
          </div>
        </div>
        ${area("af-body", "Announcement Message * (links become clickable automatically)", d.body, 5)}
        ${field("af-att", "Attachment / Reference Link (optional URL)", d.attachmentUrl)}
        <div id="af-err" class="admin-error is-hidden"></div>
        <div style="display:flex;gap:8px;">
          <button type="button" id="af-save" class="btn btn--primary">${f.id ? "Save Changes" : "Publish Announcement"}</button>
          <button type="button" id="af-cancel" class="btn btn--outline">Cancel</button>
        </div>
      </div>` : ""}

      ${list.length ? list.map((p) => `
        <article class="admin-card" style="margin-bottom:16px;${p.pinned ? "border-top:4px solid var(--uaf-red-600);" : ""}">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;margin-bottom:8px;">
            <div>
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:4px;">
                ${p.pinned ? badge("📌 Pinned", "red") : ""}
                ${badge(p.priority || "Normal", prioKind(p.priority))}
                ${badge(p.category || "General", "grey")}
              </div>
              <h3 style="margin:0;font-size:18px;color:var(--uaf-navy-800);">${esc(p.title)}</h3>
              <div class="admin-muted" style="font-size:12px;margin-top:3px;">
                Posted by <strong>${esc(p.postedByName)}</strong> · ${esc(fmtDateTime(p.createdAt))}
              </div>
            </div>
            ${S.canPost ? `<div style="display:flex;gap:6px;">
              <button type="button" class="btn btn--outline btn--sm" data-edit-an="${esc(p.id)}">Edit</button>
              <button type="button" class="btn btn--outline btn--sm" style="color:var(--red-700);" data-del-an="${esc(p.id)}">Delete</button>
            </div>` : ""}
          </div>

          <div style="white-space:pre-wrap;font-size:14px;line-height:1.65;color:var(--ink-900);margin:10px 0;">${linkify(p.body)}</div>
          ${p.attachmentUrl ? `<div style="margin:8px 0;"><a href="${esc(p.attachmentUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn--outline btn--sm">🔗 Open Attached Link</a></div>` : ""}

          <!-- Comments Thread -->
          <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border);">
            <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:var(--ink-500);margin-bottom:8px;">
              Comments (${(p.comments || []).length})
            </div>
            <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:10px;">
              ${(p.comments || []).map((c) => `
                <div style="background:var(--surface-alt);border:1px solid var(--border);border-radius:10px;padding:9px 12px;">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:12px;">
                    <span><strong style="color:var(--uaf-navy-800);">${esc(c.commenterName)}</strong> <span class="admin-muted">· ${esc(fmtDateTime(c.createdAt))}</span></span>
                    ${(c.commenterUserId === S.meUserId || S.canPost) ? `<button type="button" style="background:none;border:none;color:var(--red-700);cursor:pointer;font-size:11.5px;font-weight:600;" data-del-cmt="${esc(c.id)}">Delete</button>` : ""}
                  </div>
                  <div style="font-size:13px;margin-top:4px;white-space:pre-wrap;line-height:1.45;">${linkify(c.commentText)}</div>
                </div>`).join("") || '<div class="admin-muted" style="font-size:12.5px;">No comments yet. Be the first to comment!</div>'}
            </div>
            <form data-cmt-form="${esc(p.id)}" style="display:flex;gap:8px;align-items:flex-end;">
              <input type="text" placeholder="Write a comment…" data-cmt-input="${esc(p.id)}" style="${INPUT}flex:1;" required />
              <button type="submit" class="btn btn--primary btn--sm">Comment</button>
            </form>
          </div>
        </article>`).join("") : '<div class="admin-card"><p class="admin-muted">No announcements posted yet.</p></div>'}
    `;

    const cf = $("#an-cat-filter"); if (cf) cf.addEventListener("change", (e) => { S.filterCat = e.target.value; draw(); });
    const nb = $("#an-new"); if (nb) nb.addEventListener("click", () => { S.form = { data: {} }; draw(); });
    const sv = $("#af-save");
    if (sv) {
      $("#af-cancel").addEventListener("click", () => { S.form = null; draw(); });
      sv.addEventListener("click", async () => {
        const err = $("#af-err"); err.classList.add("is-hidden");
        sv.disabled = true;
        const r = await callApi(f.id ? "updateAnnouncement" : "createAnnouncement", {
          token: session.token, id: f.id,
          title: $("#af-title").value, category: $("#af-cat").value,
          priority: $("#af-prio").value, pinned: $("#af-pin").checked,
          body: $("#af-body").value, attachmentUrl: $("#af-att").value
        });
        sv.disabled = false;
        if (!r.ok) { err.textContent = r.error || "Failed to publish."; err.classList.remove("is-hidden"); return; }
        S.form = null; toast("Announcement published!", "success"); render(root, session);
      });
    }

    root.querySelectorAll("[data-edit-an]").forEach((b) => b.addEventListener("click", () => {
      const p = S.posts.find((x) => x.id === b.dataset.editAn);
      if (p) { S.form = { id: p.id, data: p }; draw(); }
    }));
    root.querySelectorAll("[data-del-an]").forEach((b) => b.addEventListener("click", async () => {
      if (!confirm("Delete this announcement and all its comments?")) return;
      const r = await callApi("deleteAnnouncement", { token: session.token, id: b.dataset.delAn });
      toast(r.ok ? "Announcement deleted." : (r.error || "Failed."), r.ok ? "success" : "error");
      if (r.ok) render(root, session);
    }));
    root.querySelectorAll("[data-cmt-form]").forEach((form) => {
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const aid = form.dataset.cmtForm;
        const inp = root.querySelector(`[data-cmt-input="${aid}"]`);
        const txt = inp ? inp.value.trim() : "";
        if (!txt) return;
        const btn = form.querySelector("button[type=submit]");
        btn.disabled = true;
        const r = await callApi("addAnnouncementComment", { token: session.token, announcementId: aid, commentText: txt });
        btn.disabled = false;
        if (r.ok) { toast("Comment added.", "success"); render(root, session); }
        else toast(r.error || "Failed to post comment.", "error");
      });
    });
    root.querySelectorAll("[data-del-cmt]").forEach((b) => b.addEventListener("click", async () => {
      if (!confirm("Delete this comment?")) return;
      const r = await callApi("deleteAnnouncementComment", { token: session.token, commentId: b.dataset.delCmt });
      if (r.ok) render(root, session); else toast(r.error || "Failed.", "error");
    }));
  }

  window.__uafRegisterAdminModule && window.__uafRegisterAdminModule("announcements", render);
})();
