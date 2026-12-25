/* =========================================================
   UAF IMPACT — ADMIN: FORGOT PASSWORD (v31)
   Modernized stepper recovery flow matching the new Admin UI.
   Super Admin: 7 identity questions -> emailed code -> new password
   Other staff: account email -> emailed code -> new password
   ========================================================= */
(() => {
  "use strict";

  const API_URL = (window.UAF_CONFIG && window.UAF_CONFIG.API_URL) || "";
  const loginScreen = document.getElementById("login-screen");
  const loginForm = document.getElementById("login-form");
  const pwField = document.getElementById("login-password");
  if (!loginScreen || !loginForm || !pwField) return;

  async function callApi(action, payload) {
    if (window.__uafTeam && window.__uafTeam.callApi) {
      return window.__uafTeam.callApi(action, payload);
    }
    const res = await fetch(API_URL, {
      method: "POST",
      redirect: "follow",
      cache: "no-store",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(Object.assign({ action }, payload || {}))
    });
    const text = await res.text();
    try { return JSON.parse(text); }
    catch (_) { return { ok: false, error: "Unexpected server response (HTTP " + res.status + ")." }; }
  }

  function esc(s) {
    const d = document.createElement("div");
    d.textContent = s == null ? "" : String(s);
    return d.innerHTML;
  }

  // Inject "Forgot password?" link directly under password input
  const linkWrap = document.createElement("div");
  linkWrap.style.cssText = "display:flex;justify-content:flex-end;margin:-6px 0 14px;";
  const link = document.createElement("a");
  link.href = "#";
  link.textContent = "Forgot password?";
  link.style.cssText = "font-size:12.5px;font-weight:700;color:var(--uaf-navy-700);text-decoration:none;";
  linkWrap.appendChild(link);
  pwField.closest(".form-field").insertAdjacentElement("afterend", linkWrap);

  const panel = document.createElement("div");
  panel.className = "admin-card admin-card--login is-hidden";
  loginScreen.appendChild(panel);

  let resetToken = "";
  let staffEmail = "";
  let stageToken = "";

  function show() { loginForm.classList.add("is-hidden"); panel.classList.remove("is-hidden"); }
  function hide() { panel.classList.add("is-hidden"); loginForm.classList.remove("is-hidden"); }

  function setMsg(text, isError) {
    const m = panel.querySelector("#rec-msg");
    if (!m) return;
    if (!text) { m.className = "is-hidden"; m.textContent = ""; return; }
    m.className = isError ? "admin-error" : "admin-flash admin-flash--success";
    m.textContent = text;
  }

  function head(title, subtitle, stepNum) {
    const stepper = stepNum ? `<div class="rec-steps">${[1, 2, 3].map((i) =>
      `<span class="rec-step ${i < stepNum ? "is-done" : i === stepNum ? "is-active" : ""}"></span>`).join("")}</div>` : "";
    return `
      <div class="admin-login__head" style="margin-bottom:14px;">
        <img src="assets/uaf-logo.png?v=31" alt="UAF" class="admin-login__logo" style="width:58px;height:58px;margin-bottom:10px;" />
        <h1 style="font-size:20px;">${esc(title)}</h1>
        ${subtitle ? `<p class="admin-login__sub">${esc(subtitle)}</p>` : ""}
      </div>
      ${stepper}`;
  }

  function field(id, label, type, ph) {
    return `<div class="form-field"><label for="${id}">${label}</label><input id="${id}" type="${type || "text"}" ${ph ? `placeholder="${esc(ph)}"` : ""} autocomplete="off" /></div>`;
  }
  const val = (id) => (panel.querySelector("#" + id) || {}).value || "";

  function backLink() {
    return '<div style="text-align:center;margin-top:14px;"><a href="#" id="rec-back" class="btn btn--outline btn--sm">← Back to sign in</a></div>';
  }
  function bindBack() {
    const b = panel.querySelector("#rec-back");
    if (!b) return;
    b.addEventListener("click", (e) => {
      e.preventDefault();
      resetToken = ""; stageToken = ""; staffEmail = "";
      hide();
    });
  }

  function screenChoose() {
    panel.innerHTML = `
      ${head("Account Recovery", "Select your account type to verify and reset your password.", 0)}
      <button id="rec-super" class="btn btn--primary btn--full" style="margin-bottom:10px;padding:11px;">I am the Super Admin</button>
      <button id="rec-staff" class="btn btn--outline btn--full" style="padding:11px;">I am a staff member</button>
      ${backLink()}`;
    panel.querySelector("#rec-super").addEventListener("click", screenSuper);
    panel.querySelector("#rec-staff").addEventListener("click", screenStaffEmail);
    bindBack();
  }

  function screenSuper() {
    stageToken = "";
    panel.innerHTML = `
      ${head("Verify Identity", "Answer the 7 security questions. A 6-digit code will then be emailed to upskillafrica.lr@gmail.com.", 1)}
      ${field("rq-fullName", "Full name")}
      ${field("rq-position", "Position at UAF")}
      ${field("rq-boardMembership", "Membership at UAF Board of Directors")}
      <div class="form-row-2">
        ${field("rq-phone", "Telephone number", "tel")}
        ${field("rq-dob", "Date of birth", "date")}
      </div>
      ${field("rq-hometown", "Home town")}
      ${field("rq-motherName", "Mother's full name")}
      <div id="rec-msg" class="is-hidden"></div>
      <button id="rec-verify" class="btn btn--primary btn--full">Verify &amp; Send Code</button>
      ${backLink()}`;
    bindBack();
    panel.querySelector("#rec-verify").addEventListener("click", async (e) => {
      const btn = e.target;
      btn.disabled = true;
      btn.textContent = "Verifying…";
      setMsg("");
      try {
        const answers = {};
        ["fullName", "position", "boardMembership", "phone", "dob", "hometown", "motherName"].forEach((k) => { answers[k] = val("rq-" + k); });
        const res = await callApi("forgotPasswordIdentity", { answers });
        if (res.ok) {
          stageToken = res.stageToken;
          screenCode("Identity confirmed. We sent a 6-digit code to " + (res.maskedEmail || "upskillafrica.lr@gmail.com") + ".");
        } else {
          setMsg(res.error || "Verification failed.", true);
        }
      } catch (err) { setMsg("Couldn't reach the server. Please check your connection.", true); }
      btn.disabled = false;
      btn.textContent = "Verify & Send Code";
    });
  }

  function screenStaffEmail() {
    stageToken = "";
    panel.innerHTML = `
      ${head("Reset by Email", "Enter your staff account email to receive a 6-digit verification code.", 1)}
      ${field("rs-email", "Account email", "email", "name@example.com")}
      <div id="rec-msg" class="is-hidden"></div>
      <button id="rs-send" class="btn btn--primary btn--full">Send Verification Code</button>
      ${backLink()}`;
    bindBack();
    panel.querySelector("#rs-send").addEventListener("click", async (e) => {
      const btn = e.target;
      btn.disabled = true;
      btn.textContent = "Sending…";
      try {
        staffEmail = val("rs-email").trim();
        const res = await callApi("forgotPasswordEmail", { email: staffEmail });
        if (res.ok) screenCode(res.message);
        else setMsg(res.error || "Failed to send code.", true);
      } catch (err) { setMsg("Couldn't reach the server.", true); }
      btn.disabled = false;
      btn.textContent = "Send Verification Code";
    });
  }

  function screenCode(message) {
    panel.innerHTML = `
      ${head("Enter Verification Code", message || "Check your email inbox (and spam folder) for the 6-digit code.", 2)}
      ${field("rs-code", "6-digit verification code", "text", "123456")}
      <div id="rec-msg" class="is-hidden"></div>
      <button id="rs-verify" class="btn btn--primary btn--full">Verify Code</button>
      ${backLink()}`;
    bindBack();
    const input = panel.querySelector("#rs-code");
    const submit = async () => {
      const btn = panel.querySelector("#rs-verify");
      btn.disabled = true;
      btn.textContent = "Checking…";
      try {
        const code = val("rs-code").trim();
        const res = await callApi("forgotPasswordVerifyCode", stageToken ? { stageToken, code } : { email: staffEmail, code });
        if (res.ok) { resetToken = res.resetToken; stageToken = ""; screenNewPassword(); }
        else setMsg(res.error || "Invalid or expired code.", true);
      } catch (err) { setMsg("Couldn't reach the server.", true); }
      btn.disabled = false;
      btn.textContent = "Verify Code";
    };
    panel.querySelector("#rs-verify").addEventListener("click", submit);
    if (input) input.addEventListener("keydown", (e) => { if (e.key === "Enter") submit(); });
  }

  function screenNewPassword() {
    panel.innerHTML = `
      ${head("Set New Password", "Use at least 8 characters including letters and numbers.", 3)}
      ${field("np-1", "New password", "password")}
      ${field("np-2", "Confirm new password", "password")}
      <div id="rec-msg" class="is-hidden"></div>
      <button id="np-save" class="btn btn--primary btn--full">Save New Password</button>`;
    panel.querySelector("#np-save").addEventListener("click", async (e) => {
      const btn = e.target;
      if (val("np-1") !== val("np-2")) return setMsg("Passwords do not match.", true);
      btn.disabled = true;
      btn.textContent = "Saving…";
      try {
        const res = await callApi("completePasswordReset", { resetToken, newPassword: val("np-1") });
        if (res.ok) {
          resetToken = "";
          panel.innerHTML = `
            ${head("Password Updated", res.message || "Your password has been updated successfully.", 0)}
            <button id="np-done" class="btn btn--primary btn--full">Return to Sign In</button>`;
          panel.querySelector("#np-done").addEventListener("click", hide);
        } else setMsg(res.error || "Failed to update password.", true);
      } catch (err) { setMsg("Couldn't reach the server.", true); }
      btn.disabled = false;
      btn.textContent = "Save New Password";
    });
  }

  link.addEventListener("click", (e) => { e.preventDefault(); screenChoose(); show(); });
})();
