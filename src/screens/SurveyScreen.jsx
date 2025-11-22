// src/screens/SurveyScreen.jsx
import React from "react";
import { logSurveyToSheet } from "../services/sheets";
import { getParticipantId } from "../utils/participant";
import { readEmailLocally } from "../utils/emailStore";

/* ---------- small UI helpers ---------- */
const rangeStyle = {
  width: "100%",
  touchAction: "pan-y", // prevent horizontal pan from being treated as page scroll
  height: 36,           // bigger hit target
  cursor: "pointer",
};


function PageShell({
  title,
  children,
  onPrev,
  onNext,
  nextDisabled,
  nextLabel = "Next",
  hidePrev,
  // parent observes the center scroller
  scrollableRef,
  onScrollableScroll,
}) {
  const HEADER_H = 72; // px
  const FOOTER_H = 72; // px

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "#000",
        overflow: "hidden", // page doesn't scroll
      }}
    >
      {/* TOP BAR (fixed, full-width) */}
      <div
        style={{
          position: "fixed",
          top: 0, left: 0, right: 0,
          height: HEADER_H,
          background: "#000",
          borderBottom: "1px solid #333",
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          zIndex: 3,
        }}
      >
        <div style={{ width: "min(900px, 92vw)", padding: "0 24px" }}>
          <div
            style={{
              textAlign: "center",
              fontSize: "clamp(18px, 2.2vw, 24px)",  // smaller on all screens, scales nicely
              fontWeight: 700,
              color: "#fff",
              lineHeight: 1,
            }}
          >
            {title}
          </div>
        </div>
      </div>

      {/* CENTER SCROLLER (only this scrolls) */}
      <div
        style={{
          position: "absolute",
          top: HEADER_H,
          bottom: FOOTER_H,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
          padding: 24,
          boxSizing: "border-box",
        }}
      >
        <div style={{ width: "min(900px, 92vw)", height: "100%" }}>
          <div
            ref={scrollableRef}
            onScroll={onScrollableScroll}
            style={{
              height: "100%",
              overflowY: "auto",
            }}
          >
            <div
              style={{
                background: "#111",
                border: "1px solid #333",
                borderRadius: 12,
                padding: "22px 24px",
                color: "#eaeaea",
                fontSize: 16,
                lineHeight: 1.5,
              }}
            >
              {children}
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM BAR (fixed, full-width) */}
      <div
        style={{
          position: "fixed",
          bottom: 0, left: 0, right: 0,
          height: FOOTER_H,
          background: "#000",
          borderTop: "1px solid #333",
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          zIndex: 3,
        }}
      >
        <div
          style={{
            width: "min(900px, 92vw)",
            padding: "0 24px",
            display: "flex",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          {!hidePrev ? (
            <button
              onClick={onPrev}
              style={{
                background: "#222",
                color: "#fff",
                border: "1px solid #444",
                padding: "10px 16px",
                borderRadius: 10,
                cursor: "pointer",
              }}
            >
              Back
            </button>
          ) : (
            <div />
          )}

          <button
            onClick={onNext}
            disabled={nextDisabled}
            style={{
              background: nextDisabled ? "#333" : "#3b82f6",
              color: "#fff",
              border: "1px solid #1e40af",
              padding: "10px 16px",
              borderRadius: 10,
              cursor: nextDisabled ? "not-allowed" : "pointer",
              minWidth: 160,
            }}
          >
            {nextLabel}
          </button>
        </div>
      </div>
    </div>
  );
}



function Label({ children, htmlFor }) {
  return (
    <label htmlFor={htmlFor} style={{ display: "block", fontSize: 14, marginBottom: 6, color: "#cfcfcf" }}>
      {children}
    </label>
  );
}

function Select({ id, value, onChange, options = [], placeholder }) {
  return (
    <select
      id={id}
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value)}
      style={{
        width: "100%", padding: "10px 12px", borderRadius: 10,
        border: "1px solid #555", background: "#0c0c0c", color: "#fff", outline: "none"
      }}
    >
      <option value="" disabled>{placeholder || "Select..."}</option>
      {options.map((opt) =>
        typeof opt === "string" ? (
          <option key={opt} value={opt}>{opt}</option>
        ) : (
          <option key={opt.value} value={opt.value}>{opt.label}</option>
        )
      )}
    </select>
  );
}

