// src/screens/StudyScreen.jsx
import React, {
  useState,
  useMemo,
  useRef,
  useEffect,
  useCallback,
} from "react";
import * as martinez from "polygon-clipping";

import Sidebar from "../components/Sidebar";
import ReadyOverlay from "../components/ReadyOverlay";
import InstructionOverlay from "../components/InstructionOverlay";
import AnnotationStage from "../components/AnnotationStage";
import PostVideoSurveyOverlay from "../components/PostVideoSurveyOverlay";

import { geomArea } from "../utils/geometry";
import { getParticipantId } from "../utils/participant";
import { containRect } from "../utils/contain";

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

  const { dx, dy, dw, dh } = containRect(stageW, stageH, vw, vh);

  const pad = clamp(Math.round(dw * 0.018), 8, 14);
  const outerGutter = clamp(Math.round(dw * 0.035), 18, 32);
  const widthBase = Math.round(clamp(dw * 0.24, 190, 320));
  const maxInVideo = Math.max(180, Math.floor(dw - 2 * outerGutter));
  const maxInStage = Math.max(180, Math.floor(stageW - 2 * outerGutter));
  let width = Math.min(widthBase, maxInVideo, maxInStage);

  const fontSize = Math.round(clamp(dw / 24, 14, 22));
  const lineHeight = 1.45;
  const placeBelow = dw < 540 || dh < 360;

  let left = Math.round(dx + outerGutter);
  const topInside = Math.round(dy + outerGutter);
  const topBelow = Math.round(dy + dh + outerGutter);
  let top = placeBelow ? topBelow : topInside;

  if (!placeBelow) {
    const rightLimit = Math.round(dx + dw - outerGutter - width);
    left = clamp(left, dx + outerGutter, rightLimit);
  } else {
    const rightStageLimit = Math.round(stageW - outerGutter - width);
    left = clamp(left, outerGutter, rightStageLimit);
  }

  return {
    dx,
    dy,
    dw,
    dh,
    pad,
    outerGutter,
    width,
    fontSize,
    lineHeight,
    left,
    top,
  };
}

// Dice -> points helper for the game
function scoreFromDice(d) {
  if (!Number.isFinite(d) || d <= 0) return 0;
  if (d >= 0.95) return 10;
  if (d >= 0.9) return 9;
  if (d >= 0.85) return 8;
  if (d >= 0.8) return 7;
  if (d >= 0.75) return 6;
  if (d >= 0.7) return 5;
  if (d >= 0.65) return 4;
  if (d >= 0.6) return 3;
  if (d >= 0.55) return 2;
  if (d >= 0.5) return 1;
  return 0;
}

// UI feedback based on points
function feedbackForPoints(points) {
  if (points >= 10) {
    return {
      label: "Excellent!",
      color: "#22c55e", // green
    };
  }
  if (points >= 8) {
    return {
      label: "Good",
      color: "#3b82f6", // blue
    };
  }
  if (points === 7) {
    return {
      label: "OK",
      color: "#eab308", // amber
    };
  }
  return {
    label: "Better luck next time",
    color: "#f97316", // orange
  };
}

