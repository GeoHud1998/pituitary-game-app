// src/services/sheets.js

// Hardcode while debugging to avoid env confusion
// src/services/sheets.js
const APPS_SCRIPT_URL = process.env.REACT_APP_APPS_SCRIPT_URL;

if (!APPS_SCRIPT_URL) {
  console.error("Missing REACT_APP_APPS_SCRIPT_URL. Check .env.local and restart the dev server.");
}

async function postToAppsScript(payload) {
  if (!APPS_SCRIPT_URL) {
    console.warn("Missing APPS_SCRIPT_URL. Skipping log.", payload);
    return { ok: false, text: "No URL" };
  }
  try {
    const res = await fetch(APPS_SCRIPT_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload),
    });
    const text = await res.text().catch(() => "");
    if (!res.ok) {
      console.warn("Apps Script non-OK:", res.status, text);
      return { ok: false, text };
    }
    console.log("Apps Script OK:", text);
    return { ok: true, text };
  } catch (err) {
    console.warn("POST failed, retrying no-cors…", err);
    try {
      await fetch(APPS_SCRIPT_URL, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload),
      });
      return { ok: true, text: "(opaque no-cors)" };
    } catch (err2) {
      console.warn("no-cors retry failed:", err2);
      return { ok: false, text: String(err2) };
    }
  }
}


/** DICE logger (with polygons) */
export async function logDiceToSheet({
  participant_id,
  video_id,
  dice_score,
  user_poly,        // array of [x,y]
  ai_poly,          // array of [x,y]
  ai_toggle_count,  // number
  ai_toggled_once,  // boolean
  dice_vs_gt,   // NEW
  gt_poly,      // NEW (optional)
  timestamp,
}) {
  const ts = timestamp || new Date().toISOString();
  const payload = {
    type: "dice",
    timestamp: ts,
    participant_id,
    video_id,
    dice_score,
    user_poly,
    ai_poly,
    ai_toggle_count,
    ai_toggled_once,
    dice_vs_gt,
    gt_poly,
  };
  console.log("DICE payload ->", payload);
  return postToAppsScript(payload);
}



/** SURVEY logger */
export async function logSurveyToSheet({
  participant_id, email,
  age, sex, specialty,
  grade,   // NEW
  stage,   // NEW
  trust, pers,
  collab_opt_in,
  collab_name,
  collab_inst,
  timestamp,
}) {
  const ts = timestamp || new Date().toISOString();
  return postToAppsScript({
    type: "survey",
    timestamp: ts,
    participant_id,
    email,
    age, sex, specialty,
    grade,   // NEW
    stage,   // NEW
    trust, pers,
    collab_opt_in,
    collab_name,
    collab_inst,
  });
}

export async function logPostVideoSurveyToSheet({
  participant_id,
  video_id,
  confidence,   // 1..7
  reliability,  // 1..7
  trust,        // 1..7
  timestamp,
}) {
  const ts = timestamp || new Date().toISOString();
  return postToAppsScript({
    type: "post_video_survey",
    timestamp: ts,
    participant_id,
    video_id,
    confidence,
    reliability,
    trust,
  });
}


// NEW: batch sender
export async function logBatchToSheet({ dice_rows = [], post_rows = [], timestamp }) {
    const ts = timestamp || new Date().toISOString();
    return postToAppsScript({
      type: "batch",
      timestamp: ts,
      dice_rows,
      post_rows,
    });
  }




/** Optional: quick ping helper */
export async function pingSheets() {
  try {
    const res = await fetch(APPS_SCRIPT_URL);
    const text = await res.text();
    console.log("Ping text:", text);
    alert("Ping response: " + text);
  } catch (e) {
    alert("Ping failed: " + e);
  }
}