/* ---------- Likert for TRUST (1–5) ---------- */

const LIKERT_LABELS = [
  "Strongly disagree",
  "Somewhat disagree",
  "Neither agree nor disagree",
  "Somewhat agree",
  "Strongly agree",
];

function LikertItem({ prompt, value, onChange }) {
  return (
    <div style={{ marginBottom: 22 }}>
      <div style={{ color: "#fff", marginBottom: 10 }}>{prompt}</div>
      <input
        type="range"
        min={1}
        max={5}
        step={1}
        value={value ?? 3}
        onInput={(e) => onChange(Number(e.currentTarget.value))}
        style={rangeStyle}
        onKeyDown={(e) => {
          const n = Number(e.key);
          if (n >= 1 && n <= 5) {
            e.preventDefault();
            onChange(n);
          }
        }}
      />
      <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
        {Array.from({ length: 5 }, (_, i) => i + 1).map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onChange(n)}
            aria-pressed={value === n}
            style={{
              flex: 1,
              padding: "8px 0",
              borderRadius: 8,
              border: `1px solid ${value === n ? "#1e40af" : "#3a3a3a"}`,
              background: value === n ? "rgba(30,64,175,0.22)" : "#141414",
              color: "#e5e7eb",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            {n}
          </button>
        ))}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", color: "#aaa", fontSize: 12 }}>
        {LIKERT_LABELS.map((lab, i) => (
          <span key={lab} style={{ width: "20%", textAlign: i === 0 ? "left" : i === 4 ? "right" : "center" }}>
            {lab}
          </span>
        ))}
      </div>
    </div>
  );
}

/* ---------- Likert for PERSONALITY (1–7) ---------- */

const PERS_LABELS_1_TO_7 = [
  "Disagree strongly",
  "Disagree moderately",
  "Disagree a little",
  "Neither agree nor disagree",
  "Agree a little",
  "Agree moderately",
  "Agree strongly",
];

function LikertItem7({ prompt, value, onChange }) {
  return (
    <div style={{ marginBottom: 22 }}>
      <div style={{ color: "#fff", marginBottom: 10 }}>{prompt}</div>
      <input
        type="range"
        min={1}
        max={7}
        step={1}
        value={value ?? 4}
        onInput={(e) => onChange(Number(e.currentTarget.value))}
        style={rangeStyle}
        onKeyDown={(e) => {
          const n = Number(e.key);
          if (n >= 1 && n <= 7) {
            e.preventDefault();
            onChange(n);
          }
        }}
      />
      <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
        {Array.from({ length: 7 }, (_, i) => i + 1).map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onChange(n)}
            aria-pressed={value === n}
            style={{
              flex: 1,
              padding: "8px 0",
              borderRadius: 8,
              border: `1px solid ${value === n ? "#1e40af" : "#3a3a3a"}`,
              background: value === n ? "rgba(30,64,175,0.22)" : "#141414",
              color: "#e5e7eb",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            {n}
          </button>
        ))}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", color: "#aaa", fontSize: 12 }}>
        {PERS_LABELS_1_TO_7.map((lab, i) => (
          <span
            key={lab}
            style={{ width: "14.28%", textAlign: i === 0 ? "left" : i === 6 ? "right" : "center" }}
          >
            {lab}
          </span>
        ))}
      </div>
    </div>
  );
}

/* ---------- main component ---------- */

