// src/utils/overlaysData.js
// Robust loader for /public/Data/overlays.csv that outputs *normalized* polygons.
// - Handles: UTF-8/16 + BOMs, "sep=;" line, comma/semicolon/tab delimiters,
//   weird header whitespace, header aliases, and *naked rules.
// - Stores AI/GT as 0..1 rings (video_norm), plus confidence. Provides helpers
//   to denormalize to video pixels for drawing and Dice.
// - Back-compat wrappers: getAIPolysScaled / getGroundTruthScaled -> px helpers.

let CACHE = null;
let LOAD_PROMISE = null;

/* ---------------- decoding (keeps your original logic) ---------------- */
async function fetchTextSmart(url) {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Failed to load ${url}: ${res.status}`);
  const buf = await res.arrayBuffer();
  const bytes = new Uint8Array(buf);

  // BOM sniff
  if (bytes.length >= 3 && bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF) {
    return new TextDecoder("utf-8").decode(bytes.subarray(3));
  }
  if (bytes.length >= 2 && bytes[0] === 0xFF && bytes[1] === 0xFE) {
    return new TextDecoder("utf-16le").decode(bytes.subarray(2));
  }
  if (bytes.length >= 2 && bytes[0] === 0xFE && bytes[1] === 0xFF) {
    return new TextDecoder("utf-16be").decode(bytes.subarray(2));
  }

  // Default to UTF-8, with a crude UTF-16 fallback if lots of NULs
  let s = new TextDecoder("utf-8").decode(bytes);
  let nulCount = 0;
  for (let i = 0; i < s.length; i++) if (s.charCodeAt(i) === 0) nulCount++;
  if (nulCount > s.length * 0.05) {
    try { s = new TextDecoder("utf-16le").decode(bytes); } catch {}
  }
  return s;
}

/* ---------------- helpers ---------------- */
function parseCoordPairs(str) {
  if (!str || typeof str !== "string") return [];
  // Accept JSON-like "[[x,y],...]" or "x1,y1,x2,y2,..."
  try {
    const t = str.trim();
    if (t.startsWith("[") && t.endsWith("]")) {
      const arr = JSON.parse(t);
      // allow [[x,y], ...] or [x,y,x,y,...]
      if (Array.isArray(arr) && arr.length && Array.isArray(arr[0])) {
        return arr.map((p) => [Number(p[0]), Number(p[1])]).filter(
          (p) => Number.isFinite(p[0]) && Number.isFinite(p[1])
        );
      } else if (Array.isArray(arr)) {
        const out = [];
        for (let i = 0; i + 1 < arr.length; i += 2) {
          const x = Number(arr[i]), y = Number(arr[i + 1]);
          if (Number.isFinite(x) && Number.isFinite(y)) out.push([x, y]);
        }
        return out;
      }
    }
  } catch {
    // fall through to number-scrape below
  }
  const nums = (str.match(/-?\d+(\.\d+)?([eE][+-]?\d+)?/g) || []).map(Number);
  const out = [];
  for (let i = 0; i + 1 < nums.length; i += 2) out.push([nums[i], nums[i + 1]]);
  return out;
} // :contentReference[oaicite:2]{index=2}

function ensureClosed(ring) {
  if (!Array.isArray(ring) || ring.length < 3) return ring || [];
  const [x0, y0] = ring[0];
  const [xn, yn] = ring[ring.length - 1];
  return x0 === xn && y0 === yn ? ring : [...ring, [x0, y0]];
} // :contentReference[oaicite:3]{index=3}

function isNormalized(ring) {
  return (
    Array.isArray(ring) &&
    ring.length > 0 &&
    ring.every(
      (p) =>
        Array.isArray(p) &&
        p.length === 2 &&
        Number.isFinite(p[0]) &&
        Number.isFinite(p[1]) &&
        p[0] >= 0 && p[0] <= 1 && p[1] >= 0 && p[1] <= 1
    )
  );
} // :contentReference[oaicite:4]{index=4}

function normalizeHeader(h) {
  // remove NBSP and weird spaces, lower-case, strip non-alphanum/underscore
  return String(h || "")
    .replace(/\u00A0/g, " ")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "");
} // :contentReference[oaicite:5]{index=5}

function detectDelimiter(headerLine) {
  const counts = {
    ",": (headerLine.match(/,/g) || []).length,
    ";": (headerLine.match(/;/g) || []).length,
    "\t": (headerLine.match(/\t/g) || []).length,
  };
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0] || ",";
} // :contentReference[oaicite:6]{index=6}

function splitDelimited(line, delim) {
  const cols = [];
  let cur = "";
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQ && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQ = !inQ;
      }
      continue;
    }
    if (ch === delim && !inQ) {
      cols.push(cur);
      cur = "";
      continue;
    }
    cur += ch;
  }
  cols.push(cur);
  // trim + strip surrounding quotes + NBSPs
  return cols.map((c) => {
    let s = c.replace(/\u00A0/g, " ").trim();
    if (s.startsWith('"') && s.endsWith('"')) s = s.slice(1, -1);
    return s.trim();
  });
} // :contentReference[oaicite:7]{index=7}

function parseCSVSmart(text) {
  // Normalize newlines, strip BOMs if any survived
  let t = text.replace(/^\uFEFF/, "").replace(/\r/g, "");
  let lines = t.split("\n");

  // Excel sometimes emits a first line like: sep=;   (means "use ; as delimiter")
  let explicitSep = null;
  if (lines.length && /^sep\s*=\s*[,;\t]/i.test(lines[0].trim())) {
    explicitSep = lines[0].trim().split("=")[1].trim();
    lines = lines.slice(1);
  }

  // Drop empty lines
  lines = lines.filter((ln) => ln && ln.length > 0);
  if (lines.length === 0) return { header: [], idx: {}, rows: [], delim: "," };

  const headerLine = lines[0];
  const delim = explicitSep || detectDelimiter(headerLine);
  const headerCellsRaw = splitDelimited(headerLine, delim);
  const headerNorm = headerCellsRaw.map(normalizeHeader);

  // Build indices allowing short/long aliases
  const idxOf = (candidates) => {
    for (const cand of candidates) {
      const i = headerNorm.indexOf(cand);
      if (i >= 0) return i;
    }
    return -1;
  };

  const idx = {
    video: idxOf(["video", "id", "clip", "name"]),
    ai: idxOf(["ai_coordinates", "ai", "aicoords", "aipolygon", "aipoly"]),
    gt: idxOf(["gt_coordinates", "groundtruth", "gt", "gtcoords", "gtpolygon", "gtpoly"]),
    conf: idxOf(["ai_confidence_score", "confidence", "aiconf", "conf", "confidencescore"]),
    // new optional columns for pixel → normalized conversion
    sw: idxOf(["src_w", "source_w", "width", "w", "base_w"]),
    sh: idxOf(["src_h", "source_h", "height", "h", "base_h"]),
  }; // :contentReference[oaicite:8]{index=8}

  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = splitDelimited(lines[i], delim);
    rows.push({
      video: idx.video >= 0 ? cols[idx.video] : "",
      ai_coordinates: idx.ai >= 0 ? cols[idx.ai] : "",
      gt_coordinates: idx.gt >= 0 ? cols[idx.gt] : "",
      ai_confidence_score: idx.conf >= 0 ? cols[idx.conf] : "",
      src_w: idx.sw >= 0 ? cols[idx.sw] : "",
      src_h: idx.sh >= 0 ? cols[idx.sh] : "",
    });
  }

  return { header: headerCellsRaw, idx, rows, delim, headerNorm };
} // :contentReference[oaicite:9]{index=9}

/* ---------------- id normalization ---------------- */
function stripNaked(id) {
  return String(id || "").replace(/naked$/i, "").trim();
}
function normId(s) {
  return String(s || "").trim().toLowerCase().replace(/\s+/g, "");
} // :contentReference[oaicite:10]{index=10}

/* ---------------- normalization utilities ---------------- */
function toNormalized(ring, sw, sh) {
  if (!ring || ring.length === 0) return [];
  if (isNormalized(ring)) return ensureClosed(ring);
  const W = Number(sw), H = Number(sh);
  if (Number.isFinite(W) && W > 0 && Number.isFinite(H) && H > 0) {
    return ensureClosed(ring.map(([x, y]) => [x / W, y / H]));
  }
  console.warn("[overlaysData] Pixel coords without src_w/src_h; treating as already-normalized.");
  return ensureClosed(ring);
}
function denorm(ring, vw, vh) {
  return (ring || []).map(([x, y]) => [x * vw, y * vh]);
}

/* ---------------- loader ---------------- */
export async function initOverlaysData() {
  if (CACHE) return CACHE;
  if (!LOAD_PROMISE) {
    LOAD_PROMISE = (async () => {
      const raw = await fetchTextSmart("/Data/overlays.csv");
      const { header, headerNorm, idx, rows, delim } = parseCSVSmart(raw);

      const missing = Object.entries(idx).filter(([, i]) => i < 0).map(([k]) => k);
      if (missing.length) {
        console.warn(
          "[overlaysData] Missing CSV headers:",
          missing,
          "Got headers:",
          header,
          "Normalized:",
          headerNorm,
          "Detected delimiter:",
          JSON.stringify(delim)
        );
      }

      const map = {};
      for (const r of rows) {
        const videoRaw = (r.video || "").replace(/\u00A0/g, " ").trim();
        if (!videoRaw) continue;

        const aiRaw = ensureClosed(parseCoordPairs(String(r.ai_coordinates || "")));
        const gtRaw = ensureClosed(parseCoordPairs(String(r.gt_coordinates || "")));
        const sw = r.src_w, sh = r.src_h;

        const ai_norm = toNormalized(aiRaw, sw, sh);
        const gt_norm = toNormalized(gtRaw, sw, sh);

        const confRaw = r.ai_confidence_score;
        const conf =
          confRaw === "" || confRaw == null
            ? null
            : Number(String(confRaw).replace(/[^0-9.\-eE+]/g, "")); // "76%" → 76

        map[videoRaw] = { ai_norm, gt_norm, conf };
      }

      console.log("[overlaysData] Loaded videos (raw keys):", Object.keys(map));
      for (const [k, v] of Object.entries(map)) {
        console.log(
          `[overlaysData] ${k}: ai_pts=${v.ai_norm?.length ?? 0}, gt_pts=${v.gt_norm?.length ?? 0}, conf=${v.conf}`
        );
      }

      CACHE = { _map: map };
      return CACHE;
    })();
  }
  return LOAD_PROMISE;
} // :contentReference[oaicite:11]{index=11}

/* ---------------- key resolution & accessors ---------------- */
function resolveKey(map, videoId, preferBase = false) {
  const want = preferBase ? stripNaked(videoId) : String(videoId || "");
  if (map[want]) return want;
  const target = normId(want);
  for (const k of Object.keys(map)) if (normId(k) === target) return k;
  return null;
} // :contentReference[oaicite:12]{index=12}

export async function getAIConfidence(videoId) {
  const { _map: map } = await initOverlaysData();
  if (/naked$/i.test(videoId)) return null;
  const key = resolveKey(map, videoId, false) || resolveKey(map, videoId, true);
  if (!key) { console.warn("[overlaysData] No row for video id (conf):", videoId); return null; }
  return map[key]?.conf ?? null;
} // :contentReference[oaicite:13]{index=13}

/** Preferred normalized getters */
export async function getAIPolysNorm(videoId) {
  const { _map: map } = await initOverlaysData();
  if (/naked$/i.test(videoId)) return []; // no AI on naked clips
  const key = resolveKey(map, videoId, false) || resolveKey(map, videoId, true);
  if (!key) { console.warn("[overlaysData] No row for video id (AI):", videoId); return []; }
  return ensureClosed(map[key]?.ai_norm || []);
}

export async function getGroundTruthNorm(videoId) {
  const { _map: map } = await initOverlaysData();
  const key = resolveKey(map, videoId, true) || resolveKey(map, videoId, false);
  if (!key) { console.warn("[overlaysData] No row for video id (GT):", videoId); return []; }
  return ensureClosed(map[key]?.gt_norm || []);
}

/** Pixel helpers for drawing / Dice */
export async function getAIPolysPx(videoId, vw, vh) {
  const norm = await getAIPolysNorm(videoId);
  return ensureClosed(denorm(norm, vw, vh));
}
export async function getGroundTruthPx(videoId, vw, vh) {
  const norm = await getGroundTruthNorm(videoId);
  return ensureClosed(denorm(norm, vw, vh));
}

/** Back-compat wrappers (same signature you already use in StudyScreen.jsx) */
export async function getAIPolysScaled(videoId, vw, vh) {
  return getAIPolysPx(videoId, vw, vh);
}
export async function getGroundTruthScaled(videoId, vw, vh) {
  return getGroundTruthPx(videoId, vw, vh);
}
