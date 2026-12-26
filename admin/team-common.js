/* =========================================================
   UAF IMPACT — ADMIN: SHARED HELPERS FOR TEAM MODULES  (NEW FILE)
   Load this BEFORE programs-hub.js, partnerships.js, tasks.js,
   communications.js.
   ========================================================= */
(() => {
  "use strict";

  const API_URL = (window.UAF_CONFIG && window.UAF_CONFIG.API_URL) || "";

  async function callApi(action, payload) {
    if (!API_URL) {
      return { ok: false, error: "API_URL is not configured in admin/config.js." };
    }
    const bodyObj = Object.assign({ action }, payload || {});
    if (!bodyObj.token) {
      let storedTok = "";
      try { storedTok = localStorage.getItem("uaf_admin_token") || ""; } catch (_) {}
      if (!storedTok) {
        try { storedTok = sessionStorage.getItem("uaf_admin_token") || ""; } catch (_) {}
      }
      if (storedTok) bodyObj.token = storedTok;
    }
    const ctrl = (typeof AbortController !== "undefined") ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 35000) : null;
    try {
      const res = await fetch(API_URL, {
        method: "POST",
        redirect: "follow",
        cache: "no-store",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(bodyObj),
        signal: ctrl ? ctrl.signal : undefined
      });
      const text = await res.text();
      if (!res.ok) {
        return {
          ok: false,
          error: `Server responded with HTTP ${res.status}. Verify your Apps Script Web App deployment (executeAs: USER_DEPLOYING, access: ANYONE_ANONYMOUS).`
        };
      }
      let data;
      try {
        data = JSON.parse(text);
      } catch (parseErr) {
        const snippet = String(text || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 140);
        return {
          ok: false,
          error: "Server returned an unexpected response (not JSON). Redeploy Apps Script as a New version and run authorizeMailbox() & updateDatabase()." + (snippet ? " [" + snippet + "]" : "")
        };
      }
      if (data && !data.ok && (data.error === "Not authenticated." || /session expired/i.test(String(data.error || ""))) && action !== "adminLogin" && action !== "adminLogout") {
        if (window.__uafForceLogin) window.__uafForceLogin("Your session expired. Please sign in again.");
      }
      return data;
    } catch (err) {
      if (err && err.name === "AbortError") {
        return { ok: false, error: "Request timed out. The server took too long to respond — please try again." };
      }
      return {
        ok: false,
        error: "Could not reach the server. Check your internet connection and verify the Apps Script Web App deployment is live."
      };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function esc(s) {
    const d = document.createElement("div");
    d.textContent = s == null ? "" : String(s);
    return d.innerHTML;
  }

  /**
   * Safely HTML-escapes text and turns URLs (https://, http://, www.), emails,
   * and safe links into clickable anchors opening in a new tab.
   */
  function linkify(s) {
    const escaped = esc(s == null ? "" : String(s));
    const urlOrMail = /(https?:\/\/[^\s<>"']+|www\.[^\s<>"']+|[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g;
    return escaped.replace(urlOrMail, (match) => {
      // strip trailing punctuation
      let clean = match;
      let tail = "";
      while (/[.,;:!?)\]]$/.test(clean)) {
        tail = clean.slice(-1) + tail;
        clean = clean.slice(0, -1);
      }
      if (/^[a-zA-Z0-9._%+-]+@/.test(clean) && !/^https?:/i.test(clean)) {
        return `<a href="mailto:${clean}" class="uaf-ext-link">${clean}</a>${tail}`;
      }
      const href = /^https?:\/\//i.test(clean) ? clean : "https://" + clean;
      return `<a href="${href}" target="_blank" rel="noopener noreferrer" class="uaf-ext-link">${clean}</a>${tail}`;
    });
  }

  /** Strict allowlist sanitizer for HTML email bodies: keeps safe formatting & clickable links, strips scripts/handlers. */
  function sanitizeEmailHtml(rawHtml) {
    if (!rawHtml) return "";
    const parser = new DOMParser();
    const doc = parser.parseFromString(String(rawHtml), "text/html");
    const blocked = doc.querySelectorAll("script, style, iframe, object, embed, form, input, button, textarea, select, meta, link, base, svg");
    blocked.forEach((el) => el.remove());

    doc.querySelectorAll("*").forEach((el) => {
      Array.from(el.attributes).forEach((attr) => {
        const n = attr.name.toLowerCase();
        const v = String(attr.value || "").trim();
        if (n.startsWith("on") || n === "srcdoc" || n === "formaction") {
          el.removeAttribute(attr.name);
        } else if (n === "href" || n === "src") {
          if (/^\s*(javascript|data|vbscript):/i.test(v)) {
            if (!(n === "src" && /^data:image\//i.test(v))) el.removeAttribute(attr.name);
          }
        }
      });
      if (el.tagName === "A") {
        const href = el.getAttribute("href") || "";
        if (href && !/^mailto:|^tel:/i.test(href)) {
          el.setAttribute("target", "_blank");
          el.setAttribute("rel", "noopener noreferrer");
        }
        el.classList.add("uaf-ext-link");
      }
      if (el.tagName === "IMG") {
        el.style.maxWidth = "100%";
        el.style.height = "auto";
      }
    });
    return doc.body ? doc.body.innerHTML : "";
  }

  function can(session, permission) {
    if (!session) return false;
    if (String(session.role).toUpperCase() === "SUPER_ADMIN") return true;
    const perms = session.permissions || [];
    return perms.indexOf("*") !== -1 || perms.indexOf(permission) !== -1;
  }

  function fmtDate(s) {
    if (!s) return "";
    const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(s) ? s + "T00:00:00" : s);
    return isNaN(d.getTime()) ? s : d.toLocaleDateString("en-US", { dateStyle: "medium" });
  }

  function fmtDateTime(s) {
    if (!s) return "";
    const d = new Date(s);
    return isNaN(d.getTime()) ? s : d.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
  }

  function fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result).split(",")[1] || "");
      r.onerror = () => reject(new Error("Could not read the file."));
      r.readAsDataURL(file);
    });
  }

  function downloadBase64(b64, fileName, mime) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([bytes], { type: mime || "application/pdf" }));
    const a = document.createElement("a");
    a.href = url; a.download = fileName; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 500);
  }

  const INPUT = "width:100%;padding:9px 12px;border:1px solid var(--border);border-radius:var(--radius-sm);font-family:inherit;";
  const SMALL_BTN = "padding:4px 8px;font-size:12px;";

  function field(id, label, value, type, extra) {
    return `<div class="form-field"><label for="${id}">${label}</label>
      <input id="${id}" type="${type || "text"}" value="${esc(value || "")}" ${extra || ""} /></div>`;
  }
  function area(id, label, value, rows) {
    return `<div class="form-field"><label for="${id}">${label}</label>
      <textarea id="${id}" rows="${rows || 3}" style="${INPUT}">${esc(value || "")}</textarea></div>`;
  }
  function badge(text, kind) {
    const colors = { green: ["var(--green-050)", "var(--green-700)"], red: ["var(--red-050)", "var(--red-700)"],
      amber: ["var(--amber-050)", "var(--amber-600)"], blue: ["var(--blue-050)", "var(--blue-700)"], grey: ["var(--surface-alt)", "var(--ink-500)"] };
    const c = colors[kind] || colors.grey;
    return `<span style="display:inline-block;padding:2px 8px;border-radius:99px;font-size:11.5px;font-weight:600;background:${c[0]};color:${c[1]};">${esc(text)}</span>`;
  }

  window.__uafTeam = { callApi, esc, linkify, sanitizeEmailHtml, can, fmtDate, fmtDateTime, fileToBase64, downloadBase64, field, area, badge, INPUT, SMALL_BTN };
})();
