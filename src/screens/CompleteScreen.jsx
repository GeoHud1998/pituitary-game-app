import React from "react";

export default function CompleteScreen() {
  return (
    <div style={{
      position: "absolute", inset: 0, background: "#000", color: "#fff",
      display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
      gap: 16, textAlign: "center", padding: 24
    }}>
      <div style={{ fontSize: 48, fontWeight: 600 }}>Thank you</div>
      <div style={{ fontSize: 22 }}>
        All the videos are complete, you may now close the browser
      </div>
    </div>
  );
}
