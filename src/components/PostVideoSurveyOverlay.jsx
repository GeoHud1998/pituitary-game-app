// src/components/PostVideoSurveyOverlay.jsx
import React, { useRef, useCallback, useState } from "react";

/** Accessible, Windows-friendly, discrete slider (1..7) with prominent pulse → solid on interact */
function A11ySlider({
  id,
  value,
  onChange,
  min = 1,
  max = 7,
  step = 1,
  disabled = false,
  pulsing = false,            // grey knob + blue halo pulse
  onFirstInteract = () => {}, // fired once on first interaction
}) {
  const trackRef = useRef(null);
  const draggingRef = useRef(false);
  const interactedRef = useRef(false);

  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  const toPct = (v) => ((v - min) / (max - min)) * 100;

  const markInteracted = useCallback(() => {
    if (!interactedRef.current) {
      interactedRef.current = true;
      onFirstInteract?.();
    }
  }, [onFirstInteract]);

  const valueFromClientX = useCallback(
    (clientX) => {
      const rect = trackRef.current.getBoundingClientRect();
      const x = clamp(clientX - rect.left, 0, rect.width);
      const raw = min + (x / rect.width) * (max - min);
      const snapped = Math.round(raw / step) * step;
      return clamp(snapped, min, max);
    },
    [min, max, step]
  );

  const commit = useCallback(
    (val) => {
      if (disabled) return;
      if (val !== value) onChange(val);
    },
    [onChange, value, disabled]
  );

  const onPointerDown = (e) => {
    if (disabled) return;
    draggingRef.current = true;
    try { trackRef.current.setPointerCapture(e.pointerId); } catch {}
    markInteracted();
    commit(valueFromClientX(e.clientX));
  };
  const onPointerMove = (e) => {
    if (!draggingRef.current || disabled) return;
    commit(valueFromClientX(e.clientX));
  };
  const onPointerUp = (e) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    try { trackRef.current.releasePointerCapture(e.pointerId); } catch {}
  };
  const onClickTrack = (e) => {
    if (disabled) return;
    markInteracted();
    commit(valueFromClientX(e.clientX));
  };
  const onKeyDown = (e) => {
    if (disabled) return;
    let next = value;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") next = clamp(value + step, min, max);
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") next = clamp(value - step, min, max);
    else if (e.key === "Home") next = min;
    else if (e.key === "End") next = max;
    else return;
    e.preventDefault();
    markInteracted();
    commit(next);
  };

  const pct = toPct(value);

  // ticks 1..7
  const marks = [];
  for (let i = min; i <= max; i += step) {
    const left = ((i - min) / (max - min)) * 100;
    marks.push(
      <div
        key={i}
        style={{
          position: "absolute",
          left: `calc(${left}% - 1px)`,
          top: 12,
          width: 2,
          height: 10,
          background: "rgba(255,255,255,.45)",
          borderRadius: 1,
        }}
      />
    );
  }

  // Styles
  const thumbBase = {
    position: "absolute",
    top: 8,
    left: `calc(${pct}% - 14px)`,
    width: 28,
    height: 28,
    borderRadius: "50%",
    display: "grid",
    placeItems: "center",
    outline: "none",
    border: "2px solid #1f2937",
    boxShadow: "0 2px 6px rgba(0,0,0,.3)",
    transition:
      "background 180ms ease, transform 180ms ease, box-shadow 180ms ease, border-color 180ms ease, opacity 180ms ease",
    zIndex: 2,        // sit above the halo & track
    opacity: 1,       // fully opaque
  };

  const thumbStyle = pulsing && !disabled
    ? {
        ...thumbBase,
        background: "#9ca3af",   // grey while pulsing
        transform: "scale(1.02)",
        color: "#111",
        borderColor: "#374151",
      }
    : {
        ...thumbBase,
        background: "#3b82f6",   // SOLID BLUE after interaction
        borderColor: "#1e40af",
        color: "#fff",
        transform: "scale(1)",
        boxShadow: "0 4px 10px rgba(30,64,175,.35)",
      };


  return (
    <div style={{ width: "100%" }}>
      {/* Pulse halo keyframes */}
      <style>{`
        @keyframes haloPulseStrong {
          0%   { box-shadow: 0 0 0 0 rgba(59,130,246,0.45); opacity: 1; transform: scale(1); }
          40%  { box-shadow: 0 0 0 16px rgba(59,130,246,0.18); opacity: 1; transform: scale(1.06); }
          100% { box-shadow: 0 0 0 0 rgba(59,130,246,0.0); opacity: 1; transform: scale(1); }
        }
      `}</style>

      <div
        ref={trackRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onClick={onClickTrack}
        style={{
          position: "relative",
          height: 36,
          userSelect: "none",
          touchAction: "none",
          cursor: disabled ? "not-allowed" : "pointer",
        }}
        aria-hidden
      >
        {/* Track */}
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: 16,
            height: 6,
            background: "linear-gradient(90deg, #2b2b2b, #3b3b3b)",
            borderRadius: 999,
            outline: "1px solid rgba(255,255,255,0.06)",
          }}
        />
        {/* Filled */}
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 16,
            height: 6,
            width: `${pct}%`,
            background: "#69a7ff",
            borderRadius: 999,
            opacity: pulsing ? 0.75 : 1, // hint while pulsing
            transition: "opacity 180ms ease",
          }}
        />
        {/* Marks */}
        {marks}

        {/* Pulse halo (under the thumb) */}
        {pulsing && !disabled && (
          <div
            style={{
              position: "absolute",
              top: 8,
              left: `calc(${pct}% - 14px)`,
              width: 28,
              height: 28,
              borderRadius: "50%",
              animation: "haloPulseStrong 1.15s ease-in-out infinite",
              pointerEvents: "none", // never intercept pointer
              zIndex: 1,             // below the thumb
            }}
          />
        )}


        {/* Thumb */}
        <div
          id={id}
          role="slider"
          tabIndex={disabled ? -1 : 0}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={value}
          aria-disabled={disabled || undefined}
          onKeyDown={onKeyDown}
          style={thumbStyle}                // <-- use the explicit, solid style
        >
          <span style={{ fontSize: 12, fontWeight: 800 }}>{value}</span>
        </div>
      </div>

      {/* Legend */}
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6, fontSize: 12, color: "#ddd" }}>
        <span>1</span><span>2</span><span>3</span><span>4</span><span>5</span><span>6</span><span>7</span>
      </div>
    </div>
  );
}

