import React from "react";

export default function InfoScreen({ onStart }) {
  return (
    <div style={{
      position: "fixed", inset: 0, background: "#000", color: "#fff",
      display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
      gap: 24, textAlign: "center", zIndex: 9998
    }}>
      <div style={{ fontSize: 36, fontWeight: 600 }}>Participant Information</div>
      <div style={{ fontSize: 18, opacity: 0.9, maxWidth: 800, padding: "0 24px" }}>
        {/* Replace with your real form later */}
        We’ll ask you a few quick questions before the study begins.
      </div>
      <button
        onClick={onStart}
        style={{
          background: "#555", color: "#fff", border: "1px solid #777", borderRadius: 10,
          padding: "14px 28px", fontSize: 18, cursor: "pointer",
          boxShadow: "0 6px 16px rgba(0,0,0,0.35)"
        }}
      >
        Start
      </button>
    </div>
  );
}
