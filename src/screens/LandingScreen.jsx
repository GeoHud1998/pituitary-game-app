// src/screens/LandingScreen.jsx
import React from "react";
import { saveEmailLocally } from "../utils/emailStore";
import { VIDEO_SOURCES } from "../data/plan";
import { preloadVideos } from "../utils/videoPreloader";

export default function LandingScreen({ onContinue }) {
  // --- state ---
  const [consent, setConsent] = React.useState(false);
  const [email, setEmail] = React.useState("");
  const [touched, setTouched] = React.useState(false);

  // Optional collaborator fields (do NOT gate participation)
  const [collab, setCollab] = React.useState(false);
  const [collabName, setCollabName] = React.useState("");
  const [collabInst, setCollabInst] = React.useState("");

  // collaborator validation: only required if opted in
  const collabNameOk = !collab || !!collabName.trim();
  const collabInstOk = !collab || !!collabInst.trim();
  const collabValid  = collabNameOk && collabInstOk;

  // Scroll-hint state
  const containerRef = React.useRef(null);
  const [showScrollHint, setShowScrollHint] = React.useState(false);

  React.useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const recalc = () => {
      const shouldShow = el.scrollHeight - el.clientHeight > 8;
      setShowScrollHint(shouldShow && el.scrollTop < 16);
    };
    const onScroll = () => {
      const atTop = el.scrollTop < 16;
      const nearBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 8;
      if (!atTop || nearBottom) setShowScrollHint(false);
    };

    recalc();
    el.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", recalc);
    return () => {
      el.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", recalc);
    };
  }, []);

  // --- validation / flow ---
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const canContinue = consent && emailValid && collabValid;

  const handleNext = () => {
    setTouched(true);
    if (!canContinue) return;

    // Save required + optional fields locally for later survey logging
    saveEmailLocally(email);
    try {
      localStorage.setItem("collab_opt_in", collab ? "1" : "0");
      localStorage.setItem("collab_name", (collabName || "").trim());
      localStorage.setItem("collab_inst", (collabInst || "").trim());
    } catch {}

    // Fire-and-forget: preload videos
    try {
      preloadVideos(VIDEO_SOURCES, { concurrency: 2 })
        .then((res) => console.log("Preload complete:", res))
        .catch((e) => console.warn("Preload error:", e));
    } catch (e) {
      console.warn("Preload init failed:", e);
    }

    onContinue?.({ email });
  };

  return (
    <div
      ref={containerRef}
      style={{
        width: "100vw",
        height: "100svh",
        overflowY: "auto",
        background: "#eaf4ff",
        position: "relative",
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "center",
        padding: "24px 16px",
        boxSizing: "border-box",
        fontFamily: "system-ui, sans-serif",
      }}
    >
      {/* UCL logo */}
      <img
        src="/ucllogo.png"
        alt="UCL Logo"
        style={{
          position: "absolute",
          top: 24,
          right: 24,
          width: 120,
          height: "auto",
          objectFit: "contain",
        }}
      />

      {/* Card */}
      <div
        style={{
          width: "min(100%, 980px)",
          background: "#eee",
          color: "#000",
          borderRadius: 16,
          boxShadow: "0 10px 30px rgba(0,0,0,0.10)",
          padding: "28px 32px",
          lineHeight: 1.6,
          textAlign: "justify",
        }}
      >
        {/* Title */}
        <p
          style={{
            fontWeight: 700,
            fontSize: 20,
            margin: "0 0 16px",
            textAlign: "center",
          }}
        >
          Thank you for agreeing to take part in our study.
        </p>

        {/* --- Study info block --- */}
        <div style={{ maxWidth: 820, margin: "16px auto 0", lineHeight: 1.6, fontSize: 16 }}>
          {/* Purpose */}
          <p style={{ margin: "12px 0 6px" }}>
            <em>
              <strong>What is the purpose of the study?</strong>
            </em>
          </p>
          <p style={{ margin: 0 }}>
            The aim of the study is to evaluate trust in artificial intelligence (AI) clinical decision
            supporting systems. To do this, we will be asking you to annotate some endoscopic clips taken
            from real-life transsphenoidal pituitary surgery operations.
          </p>

          {/* Eligibility */}
          <p style={{ margin: "16px 0 6px" }}>
            <em>
              <strong>Who is eligible for the study?</strong>
            </em>
          </p>
          <p style={{ margin: "0 0 6px 0" }}>You are eligible if you meet all the following criteria:</p>
          <ol style={{ color: "#059669", paddingLeft: 22, margin: "0 0 8px 0" }}>
            <li>You are aged 18 or above.</li>
            <li>You can communicate effectively in English.</li>
            <li>You can provide informed consent and do not consider yourself a vulnerable adult.</li>
            <li>You do not have any conditions which may be made worse by flashing lights or visual effects.</li>
            <li>You are a neurosurgery attending or resident, or pre-residency doctor or medical student with prior exposure to neurosurgery.</li>
            <li>You have seen at least one endoscopic transsphenoidal pituitary operation.</li>
          </ol>

          {/* Benefits & risks */}
          <p style={{ margin: "16px 0 6px" }}>
            <em>
              <strong>What are the benefits and risks of taking part?</strong>
            </em>
          </p>
          <p style={{ margin: 0 }}>
            The study will help to develop more trustworthy AI, with potential to improve patient care
            in the future. You may also opt in to be a collaborator on the study under a collective group
            name. In this case, you will not be responsible for primary authorship tasks or accountable for
            the study findings. Please note, being a collaborator is entirely voluntary, and you are free to
            participate without selecting this option. If you do choose to opt in, we will collect your name
            and affiliation for authorship purposes only however absolute confidentiality cannot be guaranteed.
            If you provide an affiliation, you confirm that you are happy for this affiliation to be associated
            with the study. There is no financial reward for taking part in the study.
          </p>
          <p style={{ margin: "8px 0 0 0" }}>
            No risks from taking part have been identified. In the unlikely event that participating causes
            you distress, you are free to withdraw from the study or contact the research team on the email
            below.
          </p>

          {/* What it involves */}
          <p style={{ margin: "16px 0 6px" }}>
            <em>
              <strong>What will the study involve?</strong>
            </em>
          </p>
          <p style={{ margin: 0 }}>
            As a baseline, we will ask you a bit about yourself including your age, biological sex, and level
            of experience. We will also ask you some short personality-based questions as personality has been
            linked to trust. You will then be shown 6 videos, each lasting 5 seconds. At the end of each video,
            you will be asked to draw an outline of the sella.
          </p>
          <p style={{ margin: "8px 0 0 0" }}>
            You will then be shown the same 6 videos, this time with an AI prediction of the anatomy overlaid
            onto the video. You will be again asked to draw an outline of the sella, but this time will have
            the ability to toggle the AI prediction on or off. Whether you toggle the AI prediction on is up to you. At the end
            of each annotation, you will be asked 3 short questions about your level of trust in the AI.
          </p>
          <p style={{ margin: "8px 0 0 0" }}>
            The whole study should take you approximately 20 minutes (1 minute to annotate each video + 8
            minutes to complete the surveys). For the best experience, this study should be completed on a
            desktop or laptop computer. You will not be able to return to the same point in the study again, so
            please make sure you have enough time to complete the study before starting.
          </p>

          {/* Data use */}
          <p style={{ margin: "16px 0 6px" }}>
            <em>
              <strong>How will your data be used?</strong>
            </em>
          </p>
          <p style={{ margin: 0 }}>
            All the information you provide will be kept confidential and will be de-identified. The only
            identifiable information required is your email to avoid duplications, and your name/institution if
            you opt in to being a collaborator. This information will not be shared. You can stop the study at
            any point, however if you do not finish, we cannot use the data you provide.
          </p>
          <p style={{ margin: "8px 0 0 0" }}>
            All raw data will be held securely in password protected files only accessible to the research
            team. The results of the research project will be published in academic journals and presented at
            conferences. Summaries of the findings may also be shared with you upon request. All published data
            will be anonymized to protect your identity.
          </p>
          <p style={{ margin: "8px 0 0 0" }}>
            The controller for this study will be the University College London (UCL). The UCL Data Protection
            Office provides oversight of UCL activities involving the processing of personal data and can be
            contacted at <a href="mailto:data-protection@ucl.ac.uk">data-protection@ucl.ac.uk</a>.
          </p>

          {/* Ethics */}
          <p style={{ margin: "16px 0 6px" }}>
            <em>
              <strong>Has this study received ethics approval?</strong>
            </em>
          </p>
          <p style={{ margin: 0 }}>Yes, the study is registered with ID number: <strong>UCLIC-2024-009</strong></p>

          {/* Contact */}
          <p style={{ margin: "16px 0 6px" }}>
            <em>
              <strong>Who can you contact for further questions?</strong>
            </em>
          </p>
          <p style={{ margin: 0 }}>
            Any questions can be answered by contacting the study team by emailing{" "}
            <a href="mailto:George.hudson@ucl.ac.uk">George.hudson@ucl.ac.uk</a>.
            <br />
            If you wish to log a complaint, please do so by emailing{" "}
            <a href="mailto:research-incidents@ucl.ac.uk">research-incidents@ucl.ac.uk</a>.
          </p>
        </div>
        {/* --- /Study info block --- */}

        {/* Friendly closer */}
        <p style={{ margin: "18px 0 0 0", textAlign: "center" }}>
          We hope you enjoy taking part!
        </p>

        {/* Divider */}
        <hr style={{ border: "none", borderTop: "1px solid #d4d4d4", margin: "18px 0" }} />

        {/* Consent + collaborator + email */}
        <div style={{ display: "grid", gap: 12 }}>
          {/* Consent */}
          <label style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              style={{ marginTop: 3 }}
            />
            <span>
              I confirm that I have read the information above and give my informed consent to take part in this
              study.
            </span>
          </label>

          {/* Optional collaborator opt-in */}
          <label
            style={{
              display: "flex",
              alignItems: "flex-start",
              gap: 10,
              maxWidth: 720,
              width: "100%",
              margin: "0 auto",
              fontSize: 15,
            }}
          >
            <input
              type="checkbox"
              checked={collab}
              onChange={(e) => setCollab(e.target.checked)}
              style={{ marginTop: 3 }}
            />
            <span>I wish to be included in the study as a collaborator (optional)</span>
          </label>

          {/* Show extra fields only if opted in */}
          {collab && (
            <div
              style={{
                width: "100%",
                maxWidth: 720,
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 12,
                margin: "0 auto",
              }}
            >
              <input
                type="text"
                placeholder="Your name (required)"
                value={collabName}
                onChange={(e) => setCollabName(e.target.value)}
                style={{
                  width: "100%",
                  padding: "12px 14px",
                  borderRadius: 8,
                  border: `1px solid ${(!collabNameOk && touched) ? "#ef4444" : "#bbb"}`,
                  fontSize: 16,
                  boxSizing: "border-box",
                }}
              />
              <input
                type="text"
                placeholder="Your institution (required)"
                value={collabInst}
                onChange={(e) => setCollabInst(e.target.value)}
                style={{
                  width: "100%",
                  padding: "12px 14px",
                  borderRadius: 8,
                  border: `1px solid ${(!collabInstOk && touched) ? "#ef4444" : "#bbb"}`,
                  fontSize: 16,
                  boxSizing: "border-box",
                }}
              />
              {/* inline helper messages (optional but nice) */}
              {touched && !collabNameOk && (
                  <div style={{ gridColumn: "1 / 2", color: "#ef4444", fontSize: 13 }}>
                  Please enter your name to be listed as a collaborator.
                  </div>
              )}
              {touched && !collabInstOk && (
                  <div style={{ gridColumn: "2 / 3", color: "#ef4444", fontSize: 13 }}>
                  Please enter your institution to be listed as a collaborator.
                  </div>
              )}
            </div>
          )}

          {/* Email */}
          <div
            style={{
              width: "100%",
              maxWidth: 720,
              margin: "6px auto 0",
              display: "grid",
              gridTemplateColumns: "1fr auto",
              gap: 12,
              alignItems: "center",
            }}
          >
            <input
              type="email"
              placeholder="Your email (required)"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleNext();
              }}
              style={{
                width: "100%",
                padding: "12px 14px",
                borderRadius: 8,
                border: `1px solid ${touched && !emailValid ? "#ef4444" : "#bbb"}`,
                fontSize: 16,
                boxSizing: "border-box",
                background: "#fff",
              }}
            />
            <button
              onClick={handleNext}
              disabled={!canContinue}
              style={{
                padding: "12px 18px",
                borderRadius: 10,
                border: "1px solid #1e40af",
                background: canContinue
                  ? "linear-gradient(90deg, rgba(30,64,175,0.25), rgba(30,64,175,0.12))"
                  : "#c7d2fe",
                color: canContinue ? "#0b1220" : "#475569",
                fontWeight: 800,
                cursor: canContinue ? "pointer" : "not-allowed",
              }}
              title={canContinue ? "Continue" : "Please consent and enter a valid email"}
            >
              Continue
            </button>
          </div>

          {/* Inline validation */}
          {touched && !consent && (
            <div style={{ color: "#ef4444", textAlign: "center" }}>Please tick the consent box.</div>
          )}
          {touched && !emailValid && (
            <div style={{ color: "#ef4444", textAlign: "center" }}>Please enter a valid email address.</div>
          )}
        </div>
      </div>

      {/* Hint styles */}
      <style>{`
        @keyframes nudge {
          0%, 100% { transform: translateY(0); opacity: 0.9; }
          50%      { transform: translateY(3px); opacity: 1; }
        }
      `}</style>

      {/* Bottom-right scroll hint */}
      {showScrollHint && (
        <button
          type="button"
          onClick={() => containerRef.current?.scrollBy({ top: 220, behavior: "smooth" })}
          aria-label="Scroll down to see more"
          style={{
            position: "absolute",
            right: 12,
            bottom: 12,
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "8px 10px",
            borderRadius: 999,
            border: "1px solid rgba(0,0,0,0.08)",
            background: "rgba(255,255,255,0.9)",
            boxShadow: "0 4px 12px rgba(0,0,0,0.12)",
            fontSize: 13,
            fontWeight: 600,
            color: "#0f172a",
            cursor: "pointer",
            animation: "nudge 1.8s ease-in-out infinite",
            backdropFilter: "blur(6px)",
          }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <span>Scroll down to see more</span>
        </button>
      )}
    </div>
  );
}
