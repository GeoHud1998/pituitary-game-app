// src/utils/videoPreloader.js
let _inflight = new Map();   // url -> Promise
let _elems = [];             // keep references so GC doesn't drop media

function preloadOne(url) {
  if (_inflight.has(url)) return _inflight.get(url);

  const p = new Promise((resolve) => {
    try {
      const v = document.createElement("video");
      v.crossOrigin = "anonymous";
      v.preload = "auto";
      v.muted = true;       // not strictly needed, but harmless
      v.playsInline = true;
      v.src = url;

      const done = () => resolve({ url, ok: true });
      const fail = (e) => resolve({ url, ok: false, error: e?.message || String(e) });

      v.addEventListener("canplaythrough", done, { once: true });
      v.addEventListener("loadeddata", done, { once: true });
      v.addEventListener("error", fail, { once: true });

      // Kick it
      v.load();
      _elems.push(v);
    } catch (e) {
      resolve({ url, ok: false, error: String(e) });
    }
  });

  _inflight.set(url, p);
  return p;
}

/** Preload with small parallelism so we don't overwhelm the network. */
export async function preloadVideos(urls, { concurrency = 2 } = {}) {
  const queue = Array.from(new Set(urls));
  const results = [];

  let i = 0;
  async function worker() {
    while (i < queue.length) {
      const idx = i++;
      const url = queue[idx];
      const r = await preloadOne(url);
      results.push(r);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, queue.length) }, worker);
  await Promise.all(workers);
  return results;
}