export default function SurveyScreen({ onStartStudy }) {
  // 0 = demographics, 1 = trust, 2 = personality
  const [step, setStep] = React.useState(0);
  const [startBusy, setStartBusy] = React.useState(false);

  // Demographics
  const [age, setAge] = React.useState("");
  const [sex, setSex] = React.useState("");
  const [specialty, setSpecialty] = React.useState("");

  // Grade (updated options)
  const [grade, setGrade] = React.useState("");

  // Trust (6) – 1..5 Likert, neutral 3
  const [trust, setTrust] = React.useState({ q1: 3, q2: 3, q3: 3, q4: 3, q5: 3, q6: 3 });

  // Personality (10) – 1..7 Likert, neutral 4
  const [pers, setPers] = React.useState({
    p1: 4, p2: 4, p3: 4, p4: 4, p5: 4,
    p6: 4, p7: 4, p8: 4, p9: 4, p10: 4,
  });

  // Load from localStorage (migrate if old keys exist)
  React.useEffect(() => {
    const raw = localStorage.getItem("survey_state_v1");
    if (raw) {
      try {
        const s = JSON.parse(raw);
        if (s.age) setAge(String(s.age));
        if (s.sex) setSex(s.sex);
        if (s.specialty) setSpecialty(s.specialty);
        if (s.grade) setGrade(s.grade);
        if (s.trust) setTrust((t) => ({ ...t, ...s.trust }));
        if (s.pers) setPers((p) => ({ ...p, ...s.pers }));
      } catch {}
    }
  }, []);

  React.useEffect(() => {
    try {
      localStorage.setItem(
        "survey_state_v1",
        JSON.stringify({ age, sex, specialty, grade, trust, pers })
      );
    } catch {}
  }, [age, sex, specialty, grade, trust, pers]);

  // Options
  // Options (demographics)
  const AGE_OPTIONS = [
    "18-24 years old",
    "25-34 years old",
    "35-44 years old",
    "45-54 years old",
    "55-64 years old",
    "65+ years old",
  ];
  const SEX_OPTIONS = ["Male", "Female", "Prefer not to say"];
  const GRADE_OPTIONS = [
    "Medical Student",
    "Pre-residency Doctor",
    "Neurosurgery Registrar or Resident",
    "Neurosurgery Senior Fellow (post-training)",
    "Neurosurgery Consultant or Attending",
  ];
  const EXP_TSS_OPTIONS = [
    "0 to 11 months",
    "1 to 5 years",
    "6 to 10 years",
    "11 to 20 years",
    "Over 20 years",
  ];

  // Validation
  const demoValid = !!(age && sex && specialty && grade);

  // Submit → send to Google Sheet, then move to study
  const handleStart = async () => {
    const participant_id = getParticipantId(); // stable id per session/participant
    const email = readEmailLocally();
    // collaborator (optional)
    let collab_opt_in = false, collab_name = "", collab_inst = "";
    try {
      collab_opt_in = localStorage.getItem("collab_opt_in") === "1";
      collab_name    = (localStorage.getItem("collab_name") || "").trim();
      collab_inst    = (localStorage.getItem("collab_inst") || "").trim();
    } catch {}
    try {
      await logSurveyToSheet({
        participant_id,
        email,
        age,
        sex,
        specialty,
        grade,
        trust,
        pers,
        stage: process.env.REACT_APP_SHOW_CONFIDENCE_INFO || "",
        collab_opt_in,
        collab_name,
        collab_inst,
      });
    } catch (e) {
      // best-effort logging; still proceed
      console.warn("Survey logging failed:", e);
    }
    onStartStudy();
  };

  /* ---- SCROLL-TO-BOTTOM ENFORCEMENT (declare hooks top-level) ---- */
  const [scrolledToBottom, setScrolledToBottom] = React.useState(false);
  const scrollRef = React.useRef(null);

  const checkBottom = React.useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 4; // tolerance
    setScrolledToBottom(atBottom);
  }, []);

  React.useEffect(() => {
    // reset gating for the newly shown step
    setScrolledToBottom(false);
    setStartBusy(false);

    // reset scroll position
    const el = scrollRef.current;
    if (el) el.scrollTop = 0;

    // re-evaluate after layout (in case content is short and fits)
    const raf = requestAnimationFrame(() => {
      checkBottom();  // will set true if no scrolling is needed
    });
    return () => cancelAnimationFrame(raf);
  }, [step, checkBottom]);


  React.useEffect(() => {
    // If content fits in the viewport, enable immediately.
    checkBottom();
  }, [checkBottom]);

  const handleStartGuarded = async () => {
    if (startBusy) return;
    setStartBusy(true);
    try {
      await handleStart();            // This will switch screens on success (unmounts this component)
    } catch (e) {
      setStartBusy(false);
    }
  };


  /* ---------- pages ---------- */

  if (step === 0) {
    return (
      <PageShell
        title="Please answer the following:"
        hidePrev
        onNext={() => setStep(1)}
        nextDisabled={!demoValid}
        nextLabel="Next"
      >
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18 }}>
          <div>
            <Label htmlFor="age">Age</Label>
            <Select id="age" value={age} onChange={setAge} options={AGE_OPTIONS} placeholder="Select your age range" />
          </div>
          <div>
            <Label htmlFor="sex">Biological sex</Label>
            <Select id="sex" value={sex} onChange={setSex} options={SEX_OPTIONS} placeholder="Select one" />
          </div>
          <div>
            <Label htmlFor="spec">Years of experience in endoscopic transsphenoidal surgery</Label>
            <Select
              id="spec"
              value={specialty}
              onChange={setSpecialty}  // same state key; now stores years-of-experience text
              options={EXP_TSS_OPTIONS}
              placeholder="Select years of experience"
            />
          </div>

          {/* Grade */}
          <div>
            <Label htmlFor="grade">Grade</Label>
            <Select id="grade" value={grade} onChange={setGrade} options={GRADE_OPTIONS} placeholder="Select your grade" />
          </div>
        </div>
      </PageShell>
    );
  }

  if (step === 1) {
    return (
      <PageShell
        title="Answer the following regarding your current behaviours, not what you want your behaviours to be:"
        onPrev={() => setStep(0)}
        onNext={() => setStep(2)}
        nextLabel="Next"
        nextDisabled={!scrolledToBottom || startBusy}
        scrollableRef={scrollRef}
        onScrollableScroll={checkBottom}
      >
        <div style={{ textAlign: "center", color: "#facc15", marginBottom: 12, fontSize: 14 }}>
          ↓ Please scroll down to answer all 6 questions ↓
        </div>

        <LikertItem
          prompt="I usually trust artificial intelligence until there is a reason not to."
          value={trust.q1}
          onChange={(v) => setTrust((s) => ({ ...s, q1: v }))}
        />
        <LikertItem
          prompt="For the most part, I distrust artificial intelligence."
          value={trust.q2}
          onChange={(v) => setTrust((s) => ({ ...s, q2: v }))}
        />
        <LikertItem
          prompt="In general, I would rely on artificial intelligence to assist me."
          value={trust.q3}
          onChange={(v) => setTrust((s) => ({ ...s, q3: v }))}
        />
        <LikertItem
          prompt="My tendency to trust artificial intelligence is high."
          value={trust.q4}
          onChange={(v) => setTrust((s) => ({ ...s, q4: v }))}
        />
        <LikertItem
          prompt="It is easy for me to trust artificial intelligence to do its job."
          value={trust.q5}
          onChange={(v) => setTrust((s) => ({ ...s, q5: v }))}
        />
        <LikertItem
          prompt="I am likely to trust artificial intelligence, even when I have little knowledge about it."
          value={trust.q6}
          onChange={(v) => setTrust((s) => ({ ...s, q6: v }))}
        />
      </PageShell>
    );
  }

  // step === 2 : Personality (with scroll-to-bottom enforcement)
  return (
    <PageShell
      title="Personality has also been linked to trusting behaviours. Please answer the following, your answers will be kept confidential: I see myself as…"
      onPrev={() => setStep(1)}
      onNext={handleStartGuarded}
      nextLabel={startBusy ? "Saving…" : "Start the Study"}
      nextDisabled={!scrolledToBottom || startBusy}
      scrollableRef={scrollRef}
      onScrollableScroll={checkBottom}
    >
      {/* Scroll reminder */}
      <div style={{ textAlign: "center", color: "#facc15", marginBottom: 12, fontSize: 14 }}>
        ↓ Please scroll down to answer all 10 questions ↓
      </div>

      {[
        "Extraverted, enthusiastic.",
        "Critical, quarrelsome.",
        "Dependable, self-disciplined.",
        "Anxious, easily upset.",
        "Open to new experiences, complex.",
        "Reserved, quiet.",
        "Sympathetic, warm.",
        "Disorganised, careless.",
        "Calm, emotionally stable.",
        "Conventional, uncreative.",
      ].map((prompt, idx) => {
        const key = `p${idx + 1}`;
        return (
          <LikertItem7
            key={key}
            prompt={prompt}
            value={pers[key]}
            onChange={(v) => setPers((s) => ({ ...s, [key]: v }))}
          />
        );
      })}
    </PageShell>
  );
}
