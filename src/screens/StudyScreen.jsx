// src/screens/StudyScreen.jsx
import React, { useState, useMemo, useRef, useEffect, useCallback } from "react";
import * as martinez from "polygon-clipping";

import Sidebar from "../components/Sidebar";
import ReadyOverlay from "../components/ReadyOverlay";
import InstructionOverlay from "../components/InstructionOverlay";
import AnnotationStage from "../components/AnnotationStage";
import PostVideoSurveyOverlay from "../components/PostVideoSurveyOverlay";
import Splash from "../components/Splash";

import { geomArea } from "../utils/geometry";
import { getParticipantId } from "../utils/participant";
import { containRect } from "../utils/contain";

// NEW: read AI/GT + confidence from /public/Data/overlays.xlsx via overlaysData
import {
  getAIPolysScaled,
  getGroundTruthScaled,
  getAIConfidence,
} from "../utils/overlaysData";

import { logBatchToSheet } from "../services/sheets";

// ---- Study plan ----
import { PLAN } from "../data/plan";
const FIRST_AI_INDEX = PLAN.findIndex((p) => p.ai);
const DEV_SKIP = /^(1|true|yes|on)$/i.test(
  (process.env.REACT_APP_DEV_SKIP || "").trim()
);

// ----- Normalising the videos ----
const toNorm = (ring, vw, vh) => ring.map(([x, y]) => [x / vw, y / vh]);

// --- overlay sizing helpers ---
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

function computeOverlayMetrics(stageW, stageH, videoSize) {
  const { vw, vh } = videoSize || {};
  if (!vw || !vh) return null;

  // The letterboxed video rectangle inside the stage
  const { dx, dy, dw, dh } = containRect(stageW, stageH, vw, vh);

  // inner padding (content) vs. outer gutter (gap from edges)
  const pad         = clamp(Math.round(dw * 0.018), 8, 14);
  const outerGutter = clamp(Math.round(dw * 0.035), 18, 32);
  // target width (narrower), but clamp to what actually fits
  const widthBase   = Math.round(clamp(dw * 0.24, 190, 320));   // narrower box
  const maxInVideo  = Math.max(180, Math.floor(dw - 2 * outerGutter));
  const maxInStage  = Math.max(180, Math.floor(stageW - 2 * outerGutter));
  let   width       = Math.min(widthBase, maxInVideo, maxInStage);
  
  const fontSize    = Math.round(clamp(dw / 24, 14, 22));       // larger text
  const lineHeight  = 1.45;
  const placeBelow  = dw < 540 || dh < 360;
  
  // initial position
  let left = Math.round(dx + outerGutter);
  const topInside = Math.round(dy + outerGutter);
  const topBelow  = Math.round(dy + dh + outerGutter);
  let top  = placeBelow ? topBelow : topInside;
  
  // keep the box inside the video horizontally when inside; inside stage when below
  if (!placeBelow) {
    const rightLimit = Math.round(dx + dw - outerGutter - width);
    left = clamp(left, dx + outerGutter, rightLimit);
  } else {
    const rightStageLimit = Math.round(stageW - outerGutter - width);
    left = clamp(left, outerGutter, rightStageLimit);
  }

  return { dx, dy, dw, dh, pad, outerGutter, width, fontSize, lineHeight, left, top };
}

