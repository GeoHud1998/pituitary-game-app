// src/screens/CompleteScreen.jsx
import React from "react";

export default function CompleteScreen({ totalPoints = 0 }) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        background: "#000",
        color: "#fff",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
      }}
    >
      <div
        style={{
          maxWidth: 640,
          textAlign: "center",
          padding: 24,
          borderRadius: 16,
          background: "rgba(17,17,17,0.9)",
          border: "1px solid #333",
          boxShadow: "0 18px 48px rgba(0,0,0,0.5)",
        }}
      >
        <h1 style={{ fontSize: 28, marginBottom: 16 }}>
          Thanks for playing!
        </h1>

        <p style={{ fontSize: 18, marginBottom: 10 }}>
          Your total score:
        </p>

        <div
          style={{
            display: "inline-flex",
            alignItems: "baseline",
            gap: 8,
            padding: "10px 20px",
            borderRadius: 999,
            background: "#fff",
            color: "#111827",
            fontWeight: 800,
            fontSize: 26,
            marginBottom: 16,
          }}
        >
          <span>{totalPoints}</span>
          <span style={{ fontSize: 16 }}>points</span>
        </div>

        <p style={{ fontSize: 14, opacity: 0.8 }}>
          You can close this window now. Thank you for taking part.
        </p>
      </div>
    </div>
  );
}

