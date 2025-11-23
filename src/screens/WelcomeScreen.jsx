// src/screens/WelcomeScreen.jsx
import React from "react";

export default function WelcomeScreen({ onContinue }) {
  // Auto-advance shortly after mounting so the message is visible
  React.useEffect(() => {
    const t = setTimeout(() => onContinue?.(), 3000); // <- change to 0 for instant
    return () => clearTimeout(t);
  }, [onContinue]);

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "#000",
        color: "#fff",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
        zIndex: 9999,
        padding: 24,
      }}
    >
      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(8px); }
          to   { opacity: 1; transform: translateY(0); }
        }
      `}</style>

      <div style={{ maxWidth: 960, lineHeight: 1.25 }}>
        <div
          style={{
            fontSize: 64,
            fontWeight: 600,
            marginBottom: 16,
            animation: "fadeIn 400ms ease both",
          }}
        >
          Welcome
        </div>
        <div
          style={{
            fontSize: 24,
            opacity: 0.95,
            animation: "fadeIn 600ms 500ms ease both",
          }}
        >
          Let's start by collecting some information about you!
        </div>
      </div>
    </div>
  );
}