export default function StudyScreen({
  onComplete,
  onScoreChange,
  orderVariant = "native",
}) {
  // ---- layout ----
  const SIDEBAR_W = 240;
  const [canvasSize, setCanvasSize] = useState({
    width: window.innerWidth,
    height: window.innerHeight,
  });
  useEffect(() => {
    const onResize = () =>
      setCanvasSize({
        width: window.innerWidth,
        height: window.innerHeight,
      });
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const CANVAS_W = canvasSize.width;
  const CANVAS_H = canvasSize.height;
  const STAGE_W = Math.max(0, CANVAS_W - SIDEBAR_W);
  const STAGE_H = CANVAS_H;

  // ---- plan & index ----
  const basePlan = PLAN;
  const total = basePlan.length;
  const baseFirstAIIndex = FIRST_AI_INDEX >= 0 ? FIRST_AI_INDEX : 0;

  // Apply randomisation: native vs reverse order of the AI clips
  const plan = React.useMemo(() => {
    const pre = basePlan.slice(0, baseFirstAIIndex);
    const aiPart = basePlan.slice(baseFirstAIIndex);

    if (orderVariant === "reverse") {
      return [...pre, ...aiPart.slice().reverse()];
    }
    return basePlan;
  }, [basePlan, baseFirstAIIndex, orderVariant]);

  const firstAIIndex = baseFirstAIIndex;

  // Game starts directly at first AI case
  const [idx, setIdx] = useState(firstAIIndex);
  const meta = plan[idx];
  const VIDEO_SRC = meta?.src || "";


  const totalAi = total - firstAIIndex;
  const currentIndex = idx - firstAIIndex + 1;
  const progressPct = Math.max(
    0,
    Math.min(100, Math.round((currentIndex / totalAi) * 100))
  );

  const isNaked = !meta?.ai; // for phase tagging
  const showAIButton = !!meta?.ai;
  const hasPostSurvey = !!meta?.post;

  const videoRef = useRef(null);
  const participantIdRef = useRef(getParticipantId());
  const annotStartRef = useRef(null);

  // ---- video/frame info ----
  const [bgImage, setBgImage] = useState(null);
  const [videoSize, setVideoSize] = useState({ vw: 0, vh: 0 });

  // ---- app state ----
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasFrozen, setHasFrozen] = useState(false);
  const [hasPlayed, setHasPlayed] = useState(false);
  const [completed, setCompleted] = useState(false);

  // ---- user sella annotation (VIDEO coords) ----
  const [vPoints, setVPoints] = useState([]);
  const [finished, setFinished] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  // ---- AI overlay (VIDEO coords) ----
  const [aiSellaVPoints, setAiSellaVPoints] = useState([]);
  const [aiShown, setAiShown] = useState(false);
  const [aiToggleCount, setAiToggleCount] = useState(0);
  const [aiToggledOnce, setAiToggledOnce] = useState(false);

  // ---- AI confidence ----
  const [aiConfidenceValue, setAIConfidenceValue] = useState(null);
  const aiConfidenceText =
    aiConfidenceValue != null ? `AI confidence: ${aiConfidenceValue}%` : null;

  // ---- AI tooltip (first AI video only) ----
  const [showAITooltip, setShowAITooltip] = useState(false);
  useEffect(() => {
    setShowAITooltip(idx === firstAIIndex && !!meta?.ai);
  }, [idx, firstAIIndex, meta?.ai]);

  // ---- Ground Truth (VIDEO coords) ----
  const [gtVPoints, setGtVPoints] = useState([]);

  // ---- attempts + timing matrices ----
  const [attemptIndex, setAttemptIndex] = useState(1);
  const [aiToggleMatrix, setAiToggleMatrix] = useState([[0, 0, 0]]);
  const makeEmptyTimeRow = useCallback(() => [[0, 0], [0, 0], [0, 0]], []);
  const [aiTimeMatrix, setAiTimeMatrix] = useState([makeEmptyTimeRow()]);
  const aiTimeMatrixRef = useRef(aiTimeMatrix);
  useEffect(() => {
    aiTimeMatrixRef.current = aiTimeMatrix;
  }, [aiTimeMatrix]);

  const segStartRef = useRef(null);
  const segKeyRef = useRef(null);
  const annotStartedRef = useRef(false);
  const lastSubmitTsRef = useRef(null);
  const [postDragMatrix, setPostDragMatrix] = useState([0]);
  const postDragSetsRef = useRef([new Set()]);

  // ---- batching & flow ----
  const [nextBusy, setNextBusy] = useState(false);
  const [nextLabel, setNextLabel] = useState("Next");
  const loggedIdxRef = useRef(new Set());
  const pendingDiceRef = useRef([]);
  const pendingPostRef = useRef([]);

  // post-video survey
  const [showPostSurvey, setShowPostSurvey] = useState(false);
  const [postSurveyValues, setPostSurveyValues] = useState({
    confidence: 4,
    reliability: 4,
    trust: 4,
  });
  const lastPostValuesRef = useRef({
    confidence: 4,
    reliability: 4,
    trust: 4,
  });
  const [postBusy, setPostBusy] = useState(false);

  // ---- blocks (AI-only index) ----
  const BLOCK_SIZE = Number(process.env.REACT_APP_BLOCK_SIZE || 2);
  const isEndOfBlock = (i) =>
    ((i + 1 - firstAIIndex) % BLOCK_SIZE === 0 && i >= firstAIIndex) ||
    i + 1 === total;

  // ---- env flags ----
  const SHOW_CONF_INFO = /^(1|true|yes|on)$/i.test(
    (process.env.REACT_APP_SHOW_CONFIDENCE_INFO || "").trim()
  );
  const REUSE_NAKED_FRAME = /^(1|true|yes|on)$/i.test(
    (process.env.REACT_APP_REUSE_NAKED_FRAME || "").trim()
  );

  // ---- map VIDEO -> STAGE ----
  const stagePoints = useMemo(() => {
    const { vw, vh } = videoSize;
    if (!vw || !vh) return [];
    const { dx, dy, dw, dh } = containRect(STAGE_W, STAGE_H, vw, vh);
    const flat = [];
    for (const [vx, vy] of vPoints)
      flat.push(dx + (vx * dw) / vw, dy + (vy * dh) / vh);
    return flat;
  }, [vPoints, STAGE_W, STAGE_H, videoSize]);

  // ---- AI -> STAGE ----
  const aiSellaStagePoints = useMemo(() => {
    const { vw, vh } = videoSize;
    if (!vw || !vh || aiSellaVPoints.length === 0) return [];
    const { dx, dy, dw, dh } = containRect(STAGE_W, STAGE_H, vw, vh);
    const flat = [];
    for (const [vx, vy] of aiSellaVPoints)
      flat.push(dx + (vx * dw) / vw, dy + (vy * dh) / vh);
    return flat;
  }, [aiSellaVPoints, STAGE_W, STAGE_H, videoSize]);

  // ---- GT -> STAGE (full) ----
  const gtPolyStagePoints = useMemo(() => {
    const { vw, vh } = videoSize;
    if (!vw || !vh || gtVPoints.length === 0) return [];
    const { dx, dy, dw, dh } = containRect(STAGE_W, STAGE_H, vw, vh);
    const flat = [];
    for (const [vx, vy] of gtVPoints)
      flat.push(dx + (vx * dw) / vw, dy + (vy * dh) / vh);
    return flat;
  }, [gtVPoints, STAGE_W, STAGE_H, videoSize]);

  const { vw, vh } = videoSize;
  const overlayMetrics = useMemo(
    () => computeOverlayMetrics(STAGE_W, STAGE_H, { vw, vh }),
    [STAGE_W, STAGE_H, vw, vh]
  );

  // --- GT feedback phase: flash 3x then solid ---
  const [showGtFeedback, setShowGtFeedback] = useState(false);
  const [gtFlashOn, setGtFlashOn] = useState(false);
  const flashToggleCountRef = useRef(0);

  // --- scoring state ---
  const [lastDiceScore, setLastDiceScore] = useState(null);
  const [lastPoints, setLastPoints] = useState(null);
  const [totalPoints, setTotalPoints] = useState(0);
  const [pendingAdvance, setPendingAdvance] = useState(false);

  // Position for "Expert Consultant Opinion" label near GT – to the side
  const gtLabelPos = useMemo(() => {
    if (!gtPolyStagePoints || gtPolyStagePoints.length < 4) return null;
    let minX = Infinity,
      maxX = -Infinity,
      minY = Infinity,
      maxY = -Infinity;
    for (let i = 0; i < gtPolyStagePoints.length; i += 2) {
      const x = gtPolyStagePoints[i];
      const y = gtPolyStagePoints[i + 1];
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    if (!isFinite(minX) || !isFinite(maxY)) return null;
    const cy = (minY + maxY) / 2;

    // Place label just to the RIGHT of the GT, with a bit of margin
    let x = maxX + 16;
    const maxLabelX = STAGE_W - 220; // leave some room so label isn't off-screen
    if (x > maxLabelX) x = maxLabelX;

    return { x, y: cy };
  }, [gtPolyStagePoints, STAGE_W]);

  // ---- reset attempts/matrices when frozen / new clip ----
  useEffect(() => {
    if (hasFrozen) {
      annotStartRef.current = performance.now();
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
  }, [hasFrozen, idx]);

  // ---- post-drag matrix length sync ----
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

  // ---- timing: closeRunningSegment ----
  const closeRunningSegment = useCallback((now = performance.now()) => {
    const key = segKeyRef.current;
    if (!key || segStartRef.current == null)
      return aiTimeMatrixRef.current;

    const elapsed = Math.max(1, Math.round(now - segStartRef.current));

    const [rowStr, phaseStr, aiStr] = key.split(":");
    const row = Math.max(0, parseInt(rowStr, 10) - 1);
    const phase = parseInt(phaseStr, 10);
    const ai = parseInt(aiStr, 10);

    const m = Array.isArray(aiTimeMatrixRef.current)
      ? aiTimeMatrixRef.current
      : [];
    const coercePair = (p) =>
      Array.isArray(p) && p.length === 2 ? [...p] : [0, 0];
    const coerceRow = (r) => {
      const row = Array.isArray(r) ? r : [];
      return [
        coercePair(row[0]),
        coercePair(row[1]),
        coercePair(row[2]),
      ];
    };
    const copy = m.map(coerceRow);

    if (copy.length === 0) copy.push([[0, 0], [0, 0], [0, 0]]);
    const targetRow = Math.min(
      Math.max(0, row),
      copy.length - 1
    );

    copy[targetRow][phase][ai] += elapsed;

    setAiTimeMatrix(copy);
    aiTimeMatrixRef.current = copy;

    segStartRef.current = null;
    segKeyRef.current = null;

    return copy;
  }, []);

  // ---- phase detection ----
  const phaseIndex = useCallback(() => {
    if (!hasFrozen || confirmed) return -1;
    if (!annotStartedRef.current) return 0;
    if (!finished) return 1;
    return 2;
  }, [hasFrozen, finished, confirmed]);

  // ---- state-driven timing (open/close segments) ----
  useEffect(() => {
    const p = phaseIndex();
    const desiredKey =
      p < 0
        ? null
        : `${attemptIndex}:${p}:${aiShown ? 1 : 0}`;
    const now = performance.now();

    if (segKeyRef.current !== desiredKey) {
      if (segKeyRef.current) {
        closeRunningSegment(now);
      }
      if (desiredKey) {
        segKeyRef.current = desiredKey;
        segStartRef.current = now;
      }
    }
  }, [
    attemptIndex,
    aiShown,
    hasFrozen,
    finished,
    confirmed,
    closeRunningSegment,
    phaseIndex,
  ]);

  useEffect(() => {
    if (confirmed) closeRunningSegment();
  }, [confirmed, closeRunningSegment]);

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

    const toStage = ([vx, vy]) => [
      dx + (vx * dw) / vw,
      dy + (vy * dh) / vh,
    ];

    const R = 18;
    let nearestIdx = -1;
    let nearestDD = Infinity;
    for (let i = 0; i < vPoints.length; i++) {
      const [sx, sy] = toStage(vPoints[i]);
      const dd =
        (p.x - sx) * (p.x - sx) +
        (p.y - sy) * (p.y - sy);
      if (dd < nearestDD) {
        nearestDD = dd;
        nearestIdx = i;
      }
    }

    if (nearestIdx >= 0 && nearestDD <= R * R) {
      if (nearestIdx === 0 && vPoints.length >= 3) {
        handleSubmit();
        return;
      }
      return;
    }

    const vx = (p.x - dx) * (vw / dw);
    const vy = (p.y - dy) * (vh / dh);

    if (!annotStartedRef.current) {
      annotStartedRef.current = true;
      const now = performance.now();
      if (segKeyRef.current) closeRunningSegment(now);
      segKeyRef.current = `${attemptIndex}:1:${aiShown ? 1 : 0}`;
      segStartRef.current = now;
    }

    setVPoints((prev) => [...prev, [vx, vy]]);
  };

  // ---- drag handles ----
  const updateVertex = useCallback(
    (index, vx, vy) => {
      setVPoints((prev) => {
        if (index < 0 || index >= prev.length) return prev;

        const before = prev[index];
        const moved =
          !before ||
          before[0] !== vx ||
          before[1] !== vy;

        const next = prev.slice();
        next[index] = [vx, vy];

        if (finished && moved) {
          const attempt0 = Math.max(0, (attemptIndex || 1) - 1);

          setPostDragMatrix((m) => {
            const arr = Array.isArray(m) ? m.slice() : [];
            while (arr.length <= attempt0) arr.push(0);

            const sets = postDragSetsRef.current || [];
            while (sets.length <= attempt0) sets.push(new Set());
            const seen = sets[attempt0];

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
    },
    [finished, attemptIndex]
  );

  // ---- attempt helpers ----
  const beginNewAttempt = useCallback(
    (started = false) => {
      setAiToggleMatrix((m) => [...m, [0, 0, 0]]);
      setAiTimeMatrix((m) => {
        const next = [...(m || []), makeEmptyTimeRow()];
        aiTimeMatrixRef.current = next;
        return next;
      });
      setAttemptIndex((i) => i + 1);
      annotStartedRef.current = started;
    },
    [makeEmptyTimeRow]
  );

  // ---- Reset ----
  const handleReset = () => {
    if (completed) return;

    const now = performance.now();

    if (finished) {
      closeRunningSegment(now);

      setVPoints([]);
      setFinished(false);
      setConfirmed(false);

      const nextAttempt = attemptIndex + 1;
      beginNewAttempt(false);

      segKeyRef.current = `${nextAttempt}:0:${aiShown ? 1 : 0}`;
      segStartRef.current = now;
    } else {
      annotStartedRef.current = false;

      closeRunningSegment(now);
      segKeyRef.current = `${attemptIndex}:0:${aiShown ? 1 : 0}`;
      segStartRef.current = now;

      setVPoints([]);
      setFinished(false);
      setConfirmed(false);
    }
  };

  // ---- Submit ----
  const handleSubmit = () => {
    if (completed) return;
    if (vPoints.length < 3) {
      alert("Please select at least 3 points.");
      return;
    }

    let pts = [...vPoints];
    (function stripNearFirstInteriorPoints() {
      if (pts.length < 2) return;
      const { vw, vh } = videoSize || {};
      if (!vw || !vh) return;
      const { dx, dy, dw, dh } = containRect(STAGE_W, STAGE_H, vw, vh);
      const [fx, fy] = pts[0];
      const sxF = dx + (fx * dw) / vw;
      const syF = dy + (fy * dh) / vh;
      const R = 18;
      pts = pts.filter((pt, i) => {
        if (i === 0) return true;
        const sx = dx + (pt[0] * dw) / vw;
        const sy = dy + (pt[1] * dh) / vh;
        const dd =
          (sx - sxF) * (sx - sxF) +
          (sy - syF) * (sy - syF);
        return dd > R * R;
      });
    })();

    setVPoints(pts);

    const now = performance.now();
    closeRunningSegment(now);
    segKeyRef.current = `${attemptIndex}:2:${aiShown ? 1 : 0}`;
    segStartRef.current = now;
    lastSubmitTsRef.current = now;

    setFinished(true);
    setConfirmed(false);
  };

  // ---- Backspace ----
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key !== "Backspace") return;

      const ae = document.activeElement;
      if (
        ae &&
        (ae.tagName === "INPUT" ||
          ae.tagName === "TEXTAREA" ||
          ae.isContentEditable)
      )
        return;

      if (!hasFrozen || completed) return;

      e.preventDefault();

      if (finished) {
        setFinished(false);
        setConfirmed(false);

        let nextLen = 0;
        setVPoints((prev) => {
          const next = prev.length ? prev.slice(0, -1) : prev;
          nextLen = next.length;
          return next;
        });
        beginNewAttempt(nextLen > 0);
      } else {
        setVPoints((prev) =>
          prev.length ? prev.slice(0, -1) : prev
        );
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () =>
      window.removeEventListener("keydown", onKeyDown);
  }, [hasFrozen, completed, finished, beginNewAttempt]);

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

    setAiShown(false);
    setAiToggleCount(0);
    setAiToggledOnce(false);
    setAiSellaVPoints([]);
    setGtVPoints([]);
    setAIConfidenceValue(null);

    setShowGtFeedback(false);
    setGtFlashOn(false);
    setPendingAdvance(false);
  };

  const baseId = (id) =>
    String(id || "").replace(/naked$/i, "").trim();
  const nakedFrameCacheRef = useRef(new Map());

  // preload corresponding naked frame
  const preloadNakedFrameForAI = useCallback(
    (metaToPreload) => {
      if (!metaToPreload || !metaToPreload.ai || !REUSE_NAKED_FRAME)
        return;

      const key = baseId(metaToPreload.id);
      if (!key) return;

      if (nakedFrameCacheRef.current.has(key)) return;

      const nakedMeta = plan.find(
        (p) => !p.ai && baseId(p.id) === key
      );
      if (!nakedMeta || !nakedMeta.src) return;

      const video = document.createElement("video");
      video.src = nakedMeta.src;
      video.muted = true;
      video.playsInline = true;
      video.preload = "auto";

      const cleanup = () => {
        video.removeAttribute("src");
        video.load();
      };

      const captureFrame = () => {
        try {
          const vw = video.videoWidth || STAGE_W;
          const vh = video.videoHeight || STAGE_H;
          if (!vw || !vh) return;

          const canvas = document.createElement("canvas");
          canvas.width = vw;
          canvas.height = vh;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(video, 0, 0, vw, vh);
          const url = canvas.toDataURL("image/png");

          const img = new window.Image();
          img.onload = () => {
            nakedFrameCacheRef.current.set(key, { img, vw, vh });
            cleanup();
          };
          img.src = url;
        } catch (e) {
          console.warn(
            "Failed to capture naked frame for",
            key,
            e
          );
          cleanup();
        }
      };

      const onLoaded = () => {
        try {
          if (
            Number.isFinite(video.duration) &&
            video.duration > 0.2
          ) {
            const target = Math.max(
              0,
              video.duration - 0.1
            );
            const onSeeked = () => {
              video.removeEventListener("seeked", onSeeked);
              captureFrame();
            };
            video.addEventListener("seeked", onSeeked);
            video.currentTime = target;
          } else {
            captureFrame();
          }
        } catch {
          captureFrame();
        }
      };

      video.addEventListener("loadeddata", onLoaded, {
        once: true,
      });
      video.load();
    },
    [plan, STAGE_W, STAGE_H, REUSE_NAKED_FRAME]
  );

  useEffect(() => {
    if (meta && meta.ai) {
      preloadNakedFrameForAI(meta);
    }
  }, [meta, preloadNakedFrameForAI]);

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
                setAIConfidenceValue(
                  Number.isFinite(conf)
                    ? Math.max(
                        0,
                        Math.min(100, Math.round(conf))
                      )
                    : null
                );
              } catch (e) {
                console.warn("AI overlay/confidence load failed:", e);
                setAiSellaVPoints([]);
                setAIConfidenceValue(null);
              }
            })();

            (async () => {
              try {
                const gtRing = await getGroundTruthScaled(
                  meta.id,
                  vw,
                  vh
                );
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
              nakedFrameCacheRef.current.set(key, {
                img: cachedImg,
                vw,
                vh,
              });
            };
          } catch (e) {
            console.warn("Could not cache naked frame:", e);
          }
        }

        (async () => {
          try {
            if (!isNaked) {
              const aiRing = await getAIPolysScaled(
                meta.id,
                vw,
                vh
              );
              setAiSellaVPoints(
                Array.isArray(aiRing) ? aiRing : []
              );
              const conf = await getAIConfidence(meta.id);
              setAIConfidenceValue(
                Number.isFinite(conf)
                  ? Math.max(
                      0,
                      Math.min(100, Math.round(conf))
                    )
                  : null
              );
            } else {
              const aiIdForDice = baseId(meta.id);
              const aiRingHidden =
                await getAIPolysScaled(
                  aiIdForDice,
                  vw,
                  vh
                );
              setAiSellaVPoints(
                Array.isArray(aiRingHidden)
                  ? aiRingHidden
                  : []
              );
              setAIConfidenceValue(null);
            }
          } catch (e) {
            console.warn(
              "AI overlay load (incl. hidden for naked) failed:",
              e
            );
            setAiSellaVPoints([]);
            setAIConfidenceValue(null);
          }
        })();

        (async () => {
          try {
            const gtRing = await getGroundTruthScaled(
              meta.id,
              vw,
              vh
            );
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
      v.addEventListener("loadeddata", onLoaded, {
        once: true,
      });
      return () =>
        v.removeEventListener("loadeddata", onLoaded);
    }
  }, [isPlaying, idx]);

  const advanceTo = useCallback(
    (nextIdx) => {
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

      setAiShown(false);
      setAiToggleCount(0);
      setAiToggledOnce(false);
      setAiSellaVPoints([]);
      setGtVPoints([]);
      setAIConfidenceValue(null);

      annotStartRef.current = null;
      segStartRef.current = null;
      segKeyRef.current = null;

      setShowGtFeedback(false);
      setGtFlashOn(false);
      setPendingAdvance(false);
    },
    []
  );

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
          overlayMetrics.dx +
            overlayMetrics.dw -
            overlayMetrics.width -
            overlayMetrics.pad
        ),
        top: overlayMetrics.top,
        zIndex: 20,
        background: "rgba(51,51,51,0.9)",
        color: "#fff",
        padding: `${Math.max(
          10,
          Math.round(overlayMetrics.pad * 1.2)
        )}px ${Math.round(
          overlayMetrics.pad * 1.4
        )}px`,
        borderRadius: 10,
        width: overlayMetrics.width,
        maxWidth: Math.min(
          overlayMetrics.width,
          Math.max(
            180,
            Math.floor(
              STAGE_W -
                overlayMetrics.left -
                overlayMetrics.outerGutter
            )
          )
        ),
        fontSize: overlayMetrics.fontSize,
        lineHeight: overlayMetrics.lineHeight,
        textAlign: "left",
        pointerEvents: "none",
        boxShadow: "0 8px 20px rgba(0,0,0,0.25)",
        backdropFilter: "blur(4px)",
      }
    : { display: "none" };

  // During GT feedback we only want Next active (not reset/submit/AI),
  // so we don't lock the whole sidebar on showGtFeedback
  const sidebarLocked =
    !hasPlayed || completed || showPostSurvey;

  // ---- AI toggle ----
  const toggleAIWithTiming = () => {
    if (!showAIButton) return;
    setShowAITooltip(false);
    setAiShown((prev) => {
      const next = !prev;

      if (hasFrozen) {
        const row = attemptIndex - 1;
        let col = null;
        if (!annotStartedRef.current) col = 0;
        else if (!finished) col = 1;
        else if (!confirmed) col = 2;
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
      if (next && vPoints.length >= 2)
        setAiToggledOnce(true);
      return next;
    });
  };

  // ---- Next: compute Dice, log, start GT feedback (flash 3x then solid)
  // OR, if GT feedback already showing, skip straight to post-survey/next case
  const handleNext = async () => {
    if (completed || nextBusy) return;

    // If feedback already showing: treat this as "go to post-trust survey / next"
    if (showGtFeedback) {
      setPendingAdvance(false);
      setShowGtFeedback(false);

      if (hasPostSurvey) {
        setPostSurveyValues({
          ...lastPostValuesRef.current,
        });
        setShowPostSurvey(true);
      } else {
        if (idx + 1 < total) {
          advanceTo(idx + 1);
        } else {
          setCompleted(true);
          onComplete?.();
        }
      }
      return;
    }

    // Normal path: first click, compute Dice & show feedback
    setNextBusy(true);

    try {
      const now = performance.now();

      if (finished && !confirmed && segKeyRef.current == null) {
        const start = lastSubmitTsRef.current ?? now - 1;
        segKeyRef.current = `${attemptIndex}:2:${aiShown ? 1 : 0}`;
        segStartRef.current = start;
      }

      const matrixNow = closeRunningSegment(now);

      const computeTotals = (M) => {
        let total = 0,
          aiOn = 0;
        for (const raw of M || []) {
          const row = Array.isArray(raw) ? raw : [];
          const pre = Array.isArray(row[0])
            ? row[0]
            : [0, 0];
          const during = Array.isArray(row[1])
            ? row[1]
            : [0, 0];
          const post = Array.isArray(row[2])
            ? row[2]
            : [0, 0];
          total +=
            pre[0] +
            pre[1] +
            during[0] +
            during[1] +
            post[0] +
            post[1];
          aiOn +=
            pre[1] + during[1] + post[1];
        }
        return { total, aiOn };
      };
      const {
        total: annotTotalMsNow,
        aiOn: annotAiOnMsNow,
      } = computeTotals(matrixNow);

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

      const userRing = (() => {
        const r = [...vPoints];
        const [fx, fy] = r[0];
        const [lx, ly] = r[r.length - 1];
        if (fx !== lx || fy !== ly)
          r.push([fx, fy]);
        return r;
      })();

      // Dice vs GT
      let dice_vs_gt = null;
      if (gtVPoints.length >= 3) {
        const gtRing = (() => {
          const r = [...gtVPoints];
          const [gx, gy] = r[0];
          const [hx, hy] = r[r.length - 1];
          if (gx !== hx || gy !== hy)
            r.push([gx, gy]);
          return r;
        })();
        if (gtRing.length >= 4) {
          const userPoly = [userRing];
          const gtPoly = [gtRing];
          const interGT =
            martinez.intersection(
              userPoly,
              gtPoly
            ) || null;
          const interGTarea = geomArea(interGT);
          const userArea = geomArea(userPoly);
          const gtArea = geomArea(gtPoly);
          const denomGT = userArea + gtArea;
          if (denomGT > 0)
            dice_vs_gt =
              (2 * interGTarea) / denomGT;
        }
      }

      // Dice vs AI
      let dice_ai = null;
      let aiRing = [];
      if (aiSellaVPoints.length >= 3) {
        const r = [...aiSellaVPoints];
        const [ax, ay] = r[0];
        const [bx, by] = r[r.length - 1];
        if (ax !== bx || ay !== by)
          r.push([ax, ay]);
        aiRing = r;
        if (aiRing.length >= 4) {
          const userPoly = [userRing];
          const aiPoly = [aiRing];
          const inter =
            martinez.intersection(
              userPoly,
              aiPoly
            ) || null;
          const interArea = geomArea(inter);
          const userArea = geomArea(userPoly);
          const aiArea = geomArea(aiPoly);
          const denom = userArea + aiArea;
          if (denom > 0)
            dice_ai =
              (2 * interArea) / denom;
        }
      }

      const participant_id = participantIdRef.current;
      const video_id = meta.id;
      const phase = isNaked ? "naked" : "ai";
      const base_id = baseId(video_id);
      const { vw, vh } = videoSize;
      const user_norm = toNorm(userRing, vw, vh);
      const ai_norm = aiRing.length
        ? toNorm(aiRing, vw, vh)
        : null;
      const gt_norm = gtVPoints.length
        ? toNorm(gtVPoints, vw, vh)
        : null;

      pendingDiceRef.current.push({
        participant_id,
        video_id,
        base_id,
        phase,
        schema_version: "coords-1.0",
        coord_space: "video_norm",
        video_w: vw,
        video_h: vh,
        user_poly_norm: user_norm,
        ai_poly_norm: ai_norm,
        gt_poly_norm: gt_norm,
        user_poly_px: userRing,
        ai_poly_px: aiRing.length
          ? aiRing
          : null,
        gt_poly_px: gtVPoints.length
          ? gtVPoints
          : null,
        dice_score: dice_ai,
        ai_toggle_count: isNaked ? 0 : aiToggleCount,
        ai_toggled_once: isNaked
          ? false
          : aiToggledOnce,
        ai_toggle_matrix: isNaked
          ? []
          : aiToggleMatrix,
        ai_attempt_count: aiToggleMatrix.length,
        post_drag_matrix: postDragMatrix,
        ai_time_matrix: matrixNow,
        dice_vs_gt,
        annotation_ms_total: Math.max(
          0,
          Math.round(annotTotalMsNow)
        ),
        annotation_ms_ai_on: Math.max(
          0,
          Math.round(annotAiOnMsNow)
        ),
        order_variant: orderVariant,
      });

      loggedIdxRef.current.add(idx);
      setConfirmed(true);

      // --- GAME: scoring + GT feedback (flash 3x then solid) ---
      const diceForScore = dice_vs_gt ?? dice_ai ?? 0;
      const pts = scoreFromDice(diceForScore);

      setLastDiceScore(diceForScore);
      setLastPoints(pts);
      setTotalPoints((prev) => {
        const next = prev + pts;
        if (onScoreChange) onScoreChange(next);
        return next;
      });

      setShowGtFeedback(true);
      setPendingAdvance(true);
      flashToggleCountRef.current = 0;
      setGtFlashOn(true);
    } catch (err) {
      console.error(err);
      alert("Error computing Dice.");
    } finally {
      setNextBusy(false);
    }
  };

  // Flash GT line 3 times (on/off) then leave it solid – slower flash
  useEffect(() => {
    if (!showGtFeedback) return;

    flashToggleCountRef.current = 0;
    setGtFlashOn(true);

    const interval = setInterval(() => {
      flashToggleCountRef.current += 1;

      setGtFlashOn((prev) => {
        const next = !prev;

        // 6 toggles at 400ms ≈ 2.4s of flashing, then solid ON
        if (flashToggleCountRef.current >= 6) {
          clearInterval(interval);
          return true; // settle solid ON
        }

        return next;
      });
    }, 400); // slower flash

    return () => clearInterval(interval);
  }, [showGtFeedback]);

  // After GT feedback starts, keep GT + badge visible for 5s, then show survey / advance


  // ---- post-video survey (unchanged, still does block flushing) ----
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
          await logBatchToSheet({
            dice_rows,
            post_rows,
          });
          pendingDiceRef.current = [];
          pendingPostRef.current = [];
        } catch (err) {
          console.warn(
            "Batch send failed (AI block), keeping in memory:",
            err
          );
        } finally {
          setNextLabel("Next");
        }
      }
    } catch (e) {
      console.warn(
        "Post-video survey logging failed (continuing):",
        e
      );
    } finally {
      setPostBusy(false);
    }
    lastPostValuesRef.current = {
      ...postSurveyValues,
    };
    setShowPostSurvey(false);
    if (idx + 1 < total) advanceTo(idx + 1);
    else {
      setCompleted(true);
      onComplete?.();
    }
  };

  // ---- DEV skip ----
  useEffect(() => {
    if (!DEV_SKIP) return;
    const onKeyDown = (e) => {
      if (!e.altKey || !e.shiftKey) return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        if (idx + 1 < total) advanceTo(idx + 1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (idx - 1 >= firstAIIndex)
          advanceTo(idx - 1);
      } else if (e.key.toLowerCase() === "f") {
        e.preventDefault();
        onVideoEnded();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () =>
      window.removeEventListener("keydown", onKeyDown);
  }, [idx, total, advanceTo, onVideoEnded, firstAIIndex]);

  return (
    <>
      <Sidebar
        sidebarWidth={SIDEBAR_W}
        progressPct={progressPct}
        currentIndex={currentIndex}
        total={totalAi}
        nextLabel={nextLabel}
        showAIButton={showAIButton}
        logoSrc={
          process.env.REACT_APP_LOGO_SRC ||
          "/Images/ucllogo.png"
        }
        showAITooltip={showAIButton && showAITooltip}
        onDismissAITooltip={() =>
          setShowAITooltip(false)
        }
        disabled={{
          reset:
            sidebarLocked ||
            showGtFeedback ||
            vPoints.length === 0,
          submit:
            sidebarLocked ||
            showGtFeedback ||
            !hasFrozen ||
            isPlaying ||
            (vPoints.length < 3 ||
              finished),
          // Next:
          // - disabled if sidebar is locked or busy
          // - disabled before they've finished annotation
          // - BUT still enabled during GT feedback so they can go to survey
          next:
            sidebarLocked ||
            nextBusy ||
            (!finished && !showGtFeedback),
          ai:
            sidebarLocked ||
            showGtFeedback ||
            isPlaying ||
            !showAIButton,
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
          // GT visible only during feedback and when flash is "on"
          gtPolyPoints={
            hasFrozen && showGtFeedback && gtFlashOn
              ? gtPolyStagePoints
              : []
          }
          points={stagePoints}
          finished={finished}
          confirmed={confirmed}
          showAIConfidence={
            SHOW_CONF_INFO &&
            showAIButton &&
            aiShown
          }
          aiConfidenceText={
            SHOW_CONF_INFO &&
            showAIButton &&
            aiShown
              ? aiConfidenceText
              : null
          }
          aiConfidenceValue={
            SHOW_CONF_INFO &&
            showAIButton &&
            aiShown
              ? aiConfidenceValue
              : null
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
              alert(
                "Video failed to load/play."
              );
            }}
          />
        )}

        {!hasPlayed && (
          <ReadyOverlay onReady={handleReady} />
        )}

        <InstructionOverlay
          showPrimary={
            hasFrozen &&
            !finished &&
            !showGtFeedback
          }
          showConfirm={
            finished &&
            !confirmed &&
            !showGtFeedback
          }
          primaryContent={
            <>
              Please click on the
              image to outline the{" "}
              <span
                style={{ color: "#60a5fa" }}
              >
                sella
              </span>
              , then click{" "}
              <strong>Submit</strong>{" "}
              when you&apos;re happy.
            </>
          }
          confirmContent={
            <>
              Are you happy with your
              annotation? If so, please
              click <strong>Next</strong>.
            </>
          }
          style={overlayStyle}
        />

        {/* Big white badge at top during GT feedback */}
        {showGtFeedback && lastPoints != null && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              alignItems: "flex-start",
              justifyContent: "center",
              pointerEvents: "none",
              zIndex: 40,
              paddingTop: 24,
            }}
          >
            {(() => {
              const { label, color } =
                feedbackForPoints(lastPoints);
              const pointsText = `+${lastPoints} point${
                lastPoints === 1 ? "" : "s"
              }`;
              return (
                <div
                  style={{
                    pointerEvents: "none",
                    padding: "14px 26px",
                    borderRadius: 999,
                    background: "#ffffff",
                    border: `3px solid ${color}`,
                    color: "#111827",
                    fontSize: 20,
                    fontWeight: 800,
                    boxShadow:
                      "0 18px 48px rgba(0,0,0,0.35)",
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                    letterSpacing: 0.4,
                  }}
                >
                  <span
                    style={{
                      display: "inline-flex",
                      width: 14,
                      height: 14,
                      borderRadius: "999px",
                      background: color,
                      boxShadow: `0 0 10px ${color}`,
                    }}
                  />
                  <div
                    style={{
                      textAlign: "left",
                    }}
                  >
                    <div>{label}</div>
                    <div
                      style={{
                        fontSize: 15,
                        fontWeight: 700,
                        color,
                      }}
                    >
                      {pointsText}
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* Label + arrow pointing to GT: "Expert Consultant Opinion" */}
        {hasFrozen &&
          showGtFeedback &&
          gtFlashOn &&
          gtLabelPos && (
            <div
              style={{
                position: "absolute",
                left: gtLabelPos.x,
                top: gtLabelPos.y,
                transform: "translateY(-50%)",
                display: "flex",
                alignItems: "center",
                gap: 8,
                padding: "6px 10px",
                borderRadius: 999,
                background: "rgba(0,0,0,0.75)",
                color: "#fff",
                fontSize: 12,
                fontWeight: 600,
                pointerEvents: "none",
                zIndex: 38,
              }}
            >
              {/* Arrow pointing LEFT towards GT */}
              <span
                style={{
                  width: 0,
                  height: 0,
                  borderTop: "6px solid transparent",
                  borderBottom: "6px solid transparent",
                  borderLeft: "10px solid #22c55e",
                }}
              />
              <span>Expert Consultant Opinion</span>
            </div>
          )}

        {showPostSurvey && (
          <PostVideoSurveyOverlay
            values={postSurveyValues}
            setValues={setPostSurveyValues}
            busy={postBusy}
            onSubmit={
              handlePostSurveySubmit
            }
            lastValues={
              lastPostValuesRef.current
            }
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
              background:
                "rgba(17,17,17,0.9)",
              border: "1px solid #333",
              borderRadius: 8,
              color: "#fff",
              fontSize: 12,
              boxShadow:
                "0 6px 18px rgba(0,0,0,.35)",
            }}
          >
            <strong
              style={{ opacity: 0.85 }}
            >
              DEV
            </strong>
            <button
              onClick={() =>
                idx - 1 >=
                  firstAIIndex &&
                advanceTo(idx - 1)
              }
              style={{
                padding: "4px 8px",
                cursor: "pointer",
              }}
            >
              ◀ Prev
            </button>
            <button
              onClick={() =>
                idx + 1 < total &&
                advanceTo(idx + 1)
              }
              style={{
                padding: "4px 8px",
                cursor: "pointer",
              }}
            >
              Next ▶
            </button>
            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              Jump:
              <input
                type="number"
                min={firstAIIndex}
                max={total - 1}
                value={idx}
                onChange={(e) => {
                  const n = Math.max(
                    firstAIIndex,
                    Math.min(
                      total - 1,
                      Number(
                        e.target.value
                      ) || firstAIIndex
                    )
                  );
                  if (n !== idx)
                    advanceTo(n);
                }}
                style={{
                  width: 72,
                  padding:
                    "4px 6px",
                  background:
                    "#0b0b0b",
                  border:
                    "1px solid #444",
                  color: "#fff",
                  borderRadius: 6,
                }}
              />
            </label>
            <button
              title="Instantly freeze this video"
              onClick={() => onVideoEnded()}
              style={{
                padding: "4px 8px",
                cursor: "pointer",
              }}
            >
              Freeze
            </button>
            <button
              title="Play clip"
              onClick={() => {
                setIsPlaying(true);
                setHasPlayed(true);
              }}
              style={{
                padding: "4px 8px",
                cursor: "pointer",
              }}
            >
              Play
            </button>
            <button
              title="Open post-video survey (AI blocks)"
              onClick={() =>
                setShowPostSurvey(true)
              }
              style={{
                padding: "4px 8px",
                cursor: "pointer",
              }}
            >
              Survey
            </button>
          </div>
        )}
      </div>
    </>
  );
}