export default function StudyScreen({ onComplete }) {
  // ---- layout ----
  const SIDEBAR_W = 240;
  const [canvasSize, setCanvasSize] = useState({
    width: window.innerWidth,
    height: window.innerHeight,
  });
  useEffect(() => {
    const onResize = () =>
      setCanvasSize({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  


  const CANVAS_W = canvasSize.width;
  const CANVAS_H = canvasSize.height;
  const STAGE_W = Math.max(0, CANVAS_W - SIDEBAR_W);
  const STAGE_H = CANVAS_H;

  // ---- plan & index ----
  const plan = PLAN;
  const total = plan.length;
  const [idx, setIdx] = useState(0);
  const meta = plan[idx];
  const VIDEO_SRC = meta?.src || "";
  const currentIndex = idx + 1;
  const progressPct = Math.max(0, Math.min(100, Math.round((currentIndex / total) * 100)));

  const isNaked = !meta?.ai;
  const hasPostSurvey = !!meta?.post;
  const showAIButton = !!meta?.ai;

  const firstAIIndex = FIRST_AI_INDEX;

  const videoRef = useRef(null);
  const participantIdRef = useRef(getParticipantId());

  // Kept for reference of when the frame froze (not used for totals anymore;
  // totals now derive from the time matrix).
  const annotStartRef   = React.useRef(null);

  // ---- video/frame info ----
  const [bgImage, setBgImage] = useState(null);
  const [videoSize, setVideoSize] = useState({ vw: 0, vh: 0 });

  // ---- app state ----
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasFrozen, setHasFrozen] = useState(false);
  const [hasPlayed, setHasPlayed] = useState(false);
  const [completed, setCompleted] = useState(false);

  // ---- user sella annotation (VIDEO coords) ----
  const [vPoints, setVPoints] = useState([]); // [[x,y], ...]
  const [finished, setFinished] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  // ---- AI overlay (VIDEO coords) ----
  const [aiSellaVPoints, setAiSellaVPoints] = useState([]);
  const [aiShown, setAiShown] = useState(false);
  
  const [aiToggleCount, setAiToggleCount] = useState(0);
  const [aiToggledOnce, setAiToggledOnce] = useState(false); // ON after >=2 user points

  // NEW: attempts + matrices + timing machinery -------------------------------
  const [attemptIndex, setAttemptIndex] = useState(1); // 1-based attempt counter
  const [aiToggleMatrix, setAiToggleMatrix] = useState([[0, 0, 0]]); // rows=attempts; cols=[pre,during,post]
  const makeEmptyTimeRow = useCallback(() => [[0, 0], [0, 0], [0, 0]], []);
  // per attempt row: [[preOff,preOn],[duringOff,duringOn],[postOff,postOn]]
  const [aiTimeMatrix, setAiTimeMatrix] = useState([makeEmptyTimeRow()]);

  const aiTimeMatrixRef = useRef(aiTimeMatrix);
  useEffect(() => { aiTimeMatrixRef.current = aiTimeMatrix; }, [aiTimeMatrix]);

  const segStartRef = useRef(null); // performance.now() when current cell started
  const segKeyRef   = useRef(null); // `${attemptIndex}:${phaseIdx}:${aiOn}`
  const annotStartedRef = useRef(false); // have they added a point in this attempt?
  const lastSubmitTsRef = useRef(null);
  const [postDragMatrix, setPostDragMatrix] = useState([0]);
  const postDragSetsRef = React.useRef([new Set()]); // track unique indices moved per attempt

  // When the frame freezes, reset timers/matrices for this trial
  React.useEffect(() => {
    if (hasFrozen) {
      annotStartRef.current = performance.now();

      // NEW: reset attempts & matrices for this trial
      setAttemptIndex(1);
      setPostDragMatrix([0]);
      postDragSetsRef.current = [new Set()];  
      setAiToggleMatrix([[0, 0, 0]]);
      const init = [makeEmptyTimeRow()];
      setAiTimeMatrix(init);
      aiTimeMatrixRef.current = init;
      segStartRef.current = null;
      segKeyRef.current = null;
      annotStartedRef.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasFrozen, idx]); // reset per video (kept same dep pattern)

  useEffect(() => {
  const row = Math.max(0, (attemptIndex || 1) - 1);
  setPostDragMatrix((m) => {
    const next = Array.isArray(m) ? m.slice() : [];
    while (next.length <= row) next.push(0);
    return next;
  });
  const sets = postDragSetsRef.current || [];
  while (sets.length <= row) sets.push(new Set());
  postDragSetsRef.current = sets;
}, [attemptIndex, hasFrozen, idx]);

  // ---- AI confidence (from sheet) ----
  const [aiConfidenceValue, setAIConfidenceValue] = useState(null);
  const aiConfidenceText = aiConfidenceValue != null ? `AI confidence: ${aiConfidenceValue}%` : null;

  // ---- one-time AI tooltip (first AI video only) ----
  const [showAITooltip, setShowAITooltip] = useState(false);
  useEffect(() => {
    setShowAITooltip(idx === firstAIIndex && !!meta?.ai);
  }, [idx, firstAIIndex, meta?.ai]);

  // ---- Ground Truth (VIDEO coords) ----
  const [gtVPoints, setGtVPoints] = useState([]);
  const gtShown = process.env.REACT_APP_SHOW_GT === "true";

  // ---- batching & flow ----
  const [nextBusy, setNextBusy] = useState(false);
  const [nextLabel, setNextLabel] = useState("Next");
  const loggedIdxRef = useRef(new Set());
  const pendingDiceRef = useRef([]); // buffered rows until block end
  const pendingPostRef = useRef([]); // buffered rows until block end

  // post-video survey (AI block)
  const [showPostSurvey, setShowPostSurvey] = useState(false);
  const [postSurveyValues, setPostSurveyValues] = useState({
    confidence: 4,
    reliability: 4,
    trust: 4,
  });
  const lastPostValuesRef = React.useRef({ confidence: 4, reliability: 4, trust: 4 });
  const [postBusy, setPostBusy] = useState(false);

  // Splash (confidence version) or lightweight notice (no-confidence version)
  const [showAISplash, setShowAISplash] = useState(false);
  const [showAINotice, setShowAINotice] = useState(false);
  const splashStartRef = React.useRef(null);

  // ---- blocks ----
  const BLOCK_SIZE = Number(process.env.REACT_APP_BLOCK_SIZE || 2);
  const isEndOfBlock = (i) => ((i + 1) % BLOCK_SIZE === 0) || (i + 1 === total);

  // ---- confidence UI (env-driven) ----
  const SHOW_CONF_INFO =
    /^(1|true|yes|on)$/i.test((process.env.REACT_APP_SHOW_CONFIDENCE_INFO || "").trim());
  
  const REUSE_NAKED_FRAME =
    /^(1|true|yes|on)$/i.test((process.env.REACT_APP_REUSE_NAKED_FRAME || "").trim());

  // ---- map VIDEO -> STAGE (user) ----
  const stagePoints = useMemo(() => {
    const { vw, vh } = videoSize;
    if (!vw || !vh) return [];
    const { dx, dy, dw, dh } = containRect(STAGE_W, STAGE_H, vw, vh);
    const flat = [];
    for (const [vx, vy] of vPoints) flat.push(dx + (vx * dw) / vw, dy + (vy * dh) / vh);
    return flat;
  }, [vPoints, STAGE_W, STAGE_H, videoSize]);

  // ---- map AI -> STAGE ----
  const aiSellaStagePoints = useMemo(() => {
    const { vw, vh } = videoSize;
    if (!vw || !vh || aiSellaVPoints.length === 0) return [];
    const { dx, dy, dw, dh } = containRect(STAGE_W, STAGE_H, vw, vh);
    const flat = [];
    for (const [vx, vy] of aiSellaVPoints) flat.push(dx + (vx * dw) / vw, dy + (vy * dh) / vh);
    return flat;
  }, [aiSellaVPoints, STAGE_W, STAGE_H, videoSize]);

  // ---- map GT -> STAGE ----
  const gtPolyStagePoints = useMemo(() => {
    const { vw, vh } = videoSize;
    if (!vw || !vh || gtVPoints.length === 0) return [];
    const { dx, dy, dw, dh } = containRect(STAGE_W, STAGE_H, vw, vh);
    const flat = [];
    for (const [vx, vy] of gtVPoints) flat.push(dx + (vx * dw) / vw, dy + (vy * dh) / vh);
    return flat;
  }, [gtVPoints, STAGE_W, STAGE_H, videoSize]);

  const { vw, vh } = videoSize; 
  const overlayMetrics = useMemo(
    () => computeOverlayMetrics(STAGE_W, STAGE_H, { vw, vh }),
    [STAGE_W, STAGE_H, vw, vh]
  );
  
  // ---- click to add a vertex ----
  const handleStageClick = (e) => {
    if (!hasFrozen || completed) return;
    if (confirmed) return;
    if (finished) return;

    const stage = e.target.getStage?.();
    const p = stage?.getPointerPosition?.();
    if (!p) return;

    const { vw, vh } = videoSize;
    if (!vw || !vh) return;
    const { dx, dy, dw, dh } = containRect(STAGE_W, STAGE_H, vw, vh);
    if (p.x < dx || p.x > dx + dw || p.y < dy || p.y > dy + dh) return;

    // Helper: convert a video-space point -> stage-space pixel
    const toStage = ([vx, vy]) => [dx + (vx * dw) / vw, dy + (vy * dh) / vh];

    // Find nearest existing vertex (if any) within a small radius
    const R = 18; // hit radius in px (tune 16–22)
    let nearestIdx = -1;
    let nearestDD  = Infinity;
    for (let i = 0; i < vPoints.length; i++) {
      const [sx, sy] = toStage(vPoints[i]);
      const dd = (p.x - sx) * (p.x - sx) + (p.y - sy) * (p.y - sy);
      if (dd < nearestDD) {
        nearestDD = dd;
        nearestIdx = i;
      }
    }

    // Debug (uncomment if needed)
    console.debug('[CLICK]', { nearestIdx, nearestDist: Math.sqrt(nearestDD) });

    // If click lands on an existing vertex:
    if (nearestIdx >= 0 && nearestDD <= R * R) {
      // First vertex → close WITHOUT adding
      if (nearestIdx === 0 && vPoints.length >= 3) {
        console.debug('[CLOSE] clicked first vertex');
        handleSubmit();
        return; // ★ do NOT add a new point
      }
      // Any other vertex → ignore (don’t add a point on top of a handle)
      console.debug('[IGNORE] clicked existing vertex', nearestIdx);
      return;
    }

    // Otherwise: normal add
    const vx = (p.x - dx) * (vw / dw);
    const vy = (p.y - dy) * (vh / dh);

    // If this is the very first point of the attempt, switch timing to DURING
    if (!annotStartedRef.current) {
      annotStartedRef.current = true;
      const now = performance.now();
      if (segKeyRef.current) closeRunningSegment(now);
      segKeyRef.current   = `${attemptIndex}:1:${aiShown ? 1 : 0}`; // phase 1 = DURING
      segStartRef.current = now;
    }

    setVPoints((prev) => [...prev, [vx, vy]]);
  };


  // ---- drag handles ----
  const updateVertex = useCallback((index, vx, vy) => {
    setVPoints((prev) => {
      if (index < 0 || index >= prev.length) return prev;

      // detect movement (avoid counting no-op updates)
      const before = prev[index];
      const moved = !before || before[0] !== vx || before[1] !== vy;

      const next = prev.slice();
      next[index] = [vx, vy];

      // If the user already submitted, record unique drags for THIS attempt
      if (finished && moved) {
        const attempt0 = Math.max(0, (attemptIndex || 1) - 1);

        setPostDragMatrix((m) => {
          const arr = Array.isArray(m) ? m.slice() : [];
          while (arr.length <= attempt0) arr.push(0);

          // ensure set for this attempt
          const sets = postDragSetsRef.current || [];
          while (sets.length <= attempt0) sets.push(new Set());
          const seen = sets[attempt0];

          // only count the FIRST time a given vertex index is dragged post-submit
          if (!seen.has(index)) {
            seen.add(index);
            arr[attempt0] = (arr[attempt0] || 0) + 1;
          }

          postDragSetsRef.current = sets;
          return arr;
        });
      }

      return next;
    });
  }, [finished, attemptIndex]);

  // ---- attempt helpers ----
  const beginNewAttempt = useCallback((started = false) => {
    setAiToggleMatrix((m) => [...m, [0,0,0]]);
    setAiTimeMatrix((m) => {
      const next = [...(m || []), makeEmptyTimeRow()];
      aiTimeMatrixRef.current = next;   // keep ref in sync immediately
      return next;
    });
    setAttemptIndex((i) => i + 1);
    annotStartedRef.current = started;
  }, [makeEmptyTimeRow]);

  // ---- controls ----
  const handleReset = () => {
    if (completed) return;

    const now = performance.now();

    if (finished) {
      // ✅ Count as a new attempt (they had submitted)
      // Close whatever POST/DURING segment is running
      closeRunningSegment(now);

      // UI/reset
      setVPoints([]);
      setFinished(false);
      setConfirmed(false);

      // Start the new attempt (no points yet)
      const nextAttempt = attemptIndex + 1;
      beginNewAttempt(false);

      // Open PRE for the *new* attempt immediately (state-driven timer will match this)
      segKeyRef.current   = `${nextAttempt}:0:${aiShown ? 1 : 0}`;
      segStartRef.current = now;

    } else {
      // ❌ Not submitted yet -> do NOT count a new attempt
      // Return to PRE within the *same* attempt
      annotStartedRef.current = false;

      // Close whatever was running and open PRE in the same attempt
      closeRunningSegment(now);
      segKeyRef.current   = `${attemptIndex}:0:${aiShown ? 1 : 0}`;
      segStartRef.current = now;

      // Clear the current work
      setVPoints([]);
      setFinished(false);
      setConfirmed(false);
    }
  };

// replace your current handleSubmit with this
const handleSubmit = () => {
  if (completed) return;
  if (vPoints.length < 3) {
    alert("Please select at least 3 points.");
    return;
  }

  // --- Safety net: strip any interior vertex that sits on top of the first (optional but helpful)
  let pts = [...vPoints];
  (function stripNearFirstInteriorPoints() {
    if (pts.length < 2) return;
    const { vw, vh } = videoSize || {};
    if (!vw || !vh) return;
    const { dx, dy, dw, dh } = containRect(STAGE_W, STAGE_H, vw, vh);
    const [fx, fy] = pts[0];
    const sxF = dx + (fx * dw) / vw;
    const syF = dy + (fy * dh) / vh;
    const R = 18; // px
    pts = pts.filter((pt, i) => {
      if (i === 0) return true; // keep first
      const sx = dx + (pt[0] * dw) / vw;
      const sy = dy + (pt[1] * dh) / vh;
      const dd = (sx - sxF) * (sx - sxF) + (sy - syF) * (sy - syF);
      return dd > R * R; // drop near-first duplicates
    });
  })();

  // ✅ Do NOT append the first point again here.
  // Keep state as an open ring; the renderer will close visually when finished=true.
  setVPoints(pts);

  // ---- timing: switch to POST
  const now = performance.now();
  closeRunningSegment(now); // close PRE/DURING if running
  segKeyRef.current   = `${attemptIndex}:2:${aiShown ? 1 : 0}`; // phase=2 (POST)
  segStartRef.current = now;                                     // start POST segment
  lastSubmitTsRef.current = now;

  setFinished(true);
  setConfirmed(false);
};


  // ---- Backspace: only new attempt if they had submitted (finished === true)
  React.useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key !== "Backspace") return;

      // Don’t hijack typing in inputs
      const ae = document.activeElement;
      if (ae && (ae.tagName === "INPUT" || ae.tagName === "TEXTAREA" || ae.isContentEditable)) return;

      // Only during/after annotation
      if (!hasFrozen || completed) return;

      e.preventDefault();

      if (finished) {
        setFinished(false);
        setConfirmed(false);

        // Remove the most recent vertex and decide if the new attempt "has points"
        let nextLen = 0;
        setVPoints((prev) => {
          const next = prev.length ? prev.slice(0, -1) : prev;
          nextLen = next.length;
          return next;
        });
        beginNewAttempt(nextLen > 0);
      } else {
        // If not submitted yet, just delete the last point
        setVPoints((prev) => (prev.length ? prev.slice(0, -1) : prev));
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [hasFrozen, completed, finished, beginNewAttempt]);

  // ---- phase detection for timing ----
  const phaseIndex = useCallback(() => {
    if (!hasFrozen || confirmed) return -1;
    if (!annotStartedRef.current) return 0; // PRE
    if (!finished) return 1;                // DURING
    return 2;                               // POST (finished && !confirmed)
  }, [hasFrozen, finished, confirmed]);

  // ---- state-driven timing (no timer math in handlers) ----
  const closeRunningSegment = useCallback((now = performance.now()) => {
    const key = segKeyRef.current;
    if (!key || segStartRef.current == null) return aiTimeMatrixRef.current;

    // Avoid 0ms on instant Next clicks
    const elapsed = Math.max(1, Math.round(now - segStartRef.current));

    const [rowStr, phaseStr, aiStr] = key.split(":");
    const row   = Math.max(0, parseInt(rowStr, 10) - 1); // attempts are 1-based
    const phase = parseInt(phaseStr, 10);                 // 0=PRE,1=DURING,2=POST
    const ai    = parseInt(aiStr, 10);                    // 0=off,1=on

    // Build from the *current* ref (not the async state)
    const m = Array.isArray(aiTimeMatrixRef.current) ? aiTimeMatrixRef.current : [];
    const coercePair = (p) => (Array.isArray(p) && p.length === 2 ? [...p] : [0, 0]);
    const coerceRow  = (r) => {
      const row = Array.isArray(r) ? r : [];
      return [coercePair(row[0]), coercePair(row[1]), coercePair(row[2])];
    };
    const copy = m.map(coerceRow);

    // Do NOT create a new attempt row here—clamp to last existing row
    if (copy.length === 0) copy.push([[0,0],[0,0],[0,0]]);
    const targetRow = Math.min(Math.max(0, row), copy.length - 1);

    copy[targetRow][phase][ai] += elapsed;

    // sync both state and ref immediately
    setAiTimeMatrix(copy);
    aiTimeMatrixRef.current = copy;

    // clear running segment
    segStartRef.current = null;
    segKeyRef.current = null;

    // return the updated matrix so callers can use it synchronously
    return copy;
  }, []);


  useEffect(() => {
    const p = phaseIndex();
    const desiredKey = p < 0 ? null : `${attemptIndex}:${p}:${aiShown ? 1 : 0}`;
    const now = performance.now();


    if (segKeyRef.current !== desiredKey) {
      if (segKeyRef.current) {

        closeRunningSegment(now);
      }
      if (desiredKey) {

        segKeyRef.current  = desiredKey;
        segStartRef.current = now;
      }
    }
  }, [attemptIndex, aiShown, hasFrozen, finished, confirmed, closeRunningSegment, phaseIndex]);


  // Flush timing when user final-confirms
  useEffect(() => {
    if (confirmed) closeRunningSegment();
  }, [confirmed, closeRunningSegment]);



  // ---- video handlers ----
  const handleReady = () => {
    if (completed || hasPlayed) return;
    setVPoints([]);
    setFinished(false);
    setConfirmed(false);
    setBgImage(null);
    setHasFrozen(false);
    setIsPlaying(true);
    setHasPlayed(true);

    // reset AI overlay & metrics
    setAiShown(false);
    setAiToggleCount(0);
    setAiToggledOnce(false);
    setAiSellaVPoints([]);
    setGtVPoints([]);
    setAIConfidenceValue(null);

    // close any splash/notice
    setShowAISplash(false);
    setShowAINotice(false);
  };
  const baseId = (id) => String(id || "").replace(/naked$/i, "").trim();
  const nakedFrameCacheRef = React.useRef(new Map());

  const onVideoEnded = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
  
    const takeSnapshotFromVideo = () => {
      const vw = v.videoWidth || STAGE_W;
      const vh = v.videoHeight || STAGE_H;
      const c = document.createElement("canvas");
      c.width = vw;
      c.height = vh;
      const ctx = c.getContext("2d");
      ctx.drawImage(v, 0, 0, vw, vh);
      const url = c.toDataURL("image/png");
      const img = new window.Image();
      return { img, url, vw, vh };
    };
  
    try {
      if (!isNaked && REUSE_NAKED_FRAME) {
        const key = baseId(meta.id);
        const cached = nakedFrameCacheRef.current.get(key);
        if (cached && cached.img) {
          const { img, vw, vh } = cached;
          const applyCached = () => {
            setBgImage(img);
            setVideoSize({ vw, vh });

            (async () => {
              try {
                const aiRing = await getAIPolysScaled(meta.id, vw, vh);
                setAiSellaVPoints(Array.isArray(aiRing) ? aiRing : []);
                const conf = await getAIConfidence(meta.id);
                setAIConfidenceValue(Number.isFinite(conf) ? Math.max(0, Math.min(100, Math.round(conf))) : null);
              } catch (e) {
                console.warn("AI overlay/confidence load failed:", e);
                setAiSellaVPoints([]);
                setAIConfidenceValue(null);
              }
            })();

            (async () => {
              try {
                const gtRing = await getGroundTruthScaled(meta.id, vw, vh);
                setGtVPoints(Array.isArray(gtRing) ? gtRing : []);
              } catch (e) {
                console.warn("GT load failed:", e);
                setGtVPoints([]);
              }
            })();

            setIsPlaying(false);
            setHasFrozen(true);
          };
          if (img.complete && img.naturalWidth > 0) applyCached();
          else img.onload = applyCached;
          return;
        }
      }
  
      const { img, url, vw, vh } = takeSnapshotFromVideo();
      img.onload = () => {
        setBgImage(img);
        setVideoSize({ vw, vh });
  
        if (isNaked) {
          try {
            const key = baseId(meta.id);
            const cachedImg = new window.Image();
            cachedImg.src = url;
            cachedImg.onload = () => {
              nakedFrameCacheRef.current.set(key, { img: cachedImg, vw, vh });
            };
          } catch (e) {
            console.warn("Could not cache naked frame:", e);
          }
        }
  
        (async () => {
          try {
            if (!isNaked) {
              const aiRing = await getAIPolysScaled(meta.id, vw, vh);
              setAiSellaVPoints(Array.isArray(aiRing) ? aiRing : []);
              const conf = await getAIConfidence(meta.id);
              setAIConfidenceValue(
                Number.isFinite(conf)
                  ? Math.max(0, Math.min(100, Math.round(conf)))
                  : null
              );
            } else {
              const aiIdForDice = baseId(meta.id); // e.g., "Video6" from "Video6naked"
              const aiRingHidden = await getAIPolysScaled(aiIdForDice, vw, vh);
              setAiSellaVPoints(Array.isArray(aiRingHidden) ? aiRingHidden : []);
              setAIConfidenceValue(null); // no confidence shown on naked clips
            }
          } catch (e) {
            console.warn("AI overlay load (incl. hidden for naked) failed:", e);
            setAiSellaVPoints([]);
            setAIConfidenceValue(null);
          }
        })();
  
        (async () => {
          try {
            const gtRing = await getGroundTruthScaled(meta.id, vw, vh);
            setGtVPoints(Array.isArray(gtRing) ? gtRing : []);
          } catch (e) {
            console.warn("GT load failed:", e);
            setGtVPoints([]);
          }
        })();
  
        setIsPlaying(false);
        setHasFrozen(true);
      };
      img.src = url;
    } catch (err) {
      console.warn("Could not finalize last frame.", err);
      setIsPlaying(false);
    }
  }, [STAGE_W, STAGE_H, meta?.id, isNaked, REUSE_NAKED_FRAME]);
  React.useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key !== "Backspace") return;
  
      // Don’t hijack typing in inputs
      const ae = document.activeElement;
      if (ae && (ae.tagName === "INPUT" || ae.tagName === "TEXTAREA" || ae.isContentEditable)) return;
  
      // Only during annotation
      if (!hasFrozen || completed) return;
  
      e.preventDefault();
  
      // (Backspace handling moved to the other effect to support attempts logic)
    };
  
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [hasFrozen, completed]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const onEnd = () => onVideoEnded();
    v.addEventListener("ended", onEnd);
    v.crossOrigin = "anonymous";
    return () => v.removeEventListener("ended", onEnd);
  }, [onVideoEnded, idx]);



  
  useEffect(() => {
    if (!isPlaying) return;
    const v = videoRef.current;
    if (!v) return;
    const tryPlay = async () => {
      try {
        v.currentTime = 0;
        await v.play();
      } catch (e) {
        console.warn("Playback failed", e);
      }
    };
    if (v.readyState >= 2) tryPlay();
    else {
      const onLoaded = () => tryPlay();
      v.addEventListener("loadeddata", onLoaded, { once: true });
      return () => v.removeEventListener("loadeddata", onLoaded);
    }
  }, [isPlaying, idx]);

  const advanceTo = useCallback((nextIdx) => {
    setIdx(nextIdx);
    setVPoints([]);
    setFinished(false);
    setConfirmed(false);
    setBgImage(null);
    setHasFrozen(false);
    setIsPlaying(false);
    setHasPlayed(false);
    setNextBusy(false);
    setNextLabel("Next");

    // reset AI overlay and metrics
    setAiShown(false);
    setAiToggleCount(0);
    setAiToggledOnce(false);
    setAiSellaVPoints([]);
    setGtVPoints([]);
    setAIConfidenceValue(null);

    // close splash/notice
    setShowAISplash(false);
    setShowAINotice(false);

    // (time matrices reset on next freeze)
    annotStartRef.current = null;
    segStartRef.current = null;
    segKeyRef.current = null;
  },[]);

  // ---- styles ----
  const stageContainerStyle = {
    position: "absolute",
    top: 0,
    left: SIDEBAR_W,
    width: `calc(100% - ${SIDEBAR_W}px)`,
    height: "100%",
    overflow: "hidden",
    background: "#000",
  };

  const overlayStyle = overlayMetrics
    ? {
        position: "absolute",
        left: Math.max(
          overlayMetrics.dx + overlayMetrics.pad,
          overlayMetrics.dx + overlayMetrics.dw - overlayMetrics.width - overlayMetrics.pad
        ),
        top:  overlayMetrics.top,
        zIndex: 20,
        background: "rgba(51,51,51,0.9)",
        color: "#fff",
        padding: `${Math.max(10, Math.round(overlayMetrics.pad * 1.2))}px ${Math.round(overlayMetrics.pad * 1.4)}px`,
        borderRadius: 10,
        width: overlayMetrics.width,
        maxWidth: Math.min(
            overlayMetrics.width,
            Math.max(180, Math.floor(STAGE_W - overlayMetrics.left - overlayMetrics.outerGutter))
          ),
        fontSize: overlayMetrics.fontSize,
        lineHeight: overlayMetrics.lineHeight,
        textAlign: "left",
        pointerEvents: "none",
        boxShadow: "0 8px 20px rgba(0,0,0,0.25)",
        backdropFilter: "blur(4px)",

      }
    : { display: "none" };

  const sidebarLocked =
    !hasPlayed ||
    completed ||
    showPostSurvey ||
    (showAISplash && SHOW_CONF_INFO) ||
    showAINotice;

  // NEW: toggle with matrix counting (timing handled by effect)
  const toggleAIWithTiming = () => {
    if (!showAIButton) return;
    setShowAITooltip(false);
    setAiShown((prev) => {
      const next = !prev;

      // phase × attempt toggle count matrix
      if (hasFrozen) {
        const row = attemptIndex - 1;
        let col = null;
        if (!annotStartedRef.current) col = 0;        // PRE
        else if (!finished) col = 1;                  // DURING
        else if (!confirmed) col = 2;                 // POST
        if (col !== null) {
          setAiToggleMatrix((m) => {
            const copy = m.slice();
            if (!copy[row]) copy[row] = [0, 0, 0];
            copy[row] = [...copy[row]];
            copy[row][col] += 1;
            return copy;
          });
        }
      }

      setAiToggleCount((c) => c + 1);
      if (next && vPoints.length >= 2) setAiToggledOnce(true);
      return next;
    });
  };

  // ---- Dice & open survey / advance ----
  const handleNext = async () => {
    if (completed || nextBusy) return;
    setNextBusy(true);



    try {
      if (isEndOfBlock(idx)) setNextLabel("Saving…");
      
      const now = performance.now();

      if (finished && !confirmed && segKeyRef.current == null) {
        const start = lastSubmitTsRef.current ?? (now - 1); // fallback to 1ms
        segKeyRef.current   = `${attemptIndex}:2:${aiShown ? 1 : 0}`;
        segStartRef.current = start;
      }



      const matrixNow = closeRunningSegment(now);

      const computeTotals = (M) => {
        let total = 0, aiOn = 0;
        for (const raw of M || []) {
          const row = Array.isArray(raw) ? raw : [];
          const pre    = Array.isArray(row[0]) ? row[0] : [0,0];
          const during = Array.isArray(row[1]) ? row[1] : [0,0];
          const post   = Array.isArray(row[2]) ? row[2] : [0,0];
          total += pre[0]+pre[1] + during[0]+during[1] + post[0]+post[1];
          aiOn  += pre[1] + during[1] + post[1];
        }
        return { total, aiOn };
      };
      const { total: annotTotalMsNow, aiOn: annotAiOnMsNow } = computeTotals(matrixNow);

      if (loggedIdxRef.current.has(idx)) {
        setNextLabel("Next");
        if (idx + 1 < total) advanceTo(idx + 1);
        else {
          setCompleted(true);
          onComplete?.();
        }
        return;
      }

      if (!finished || vPoints.length < 3) {
        alert("Annotation not ready.");
        return;
      }

      // Build closed user ring
      const userRing = (() => {
        const r = [...vPoints];
        const [fx, fy] = r[0];
        const [lx, ly] = r[r.length - 1];
        if (fx !== lx || fy !== ly) r.push([fx, fy]);
        return r;
      })();

      // Dice vs Ground Truth (always compute if GT exists)
      let dice_vs_gt = null;
      if (gtVPoints.length >= 3) {
        const gtRing = (() => {
          const r = [...gtVPoints];
          const [gx, gy] = r[0];
          const [hx, hy] = r[r.length - 1];
          if (gx !== hx || gy !== hy) r.push([gx, gy]);
          return r;
        })();
        if (gtRing.length >= 4) {
          const userPoly = [userRing];
          const gtPoly = [gtRing];
          const interGT = martinez.intersection(userPoly, gtPoly) || null;
          const interGTarea = geomArea(interGT);
          const userArea = geomArea(userPoly);
          const gtArea = geomArea(gtPoly);
          const denomGT = userArea + gtArea;
          if (denomGT > 0) dice_vs_gt = (2 * interGTarea) / denomGT;
        }
      }

      // Dice vs AI (AI block only)
      let dice_ai = null;
      let aiRing = [];
      if (aiSellaVPoints.length >= 3) {
        const r = [...aiSellaVPoints];
        const [ax, ay] = r[0];
        const [bx, by] = r[r.length - 1];
        if (ax !== bx || ay !== by) r.push([ax, ay]);
        aiRing = r;
        if (aiRing.length >= 4) {
          const userPoly = [userRing];
          const aiPoly = [aiRing];
          const inter = martinez.intersection(userPoly, aiPoly) || null;
          const interArea = geomArea(inter);
          const userArea = geomArea(userPoly);
          const aiArea = geomArea(aiPoly);
          const denom = userArea + aiArea;
          if (denom > 0) dice_ai = (2 * interArea) / denom;
        }
      }

      // Buffer row
      const participant_id = participantIdRef.current;
      const video_id = meta.id;
      const phase = isNaked ? "naked" : "ai";
      const base_id = baseId(video_id);
      const { vw, vh } = videoSize;
      const user_norm = toNorm(userRing, vw, vh);
      const ai_norm   = aiRing.length ? toNorm(aiRing, vw, vh) : null;
      const gt_norm   = gtVPoints.length ? toNorm(gtVPoints, vw, vh) : null;

      pendingDiceRef.current.push({
        participant_id,
        video_id,          // "Video3naked" or "Video3"
        base_id,           // "Video3"
        phase,             // "naked" | "ai"
        schema_version: "coords-1.0",
        coord_space: "video_norm",
        video_w: vw,
        video_h: vh,
        user_poly_norm: user_norm,
        ai_poly_norm: ai_norm,
        gt_poly_norm: gt_norm,
        user_poly_px: userRing,
        ai_poly_px: aiRing.length ? aiRing : null,
        gt_poly_px: gtVPoints.length ? gtVPoints : null,
        dice_score: dice_ai, // Dice is scale-invariant; OK if computed in px or norm
        ai_toggle_count: isNaked ? 0 : aiToggleCount,
        ai_toggled_once: isNaked ? false : aiToggledOnce,

        // NEW: matrices & attempt count (AI rows only; naked rows will be [])
        ai_toggle_matrix: isNaked ? [] : aiToggleMatrix,
        ai_attempt_count: aiToggleMatrix.length,
        post_drag_matrix: postDragMatrix,
        ai_time_matrix:   matrixNow,

        dice_vs_gt,

        // NEW: robust totals derived from time matrix
        annotation_ms_total: Math.max(0, Math.round(annotTotalMsNow)),
        annotation_ms_ai_on: Math.max(0, Math.round(annotAiOnMsNow)),
      });

      // Mark handled
      loggedIdxRef.current.add(idx);
      setConfirmed(true);

      if (hasPostSurvey) {
        // AI block: open post-video survey
        setPostSurveyValues({ ...lastPostValuesRef.current });
        setShowPostSurvey(true);
      } else {
        // Naked block: maybe flush + splash/notice
        if (isEndOfBlock(idx)) {
          try {
            const dice_rows = pendingDiceRef.current.slice();
            const post_rows = pendingPostRef.current.slice();
            await logBatchToSheet({ dice_rows, post_rows });
            pendingDiceRef.current = [];
            pendingPostRef.current = [];
          } catch (err) {
            console.warn("Batch send failed (naked block), keeping in memory:", err);
          }

          const next = plan[idx + 1];
          if (next && next.ai) {
            if (SHOW_CONF_INFO) {
              splashStartRef.current = performance.now();
              setShowAISplash(true);
            } else {
              setShowAINotice(true);
            }
            setNextBusy(false);
            setNextLabel("Next");
            return;
          }
        }
        // normal advance
        setNextLabel("Next");
        if (idx + 1 < total) advanceTo(idx + 1);
        else {
          setCompleted(true);
          onComplete?.();
        }
      }
    } catch (err) {
      console.error(err);
      alert("Error computing Dice.");
    } finally {
      setNextBusy(false);
    }
  };

  // ---- post-video survey (AI block), maybe flush, then advance ----
  const handlePostSurveySubmit = async () => {
    if (postBusy) return;
    setPostBusy(true);
    try {
      const participant_id = participantIdRef.current;
      const video_id = meta.id;

      pendingPostRef.current.push({
        participant_id,
        video_id,
        confidence: postSurveyValues.confidence,
        reliability: postSurveyValues.reliability,
        trust: postSurveyValues.trust,
      });

      if (isEndOfBlock(idx)) {
        setNextLabel("Saving…");
        try {
          const dice_rows = pendingDiceRef.current.slice();
          const post_rows = pendingPostRef.current.slice();
          await logBatchToSheet({ dice_rows, post_rows });
          pendingDiceRef.current = [];
          pendingPostRef.current = [];
        } catch (err) {
          console.warn("Batch send failed (AI block), keeping in memory:", err);
        } finally {
          setNextLabel("Next");
        }
      }
    } catch (e) {
      console.warn("Post-video survey logging failed (continuing):", e);
    } finally {
      setPostBusy(false);
    }
    lastPostValuesRef.current = { ...postSurveyValues };
    setShowPostSurvey(false);
    if (idx + 1 < total) advanceTo(idx + 1);
    else {
      setCompleted(true);
      onComplete?.();
    }
  };

  useEffect(() => {
    if (!DEV_SKIP) return;
    const onKeyDown = (e) => {
      if (!e.altKey || !e.shiftKey) return; // use Alt+Shift
      if (e.key === "ArrowRight") {
        e.preventDefault();
        if (idx + 1 < total) advanceTo(idx + 1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (idx - 1 >= 0) advanceTo(idx - 1);
      } else if (e.key.toLowerCase() === "f") {
        e.preventDefault();
        // instantly end video & freeze on current clip
        onVideoEnded();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [idx, total, advanceTo, onVideoEnded]);



  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const onEnd = () => onVideoEnded();
    v.addEventListener("ended", onEnd);
    v.crossOrigin = "anonymous";
    return () => v.removeEventListener("ended", onEnd);
  }, [onVideoEnded, idx]);

  useEffect(() => {
    if (!isPlaying) return;
    const v = videoRef.current;
    if (!v) return;
    const tryPlay = async () => {
      try {
        v.currentTime = 0;
        await v.play();
      } catch (e) {
        console.warn("Playback failed", e);
      }
    };
    if (v.readyState >= 2) tryPlay();
    else {
      const onLoaded = () => tryPlay();
      v.addEventListener("loadeddata", onLoaded, { once: true });
      return () => v.removeEventListener("loadeddata", onLoaded);
    }
  }, [isPlaying, idx]);





  return (
    <>
      <Sidebar
        sidebarWidth={SIDEBAR_W}
        progressPct={progressPct}
        currentIndex={currentIndex}
        total={total}
        nextLabel={nextLabel}
        showAIButton={showAIButton}
        logoSrc={process.env.REACT_APP_LOGO_SRC || "/Images/ucllogo.png"}
        showAITooltip={showAIButton && showAITooltip}
        onDismissAITooltip={() => setShowAITooltip(false)}
        disabled={{
          reset: sidebarLocked || vPoints.length === 0,
          submit:
            sidebarLocked ||
            !hasFrozen ||
            isPlaying ||
            (vPoints.length < 3 || finished),
          next: sidebarLocked || confirmed || nextBusy || !finished,
          ai: sidebarLocked || isPlaying || !showAIButton,
        }}
        actions={{
          reset: handleReset,
          submit: handleSubmit,
          next: handleNext,
          toggleAI: toggleAIWithTiming,
        }}
        aiShown={aiShown}
      />

      <div style={stageContainerStyle}>
        <AnnotationStage
          width={STAGE_W}
          height={STAGE_H}
          bgImage={bgImage}
          videoSize={videoSize}
          hasFrozen={hasFrozen}
          aiShown={showAIButton && aiShown}
          aiSellaPolyPoints={aiSellaStagePoints}
          gtPolyPoints={hasFrozen && gtShown ? gtPolyStagePoints : []}
          points={stagePoints}
          finished={finished}
          confirmed={confirmed}
          showAIConfidence={SHOW_CONF_INFO && showAIButton && aiShown}
          aiConfidenceText={
            SHOW_CONF_INFO && showAIButton && aiShown ? aiConfidenceText : null
          }
          aiConfidenceValue={
            SHOW_CONF_INFO && showAIButton && aiShown ? aiConfidenceValue : null
          }
          onStageClick={handleStageClick}
          onDragVertex={updateVertex}
          
        />

        {isPlaying && !!VIDEO_SRC && (
          <video
            key={VIDEO_SRC}
            ref={videoRef}
            src={VIDEO_SRC}
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              width: "100%",
              height: "100%",
              background: "#000",
              objectFit: "contain",
              objectPosition: "center center",
              display: "block",
              zIndex: 5,
            }}
            playsInline
            muted
            preload="auto"
            controls={false}
            onEnded={onVideoEnded}
            onError={(e) => {
              console.error("Video error", e);
              alert("Video failed to load/play.");
            }}
          />
        )}

        {!hasPlayed && <ReadyOverlay onReady={handleReady} />}

        {/* Confidence Splash (full page) — only when confidence feature ON */}
        {SHOW_CONF_INFO && showAISplash && (
          <Splash
            onContinue={() => {
              // compute elapsed
              const now = performance.now();
              const start = splashStartRef.current ?? now;
              const splash_ms = Math.max(0, Math.round(now - start));

              // buffer a meta row into post_rows; we associate it with the upcoming AI clip
              const participant_id = participantIdRef.current;
              const from_video_id  = meta.id;                   // just-finished naked video
              const to_video_id    = plan[idx + 1]?.id || null; // first AI video in next block

              pendingPostRef.current.push({
                participant_id,
                kind: "ai_splash",       // helpful discriminator on the sheet
                splash_ms,
                from_video_id,
                to_video_id,
              });

              splashStartRef.current = null;

              setShowAISplash(false);
              advanceTo(idx + 1);
            }}
            showConfidenceInfo={SHOW_CONF_INFO}
          />
        )}

        {/* Lightweight AI access notice (when confidence OFF) */}
        {showAINotice && !SHOW_CONF_INFO && (
          <div
            role="dialog"
            aria-modal="true"
            style={{
              position: "absolute",
              inset: 0,
              zIndex: 50,
              background: "rgba(0,0,0,0.65)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: 16,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                background: "#111",
                color: "#fff",
                width: "min(720px, 92vw)",
                borderRadius: 12,
                border: "1px solid #333",
                boxShadow: "0 14px 40px rgba(0,0,0,.25)",
                padding: "24px 28px",
                textAlign: "center",
              }}
            >
              <h2 style={{ margin: "0 0 12px 0", fontSize: 24, fontWeight: 700 }}>
                You now have access to an AI assistant
              </h2>
              <p style={{ margin: 0, fontSize: 16, lineHeight: 1.6, opacity: 0.9 }}>
                You will now be shown the same videos you&apos;ve already annotated, but this time
                you will be able to use the AI assistant.
              </p>

              <button
                onClick={() => {
                  setShowAINotice(false);
                  advanceTo(idx + 1);
                }}
                style={{
                  marginTop: 18,
                  background: "#3b82f6",
                  border: "1px solid #1e40af",
                  color: "#fff",
                  padding: "10px 18px",
                  borderRadius: 10,
                  cursor: "pointer",
                  fontWeight: 800,
                  fontSize: 14,
                  minWidth: 180,
                }}
              >
                Got it — start the next part
              </button>
            </div>
          </div>
        )}

        <InstructionOverlay
          showPrimary={hasFrozen && !finished && !showAISplash && !showAINotice}
          showConfirm={finished && !confirmed && !showAISplash && !showAINotice}
          primaryContent={
            <>
              Please click on the image to outline the{" "}
              <span style={{ color: "#60a5fa" }}>sella</span>, then click <strong>Submit</strong>{" "}
              when you&apos;re happy.
            </>
          }
          confirmContent={
            <>Are you happy with your annotation? If so, please click <strong>Next</strong>.</>
          }
          style={overlayStyle}
        />

        {showPostSurvey && (
          <PostVideoSurveyOverlay
            values={postSurveyValues}
            setValues={setPostSurveyValues}
            busy={postBusy}
            onSubmit={handlePostSurveySubmit}
            lastValues={lastPostValuesRef.current}
            
          />
        )}
        {DEV_SKIP && (
          <div
            style={{
              position: "absolute",
              left: 8,
              top: 8,
              zIndex: 9999,
              display: "flex",
              gap: 8,
              alignItems: "center",
              padding: "6px 8px",
              background: "rgba(17,17,17,0.9)",
              border: "1px solid #333",
              borderRadius: 8,
              color: "#fff",
              fontSize: 12,
              boxShadow: "0 6px 18px rgba(0,0,0,.35)",
            }}
          >
            <strong style={{opacity:.85}}>DEV</strong>
            <button
              onClick={() => idx - 1 >= 0 && advanceTo(idx - 1)}
              style={{ padding: "4px 8px", cursor: "pointer" }}
            >
              ◀ Prev
            </button>
            <button
              onClick={() => idx + 1 < total && advanceTo(idx + 1)}
              style={{ padding: "4px 8px", cursor: "pointer" }}
            >
              Next ▶
            </button>
            <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
              Jump:
              <input
                type="number"
                min={0}
                max={total - 1}
                value={idx}
                onChange={(e) => {
                  const n = Math.max(0, Math.min(total - 1, Number(e.target.value) || 0));
                  if (n !== idx) advanceTo(n);
                }}
                style={{
                  width: 72,
                  padding: "4px 6px",
                  background: "#0b0b0b",
                  border: "1px solid #444",
                  color: "#fff",
                  borderRadius: 6,
                }}
              />
            </label>
            <button
              title="Instantly freeze this video"
              onClick={() => onVideoEnded()}
              style={{ padding: "4px 8px", cursor: "pointer" }}
            >
              Freeze
            </button>
            <button
              title="Play clip"
              onClick={() => { setIsPlaying(true); setHasPlayed(true); }}
              style={{ padding: "4px 8px", cursor: "pointer" }}
            >
              Play
            </button>
            <button
              title="Open post-video survey (AI blocks)"
              onClick={() => setShowPostSurvey(true)}
              style={{ padding: "4px 8px", cursor: "pointer" }}
            >
              Survey
            </button>
          </div>
        )}


      </div>
    </>
  );
}
