// src/App.jsx
import React from "react";
import LandingScreen from "./screens/LandingScreen";
import WelcomeScreen from "./screens/WelcomeScreen";
import SurveyScreen from "./screens/SurveyScreen";
import StudyScreen from "./screens/StudyScreen";
import TutorialScreen from "./screens/TutorialScreen";
import CompleteScreen from "./screens/CompleteScreen";

const EMAIL_KEY = "study_email";

export default function App() {
  const [screen, setScreen] = React.useState("landing");
  const [email, setEmail] = React.useState(() => {
    try {
      return localStorage.getItem(EMAIL_KEY) || "";
    } catch {
      return "";
    }
  });

  // 🔹 NEW: total points for the game
  const [totalPoints, setTotalPoints] = React.useState(0);

  const [orderVariant, setOrderVariant] = React.useState("native"); // "native" | "reverse"


  const handleLandingContinue = ({ email }) => {
    try {
      localStorage.setItem(EMAIL_KEY, email);
    } catch {}
    setEmail(email);
    setScreen("welcome");
  };

  const handleSurveyStartStudy = () => {
    try {
      localStorage.removeItem(EMAIL_KEY);
    } catch {}
    setEmail("");
    setScreen("tutorial");
  };

  const handleTutorialComplete = () => {
    const variant = Math.random() < 0.5 ? "native" : "reverse";
    setOrderVariant(variant);
    setScreen("study");
  };

  const handleStudyComplete = () => {
    // Clear our local storage
    try {
      localStorage.clear();
    } catch {}

    // Clear session storage (just in case)
    try {
      sessionStorage.clear();
    } catch {}

    // Best-effort clear cookies for this domain
    try {
      if (document && document.cookie) {
        document.cookie.split(";").forEach((c) => {
          const trimmed = c.replace(/^ +/, "");
          const eqPos = trimmed.indexOf("=");
          const name = eqPos > -1 ? trimmed.substr(0, eqPos) : trimmed;
          document.cookie = `${name}=;expires=${new Date(0).toUTCString()};path=/`;
        });
      }
    } catch {}

    setScreen("complete");
  };


  return (
    <div
      style={{
        width: "100vw",
        height: "100svh",
        margin: 0,
        padding: 0,
        overflow: "hidden",
        fontFamily:
          "system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif",
        position: "relative",
        background: "#000",
      }}
    >
      {screen === "landing" && (
        <LandingScreen onContinue={handleLandingContinue} />
      )}

      {screen === "welcome" && (
        <WelcomeScreen onContinue={() => setScreen("survey")} />
      )}

      {screen === "survey" && (
        <SurveyScreen
          emailPrefill={email}
          onStartStudy={handleSurveyStartStudy}
        />
      )}

      {screen === "tutorial" && (
        <TutorialScreen onComplete={handleTutorialComplete} />
      )}

      {screen === "study" && (
        <StudyScreen
          onComplete={handleStudyComplete}   // we'll define this below
          onScoreChange={setTotalPoints}
          orderVariant={orderVariant}        // NEW
        />
      )}

      {screen === "complete" && (
        <CompleteScreen
          // 🔹 NEW: pass total points into final screen
          totalPoints={totalPoints}
        />
      )}
    </div>
  );
}
