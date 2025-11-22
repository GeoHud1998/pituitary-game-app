// src/utils/emailStore.js
const KEY = "study_email";

export function saveEmailLocally(email) {
  try { localStorage.setItem(KEY, email); } catch {}
}

export function readEmailLocally() {
  try { return localStorage.getItem(KEY) || ""; } catch { return ""; }
}

export function clearEmailLocally() {
  try { localStorage.removeItem(KEY); } catch {}
}
