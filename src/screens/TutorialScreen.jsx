// src/screens/TutorialScreen.jsx
import React, { useRef, useEffect, useCallback } from "react";

export default function TutorialScreen({ onComplete }) {
  const HEADER_H = 64; // top bar height
  const videoRef = useRef(null);

  const handleSkip = useCallback(() => {
    try { videoRef.current?.pause(); } catch {}
    onComplete?.();
  }, [onComplete]);

  // Optional keyboard shortcut: press "S" to skip
  useEffect(() => {
    const onKey = (e) => {
      if ((e.key || "").toLowerCase() === "s") {
        e.preventDefault();
        handleSkip();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handleSkip]);

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "#000",
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* Title bar with inline "click here to skip" */}
      <div
        style={{
          height: HEADER_H,
          borderBottom: "1px solid #333",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "0 12px",
          color: "#fff",
          fontWeight: 700,
          gap: 8,
          fontSize: "clamp(16px, 2.1vw, 20px)",
          textAlign: "center",
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
        }}
      >
        <span>Please watch the tutorial below</span>
        <span style={{ opacity: 0.8 }}>or</span>
        <button
          type="button"
          onClick={handleSkip}
          aria-label="Skip tutorial"
          title="Skip tutorial"
          style={{
            background: "transparent",
            border: "none",
            color: "#60a5fa",
            textDecoration: "underline",
            fontWeight: 800,
            fontSize: "inherit",
            cursor: "pointer",
            padding: 0,
          }}
        >
          click here to skip
        </button>
      </div>

      {/* Video fills the rest */}
      <div style={{ position: "relative", flex: 1, background: "#000" }}>
        <video
          ref={videoRef}
          src="/Videos/Tutorial.mp4"    // public/Videos/Tutorial.mp4
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            objectFit: "contain",
            background: "#000",
            display: "block",
          }}
          controls
          playsInline
          onEnded={onComplete}          // → go to Study when video finishes
          onError={() => {
            alert("Tutorial video failed to load.");
            onComplete?.();
          }}
        />
      </div>
    </div>
  );
}

