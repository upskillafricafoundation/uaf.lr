/* =========================================================
   UAF IMPACT — ADMIN: COMMUNICATIONS MAILBOX (v31)
   Direct access to upskillafrica.lr@gmail.com (Inbox, Sent,
   Starred, Drafts, Compose, Broadcast, Scheduled, Contacts).
   Email content is always escaped as plain text.
   ========================================================= */
(() => {
  "use strict";
  const T = window.__uafTeam;
  if (!T) return;
  const { callApi, esc, can, fmtDateTime, field, area, badge, INPUT, SMALL_BTN } = T;
  const toast = (m, t) => window.__uafToast && window.__uafToast(m, t);

  const CATEGORIES = ["Individual", "Organization", "School", "Government", "Donor", "Media", "Partner", "Other"];
  const PRIMARY_EMAIL = "upskillafrica.lr@gmail.com";

  const S = {
    tab: "", page: 0, query: "", sentView: "gmail",
    info: null, list: null, thread: null, sentLog: [], scheduled: [],
    contacts: [], allContacts: [], contactForm: null, contactQ: "", contactCat: "",
    picked: {}, reply: null, draft: {}, msg: ""
  };
  let root = null, session = null;
  const $ = (s) => root.querySelector(s);
  const body = () => $("#cm-body");

  function initials(str) {
    const clean = String(str || "").replace(/<[^>]*>/g, "").replace(/"/g, "").trim();
    const parts = clean.split(/\s+/).filter(Boolean);
    if (!parts.length) return "UA";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }

  function tabs() {
    const t = [];
    if (can(session, "VIEW_INBOX")) {
      t.push(["inbox", "Inbox"], ["sent", "Sent"], ["starred", "Starred"], ["drafts", "Drafts"]);
    }
    if (can(session, "SEND_EMAIL")) t.push(["compose", "Compose"]);
    if (can(session, "VIEW_INBOX") || can(session, "SEND_EMAIL")) t.push(["scheduled", "Scheduled"]);
    if (can(session, "MANAGE_CONTACTS")) t.push(["contacts", "Contacts"]);
    return t;
  }

  async function render(container, sess) {
    root = container; session = sess;
    root.innerHTML = '<div class="admin-card"><p class="admin-muted">Connecting to upskillafrica.lr@gmail.com mailbox…</p></div>';
    try {
      const info = await callApi("commsInfo", { token: session.token });
      if (!info.ok) {
        root.innerHTML = `<div class="admin-card"><h2>Communications</h2><p class="admin-error">${esc(info.error || "Could not connect to mailbox.")}</p></div>`;
        return;
      }
      S.info = info;
      if (window.__uafSetMailBadge && typeof info.unreadCount === "number") {
        window.__uafSetMailBadge(info.unreadCount);
      }
      const t = tabs();
      if (!t.some((x) => x[0] === S.tab)) S.tab = t.length ? t[0][0] : "";
      shell();
    } catch (e) {
      root.innerHTML = '<div class="admin-card"><h2>Communications</h2><p class="admin-error">Could not reach the mail server. Check your connection.</p></div>';
    }
  }

  function shell() {
    const t = tabs();
    if (!t.length) {
      root.innerHTML = '<div class="admin-card"><h2>Communications</h2><p class="admin-muted">You have no communications permissions.</p></div>';
      return;
    }
    const activeEmail = (S.info && (S.info.primaryEmail || S.info.ownerEmail)) || PRIMARY_EMAIL;
    const unread = (S.info && S.info.unreadCount) || 0;
    root.innerHTML = `
      <div class="admin-card">
        <div class="mail-banner">
          <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
            <h2 style="margin:0;color:var(--uaf-navy-800);">Communications Mailbox</h2>
            <span class="mail-account-pill">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
              ${esc(activeEmail)}
            </span>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span class="admin-muted" style="font-size:12px;">Quota: <strong>${esc(S.info.quotaRemaining)}</strong>/day</span>
            ${can(session, "SEND_EMAIL") ? '<button type="button" id="cm-quick-compose" class="btn btn--primary btn--sm">+ Compose Email</button>' : ""}
          </div>
        </div>
        <div class="uaf-tabs" style="margin-bottom:0;border-bottom:none;padding-bottom:0;">
          ${t.map((x) => {
            const b = x[0] === "inbox" && unread > 0 ? `<span style="background:var(--uaf-red-600);color:#fff;font-size:10.5px;font-weight:800;padding:1px 6px;border-radius:99px;">${unread}</span>` : "";
            return `<button type="button" class="uaf-tab ${x[0] === S.tab ? "is-active" : ""}" data-tab="${x[0]}">${x[1]}${b}</button>`;
          }).join("")}
        </div>
        ${S.info && S.info.gmailError ? `<div class="admin-error" style="margin-top:12px;margin-bottom:0;">${esc(S.info.gmailError)}</div>` : ""}
        ${S.msg ? `<div class="admin-flash admin-flash--success" style="margin-top:12px;margin-bottom:0;">${esc(S.msg)}</div>` : ""}
      </div>
      <div id="cm-body" style="margin-top:14px;"></div>`;
    S.msg = "";

    const qc = $("#cm-quick-compose");
    if (qc) qc.addEventListener("click", () => { S.reply = null; S.tab = "compose"; shell(); });
    root.querySelectorAll("button[data-tab]").forEach((b) => b.addEventListener("click", () => {
      S.tab = b.dataset.tab; S.thread = null; S.page = 0;
      if (S.tab !== "compose") S.reply = null;
      shell();
    }));

    const handlers = {
      inbox: loadList,
      sent: loadSent,
      starred: loadList,
      drafts: loadList,
      compose: drawCompose,
      scheduled: loadScheduled,
      contacts: loadContacts
    };
    handlers[S.tab]();
  }

  /* ================= INBOX / SENT / STARRED / DRAFTS ================= */
  async function loadList() {
    body().innerHTML = '<div class="admin-card"><p class="admin-muted">Loading messages…</p></div>';
    const folder = S.tab === "sent" ? "sent" : S.tab;
    try {
      const res = await callApi("listMessages", { token: session.token, folder, page: S.page, query: S.query });
      if (!res.ok) {
        body().innerHTML = `<div class="admin-card"><p class="admin-error">${esc(res.error || "Could not load messages.")}</p></div>`;
        return;
      }
      S.list = res;
      drawList();
    } catch (e) {
      body().innerHTML = '<div class="admin-card"><p class="admin-error">Failed to load messages. Check connection.</p></div>';
    }
  }

  function drawList() {
    const isSent = S.tab === "sent";
    const isDraft = S.tab === "drafts";
    const rows = (S.list.items || []).map((m) => {
      const who = (isSent || isDraft) ? "To: " + (m.to || "(no recipient)") : (m.from || "Unknown sender");
      return `
        <div class="mail-row ${m.unread ? "is-unread" : ""}" data-thread="${esc(m.threadId)}" data-draft="${m.isDraft ? "1" : "0"}">
          <span class="mail-row__dot"></span>
          <div class="mail-row__avatar">${esc(initials(who))}</div>
          <div class="mail-row__main">
            <div class="mail-row__top">
              <span class="mail-row__sender">${esc(who)}</span>
              <span class="mail-row__date">${esc(fmtDateTime(m.date))}</span>
            </div>
            <div class="mail-row__subj">
              ${esc(m.subject)}${m.count > 1 ? ` <span class="admin-muted" style="font-weight:500;">(${m.count})</span>` : ""}
              ${m.hasAttachments ? ' <span title="Has attachment" style="font-size:12px;">📎</span>' : ""}
            </div>
            <div class="mail-row__snippet">${esc(m.snippet)}</div>
          </div>
          ${!m.isDraft ? `<button type="button" class="mail-star-btn ${m.starred ? "is-starred" : ""}" data-star="${esc(m.threadId)}" title="Toggle star" aria-label="Star">${m.starred ? "★" : "☆"}</button>` : ""}
        </div>`;
    }).join("");

    body().innerHTML = `
      <div class="admin-card" style="padding:16px 0 12px;">
        <div style="padding:0 16px;">
          ${isSent ? sentSwitch() : ""}
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px;">
            <input id="cm-search" placeholder="Search ${esc(S.tab)} in upskillafrica.lr@gmail.com…" value="${esc(S.query)}" style="${INPUT}flex:1;min-width:180px;width:auto;" />
            <button type="button" id="cm-go" class="btn btn--primary btn--sm">Search</button>
            <button type="button" id="cm-refresh" class="btn btn--outline btn--sm">↻ Refresh</button>
          </div>
        </div>
        ${rows ? `<div style="border-top:1px solid var(--border);border-bottom:1px solid var(--border);">${rows}</div>` : '<p class="admin-muted" style="padding:18px 16px;">No messages found in this folder.</p>'}
        <div style="display:flex;gap:8px;margin-top:12px;padding:0 16px;align-items:center;justify-content:space-between;flex-wrap:wrap;">
          <span class="admin-muted" style="font-size:12.5px;">Folder: <strong>${esc(S.tab.charAt(0).toUpperCase() + S.tab.slice(1))}</strong> · Page ${S.page + 1}</span>
          <div style="display:flex;gap:8px;">
            <button type="button" id="cm-prev" class="btn btn--outline btn--sm" ${S.page === 0 ? "disabled" : ""}>← Newer</button>
            <button type="button" id="cm-next" class="btn btn--outline btn--sm" ${S.list.hasMore ? "" : "disabled"}>Older →</button>
          </div>
        </div>
      </div>`;

    const run = () => { S.query = $("#cm-search").value.trim(); S.page = 0; loadList(); };
    $("#cm-go").addEventListener("click", run);
    $("#cm-search").addEventListener("keydown", (e) => { if (e.key === "Enter") run(); });
    $("#cm-refresh").addEventListener("click", async () => {
      const info = await callApi("commsInfo", { token: session.token }).catch(() => null);
      if (info && info.ok) {
        S.info = info;
        if (window.__uafSetMailBadge) window.__uafSetMailBadge(info.unreadCount || 0);
      }
      loadList();
    });
    $("#cm-prev").addEventListener("click", () => { S.page = Math.max(0, S.page - 1); loadList(); });
    $("#cm-next").addEventListener("click", () => { S.page += 1; loadList(); });

    body().querySelectorAll(".mail-star-btn").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const r = await callApi("toggleMessageStar", { token: session.token, threadId: btn.dataset.star });
        if (r.ok) {
          btn.classList.toggle("is-starred", !!r.starred);
          btn.textContent = r.starred ? "★" : "☆";
        }
      });
    });

    body().querySelectorAll(".mail-row[data-thread]").forEach((rowEl) => {
      rowEl.addEventListener("click", () => {
        if (rowEl.dataset.draft === "1") {
          toast("Drafts can be viewed here; compose a new message or open Gmail to finish editing.");
          return;
        }
        openThread(rowEl.dataset.thread);
      });
    });
    wireSentSwitch();
  }

  function fmtSize(bytes) {
    const n = Number(bytes) || 0;
    if (!n) return "";
    if (n < 1024) return n + " B";
    if (n < 1048576) return (n / 1024).toFixed(1) + " KB";
    return (n / 1048576).toFixed(2) + " MB";
  }

  async function openThread(id) {
    body().innerHTML = '<div class="admin-card"><p class="admin-muted">Opening conversation…</p></div>';
    const res = await callApi("readThread", { token: session.token, threadId: id });
    if (!res.ok) {
      body().innerHTML = `<div class="admin-card"><p class="admin-error">${esc(res.error || "Could not open message.")}</p><button id="cm-back" class="btn btn--outline btn--sm">← Back</button></div>`;
      $("#cm-back").addEventListener("click", drawList);
      return;
    }
    // Refresh unread count after marking read
    callApi("commsInfo", { token: session.token }).then((info) => {
      if (info && info.ok) {
        S.info = info;
        if (window.__uafSetMailBadge) window.__uafSetMailBadge(info.unreadCount || 0);
      }
    }).catch(() => {});

    S.thread = { id, subject: res.subject, messages: res.messages, starred: !!res.starred, viewHtml: true };
    const msgs = res.messages.map((m, mi) => {
      const atts = Array.isArray(m.attachments) ? m.attachments : [];
      const attHtml = atts.length ? `
        <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border);">
          <div style="font-size:11.5px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:var(--ink-500);margin-bottom:8px;">
            📎 Attachments (${atts.length}) — Click to Download
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            ${atts.map((a, ai) => {
              const name = typeof a === "string" ? a : (a.name || ("attachment_" + (ai + 1)));
              const idx = (typeof a === "object" && typeof a.index === "number") ? a.index : ai;
              const sz = (typeof a === "object" && a.sizeBytes) ? ` · ${fmtSize(a.sizeBytes)}` : "";
              return `<button type="button" class="mail-att-chip" data-dl-att="${esc(m.id)}" data-att-idx="${idx}" data-att-name="${esc(name)}" title="Download ${esc(name)}">
                <span>⬇</span>
                <span style="max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(name)}</span>
                ${sz ? `<small style="color:var(--ink-500);">${esc(sz)}</small>` : ""}
              </button>`;
            }).join("")}
          </div>
        </div>` : "";

      const richBody = (m.htmlBody && T.sanitizeEmailHtml)
        ? `<div class="mail-html-body" data-msg-html="${mi}">${T.sanitizeEmailHtml(m.htmlBody)}</div>`
        : "";
      const plainBody = `<pre class="mail-plain-body ${richBody ? "is-hidden" : ""}" data-msg-plain="${mi}" style="white-space:pre-wrap;word-wrap:break-word;font-family:inherit;margin:0;font-size:13.5px;line-height:1.65;color:var(--ink-900);">${T.linkify ? T.linkify(m.body) : esc(m.body)}</pre>`;

      return `
      <div style="border:1px solid var(--border);border-radius:12px;padding:18px;margin-bottom:14px;background:var(--surface);box-shadow:var(--shadow-xs);">
        <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:12px;padding-bottom:10px;border-bottom:1px solid var(--border);">
          <div style="display:flex;align-items:center;gap:10px;min-width:0;">
            <div class="mail-row__avatar" style="width:36px;height:36px;font-size:12px;">${esc(initials(m.from))}</div>
            <div style="font-size:13px;min-width:0;">
              <strong>${esc(m.from)}</strong>
              <div class="admin-muted" style="font-size:11.5px;word-break:break-word;">To: ${esc(m.to)}${m.cc ? " · Cc: " + esc(m.cc) : ""}</div>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:8px;">
            ${richBody ? `<button type="button" class="btn btn--outline btn--sm" data-toggle-view="${mi}" style="font-size:11px;padding:3px 8px;">Plain Text</button>` : ""}
            <div class="admin-muted" style="font-size:12px;white-space:nowrap;">${esc(fmtDateTime(m.date))}</div>
          </div>
        </div>
        ${richBody}
        ${plainBody}
        ${attHtml}
      </div>`;
    }).join("");

    body().innerHTML = `<div class="admin-card">
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;justify-content:space-between;align-items:center;">
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" id="cm-back" class="btn btn--outline btn--sm">← Back to ${esc(S.tab)}</button>
          ${can(session, "SEND_EMAIL") ? '<button type="button" id="cm-reply" class="btn btn--primary btn--sm">↩ Reply</button>' : ""}
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" id="cm-star-t" class="btn btn--outline btn--sm">${S.thread.starred ? "★ Starred" : "☆ Star"}</button>
          <button type="button" id="cm-unread-t" class="btn btn--outline btn--sm">Mark Unread</button>
          ${can(session, "SEND_EMAIL") ? '<button type="button" id="cm-trash-t" class="btn btn--outline btn--sm" style="color:var(--red-700);">Delete</button>' : ""}
        </div>
      </div>
      <h3 style="margin:0 0 14px;font-size:19px;color:var(--uaf-navy-800);">${esc(res.subject)}</h3>
      ${msgs}
    </div>`;

    // Wire attachment click-to-download buttons
    body().querySelectorAll("[data-dl-att]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const origHtml = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = `<span>⏳</span> <span>Downloading ${esc(btn.dataset.attName)}…</span>`;
        try {
          const d = await callApi("downloadMailAttachment", {
            token: session.token,
            messageId: btn.dataset.dlAtt,
            attachmentIndex: Number(btn.dataset.attIdx)
          });
          if (d.ok && d.base64) {
            T.downloadBase64(d.base64, d.fileName || btn.dataset.attName, d.mimeType);
            toast(`Downloaded: ${d.fileName || btn.dataset.attName}`, "success");
          } else {
            toast(d.error || "Could not download attachment.", "error");
          }
        } catch (err) {
          toast("Download failed. Check your connection.", "error");
        }
        btn.disabled = false;
        btn.innerHTML = origHtml;
      });
    });

    // Wire Plain / HTML view toggle
    body().querySelectorAll("[data-toggle-view]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mi = btn.dataset.toggleView;
        const hEl = body().querySelector(`[data-msg-html="${mi}"]`);
        const pEl = body().querySelector(`[data-msg-plain="${mi}"]`);
        if (!hEl || !pEl) return;
        const showingHtml = !hEl.classList.contains("is-hidden");
        hEl.classList.toggle("is-hidden", showingHtml);
        pEl.classList.toggle("is-hidden", !showingHtml);
        btn.textContent = showingHtml ? "Original View" : "Plain Text";
      });
    });

    $("#cm-back").addEventListener("click", () => { S.thread = null; loadList(); });
    const r = $("#cm-reply");
    if (r) r.addEventListener("click", () => { S.reply = { threadId: id, subject: res.subject }; S.tab = "compose"; shell(); });
    $("#cm-star-t").addEventListener("click", async (e) => {
      const res2 = await callApi("toggleMessageStar", { token: session.token, threadId: id });
      if (res2.ok) {
        S.thread.starred = !!res2.starred;
        e.target.textContent = res2.starred ? "★ Starred" : "☆ Star";
      }
    });
    $("#cm-unread-t").addEventListener("click", async () => {
      await callApi("toggleMessageRead", { token: session.token, threadId: id, unread: true });
      toast("Marked as unread.");
      loadList();
    });
    const tr = $("#cm-trash-t");
    if (tr) tr.addEventListener("click", async () => {
      if (!confirm("Move this conversation to Trash in upskillafrica.lr@gmail.com?")) return;
      const d = await callApi("trashThread", { token: session.token, threadId: id });
      if (d.ok) { toast("Moved to Trash.", "success"); loadList(); }
      else toast(d.error || "Could not delete.", "error");
    });
  }

  /* ================= SENT (Gmail Sent default + Portal Sent Log) ================= */
  function sentSwitch() {
    return `<div style="display:flex;gap:6px;margin-bottom:12px;flex-wrap:wrap;">
      <button type="button" class="btn ${S.sentView === "gmail" ? "btn--primary" : "btn--outline"} btn--sm" data-sv="gmail">Gmail Sent (${esc(PRIMARY_EMAIL)})</button>
      <button type="button" class="btn ${S.sentView === "log" ? "btn--primary" : "btn--outline"} btn--sm" data-sv="log">Portal Sent Log</button>
    </div>`;
  }
  function wireSentSwitch() {
    body().querySelectorAll("[data-sv]").forEach((b) => b.addEventListener("click", () => { S.sentView = b.dataset.sv; S.page = 0; loadSent(); }));
  }

  async function loadSent() {
    if (S.sentView === "gmail") return loadList();
    body().innerHTML = '<div class="admin-card"><p class="admin-muted">Loading portal sent log…</p></div>';
    const r = await callApi("listSentLog", { token: session.token });
    if (!r.ok) { body().innerHTML = `<div class="admin-card"><p class="admin-error">${esc(r.error || "Could not load.")}</p></div>`; return; }
    S.sentLog = r.sent;
    body().innerHTML = `<div class="admin-card">${sentSwitch()}
      ${r.sent.length ? r.sent.map((m) => `
        <details style="border:1px solid var(--border);border-radius:8px;padding:10px 14px;margin-bottom:8px;background:var(--surface);">
          <summary style="cursor:pointer;font-size:13.5px;"><strong>${esc(m.subject)}</strong>
            <span class="admin-muted"> · to ${esc(m.to.slice(0, 3).join(", "))}${m.to.length > 3 ? " +" + (m.to.length - 3) + " more" : ""} · ${esc(fmtDateTime(m.timestamp))}</span></summary>
          <div class="admin-muted" style="font-size:12px;margin:8px 0;">Sent by <strong>${esc(m.sentByName)}</strong> (${esc(m.sentByEmail)}) from ${esc(m.from)}<br>To: ${esc(m.to.join(", "))}</div>
          <pre style="white-space:pre-wrap;word-wrap:break-word;font-family:inherit;margin:0;font-size:13.5px;">${esc(m.body)}</pre>
        </details>`).join("") : '<p class="admin-muted">No emails sent from the portal yet.</p>'}</div>`;
    wireSentSwitch();
  }

  /* ================= COMPOSE ================= */
  async function drawCompose() {
    if (!S.contacts.length) {
      const r = await callApi("listContacts", { token: session.token });
      if (r.ok) S.contacts = r.contacts;
    }
    const from = (S.info && S.info.sendFrom) || [];
    const rp = S.reply;
    if (!from.length) {
      body().innerHTML = `<div class="admin-card"><p class="admin-error">Cannot send mail right now. Verify the Apps Script is owned by <strong>${esc(PRIMARY_EMAIL)}</strong> with Gmail permissions authorized.</p></div>`;
      return;
    }
    const cats = Array.from(new Set(S.contacts.map((c) => c.category))).sort();
    body().innerHTML = `
      <div class="admin-card" style="max-width:820px;">
        <h3 style="margin:0 0 12px;color:var(--uaf-navy-800);">${rp ? "Reply: " + esc(rp.subject) : "Compose New Email"}</h3>
        <div class="form-field"><label>From</label>
          <select id="cp-from" style="${INPUT}">${from.map((a) => `<option>${esc(a)}</option>`).join("")}</select></div>
        ${rp ? '<p class="admin-muted">This reply will be sent in the original Gmail thread.</p>' : `
          <div class="form-field"><label>Recipients from Contacts <span class="admin-muted">(each recipient receives a private individual email)</span></label>
            <div style="display:flex;gap:8px;margin-bottom:6px;flex-wrap:wrap;">
              <input id="cp-cq" placeholder="Search contacts…" style="${INPUT}flex:1;min-width:150px;width:auto;" />
              <select id="cp-ccat" style="${INPUT}width:auto;"><option value="">All categories</option>${cats.map((c) => `<option>${esc(c)}</option>`).join("")}</select>
              <button type="button" id="cp-selall" class="btn btn--outline btn--sm">Select shown</button>
              <button type="button" id="cp-clear" class="btn btn--outline btn--sm">Clear</button>
            </div>
            <div id="cp-clist" style="max-height:175px;overflow:auto;border:1px solid var(--border);border-radius:var(--radius-sm);padding:8px 10px;background:var(--surface-alt);"></div>
            <div id="cp-count" class="admin-muted" style="font-size:12px;margin-top:4px;"></div>
          </div>
          ${area("cp-extra", "Other email addresses (comma separated)", S.draft.extra || "", 2)}`}
        ${rp ? "" : field("cp-subject", "Subject", S.draft.subject || "")}
        ${area("cp-body", "Message", S.draft.body || "", 10)}
        ${rp ? "" : `
          <div class="form-row-2">
            <div class="form-field"><label for="cp-file">Attachment (optional, max 5 MB)</label><input id="cp-file" type="file" /></div>
            <div class="form-field"><label for="cp-when">Schedule send (optional)</label><input id="cp-when" type="datetime-local" /></div>
          </div>`}
        <div id="cp-error" class="admin-error is-hidden"></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" id="cp-send" class="btn btn--primary">Send Now</button>
          ${rp ? '<button type="button" id="cp-cancel" class="btn btn--outline">Cancel Reply</button>' : '<button type="button" id="cp-sched" class="btn btn--outline">Schedule</button>'}
        </div>
      </div>`;

    if (!rp) { renderPicker(); wirePicker(); }
    const c = $("#cp-cancel"); if (c) c.addEventListener("click", () => { S.reply = null; drawCompose(); });
    $("#cp-send").addEventListener("click", () => submit(false));
    const sc = $("#cp-sched"); if (sc) sc.addEventListener("click", () => submit(true));
  }

  function shownContacts() {
    const q = ($("#cp-cq") ? $("#cp-cq").value : "").toLowerCase(), cat = $("#cp-ccat") ? $("#cp-ccat").value : "";
    return S.contacts.filter((c) => c.email && (!cat || c.category === cat) &&
      (!q || (c.name + " " + c.institution + " " + c.email).toLowerCase().includes(q)));
  }
  function renderPicker() {
    const list = shownContacts();
    $("#cp-clist").innerHTML = list.map((c) => `<label style="display:flex;gap:8px;align-items:center;font-size:13px;margin:4px 0;">
      <input type="checkbox" data-email="${esc(c.email)}" ${S.picked[c.email] ? "checked" : ""} />
      <span><strong>${esc(c.name)}</strong>${c.institution ? ` <span class="admin-muted">(${esc(c.institution)})</span>` : ""} — ${esc(c.email)}</span></label>`).join("")
      || '<span class="admin-muted">No contacts with an email.</span>';
    $("#cp-clist").querySelectorAll("input[data-email]").forEach((cb) => cb.addEventListener("change", () => {
      S.picked[cb.dataset.email] = cb.checked;
      if (!cb.checked) delete S.picked[cb.dataset.email];
      count();
    }));
    count();
  }
  function count() { $("#cp-count").textContent = Object.keys(S.picked).length + " contact(s) selected"; }
  function wirePicker() {
    $("#cp-cq").addEventListener("input", renderPicker);
    $("#cp-ccat").addEventListener("change", renderPicker);
    $("#cp-selall").addEventListener("click", () => { shownContacts().forEach((c) => { S.picked[c.email] = true; }); renderPicker(); });
    $("#cp-clear").addEventListener("click", () => { S.picked = {}; renderPicker(); });
  }

  async function submit(schedule) {
    const err = $("#cp-error"); err.classList.add("is-hidden");
    const sendBtn = $("#cp-send"), schBtn = $("#cp-sched");
    const rp = S.reply;
    const fail = (m) => { err.textContent = m; err.classList.remove("is-hidden"); sendBtn.disabled = false; if (schBtn) schBtn.disabled = false; };
    sendBtn.disabled = true; if (schBtn) schBtn.disabled = true;
    try {
      const payload = { token: session.token, from: $("#cp-from").value, body: $("#cp-body").value };
      if (rp) payload.threadId = rp.threadId;
      else {
        const extra = $("#cp-extra").value;
        S.draft = { extra, subject: $("#cp-subject").value, body: payload.body };
        payload.to = Object.keys(S.picked).concat(extra.split(/[,;\s]+/).filter(Boolean));
        payload.subject = $("#cp-subject").value;
        const file = $("#cp-file").files[0];
        if (file) {
          const up = await callApi("uploadTeamFile", { token: session.token, kind: "attachment", fileName: file.name, mimeType: file.type, base64Data: await T.fileToBase64(file) });
          if (!up.ok) return fail(up.error || "Attachment upload failed.");
          payload.attachmentFileId = up.fileId;
        }
      }
      let res;
      if (schedule) {
        const when = $("#cp-when").value;
        if (!when) return fail("Choose the date and time to send.");
        payload.sendAt = new Date(when).toISOString();
        res = await callApi("scheduleEmail", payload);
      } else res = await callApi("sendEmail", payload);
      if (!res.ok) return fail(res.error || "Failed.");
      S.msg = schedule ? "Email scheduled successfully." : `Email sent${res.count ? " to " + res.count + " recipient(s)" : ""}.`;
      toast(S.msg, "success");
      S.reply = null; S.draft = {}; S.picked = {};
      S.tab = schedule ? "scheduled" : "sent"; S.sentView = "gmail";
      shell();
    } catch (ex) { fail("Couldn't reach the server."); }
  }

  /* ================= SCHEDULED ================= */
  async function loadScheduled() {
    body().innerHTML = '<div class="admin-card"><p class="admin-muted">Loading scheduled emails…</p></div>';
    const r = await callApi("listScheduled", { token: session.token });
    if (!r.ok) { body().innerHTML = `<div class="admin-card"><p class="admin-error">${esc(r.error || "Could not load.")}</p></div>`; return; }
    const canSend = can(session, "SEND_EMAIL");
    body().innerHTML = `<div class="admin-card">
      <p class="admin-muted" style="margin-top:0;">Scheduled emails are dispatched automatically within ~5 minutes of their scheduled time.</p>
      ${r.scheduled.length ? `<div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>When</th><th>Subject</th><th>To</th><th>By</th><th>Status</th><th></th></tr></thead><tbody>
      ${r.scheduled.map((m) => `<tr><td style="white-space:nowrap;">${esc(fmtDateTime(m.scheduledFor))}</td><td><strong>${esc(m.subject)}</strong></td>
        <td style="max-width:200px;">${esc(m.to.slice(0, 3).join(", "))}${m.to.length > 3 ? " +" + (m.to.length - 3) : ""}</td><td>${esc(m.sentByName)}</td>
        <td>${badge(m.status.split(":")[0], m.status === "Sent" ? "green" : m.status === "Pending" ? "amber" : m.status === "Cancelled" ? "grey" : "red")}</td>
        <td>${canSend && m.status === "Pending" ? `<button type="button" class="btn btn--outline btn--sm" data-cancel="${esc(m.id)}">Cancel</button>` : ""}</td></tr>`).join("")}
      </tbody></table></div>` : '<p class="admin-muted">No scheduled emails.</p>'}</div>`;
    body().querySelectorAll("[data-cancel]").forEach((b) => b.addEventListener("click", async () => {
      if (!confirm("Cancel this scheduled email?")) return;
      const x = await callApi("cancelScheduled", { token: session.token, scheduleId: b.dataset.cancel });
      S.msg = x.ok ? "Scheduled email cancelled." : (x.error || "Failed.");
      shell();
    }));
  }

  /* ================= CONTACTS ================= */
  async function loadContacts() {
    body().innerHTML = '<div class="admin-card"><p class="admin-muted">Loading contacts…</p></div>';
    const r = await callApi("listContacts", { token: session.token, includeDisabled: true });
    if (!r.ok) { body().innerHTML = `<div class="admin-card"><p class="admin-error">${esc(r.error || "Could not load.")}</p></div>`; return; }
    S.allContacts = r.contacts; drawContacts();
  }

  function drawContacts() {
    const q = S.contactQ.toLowerCase();
    const items = S.allContacts.filter((c) => (!S.contactCat || c.category === S.contactCat) &&
      (!q || (c.name + " " + c.institution + " " + c.email + " " + c.phone).toLowerCase().includes(q)));
    const cats = Array.from(new Set(S.allContacts.map((c) => c.category))).sort();
    const f = S.contactForm;
    const d = f ? f.data : {};
    body().innerHTML = `
      <div class="admin-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
          <h3 style="margin:0;">Contacts Directory (${S.allContacts.length})</h3>
          <button type="button" id="ct-new" class="btn btn--primary btn--sm">+ Add Contact</button>
        </div>
        <div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap;">
          <input id="ct-q" placeholder="Search contacts…" value="${esc(S.contactQ)}" style="${INPUT}flex:1;min-width:160px;width:auto;" />
          <select id="ct-cat" style="${INPUT}width:auto;"><option value="">All categories</option>${cats.map((c) => `<option ${S.contactCat === c ? "selected" : ""}>${esc(c)}</option>`).join("")}</select>
        </div>
        ${items.length ? `<div class="admin-table-wrap"><table class="admin-table">
          <thead><tr><th>Name</th><th>Category</th><th>Institution</th><th>Email</th><th>Phone</th><th>Status</th><th>Actions</th></tr></thead><tbody>
          ${items.map((c) => `<tr style="${c.active ? "" : "opacity:.55;"}"><td><strong>${esc(c.name)}</strong>${c.address ? `<div class="admin-muted" style="font-size:11.5px;">${esc(c.address)}</div>` : ""}</td>
            <td>${esc(c.category)}</td><td>${esc(c.institution)}</td><td>${esc(c.email)}</td><td>${esc(c.phone)}</td>
            <td>${c.active ? badge("Active", "green") : badge("Disabled", "grey")}</td>
            <td style="white-space:nowrap;">
              <button type="button" class="btn btn--outline" style="${SMALL_BTN}" data-act="edit" data-id="${esc(c.id)}">Edit</button>
              <button type="button" class="btn btn--outline" style="${SMALL_BTN}" data-act="toggle" data-id="${esc(c.id)}">${c.active ? "Disable" : "Enable"}</button>
              <button type="button" class="btn btn--outline" style="${SMALL_BTN}color:var(--red-700);" data-act="delete" data-id="${esc(c.id)}">Delete</button></td></tr>`).join("")}
          </tbody></table></div>` : '<p class="admin-muted">No contacts found.</p>'}
      </div>
      ${f ? `<div class="admin-card" style="margin-top:14px;max-width:640px;">
        <h3 style="margin:0 0 12px;">${f.mode === "edit" ? "Edit Contact" : "New Contact"}</h3>
        <div class="form-row-2">
          ${field("cf-name", "Name *", d.name)}
          <div class="form-field"><label for="cf-cat">Category</label>
            <input id="cf-cat" list="cf-cats" value="${esc(d.category || "Individual")}" /><datalist id="cf-cats">${CATEGORIES.map((c) => `<option value="${c}">`).join("")}</datalist></div>
        </div>
        <div class="form-row-2">
          ${field("cf-email", "Email", d.email, "email")}
          ${field("cf-phone", "Phone / WhatsApp", d.phone)}
        </div>
        ${field("cf-inst", "Institution / Organization", d.institution)}
        ${field("cf-addr", "Address", d.address)}
        <div id="cf-error" class="admin-error is-hidden"></div>
        <div style="display:flex;gap:8px;"><button type="button" id="cf-save" class="btn btn--primary">${f.mode === "edit" ? "Save Changes" : "Add Contact"}</button>
          <button type="button" id="cf-cancel" class="btn btn--outline">Cancel</button></div></div>` : ""}`;

    $("#ct-new").addEventListener("click", () => { S.contactForm = { mode: "new", data: {} }; drawContacts(); });
    $("#ct-q").addEventListener("input", (e) => { S.contactQ = e.target.value; const p = e.target.selectionStart; drawContacts(); const i = $("#ct-q"); i.focus(); i.setSelectionRange(p, p); });
    $("#ct-cat").addEventListener("change", (e) => { S.contactCat = e.target.value; drawContacts(); });
    body().querySelectorAll("button[data-act]").forEach((b) => b.addEventListener("click", () => contactAction(b.dataset.act, b.dataset.id)));
    const save = $("#cf-save");
    if (save) {
      $("#cf-cancel").addEventListener("click", () => { S.contactForm = null; drawContacts(); });
      save.addEventListener("click", async () => {
        const err = $("#cf-error"); err.classList.add("is-hidden");
        const payload = { token: session.token, name: $("#cf-name").value, category: $("#cf-cat").value, institution: $("#cf-inst").value,
          contactEmail: $("#cf-email").value, phone: $("#cf-phone").value, address: $("#cf-addr").value };
        let r;
        if (f.mode === "edit") { payload.contactId = f.id; r = await callApi("updateContact", payload); } else r = await callApi("createContact", payload);
        if (!r.ok) { err.textContent = r.error || "Failed."; err.classList.remove("is-hidden"); return; }
        S.contactForm = null; S.contacts = []; S.msg = "Contact saved."; shell();
      });
    }
  }

  async function contactAction(act, id) {
    const c = S.allContacts.find((x) => x.id === id);
    if (act === "edit") { S.contactForm = { mode: "edit", id, data: c }; drawContacts(); return; }
    let r;
    if (act === "toggle") r = await callApi("updateContact", { token: session.token, contactId: id, active: !c.active });
    if (act === "delete") {
      if (!confirm(`Permanently delete ${c.name}?`)) return;
      r = await callApi("deleteContact", { token: session.token, contactId: id });
    }
    S.contacts = []; S.msg = r && r.ok ? "Done." : ((r && r.error) || "Failed."); shell();
  }

  window.__uafRegisterAdminModule && window.__uafRegisterAdminModule("communications", render);
  window.__uafRegisterAdminModule && window.__uafRegisterAdminModule("contacts", (container, sess) => {
    S.tab = "contacts";
    S.thread = null;
    S.reply = null;
    return render(container, sess);
  });
})();
