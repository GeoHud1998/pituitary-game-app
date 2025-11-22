// src/components/InstructionOverlay.jsx
import React from "react";

export default function InstructionOverlay({
  showPrimary,
  showConfirm,
  primaryContent,
  confirmContent,
  style = {},
}) {
  if (!showPrimary && !showConfirm) return null;

  return (
    <div style={{ ...style }}>
      {showPrimary && (
        <div>
          {primaryContent ?? (
            <>
              Please click on the image to outline the <strong>sella</strong>, then click{" "}
              <strong>Submit</strong> when you're happy.
            </>
          )}
        </div>
      )}
      {showConfirm && (
        <div>
          {confirmContent ?? (
            <>Are you happy with your annotation? If so, please click <strong>Next</strong>.</>
          )}
        </div>
      )}
    </div>
  );
}
