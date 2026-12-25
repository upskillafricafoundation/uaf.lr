/* =========================================================
   UAF IMPACT — ADMIN PORTAL SHELL & AUTH (v31)
   ---------------------------------------------------------
   Token lives in sessionStorage (cleared when the tab closes).
   Exposes:
     - window.__uafAdminSession
     - window.__uafRegisterAdminModule(key, renderFn)
     - window.__uafActivateModule(key)
     - window.__uafToast(msg, type)
     - window.__uafSetMailBadge(count)
   ========================================================= */
(() => {
  "use strict";

  const API_URL = (window.UAF_CONFIG && window.UAF_CONFIG.API_URL) || "";

  const loginScreen = document.getElementById("login-screen");
  const dashboardScreen = document.getElementById("dashboard-screen");
  const loginForm = document.getElementById("login-form");
  const loginError = document.getElementById("login-error");
  const logoutBtn = document.getElementById("logout-btn");
  const sidebar = document.getElementById("admin-sidebar");
  const backdrop = document.getElementById("sidebar-backdrop");
  const topbarTitle = document.getElementById("topbar-title");

  async function callApi(action, payload) {
    const res = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(Object.assign({ action }, payload))
    });
    return res.json();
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
    const badge = document.getElementById("nav-mail-badge");
    if (badge) {
      badge.textContent = n > 99 ? "99+" : String(n);
      badge.classList.toggle("is-hidden", n <= 0);
    }
    const kpi = document.getElementById("kpi-unread");
    if (kpi) kpi.textContent = String(n);
  }
  window.__uafSetMailBadge = setMailBadge;

  /* ---------- mobile sidebar drawer ---------- */
  function openSidebar() {
    if (sidebar) sidebar.classList.add("is-open");
    if (backdrop) backdrop.classList.add("is-open");
  }
  function closeSidebar() {
    if (sidebar) sidebar.classList.remove("is-open");
    if (backdrop) backdrop.classList.remove("is-open");
  }
  const openBtn = document.getElementById("sidebar-open-btn");
  const closeBtn = document.getElementById("sidebar-close-btn");
  if (openBtn) openBtn.addEventListener("click", openSidebar);
  if (closeBtn) closeBtn.addEventListener("click", closeSidebar);
  if (backdrop) backdrop.addEventListener("click", closeSidebar);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeSidebar(); });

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

  function getInitials(name) {
    const parts = String(name || "UA").trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "UA";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  // Note: `programs` is visible to all authenticated staff so assigned members can open
  // their assigned programs and submit Actual Results Reports against set expectations.
  const MODULE_PERMISSIONS = {
    dashboard: null,
    programs: null,
    files: ["VIEW_ADMIN_FILES", "MANAGE_PROGRAMS", "SUBMIT_PROGRAM_REPORT"],
    community: ["MANAGE_COMMUNITIES", "REVIEW_OUT_OF_SCHOOL_SUBMISSION", "MANAGE_IMPACT_DATA"],
    empowerment: ["MANAGE_EMPOWERMENT"],
    partnerships: ["MANAGE_PARTNERSHIPS"],
    donations: ["VIEW_DONATIONS"],
    stories: ["MANAGE_NEWS", "REVIEW_EVIDENCE_REQUEST"],
    tasks: ["VIEW_TASKS", "MANAGE_TASKS"],
    communications: ["VIEW_INBOX", "SEND_EMAIL", "MANAGE_CONTACTS"],
    accounts: "SUPER_ONLY"
  };

  const MODULE_CARDS = [
    { key: "programs", title: "UAF Programs & Projects", desc: "Create & assign programs with expectations, dates, phases, and submit actual results reports.", icon: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>' },
    { key: "files", title: "Files & PDF Reports", desc: "Browse, preview, download, and archive submitted PDF program reports and documents.", icon: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/>' },
    { key: "communications", title: "Communications Mailbox", desc: "Direct access to upskillafrica.lr@gmail.com inbox, sent, starred, drafts, broadcasts & contacts.", icon: '<path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/>' },
    { key: "tasks", title: "Team Tasks", desc: "Assign team tasks with automatic email deadlines and reminders.", icon: '<polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>' },
    { key: "community", title: "Community Data (OSSC)", desc: "Review out-of-school children reports, enrollment tracking & school partnerships.", icon: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>' },
    { key: "empowerment", title: "Empowerment Data", desc: "Track household livelihood trainings, dependents, and beneficiaries.", icon: '<circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 1 0-16 0"/>' },
    { key: "donations", title: "Donations", desc: "Verify incoming cash & material donations, record direct entries & export reports.", icon: '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>' },
    { key: "stories", title: "Stories & Evidence", desc: "Publish field stories and review public data & evidence requests.", icon: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>' },
    { key: "partnerships", title: "Partnerships", desc: "Manage registered institutional partners and strategic alliances.", icon: '<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/>' },
    { key: "accounts", title: "Accounts & Access", desc: "Create staff accounts, assign roles, reset passwords & control module permissions.", icon: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>' }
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

  function applyRolePermissions(session) {
    document.querySelectorAll(".admin-nav__item[data-module]").forEach((item) => {
      item.style.display = canAccessModule(session, item.dataset.module) ? "" : "none";
    });
    const sysGroup = document.querySelector('[data-group="system"]');
    if (sysGroup) sysGroup.style.display = isSuperAdmin(session.role) ? "" : "none";

    // Render quick access module grid on dashboard home
    const grid = document.getElementById("dash-modules-grid");
    if (grid) {
      const visible = MODULE_CARDS.filter((m) => canAccessModule(session, m.key));
      grid.innerHTML = visible.map((m) => `
        <div class="dash-module-card" data-jump="${m.key}">
          <div class="dash-module-card__icon">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${m.icon}</svg>
          </div>
          <div class="dash-module-card__title">${escapeHtml(m.title)}</div>
          <div class="dash-module-card__desc">${escapeHtml(m.desc)}</div>
        </div>
      `).join("");
      grid.querySelectorAll("[data-jump]").forEach((el) => {
        el.addEventListener("click", () => activateModule(el.dataset.jump));
      });
    }
  }

  function loadDashboardKpis(session) {
    // Non-blocking parallel KPI fetches for permitted modules
    callApi("listPrograms", { token: session.token }).then((r) => {
      const el = document.getElementById("kpi-programs");
      const sub = document.getElementById("kpi-programs-sub");
      if (r && r.ok && el) {
        const list = r.programs || [];
        el.textContent = String(list.length);
        const active = list.filter((p) => p.projectStatus === "Active" || p.projectStatus === "In Progress").length;
        if (sub) sub.textContent = `${active} active · ${r.canManage ? "all programs" : "assigned to you"}`;
      }
    }).catch(() => {});

    if (canAccessModule(session, "files")) {
      callApi("listAdminFiles", { token: session.token }).then((r) => {
        const el = document.getElementById("kpi-files");
        if (r && r.ok && el) el.textContent = String((r.files || []).length);
      }).catch(() => {});
    } else {
      const el = document.getElementById("kpi-files");
      if (el) el.textContent = "—";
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
        if (r && r.ok && el) {
          const open = (r.tasks || []).filter((t) => t.status !== "Completed" && t.status !== "Cancelled");
          const overdue = open.filter((t) => t.overdue).length;
          el.textContent = String(open.length);
          if (sub) sub.textContent = overdue ? `${overdue} overdue` : "Upcoming & in progress";
        }
      }).catch(() => {});
    }
  }

  function showLogin(message) {
    dashboardScreen.classList.add("is-hidden");
    loginScreen.classList.remove("is-hidden");
    closeSidebar();
    if (message) {
      loginError.textContent = message;
      loginError.classList.remove("is-hidden");
    }
  }

  function showDashboard(session) {
    window.__uafAdminSession = session;
    const displayRole = getDisplayRole(session.role);
    const welcomeName = document.getElementById("welcome-name");
    const welcomeRole = document.getElementById("welcome-role");
    const userLabel = document.getElementById("admin-user-label");
    const rolePill = document.getElementById("admin-user-role-pill");
    const initialsEl = document.getElementById("admin-user-initials");

    if (welcomeName) welcomeName.textContent = session.name;
    if (welcomeRole) welcomeRole.textContent = displayRole;
    if (userLabel) userLabel.textContent = session.name;
    if (rolePill) rolePill.textContent = displayRole;
    if (initialsEl) initialsEl.textContent = getInitials(session.name);

    applyRolePermissions(session);
    loginScreen.classList.add("is-hidden");
    dashboardScreen.classList.remove("is-hidden");
    activateModule("dashboard");
    loadDashboardKpis(session);
  }

  async function restoreSession() {
    const token = sessionStorage.getItem("uaf_admin_token");
    const savedRole = sessionStorage.getItem("uaf_admin_role");
    if (!token) return showLogin();
    try {
      const result = await callApi("adminWhoAmI", { token });
      if (result.ok) {
        showDashboard({ token, name: result.name, role: result.role || savedRole || "", permissions: result.permissions || [] });
      } else {
        sessionStorage.removeItem("uaf_admin_token");
        sessionStorage.removeItem("uaf_admin_role");
        showLogin();
      }
    } catch (e) {
      showLogin("Couldn't reach the server. Please check your connection.");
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
    const origLabel = submitBtn.textContent;
    submitBtn.setAttribute("disabled", "true");
    submitBtn.textContent = "Signing in…";
    try {
      const result = await callApi("adminLogin", { email, password });
      if (result.ok) {
        sessionStorage.setItem("uaf_admin_token", result.token);
        sessionStorage.setItem("uaf_admin_role", result.role || "");
        showDashboard({ token: result.token, name: result.name, role: result.role, permissions: result.permissions || [] });
      } else {
        loginError.textContent = result.error || "Sign in failed.";
        loginError.classList.remove("is-hidden");
      }
    } catch (err) {
      loginError.textContent = "Couldn't reach the server. Please check your connection and try again.";
      loginError.classList.remove("is-hidden");
    } finally {
      submitBtn.removeAttribute("disabled");
      submitBtn.textContent = origLabel;
    }
  });

  logoutBtn.addEventListener("click", async () => {
    const token = sessionStorage.getItem("uaf_admin_token");
    sessionStorage.removeItem("uaf_admin_token");
    sessionStorage.removeItem("uaf_admin_role");
    window.__uafAdminSession = null;
    showLogin();
    if (token) callApi("adminLogout", { token }).catch(() => {});
  });

  /* ---------- module registry ---------- */
  const moduleRegistry = {};
  window.__uafRegisterAdminModule = function (key, renderFn) {
    moduleRegistry[key] = renderFn;
  };

  function activateModule(key) {
    closeSidebar();
    let activeTitle = "Dashboard";
    document.querySelectorAll(".admin-nav__item[data-module]").forEach((item) => {
      const isMatch = item.dataset.module === key;
      item.classList.toggle("is-active", isMatch);
      if (isMatch) activeTitle = item.dataset.title || item.textContent.trim();
    });
    if (topbarTitle) topbarTitle.textContent = activeTitle;

    const dashboardPanel = document.getElementById("admin-modules");
    const modulePanel = document.getElementById("admin-module-panel");
    if (!dashboardPanel || !modulePanel) return;

    if (key === "dashboard") {
      dashboardPanel.classList.remove("is-hidden");
      modulePanel.classList.add("is-hidden");
      if (window.__uafAdminSession) loadDashboardKpis(window.__uafAdminSession);
      return;
    }

    const session = window.__uafAdminSession;
    if (!canAccessModule(session, key)) {
      dashboardPanel.classList.add("is-hidden");
      modulePanel.classList.remove("is-hidden");
      modulePanel.innerHTML = `
        <div class="admin-card">
          <h2>Access Restricted</h2>
          <p class="admin-muted">Your current role (${escapeHtml(getDisplayRole(session && session.role))}) does not have access to this module.</p>
        </div>
      `;
      return;
    }

    dashboardPanel.classList.add("is-hidden");
    modulePanel.classList.remove("is-hidden");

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

  document.querySelectorAll(".admin-nav__item[data-module]").forEach((item) => {
    item.addEventListener("click", () => activateModule(item.dataset.module));
  });
  document.querySelectorAll("[data-jump]").forEach((el) => {
    el.addEventListener("click", () => activateModule(el.dataset.jump));
  });

  restoreSession();
})();