export default function PostVideoSurveyOverlay({
  values,
  setValues,
  busy = false,
  onSubmit,
}) {
      

  // Sliders start pulsing; stop pulsing per slider on first interaction
  const [touched, setTouched] = useState({
    confidence: false,
    reliability: false,
    trust: false,
  });

  
  const [showNudge, setShowNudge] = React.useState(false);
  const [nudgeKey, setNudgeKey] = React.useState(0);
  const nudgeTimerRef = React.useRef(null);
  

  const allTouched = touched.confidence && touched.reliability && touched.trust;

  const canSubmit =
    values.confidence != null &&
    values.reliability != null &&
    values.trust != null && allTouched &&
    !busy;



  const wrapStyle = {
    position: "absolute",
    inset: 0,
    zIndex: 30,
    background: "rgba(0,0,0,0.6)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
  };

  const cardStyle = {
    width: "min(720px, 90vw)",
    background: "#111",
    color: "#fff",
    borderRadius: 12,
    boxShadow: "0 10px 30px rgba(0,0,0,0.4)",
    padding: "24px 28px",
    display: "flex",
    flexDirection: "column",
    gap: 18,
  };

  const titleStyle = { fontSize: 24, fontWeight: 700, textAlign: "center" };
  const subtitleStyle = {
    fontSize: 14,
    color: "#ccc",
    textAlign: "center",
    marginTop: -8,
    marginBottom: 8,
  };

  const rowStyle = { display: "flex", flexDirection: "column", gap: 8 };
  const labelStyle = { fontSize: 16, fontWeight: 600 };


  const setField = (k) => (v) => setValues((s) => ({ ...s, [k]: v }));
  const markTouched = (k) => () => {
    setTouched((t) => {
      if (t[k]) return t;
      return { ...t, [k]: true };
    });
    // hide nudge when they interact
    if (showNudge) {
      setShowNudge(false);
      if (nudgeTimerRef.current) clearTimeout(nudgeTimerRef.current);
    }
  };

  const handleSubmitClick = () => {
    if (!canSubmit) {
      setShowNudge(false);                // reset visibility to restart animation cleanly
      // next tick: show again and bump key so animation restarts
      requestAnimationFrame(() => {
        setNudgeKey((k) => k + 1);        // ← NEW: forces new key
        setShowNudge(true);
        if (nudgeTimerRef.current) clearTimeout(nudgeTimerRef.current);
        nudgeTimerRef.current = setTimeout(() => setShowNudge(false), 2000);
      });
      return;
    }
    onSubmit?.();
  };


  React.useEffect(() => {
    setTouched({ confidence: false, reliability: false, trust: false });
  }, []); // runs when the overlay mounts
    
  React.useEffect(() => () => {
    if (nudgeTimerRef.current) clearTimeout(nudgeTimerRef.current);
  }, []);
  
  return (
    <div style={wrapStyle}>
      <div style={cardStyle} onClick={(e) => e.stopPropagation()}>
        <div style={titleStyle}>How much do you agree with the following?</div>
        <div style={subtitleStyle}>
          Use the sliders (1 = Not at all, 7 = Extremely).
        </div>

        {/* Confidence */}
        <div style={rowStyle}>
          <div style={labelStyle}>I am confident in the AI assistant</div>
          <A11ySlider
            id="pv_conf"
            value={values.confidence ?? 4}
            onChange={setField("confidence")}
            disabled={busy}
            pulsing={!touched.confidence}
            onFirstInteract={markTouched("confidence")}
          />
        </div>

        {/* Reliability */}
        <div style={rowStyle}>
          <div style={labelStyle}>The AI assistant is reliable</div>
          <A11ySlider
            id="pv_rel"
            value={values.reliability ?? 4}
            onChange={setField("reliability")}
            disabled={busy}
            pulsing={!touched.reliability}
            onFirstInteract={markTouched("reliability")}
          />
        </div>

        {/* Trust */}
        <div style={rowStyle}>
          <div style={labelStyle}>I can trust the AI assistant</div>
          <A11ySlider
            id="pv_trust"
            value={values.trust ?? 4}
            onChange={setField("trust")}
            disabled={busy}
            pulsing={!touched.trust}
            onFirstInteract={markTouched("trust")}
          />
        </div>


        
        <div style={{ position: "relative", display: "flex", justifyContent: "center", marginTop: 8 }}>
          <style>{`
            @keyframes nudgeFade {
              0% { opacity: 0; transform: translateY(6px); }
              12% { opacity: 1; transform: translateY(0); }
              88% { opacity: 1; }
              100% { opacity: 0; transform: translateY(-4px); }
            }
          `}</style>

          <button
            style={{
              background: !canSubmit ? "#556" : "#69a7ff",
              color: !canSubmit ? "#999" : "#000",
              border: "1px solid #99ccff",
              borderRadius: 8,
              padding: "10px 18px",
              fontSize: 16,
              cursor: !canSubmit ? "pointer" : "pointer", // allow clicks to retrigger
              minWidth: 140,
            }}
            disabled={busy}              // only disable while saving; allow clicks to show nudge
            onClick={handleSubmitClick}
            aria-busy={busy}
          >
            {busy ? "Saving…" : "Next"}
          </button>

          {showNudge && (
            <div
              key={nudgeKey}  // ← NEW: re-mounts to restart the animation each time
              role="status"
              aria-live="polite"
              style={{
                position: "absolute",
                bottom: "calc(100% + 8px)",
                background: "rgba(59,130,246,0.15)",
                border: "1px solid rgba(59,130,246,0.45)",
                color: "#dbeafe",
                padding: "8px 10px",
                borderRadius: 8,
                fontSize: 13,
                maxWidth: 320,
                textAlign: "center",
                animation: "nudgeFade 1.7s ease forwards",
                boxShadow: "0 6px 20px rgba(0,0,0,.25)",
              }}
            >
              Please adjust <strong>all three</strong> sliders before continuing.
            </div>
          )}
        </div>



      </div>
    </div>
  );
}

