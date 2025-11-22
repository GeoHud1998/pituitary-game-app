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
  // Flow: landing -> welcome -> survey -> study -> complete
  const [screen, setScreen] = React.useState("landing");
  const [email, setEmail] = React.useState(() => {
    try {
      return localStorage.getItem(EMAIL_KEY) || "";
    } catch {
      return "";
    }
  });

  const handleLandingContinue = ({ email }) => {
    // Persist email locally (only sent to server at survey submit)
    try {
      localStorage.setItem(EMAIL_KEY, email);
    } catch {}
    setEmail(email);
    setScreen("welcome");
  };

  const handleSurveyStartStudy = () => {
    // SurveyScreen should have posted to the sheet already; clear local email now
    try {
      localStorage.removeItem(EMAIL_KEY);
    } catch {}
    setEmail("");
    setScreen("tutorial");
  };

  return (
    <div
      style={{
        width: "100vw",
        height: "100svh", // better than 100vh on mobile
        margin: 0,
        padding: 0,
        overflow: "hidden",
        fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif",
        position: "relative",
        background: "#000",
      }}
    >
      {screen === "landing"  && <LandingScreen onContinue={handleLandingContinue} />}

      {screen === "welcome"  && (
        <WelcomeScreen onContinue={() => setScreen("survey")} />
      )}

      {screen === "survey"   && (
        <SurveyScreen
          emailPrefill={email}            // read-only display + submit to sheet
          onStartStudy={handleSurveyStartStudy}
        />
      )}
      
      {screen === "tutorial" && (
        <TutorialScreen onComplete={() => setScreen("study")} />
      )}

      {screen === "study"    && (
        <StudyScreen onComplete={() => setScreen("complete")} />
      )}

      {screen === "complete" && <CompleteScreen />}
    </div>
  );
}
