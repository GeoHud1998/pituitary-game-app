import React from "react";

export default function ReadyOverlay({ onReady }) {
  const wrapper = {
    position: "absolute", left: 0, top: 0, width: "100%", height: "100%",
    display: "flex", alignItems: "center", justifyContent: "center",
    zIndex: 30, pointerEvents: "none"
  };
  const panel = {
    display: "flex", flexDirection: "column", alignItems: "center", gap: 16,
    maxWidth: 720, padding: "24px 32px", background: "rgba(0,0,0,0.35)",
    borderRadius: 12, pointerEvents: "auto"
  };
  const bigBtn = {
    background: "#555", color: "#fff", border: "none", borderRadius: 12,
    padding: "28px 56px", fontSize: 28, lineHeight: 1,
    boxShadow: "0 6px 16px rgba(0,0,0,0.25)", cursor: "pointer"
  };
  const hint = { color: "#fff", textAlign: "center", fontSize: 18, lineHeight: 1.4, maxWidth: 680 };

  return (
    <div style={wrapper}>
      <div style={panel}>
        <button style={bigBtn} onClick={onReady}>Ready</button>
        <div style={hint}>
          You’ll see a short clip. Watch closely. When it finishes, the last frame will
          freeze — then click on the image to outline the sella and hit <strong>Submit</strong>.
        </div>
      </div>
    </div>
  );
}
