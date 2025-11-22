import React from "react";

<style>{`
  .splash-link {
    color: #0ea5e9;           /* bright blue */
    font-weight: 600;
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .splash-link:hover,
  .splash-link:focus-visible {
    color: #0369a1;           /* darker on hover/focus */
    text-decoration-thickness: 2px;
    outline: none;
  }
`}</style>


export default function AISplash({ onContinue, showConfidenceInfo = false }) {
  const cardStyle = {
    background: "#e6f2ff",
    border: "1px solid #bcd7ff",
    borderRadius: 14,
    padding: 16,
    color: "#000",
    boxShadow: "0 6px 20px rgba(0, 0, 0, 0.08)",
  };

  const cardTitleStyle = {
    fontWeight: 800,
    fontSize: 18,
    marginBottom: 10,
    textAlign: "center",
  };

  const IMG_HEIGHT = 260;
  const imgWrapStyle = {
    background: "#ffffff",
    border: "1px solid #dbe9ff",
    borderRadius: 12,
    overflow: "hidden",
    height: IMG_HEIGHT,
    width: "100%",
    display: "block",
  };

  const justifiedText = {
    marginTop: 12,
    fontSize: 16,
    lineHeight: 1.8,
    color: "#000",
    textAlign: "justify",
  };

  // Overlay starts CLOSED; opens after user clicks Continue
  const [infoOpen, setInfoOpen] = React.useState(false);

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 50,
        background: "linear-gradient(180deg, #f6fbff, #eef6ff)",
        color: "#000",
        display: "flex",
        justifyContent: "center",
        overflowY: "auto",
      }}
    >
      <div
        style={{
          width: "min(1200px, 94vw)",
          padding: "40px 28px 28px",
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {/* Title */}
        <h1
          style={{
            margin: "0 0 24px 0",
            fontSize: 36,
            fontWeight: 300,
            textAlign: "center",
            color: "#0a0f16",
            marginTop: "clamp(32px, 6vh, 160px)",
          }}
        >
          You now have access to an AI assistant
        </h1>

        {/* Two cards */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 20,
            marginTop: "clamp(32px, 4vh, 160px)",
          }}
        >
          {/* Left card */}
          <div style={cardStyle}>
            <div style={cardTitleStyle}>The AI assistant is intelligent</div>
            <div style={imgWrapStyle}>
              <img
                src="/Images/Model.png"
                alt="Intelligent neural network illustration"
                style={{ display: "block", width: "100%", height: "100%", objectFit: "contain" }}
              />
            </div>
            <div style={justifiedText}>
              <p style={{ margin: 0 }}>
                Engineers have developed an AI assistant for pituitary surgery.
                The AI is trained on 640 surgical pictures and loads them as numbers.
                It then performs sequential calculations which together form a “neural network".
              </p>
              <p style={{ margin: "10px 0 0 0" }}>
                In the end, the AI predicts whether an area is an important structure, like the sella or internal carotid artery.
                Its predictions are compared with expert surgeons, and the AI adjusts whenever it is wrong, gradually improving its accuracy. 
                The structure of the AI's network can be found at:{' '}
                <a
                  href="https://link.springer.com/article/10.1007/s11548-024-03094-2"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="splash-link"
                >
                  International Journal of Computer Assisted Radiological Surgery
                </a>
              </p>
              <p style={{ margin: "10px 0 0 0" }}>
                Because we don’t fully understand how each calculation works, the AI is called a “black
                box.” Still, having learned from many real operations, it can make useful predictions even
                on new surgical videos.
              </p>
            </div>
          </div>

          {/* Right card */}
          <div style={cardStyle}>
            <div style={cardTitleStyle}>Using the AI is associated with higher accuracy</div>
            <div style={imgWrapStyle}>
              <img
                src="/Images/Results.png"
                alt="Comparison of AI guess vs expert ground truth"
                style={{ display: "block", width: "100%", height: "100%", objectFit: "contain" }}
              />
            </div>
            <div style={justifiedText}>
              <p style={{ margin: 0 }}>
                In recent studies, surgeons were asked to label the sella firstly on their own, and then with
                the AI assistant. Using the AI assistant improved average accuracy in all grades of surgeon.
              </p>
              <p>
                Specifically, using the AI saw a significant overall improvement in sella
                recognition accuracy from <strong>71%</strong> to <strong>78%</strong>. These results can be found at:{' '}
                <a
                  href="https://www.nature.com/articles/s41746-024-01273-8"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="splash-link"
                >
                  Nature: NPJ Digital Medicine
                </a>
             

              </p>
              <p style={{ margin: "10px 0 0 0" }}>
                The image above shows the black outline of the AI assistant’s guess vs the white outline
                which shows the correct answer decided by expert surgeons. The heat map shows the spread of
                outlines made by a sample of surgical trainees.
              </p>
              <p style={{ margin: "10px 0 0 0" }}>
                You can see that after using the AI assistant, the trainees are much closer to the correct location of the sella.
              </p>
            </div>
          </div>
        </div>

        {/* Continue button → opens overlay */}
        <div style={{ display: "flex", justifyContent: "center", marginTop: 24 }}>
          <button
            onClick={() => setInfoOpen(true)}
            style={{
              background: "#2563eb",
              border: "1px solid #1e40af",
              color: "#fff",
              padding: "12px 20px",
              borderRadius: 12,
              cursor: "pointer",
              fontWeight: 800,
              fontSize: 15,
              minWidth: 160,
            }}
          >
            Continue
          </button>
        </div>
      </div>

      {/* Info Overlay — AFTER Continue (no icon) */}
      {infoOpen && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 60,
            background: "rgba(0,0,0,0.35)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div
            style={{
              background: "#ffffff",
              color: "#0a0f16",
              width: "min(900px,95vw)",
              borderRadius: 14,
              border: "1px solid #dbe9ff",
              boxShadow: "0 14px 40px rgba(0,0,0,.18)",
              padding: 24,
            }}
          >
            <div style={{ fontSize: 18, lineHeight: 1.8, textAlign: "justify" }}>
              {showConfidenceInfo ? (
                <>
                  You will now be shown the same videos you've already annotated... but this time, you will be
                  able to use the AI assistant. The assistant will tell you how confident it feels in its prediction.
                  <p>
                    <strong>100% is certain, 50% is unsure, 0% is no idea.</strong>
                  </p>
                </>
              ) : (
                <>
                  You will now be shown the same videos you've already annotated but this time will be
                  able to use an AI assistant.
                </>
              )}
            </div>

            <div style={{ display: "flex", justifyContent: "center", marginTop: 18 }}>
              <button
                onClick={() => {
                  setInfoOpen(false);
                  onContinue?.();
                }}
                style={{
                  background: "#2563eb",
                  border: "1px solid #1e40af",
                  color: "#fff",
                  padding: "10px 18px",
                  borderRadius: 10,
                  cursor: "pointer",
                  fontWeight: 800,
                  fontSize: 14,
                  minWidth: 180,
                }}
              >
                Got it — start the next part
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
