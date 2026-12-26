/* =========================================================
   UAF IMPACT — ADMIN PORTAL SHELL & AUTH (v31 - Reference Menu App UI)
   Matches the attached Admin menu sample:
     - Curved blue gradient header with greeting, ON/OFF toggle & bell
     - Dark navy overlapping progress card with circular SVG ring & CTA pill
     - 4-column soft-blue rounded "Main Menu" tile grid (dark navy active tile)
     - Floating bottom navigation dock with curved center notch & blue FAB
     - Full-width module view with sticky back-to-menu topbar
   ========================================================= */
(() => {
  "use strict";

  const API_URL = (window.UAF_CONFIG && window.UAF_CONFIG.API_URL) || "";

  const loginScreen = document.getElementById("login-screen");
  const dashboardScreen = document.getElementById("dashboard-screen");
  const loginForm = document.getElementById("login-form");
  const loginError = document.getElementById("login-error");
  const topbarTitle = document.getElementById("topbar-title");
  const moduleTopbar = document.getElementById("admin-module-topbar");
  const moduleWrap = document.getElementById("admin-module-wrap");
  const dashboardPanel = document.getElementById("admin-modules");
  const modulePanel = document.getElementById("admin-module-panel");

  async function callApi(action, payload) {
    if (window.__uafTeam && window.__uafTeam.callApi) {
      return window.__uafTeam.callApi(action, payload);
    }
    const ctrl = (typeof AbortController !== "undefined") ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 35000) : null;
    try {
      const res = await fetch(API_URL, {
        method: "POST",
        redirect: "follow",
        cache: "no-store",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(Object.assign({ action }, payload || {})),
        signal: ctrl ? ctrl.signal : undefined
      });
      const text = await res.text();
      if (!res.ok) {
        return { ok: false, error: `Server returned HTTP ${res.status}. Verify Apps Script deployment.` };
      }
      try { return JSON.parse(text); }
      catch (_) { return { ok: false, error: "Unexpected server response (not JSON). Redeploy Apps Script as a New version." }; }
    } catch (e) {
      return { ok: false, error: "Could not reach the server. Check your connection and Apps Script URL." };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str == null ? "" : String(str);
    return div.innerHTML;
  }

  function toast(msg, type) {
    const wrap = document.getElementById("uaf-toast-wrap");
    if (!wrap || !msg) return;
    const el = document.createElement("div");
    el.className = "uaf-toast" + (type === "success" ? " uaf-toast--success" : type === "error" ? " uaf-toast--error" : "");
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transform = "translateY(8px)";
      el.style.transition = "all 0.2s ease";
      setTimeout(() => el.remove(), 220);
    }, 3200);
  }
  window.__uafToast = toast;

  function setMailBadge(count) {
    const n = Math.max(0, Number(count) || 0);
    const txt = n > 99 ? "99+" : String(n);
    ["dock-mail-badge", "nav-mail-badge", "tile-mail-badge"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.textContent = txt;
        el.classList.toggle("is-hidden", n <= 0);
      }
    });
    const bellDot = document.getElementById("hero-bell-dot");
    if (bellDot) bellDot.classList.toggle("is-hidden", n <= 0);
    const kpi = document.getElementById("kpi-unread");
    if (kpi) kpi.textContent = String(n);
  }
  window.__uafSetMailBadge = setMailBadge;

  function setProgress(done, total, subText) {
    const d = Math.max(0, Number(done) || 0);
    const t = Math.max(0, Number(total) || 0);
    const pct = t > 0 ? Math.min(100, Math.round((d / t) * 100)) : 0;
    const circum = 251.2;
    const fg = document.getElementById("progress-ring-fg");
    if (fg) fg.setAttribute("stroke-dashoffset", String(circum - (circum * pct) / 100));
    const pctEl = document.getElementById("progress-pct");
    if (pctEl) pctEl.textContent = pct + "%";
    const doneEl = document.getElementById("prog-done-num");
    if (doneEl) doneEl.textContent = String(d);
    const totEl = document.getElementById("prog-total-num");
    if (totEl) totEl.textContent = String(t);
    const bar = document.getElementById("progress-mini-bar");
    if (bar) bar.style.width = pct + "%";
    const sub = document.getElementById("progress-sub-text");
    if (sub && subText) sub.textContent = subText;
  }

  /* ---------- password visibility toggle ---------- */
  const pwToggle = document.getElementById("login-pw-toggle");
  const pwInput = document.getElementById("login-password");
  if (pwToggle && pwInput) {
    pwToggle.addEventListener("click", () => {
      const showing = pwInput.type === "text";
      pwInput.type = showing ? "password" : "text";
      pwToggle.setAttribute("aria-label", showing ? "Show password" : "Hide password");
    });
  }

  /* ---------- RBAC ---------- */
  function isSuperAdmin(role) {
    const r = String(role || "").toUpperCase().trim().replace(/[\s-]+/g, "_");
    return r === "SUPER_ADMIN" || r === "SUPERADMIN";
  }

  function getDisplayRole(role) {
    const r = String(role || "").toUpperCase().trim().replace(/[\s-]+/g, "_");
    if (r === "SUPER_ADMIN") return "Super Admin";
    return r.split("_").map((w) => w.charAt(0) + w.slice(1).toLowerCase()).join(" ") || "Staff";
  }

  const MODULE_PERMISSIONS = {
    dashboard: null,
    programs: null,
    files: ["VIEW_ADMIN_FILES", "MANAGE_PROGRAMS", "SUBMIT_PROGRAM_REPORT"],
    finance: ["VIEW_FINANCE", "MANAGE_FINANCE", "APPROVE_REQUISITION"],
    requisitions: ["SUBMIT_REQUISITION", "VIEW_FINANCE", "MANAGE_FINANCE", "APPROVE_REQUISITION"],
    announcements: null,
    logistics: ["VIEW_LOGISTICS", "MANAGE_LOGISTICS"],
    community: ["MANAGE_COMMUNITIES", "REVIEW_OUT_OF_SCHOOL_SUBMISSION", "MANAGE_IMPACT_DATA"],
    empowerment: ["MANAGE_EMPOWERMENT"],
    donations: ["VIEW_DONATIONS"],
    stories: ["MANAGE_NEWS", "REVIEW_EVIDENCE_REQUEST"],
    tasks: ["VIEW_TASKS", "MANAGE_TASKS"],
    communications: ["VIEW_INBOX", "SEND_EMAIL", "MANAGE_CONTACTS"],
    contacts: ["MANAGE_CONTACTS", "SEND_EMAIL"],
    accounts: "SUPER_ONLY"
  };

  // Reference 4-column Main Menu tiles with colorful soft-app vector icons
  const MENU_TILES = [
    {
      key: "programs", label: "Programs", fullTitle: "UAF Programs & Projects", featured: true,
      icon: `<svg viewBox="0 0 48 48" width="38" height="38"><path d="M6 12c0-2 1.6-3.5 3.6-3.5H20c2.2 0 4 1.8 4 4V39c-1.5-1.2-3.4-2-5.5-2H9.6A3.6 3.6 0 0 1 6 33.4V12z" fill="#3B82F6"/><path d="M42 12c0-2-1.6-3.5-3.6-3.5H28c-2.2 0-4 1.8-4 4V39c1.5-1.2 3.4-2 5.5-2h8.9a3.6 3.6 0 0 0 3.6-3.6V12z" fill="#60A5FA"/><path d="M12 18h8M12 24h8M28 18h8M28 24h8" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/></svg>`
    },
    {
      key: "files", label: "Files & PDF", fullTitle: "Files & Reports", badgeNew: true,
      icon: `<svg viewBox="0 0 48 48" width="38" height="38"><rect x="9" y="7" width="24" height="34" rx="4" fill="#2563EB"/><rect x="15" y="13" width="24" height="28" rx="4" fill="#60A5FA"/><path d="M21 22h12M21 28h12M21 34h8" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/></svg>`
    },
    {
      key: "communications", label: "Inbox", fullTitle: "Communications Mailbox", isMail: true,
      icon: `<svg viewBox="0 0 48 48" width="38" height="38"><path d="M8 14c0-3.3 2.7-6 6-6h20c3.3 0 6 2.7 6 6v14c0 3.3-2.7 6-6 6H20l-9 7v-7h-1c-1.1 0-2-.9-2-2V14z" fill="#3B82F6"/><circle cx="17" cy="21" r="2.8" fill="#fff"/><circle cx="24" cy="21" r="2.8" fill="#fff"/><circle cx="31" cy="21" r="2.8" fill="#fff"/></svg>`
    },
    {
      key: "contacts", label: "Contacts", fullTitle: "Contacts Directory",
      icon: `<svg viewBox="0 0 48 48" width="38" height="38"><rect x="10" y="6" width="29" height="36" rx="5" fill="#2563EB"/><rect x="7" y="13" width="6" height="4" rx="2" fill="#1E3A8A"/><rect x="7" y="22" width="6" height="4" rx="2" fill="#1E3A8A"/><rect x="7" y="31" width="6" height="4" rx="2" fill="#1E3A8A"/><circle cx="25" cy="19" r="5" fill="#FFFFFF"/><path d="M17 32c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5v1H17v-1z" fill="#BFDBFE"/></svg>`
    },
    {
      key: "tasks", label: "Tasks", fullTitle: "Team Tasks",
      icon: `<svg viewBox="0 0 48 48" width="38" height="38"><rect x="10" y="9" width="28" height="33" rx="5" fill="#94A3B8"/><rect x="13" y="12" width="22" height="27" rx="3" fill="#fff"/><rect x="18" y="6" width="12" height="6" rx="3" fill="#D97706"/><path d="M18 22h12M18 28h8" stroke="#CBD5E1" stroke-width="2.6" stroke-linecap="round"/><circle cx="33" cy="31" r="7" fill="#22C55E"/><path d="M29.8 31l2.2 2.2 4.2-4.4" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`
    },
    {
      key: "community", label: "Community", fullTitle: "Community Data (OSSC)",
      icon: `<svg viewBox="0 0 48 48" width="38" height="38"><path d="M10 21l20-10v24L10 25v-4z" fill="#3B82F6"/><path d="M30 11l6-3v30l-6-3V11z" fill="#1D4ED8"/><rect x="12" y="25" width="5" height="12" rx="2" fill="#64748B"/><path d="M39 18c2 2 2 8 0 10" stroke="#60A5FA" stroke-width="3" fill="none" stroke-linecap="round"/></svg>`
    },
    {
      key: "empowerment", label: "Empower", fullTitle: "Empowerment Data",
      icon: `<svg viewBox="0 0 48 48" width="38" height="38"><rect x="8" y="11" width="32" height="30" rx="5" fill="#BFDBFE"/><path d="M8 16c0-2.8 2.2-5 5-5h22c2.8 0 5 2.2 5 5v4H8v-4z" fill="#2563EB"/><rect x="15" y="7" width="4" height="7" rx="2" fill="#1E3A8A"/><rect x="29" y="7" width="4" height="7" rx="2" fill="#1E3A8A"/><rect x="14" y="25" width="6" height="5" rx="1.5" fill="#3B82F6"/><rect x="22" y="25" width="6" height="5" rx="1.5" fill="#F59E0B"/><rect x="30" y="25" width="5" height="5" rx="1.5" fill="#3B82F6"/><rect x="14" y="32" width="6" height="5" rx="1.5" fill="#60A5FA"/><rect x="22" y="32" width="6" height="5" rx="1.5" fill="#60A5FA"/></svg>`
    },
    {
      key: "donations", label: "Donations", fullTitle: "Donations",
      icon: `<svg viewBox="0 0 48 48" width="38" height="38"><path d="M6 15a5 5 0 0 1 5-5h8l4 4h14a5 5 0 0 1 5 5v17a5 5 0 0 1-5 5H11a5 5 0 0 1-5-5V15z" fill="#2563EB"/><path d="M6 20h36v16a5 5 0 0 1-5 5H11a5 5 0 0 1-5-5V20z" fill="#3B82F6"/><path d="M24 35s-7-4.2-7-8.4c0-2.2 1.7-3.8 3.8-3.8 1.3 0 2.5.7 3.2 1.7.7-1 1.9-1.7 3.2-1.7 2.1 0 3.8 1.6 3.8 3.8 0 4.2-7 8.4-7 8.4z" fill="#FCA5A5"/></svg>`
    },
    {
      key: "stories", label: "Stories", fullTitle: "Stories & Evidence",
      icon: `<svg viewBox="0 0 48 48" width="38" height="38"><rect x="7" y="10" width="34" height="28" rx="5" fill="#3B82F6"/><circle cx="17" cy="20" r="3.5" fill="#FDE047"/><path d="M11 34l9-9 6 6 5-5 6 8H11z" fill="#BFDBFE"/></svg>`
    },
    {
      key: "finance", label: "Finance", fullTitle: "Finance & Requisitions",
      icon: `<svg viewBox="0 0 48 48" width="38" height="38"><rect x="6" y="12" width="36" height="24" rx="5" fill="#16A34A"/><rect x="10" y="16" width="28" height="16" rx="3" fill="#22C55E"/><circle cx="24" cy="24" r="5" fill="#FFFFFF"/><path d="M24 20.5v7M21.8 22.8h4.4" stroke="#16A34A" stroke-width="1.8" stroke-linecap="round"/></svg>`
    },
    {
      key: "requisitions", label: "Requisitions", fullTitle: "Funding Requisitions",
      icon: `<svg viewBox="0 0 48 48" width="38" height="38"><rect x="9" y="7" width="30" height="34" rx="5" fill="#1E3A8A"/><rect x="13" y="12" width="22" height="24" rx="2.5" fill="#FFFFFF"/><path d="M17 18h14M17 24h10M17 30h12" stroke="#2563EB" stroke-width="2.4" stroke-linecap="round"/><circle cx="33" cy="33" r="7" fill="#E01A22"/><path d="M33 29.5v7M29.5 33h7" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round"/></svg>`
    },
    {
      key: "logistics", label: "Logistics", fullTitle: "Resource & Logistics Management",
      icon: `<svg viewBox="0 0 48 48" width="38" height="38"><path d="M6 16l18-9 18 9v16l-18 9-18-9V16z" fill="#2563EB"/><path d="M24 7l18 9-18 9-18-9 18-9z" fill="#60A5FA"/><path d="M24 25v16" stroke="#1E3A8A" stroke-width="2.4"/><path d="M14 20l20-10" stroke="#BFDBFE" stroke-width="2"/></svg>`
    },
    {
      key: "announcements", label: "Announce", fullTitle: "Team Announcements",
      icon: `<svg viewBox="0 0 48 48" width="38" height="38"><path d="M9 21l22-10v24L9 25v-4z" fill="#E01A22"/><path d="M31 11l6-3v30l-6-3V11z" fill="#B91219"/><rect x="11" y="25" width="5" height="12" rx="2" fill="#0F284E"/><path d="M40 18c2.2 2.2 2.2 7.8 0 10" stroke="#E01A22" stroke-width="3" fill="none" stroke-linecap="round"/></svg>`
    },
    {
      key: "accounts", label: "Accounts", fullTitle: "Accounts & Access",
      icon: `<svg viewBox="0 0 48 48" width="38" height="38"><path d="M24 6l14 6v10c0 9.5-6 17.5-14 20-8-2.5-14-10.5-14-20V12l14-6z" fill="#1E3A8A"/><path d="M24 11l9 4v7c0 6.8-3.8 12.6-9 14.8V11z" fill="#3B82F6"/><path d="M24 18a4 4 0 1 1 0 8 4 4 0 0 1 0-8z" fill="#fff"/></svg>`
    }
  ];

  function canAccessModule(session, mod) {
    if (!session) return false;
    if (isSuperAdmin(session.role)) return true;
    const need = MODULE_PERMISSIONS[mod];
    if (need === undefined || need === "SUPER_ONLY") return false;
    if (need === null) return true;
    const perms = session.permissions || [];
    return perms.indexOf("*") !== -1 || need.some((p) => perms.indexOf(p) !== -1);
  }

  function renderMenuGrid(session) {
    const grid = document.getElementById("dash-modules-grid");
    if (!grid) return;
    const visible = MENU_TILES.filter((m) => canAccessModule(session, m.key));
    grid.innerHTML = visible.map((m) => `
      <button type="button" class="uaf-tile ${m.featured ? "uaf-tile--featured" : ""}" data-jump="${m.key}">
        ${m.badgeNew ? '<span class="uaf-tile-pill uaf-tile-pill--new">NEW</span>' : ""}
        ${m.isMail ? '<span class="uaf-tile-pill uaf-tile-pill--count is-hidden" id="tile-mail-badge">0</span>' : ""}
        <div class="uaf-tile__icon">${m.icon}</div>
        <div class="uaf-tile__label">${escapeHtml(m.label)}</div>
      </button>
    `).join("");

    grid.querySelectorAll("[data-jump]").forEach((el) => {
      el.addEventListener("click", () => activateModule(el.dataset.jump));
    });
  }

  function loadDashboardKpis(session) {
    let progDone = 0, progTotal = 0, taskDone = 0, taskTotal = 0;
    const refreshRing = () => {
      const done = progDone + taskDone;
      const total = progTotal + taskTotal;
      setProgress(done, total, total ? `${progTotal} program(s) · ${taskTotal} task(s)` : "Synced live with database");
    };

    callApi("listPrograms", { token: session.token }).then((r) => {
      const el = document.getElementById("kpi-programs");
      const sub = document.getElementById("kpi-programs-sub");
      if (r && r.ok) {
        const list = r.programs || [];
        progTotal = list.length;
        progDone = list.filter((p) => p.projectStatus === "Completed" || p.projectStatus === "Submitted").length;
        if (el) el.textContent = String(list.length);
        if (sub) sub.textContent = r.canManage ? "Programs" : "Assigned";
        refreshRing();
      }
    }).catch(() => {});

    if (canAccessModule(session, "files")) {
      callApi("listAdminFiles", { token: session.token }).then((r) => {
        const el = document.getElementById("kpi-files");
        if (r && r.ok && el) el.textContent = String((r.files || []).length);
      }).catch(() => {});
    }

    if (canAccessModule(session, "communications")) {
      callApi("commsInfo", { token: session.token }).then((r) => {
        if (r && r.ok && typeof r.unreadCount === "number") setMailBadge(r.unreadCount);
      }).catch(() => {});
    }

    if (canAccessModule(session, "tasks")) {
      callApi("listTasks", { token: session.token }).then((r) => {
        const el = document.getElementById("kpi-tasks");
        const sub = document.getElementById("kpi-tasks-sub");
        if (r && r.ok) {
          const list = r.tasks || [];
          taskTotal = list.filter((t) => t.status !== "Cancelled").length;
          taskDone = list.filter((t) => t.status === "Completed").length;
          const open = taskTotal - taskDone;
          if (el) el.textContent = String(open);
          if (sub) sub.textContent = open === 1 ? "Open Task" : "Open Tasks";
          refreshRing();
        }
      }).catch(() => {});
    }
  }

  /* ---------- persistent session storage (stays open until explicit Log out) ---------- */
  const STORE_TOKEN = "uaf_admin_token";
  const STORE_ROLE = "uaf_admin_role";
  const STORE_PROFILE = "uaf_admin_profile";

  function getStoredToken() {
    try {
      let tok = localStorage.getItem(STORE_TOKEN);
      if (!tok) {
        const legacy = sessionStorage.getItem(STORE_TOKEN);
        if (legacy) {
          localStorage.setItem(STORE_TOKEN, legacy);
          const legacyRole = sessionStorage.getItem(STORE_ROLE) || "";
          if (legacyRole) localStorage.setItem(STORE_ROLE, legacyRole);
          tok = legacy;
        }
      }
      return tok || "";
    } catch (_) {
      return sessionStorage.getItem(STORE_TOKEN) || "";
    }
  }

  function getStoredProfile() {
    try {
      const raw = localStorage.getItem(STORE_PROFILE);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function saveStoredSession(session) {
    try {
      localStorage.setItem(STORE_TOKEN, session.token);
      localStorage.setItem(STORE_ROLE, session.role || "");
      localStorage.setItem(STORE_PROFILE, JSON.stringify({
        name: session.name || "",
        role: session.role || "",
        permissions: session.permissions || []
      }));
    } catch (_) {}
    try {
      sessionStorage.setItem(STORE_TOKEN, session.token);
      sessionStorage.setItem(STORE_ROLE, session.role || "");
    } catch (_) {}
  }

  function clearStoredSession() {
    try {
      localStorage.removeItem(STORE_TOKEN);
      localStorage.removeItem(STORE_ROLE);
      localStorage.removeItem(STORE_PROFILE);
    } catch (_) {}
    try {
      sessionStorage.removeItem(STORE_TOKEN);
      sessionStorage.removeItem(STORE_ROLE);
    } catch (_) {}
  }

  function showLogin(message) {
    dashboardScreen.classList.add("is-hidden");
    loginScreen.classList.remove("is-hidden");
    if (message) {
      loginError.textContent = message;
      loginError.classList.remove("is-hidden");
    }
  }
  window.__uafForceLogin = function (msg) {
    clearStoredSession();
    window.__uafAdminSession = null;
    showLogin(msg || "Your session was ended. Please sign in again.");
  };

  function showDashboard(session, skipReset) {
    window.__uafAdminSession = session;
    saveStoredSession(session);
    const displayRole = getDisplayRole(session.role);
    const firstName = String(session.name || "Admin").trim().split(/\s+/)[0];
    const wn = document.getElementById("welcome-name");
    const wr = document.getElementById("welcome-role");
    const ul = document.getElementById("admin-user-label");
    if (wn) wn.textContent = firstName;
    if (wr) wr.textContent = displayRole;
    if (ul) ul.textContent = session.name + " · " + displayRole;

    renderMenuGrid(session);
    loginScreen.classList.add("is-hidden");
    dashboardScreen.classList.remove("is-hidden");
    if (!skipReset) {
      activateModule("dashboard");
      loadDashboardKpis(session);
    }
  }

  async function restoreSession() {
    const token = getStoredToken();
    if (!token) return showLogin();

    const cached = getStoredProfile();
    const savedRole = (cached && cached.role) || localStorage.getItem(STORE_ROLE) || sessionStorage.getItem(STORE_ROLE) || "";
    // Immediately reopen the admin workspace with cached profile (no form flash when returning from public site)
    if (cached && cached.name) {
      showDashboard({ token, name: cached.name, role: savedRole, permissions: cached.permissions || [] });
    }

    // Verify silently against server; ONLY log out if server explicitly rejects token
    try {
      const result = await callApi("adminWhoAmI", { token });
      if (result && result.ok) {
        const fresh = { token, name: result.name, role: result.role || savedRole, permissions: result.permissions || [] };
        if (!cached || !cached.name) showDashboard(fresh);
        else {
          window.__uafAdminSession = fresh;
          saveStoredSession(fresh);
          const firstName = String(fresh.name || "Admin").trim().split(/\s+/)[0];
          const wn = document.getElementById("welcome-name");
          const wr = document.getElementById("welcome-role");
          if (wn) wn.textContent = firstName;
          if (wr) wr.textContent = getDisplayRole(fresh.role);
          renderMenuGrid(fresh);
        }
      } else if (result && result.ok === false && /session expired|not authenticated/i.test(String(result.error || ""))) {
        clearStoredSession();
        window.__uafAdminSession = null;
        showLogin("Your session ended. Please sign in again.");
      } else if (!cached || !cached.name) {
        // Network issue on very first load with no cached profile — keep token so user can retry without losing session
        showLogin((result && result.error) || "Could not verify session right now. Please check your connection.");
      }
    } catch (_) {
      // Never log out on temporary offline / network hiccup
      if (!cached || !cached.name) {
        showLogin("Offline — could not reach the server yet.");
      }
    }
  }

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    loginError.classList.add("is-hidden");
    const email = document.getElementById("login-email").value.trim();
    const password = document.getElementById("login-password").value;
    if (!email || !password) {
      loginError.textContent = "Please enter your username/email and password.";
      loginError.classList.remove("is-hidden");
      return;
    }
    const submitBtn = loginForm.querySelector('button[type="submit"]');
    const orig = submitBtn.textContent;
    submitBtn.disabled = true;
    submitBtn.textContent = "Signing in…";
    const result = await callApi("adminLogin", { email, password });
    submitBtn.disabled = false;
    submitBtn.textContent = orig;
    if (result && result.ok) {
      showDashboard({ token: result.token, name: result.name, role: result.role, permissions: result.permissions || [] });
    } else {
      loginError.textContent = (result && result.error) || "Sign in failed.";
      loginError.classList.remove("is-hidden");
    }
  });

  async function doLogout() {
    const token = getStoredToken();
    clearStoredSession();
    window.__uafAdminSession = null;
    showLogin();
    if (token) callApi("adminLogout", { token }).catch(() => {});
  }
  ["logout-btn", "logout-btn-top"].forEach((id) => {
    const b = document.getElementById(id);
    if (b) b.addEventListener("click", doLogout);
  });

  /* ---------- module registry & navigation ---------- */
  const moduleRegistry = {};
  window.__uafRegisterAdminModule = function (key, renderFn) {
    moduleRegistry[key] = renderFn;
  };

  function updateDockActive(key) {
    document.querySelectorAll(".uaf-dock-btn[data-dock]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.dock === key);
    });
  }

  function activateModule(key) {
    const meta = MENU_TILES.find((m) => m.key === key);
    if (topbarTitle) topbarTitle.textContent = meta ? meta.fullTitle : "Module";
    updateDockActive(key);

    if (key === "dashboard") {
      dashboardPanel.classList.remove("is-hidden");
      moduleWrap.classList.add("is-hidden");
      moduleTopbar.classList.add("is-hidden");
      if (window.__uafAdminSession) loadDashboardKpis(window.__uafAdminSession);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    const session = window.__uafAdminSession;
    dashboardPanel.classList.add("is-hidden");
    moduleTopbar.classList.remove("is-hidden");
    moduleWrap.classList.remove("is-hidden");

    if (!canAccessModule(session, key)) {
      modulePanel.innerHTML = `
        <div class="admin-card">
          <h2>Access Restricted</h2>
          <p class="admin-muted">Your current role (${escapeHtml(getDisplayRole(session && session.role))}) does not have access to this module.</p>
        </div>`;
      return;
    }

    const renderFn = moduleRegistry[key];
    if (renderFn) {
      modulePanel.innerHTML = "";
      renderFn(modulePanel, session);
    } else {
      modulePanel.innerHTML = '<div class="admin-card"><p class="admin-muted">This module isn\'t available yet.</p></div>';
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  window.__uafActivateModule = activateModule;

  /* ---------- Quick Action Sheet (FAB & Profile) ---------- */
  const sheet = document.getElementById("uaf-quick-sheet");
  const sheetTitle = document.getElementById("quick-sheet-title");
  const sheetBody = document.getElementById("quick-sheet-body");
  const closeSheet = () => sheet && sheet.classList.add("is-hidden");
  document.getElementById("quick-sheet-close").addEventListener("click", closeSheet);
  sheet.addEventListener("click", (e) => { if (e.target === sheet) closeSheet(); });

  function openSheet(title, items) {
    if (!sheet) return;
    sheetTitle.textContent = title;
    sheetBody.innerHTML = items.map((it, idx) =>
      `<button type="button" class="btn ${it.primary ? "btn--primary" : it.danger ? "btn--danger" : "btn--outline"} btn--full" style="justify-content:flex-start;padding:12px 14px;" data-si="${idx}">${escapeHtml(it.label)}</button>`
    ).join("");
    sheetBody.querySelectorAll("[data-si]").forEach((b) => {
      b.addEventListener("click", () => {
        closeSheet();
        const item = items[Number(b.dataset.si)];
        if (item && item.run) item.run();
      });
    });
    sheet.classList.remove("is-hidden");
  }

  document.getElementById("dock-fab-btn").addEventListener("click", () => {
    const s = window.__uafAdminSession;
    const actions = [
      { label: "Programs & Submit Results Report", primary: true, run: () => activateModule("programs") }
    ];
    if (canAccessModule(s, "communications")) actions.push({ label: "Compose Email (upskillafrica.lr@gmail.com)", run: () => activateModule("communications") });
    if (canAccessModule(s, "requisitions")) actions.push({ label: "Submit Funding Requisition", run: () => activateModule("requisitions") });
    if (canAccessModule(s, "finance")) actions.push({ label: "Finance Ledger (Income & Expenses)", run: () => activateModule("finance") });
    if (canAccessModule(s, "logistics")) actions.push({ label: "Resource & Logistics", run: () => activateModule("logistics") });
    actions.push({ label: "Team Announcements", run: () => activateModule("announcements") });
    if (canAccessModule(s, "contacts")) actions.push({ label: "Contacts Directory", run: () => activateModule("contacts") });
    if (canAccessModule(s, "files")) actions.push({ label: "Open / Upload Files & PDF Reports", run: () => activateModule("files") });
    if (canAccessModule(s, "tasks")) actions.push({ label: "Team Tasks", run: () => activateModule("tasks") });
    if (canAccessModule(s, "community")) actions.push({ label: "Community Data (OSSC)", run: () => activateModule("community") });
    openSheet("Quick Actions", actions);
  });

  document.getElementById("dock-profile-btn").addEventListener("click", () => {
    const s = window.__uafAdminSession;
    const items = [];
    if (isSuperAdmin(s && s.role)) items.push({ label: "Accounts & Access (Super Admin)", primary: true, run: () => activateModule("accounts") });
    items.push({ label: "Open Public Website", run: () => { window.location.href = (window.UAF_CONFIG && window.UAF_CONFIG.PUBLIC_URL) || "../index.html"; } });
    items.push({ label: "Refresh Live Data", run: () => { if (s) loadDashboardKpis(s); toast("Syncing with database…"); } });
    items.push({ label: "Log Out", danger: true, run: doLogout });
    openSheet(`${(s && s.name) || "Account"} · ${getDisplayRole(s && s.role)}`, items);
  });

  // Back button, dock tabs, hero bell, live toggle, data-jump
  document.getElementById("amt-back-btn").addEventListener("click", () => activateModule("dashboard"));
  document.getElementById("hero-bell-btn").addEventListener("click", () => activateModule("communications"));
  document.querySelectorAll(".uaf-dock-btn[data-dock]").forEach((btn) => {
    btn.addEventListener("click", () => activateModule(btn.dataset.dock));
  });
  document.querySelectorAll("[data-jump]").forEach((el) => {
    el.addEventListener("click", () => activateModule(el.dataset.jump));
  });

  // ON / OFF live-sync toggle visual pill
  let autoSyncOn = true;
  const syncToggle = document.getElementById("live-sync-toggle");
  if (syncToggle) {
    syncToggle.classList.add("is-on");
    syncToggle.addEventListener("click", () => {
      autoSyncOn = !autoSyncOn;
      syncToggle.classList.toggle("is-on", autoSyncOn);
      toast(autoSyncOn ? "Live database sync enabled." : "Manual sync mode enabled.");
      if (autoSyncOn && window.__uafAdminSession) loadDashboardKpis(window.__uafAdminSession);
    });
  }

  restoreSession();
})();
