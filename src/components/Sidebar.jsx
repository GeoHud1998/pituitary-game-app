// src/components/Sidebar.jsx
import React from "react";

/**
 * Props
 * - sidebarWidth
 * - progressPct, currentIndex, total
 * - disabled: { reset, submit, next, ai }
 * - actions: { reset, submit, next, toggleAI }
 * - aiShown
 * - showAIButton (hide in "naked" block)
 * - showAITooltip (show one-time yellow bubble near AI toggle)
 * - onDismissAITooltip () => void
 * - nextLabel (custom text for Next button, e.g. "Saving…")
 * - logoSrc?: string
 * - title?: string
 * - subtitle?: string
 */
export default function Sidebar({
  sidebarWidth = 260,
  progressPct = 0,
  currentIndex = 1,
  total = 1,
  disabled = { reset: true, submit: true, next: true, ai: true },
  actions = { reset: () => {}, submit: () => {}, next: () => {}, toggleAI: () => {} },
  aiShown = false,
  showAIButton = true,
  showAITooltip = false,
  onDismissAITooltip = () => {},
  nextLabel = "Next",
  logoSrc,
  title = "AI Trust Study",
  subtitle = "UCL",
}) {
  const pct = Math.max(0, Math.min(100, Number(progressPct) || 0));

  const Btn = ({ children, onClick, isDisabled, tone = "neutral", title }) => {
    const tones = {
      neutral: { bg: "#181a1f", border: "#2a2f37" },
      primary: { bg: "#2563eb", border: "#1e40af" },
      subtle:  { bg: "#0f1115", border: "#232834" },
    };
    const t = tones[tone] || tones.neutral;
    const bg = isDisabled ? "#0f1115" : t.bg;
    const bdr = isDisabled ? "#1f2430" : t.border;

    return (
      <button
        onClick={onClick}
        disabled={!!isDisabled}
        title={title}
        style={{
          width: "100%",
          padding: "12px 14px",
          borderRadius: 12,
          border: `1px solid ${bdr}`,
          background: bg,
          color: isDisabled ? "#7d8590" : "#e6e9ef",
          cursor: isDisabled ? "not-allowed" : "pointer",
          fontWeight: 700,
          fontSize: 14,
          transition: "transform .04s ease",
        }}
        onMouseDown={(e) => !isDisabled && (e.currentTarget.style.transform = "translateY(1px)")}
        onMouseUp={(e) => (e.currentTarget.style.transform = "translateY(0)")}
        onMouseLeave={(e) => (e.currentTarget.style.transform = "translateY(0)")}
      >
        {children}
      </button>
    );
  };

  return (
    <aside
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        width: sidebarWidth,
        height: "100%",
        background: "linear-gradient(180deg,#0b0e13,#0a0c10)",
        color: "#e6e9ef",
        borderRight: "1px solid #171a20",
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* Header with logo */}
      <div style={{ padding: 14, borderBottom: "1px solid #141821" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {logoSrc ? (
            <img
              src={logoSrc}
              alt="Logo"
              style={{
                width: 36,
                height: 36,
                objectFit: "contain",
                filter: "drop-shadow(0 0 6px rgba(0,0,0,0.4))",
              }}
            />
          ) : null}
          <div>
            <div
              style={{
                fontSize: 12,
                letterSpacing: 1,
                color: "#9aa4b2",
                textTransform: "uppercase",
              }}
            >
              {subtitle}
            </div>
            <div style={{ fontSize: 16, fontWeight: 800 }}>{title}</div>
          </div>
        </div>

        {/* Progress */}
        <div style={{ marginTop: 10, display: "flex", alignItems: "baseline", gap: 8 }}>
          <div style={{ fontSize: 18, fontWeight: 800 }}>
            {currentIndex} / {total}
          </div>
          <div style={{ fontSize: 12, color: "#9aa4b2" }}>({pct}%)</div>
        </div>
        <div
          aria-label="progress"
          style={{
            marginTop: 8,
            width: "100%",
            height: 10,
            background: "#0f1218",
            borderRadius: 999,
            border: "1px solid #1a1f29",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              width: `${pct}%`,
              height: "100%",
              background: "linear-gradient(90deg,#1e40af,#60a5fa)",
            }}
          />
        </div>
      </div>

      {/* Controls */}
      <div style={{ padding: 14, display: "grid", gap: 10 }}>
        <Btn
          onClick={actions.reset}
          isDisabled={disabled.reset}
          tone="subtle"
          title="Clear your outline and start over"
        >
          Reset Annotation
        </Btn>

        <Btn
          onClick={actions.submit}
          isDisabled={disabled.submit}
          tone="neutral"
          title="Close the current polygon"
        >
          Submit
        </Btn>

        <Btn
          onClick={actions.next}
          isDisabled={disabled.next}
          tone="primary"
          title="Continue once you're happy"
        >
          {nextLabel}
        </Btn>

        {showAIButton && (
          <div style={{ position: "relative" }}>
            <button
              onClick={actions.toggleAI}
              disabled={disabled.ai}
              title="Toggle AI recommendation overlay"
              style={{
                width: "100%",
                padding: "10px 12px",
                borderRadius: 12,
                border: `1px solid ${aiShown ? "#1e40af" : "#283041"}`,
                background: disabled.ai
                  ? "#0f1115"
                  : aiShown
                  ? "linear-gradient(90deg, rgba(30,64,175,0.25), rgba(30,64,175,0.12))"
                  : "#10131a",
                color: disabled.ai ? "#7d8590" : "#e5e7eb",
                cursor: disabled.ai ? "not-allowed" : "pointer",
                fontWeight: 800,
                fontSize: 13,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <span>AI recommendation</span>
              <span
                style={{
                  fontSize: 12,
                  padding: "2px 8px",
                  borderRadius: 999,
                  border: `1px solid ${aiShown ? "#1e40af" : "#4b5563"}`,
                  background: aiShown ? "#1e40af" : "transparent",
                  color: aiShown ? "#fff" : "#a3a8b3",
                  fontWeight: 800,
                }}
              >
                {aiShown ? "On" : "Off"}
              </span>
            </button>

            {/* One-time helper bubble (outside sidebar, pointing in) */}
            {showAITooltip && !disabled.ai && (
              <div
                onClick={onDismissAITooltip}
                style={{
                  position: "absolute",
                  left: "calc(100% + 10px)",   // place outside, to the right of the button
                  top: "50%",
                  transform: "translateY(-50%)",
                  zIndex: 999,
                  background: "#facc15",
                  color: "#111827",
                  border: "1px solid #a16207",
                  borderRadius: 10,
                  padding: "10px 12px",
                  width: 240,
                  maxWidth: 280,
                  boxShadow: "0 8px 24px rgba(0,0,0,0.25)",
                  fontSize: 13,
                  fontWeight: 700,
                  lineHeight: 1.35,
                  cursor: "pointer",
                  // make sure it sits above the stage
                  pointerEvents: "auto",
                }}
                title="Dismiss"
              >
                Click here to see what the AI assistant thinks
                {/* left-pointing triangle (points into the sidebar) */}
                <div
                  style={{
                    position: "absolute",
                    left: -8,
                    top: "50%",
                    transform: "translateY(-50%)",
                    width: 0,
                    height: 0,
                    borderTop: "8px solid transparent",
                    borderBottom: "8px solid transparent",
                    borderRight: "8px solid #facc15",
                    filter: "drop-shadow(-1px 0 0 #a16207)",
                  }}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer hint */}
      <div
        style={{
          marginTop: "auto",
          marginBottom: 40,
          padding: "12px 14px",
          fontSize: 14,
          lineHeight: 1.5,
          color: "#8f96a3",
          textAlign: "center",
        }}
      >
        <div>Tip: You must click multiple times to place points. You can drag points even after <strong>Submit</strong>.</div> You can also press backspace to delete unwanted points.
        <div>Your outline must be submitted or closed before <strong>Next</strong>.</div>
      </div>
    </aside>
  );
}
