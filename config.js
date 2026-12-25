/* =========================================================
   UAF IMPACT — CONFIG
   The one place the Apps Script Web App URL lives. Nothing
   else in the frontend should hardcode it.
   ========================================================= */
window.UAF_CONFIG = {
  API_URL: "https://script.google.com/macros/s/AKfycbxmd3eYHQ2heZA7Q-lEkBARNzBRGHGuHBHqhJvu_uPlMEFINPbk37TfWbB_o1tM3_YJ/exec",
  SHARE_BASE: "https://uaf-share.upskillafrica-lr.workers.dev/",
  CONTACT_EMAIL: "upskillafrica.lr@gmail.com",

  // Where the independent Admin app lives. Default: the /admin/ folder of this site.
  // If you host the admin on its own address, put the full link here, e.g. "https://admin.upskillafrica.org/"
  ADMIN_URL: "admin/"
};
