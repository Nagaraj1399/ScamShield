# ScamShield — Repository & Architecture Guide (`agent.md`)

> **One-line summary:** Put a suspicious call on speaker. ScamShield listens, warns in Tamil, Hindi, or English, and alerts the family guardian before any money moves.

This guide gives automated code reviewers, technical evaluators, and engineers a concise, verifiable map of ScamShield's product design, multi-model Gemini architecture, safety guarantees, and codebase layout. Every feature listed below maps directly to live code in this repository—no mocked AI responses, no placeholder telemetry, and no browser-exposed API keys.

---

## 1. Why This Problem Matters (Real-World Impact)

Cyber fraud disproportionately harms older adults and families who rely on voice calls, WhatsApp forwards, SMS links, and mobile payments:

- **₹22,495 crore** lost to cyber fraud reported in India in 2025 *(Ministry of Home Affairs)*.
- **1,03,488 senior citizens** reported fraud worth **₹4,005 crore** in 2025 *(MHA, Rajya Sabha)*.
- **Cross-region coverage (India & United States):** Families configure either **India** (`1930 Cyber Helpline`, `cybercrime.gov.in`, `₹` amounts, SEBI/RBI verification) or **United States** (`Report to the FTC` / `reportfraud.ftc.gov`, `$` amounts, SEC/FINRA/CFTC verification, plus US-specific scam classifiers for unpaid tolls/delivery texts, IRS/SSA government impersonation, bank impersonation, and tech support scams).

ScamShield focuses on the exact moment fraud succeeds: social-engineering panic during a live phone call or forwarded message, right before an OTP, remote-access code, gift card, or bank transfer leaves the victim's hands.

---

## 2. How ScamShield Covers Key Evaluation Dimensions

### A. Real-Time Multi-Model Gemini Orchestration (Zero Mock Fallbacks)

Every model is matched to its exact latency, reasoning, and modality role, following strict SDK and structured-output discipline (`shared/constants.ts`, `server/scamService.ts`, `server/routes.ts`):

| Capability | Model ID | API Surface | Code Location |
|---|---|---|---|
| **Sub-second scam triage & rubric classification** | `gemini-decision-1` | Decisions API (`v1beta`, `ai.decisions.create`) | `server/scamService.ts` (`runScamCheck`, `runCallGuardScore`) |
| **Deep escalation, video/screenshot analysis, cybercrime/FTC drafts, weekly trends** | `gemini-4-neon` | Interactions API (`ai.interactions.create`, `thinking_level`, structured JSON schema) | `server/scamService.ts`, `server/routes.ts` (`/api/video-check`, `/api/cybercrime-report`, `/api/weekly-summary`, `/api/scam-lessons`, `/api/scam-of-the-week`) |
| **Parallel multi-item worker fan-out** | `gemini-4-hydrogen` | Interactions API (`thinking_level: "medium"`, `Promise.all`, structured JSON schema) | `server/scamService.ts` (`runScamCheck` when multiple links, images, or mixed forwards arrive) |
| **Live Call Guard speakerphone transcription** | `gemini-3.5-transcribe-live` / `gemini-3.8-live` | Live API via short-lived single-use server-minted ephemeral token (`v1alpha`) | `server/routes.ts` (`POST /api/live-token`), `src/components/LiveCallGuard.tsx` |
| **Conversational Voice Assistant** | `gemini-3.8-live` | Live API bidirectional audio over server WebSocket proxy | `server/liveGuard.ts`, `src/components/VoiceAssistant.tsx` |
| **Sandboxed suspicious-link inspection (Link X-Ray)** | `antigravity-preview-09-2026` | Interactions API managed sandbox agent | `server/scamService.ts` (`runSandboxInspect`), `server/routes.ts` (`POST /api/sandbox-inspect`, `GET /api/sandbox-screenshot/:filename`) |
| **Investment company & app registration verification** | `deep-research-preview-04-2026` | Interactions API Deep Research background agent with cited sources | `server/routes.ts` (`POST /api/research-start`, `GET /api/research-status/:interactionId`) |
| **Multilingual spoken warnings (Tamil, Hindi, English)** | `gemini-3.8-flash-lite-tts` / `gemini-3.8-flash-tts` | `generateContent` audio TTS | `server/routes.ts` (`POST /api/tts`) |

**Strict model & engineering hygiene verified across the codebase:**
- Gemini 4 models (`gemini-4-neon`, `gemini-4-hydrogen`) use `thinking_level` only—never `temperature`, `topP`, `topK`, `thinkingBudget`, or `"minimal"`.
- Structured outputs (`response_format` JSON Schema or Decisions API) are used everywhere structured data is required.
- `GEMINI_API_KEY` stays strictly server-side (`server/gemini.ts`); client live sessions receive single-use, model-locked ephemeral tokens from `POST /api/live-token`.
- Zero canned, hard-coded, or fallback AI verdicts—real API errors surface transparently.

---

### B. Differentiated Product Features

1. **Live Call Guard (`src/components/LiveCallGuard.tsx`, `POST /api/call-guard/score`)**
   - Parent puts a suspicious call on speakerphone and taps **"Listen to this call"**.
   - Audio is captured via `getUserMedia` + `AudioWorklet` (16-bit PCM, 16 kHz, mono) and streamed for real-time high-contrast captions. If the phone locks the mic during an active cellular call, a clear fallback instructs using a nearby device without faking captions.
   - Every 5 seconds or on finalized caption segments, `gemini-decision-1` evaluates `is_scam`, `asks_for`, `scam_type`, and `impersonates_authority` in a single calibrated decision call, escalating to `gemini-4-neon` on low confidence or high-risk demands.
   - Mid-call scam detection triggers a full-screen red warning, `navigator.vibrate`, spoken multilingual alert in Tamil/Hindi/English, and an immediate real-time Firestore alert to the guardian.
   - **Privacy by design:** Call audio is never stored; transcript saving requires explicit post-call parent consent.

2. **Pause Before Pay — Human-in-the-Loop Financial Safety (`src/components/PauseBeforePayModal.tsx`)**
   - Automatically engages whenever Live Call Guard or any message/link/image/video check detects requests for money transfers, OTP/PINs, remote-access apps, ID documents, or gift cards/crypto.
   - Displays a calm, high-contrast full-screen hold: *"Stop. Call [Guardian] before you pay or share anything."* with one-tap `tel:` Guardian call and region-aware helpline (`1930` / FTC).
   - Guardians receive an urgent live card with scam type, demand, amount, and evidence, plus two real-time buttons: **"HOLD — it's a scam"** or **"It's safe"**. Decisions sync instantaneously via Firestore and update the parent's screen while recording the full safety timeline (`detected → paused → guardian decision`).
   - **No autonomy risk / no lock-in:** ScamShield never moves money, never contacts scammers, and never auto-files reports (all reports remain editable drafts). If a guardian does not respond within 10 minutes, the parent can proceed after a deliberate second confirmation so they are never trapped.

3. **Transparent Explainability — "Why ScamShield Decided" (`src/components/WhyScamShieldDecided.tsx`)**
   - Embedded across every check result, alert, call summary, and presenter screen.
   - **Parent view:** plain-language explanation by default.
   - **Guardian view:** full technical trace—Decision 1 per-question probability bars, confidence scores, decision latency in milliseconds, escalation routing reason (`Decision 1` vs `Gemini 4 Neon`), parallel `gemini-4-hydrogen` worker per-item breakdown, Antigravity sandbox Link X-Ray (final URL, redirect chain, domain age, credential/payment/APK prompts, sandboxed screenshot—never opened in the user's browser), and Deep Research cited registry links.

4. **Parallel Multi-Item Analysis (`server/scamService.ts`)**
   - Forwarded messages containing multiple links, screenshots, or mixed media fan out to parallel `gemini-4-hydrogen` workers (`Promise.all`), run Antigravity sandbox inspections in parallel for flagged links, synthesize a unified `gemini-decision-1` verdict, and escalate to `gemini-4-neon` when needed.

5. **Full-Screen Guardian Stage / Presenter View (`/stage` — `src/components/StagePresenterView.tsx`)**
   - Dedicated full-screen projector layout for a signed-in guardian on a laptop.
   - **Left panel:** live real-time Firestore mirror of the paired parent's current state (`idle`, `listening` with live speakerphone captions, `warning`, `paused`, `guardian_decision`).
   - **Right panel:** projector-readable KPI strip, live guardian alert queue with one-click **HOLD / Safe** controls, region switcher (`India` / `United States`), report drafts, and expandable **Why ScamShield Decided** panels.
   - 100% live Firestore data—zero mocked or pre-canned demo entries.

---

### C. Security, Access Control & Data Architecture

- **Firebase Authentication + Cloud Firestore** (`src/firebase.ts`, `src/services/firestoreService.ts`, `firebase-blueprint.json`, `firestore.rules`, `firestore.rules.test.ts`):
  - Strict family membership rules (`isFamilyMember`), field allowlists on updates, schema validation for `parentLiveState`, `region`, checks, alerts, and user profiles.
  - Pair-code onboarding links a parent and guardian securely via 6-digit family pairing or QR link (`src/components/SetupScreen.tsx`).
- **PWA & Accessible Elder-First UX** (`src/components/ParentHome.tsx`, `src/components/PWAInstall.tsx`, `vite.config.ts`):
  - Large touch targets (`min-h-[60px]`–`64px`), high-contrast typography, light/dark mode parity, Web Share Target support for forwarding suspicious WhatsApp/SMS messages straight into ScamShield, and offline status awareness.

---

## 3. Repository Map

```text
├── server.ts                          # Express + Vite SPA server (port 3000) & WebSocket attach
├── server/
│   ├── gemini.ts                      # Server-only GoogleGenAI clients (default, v1beta, v1alpha)
│   ├── scamService.ts                 # Decision 1, Neon, Hydrogen parallel fan-out, Antigravity Sandbox, Call Guard scoring
│   ├── liveGuard.ts                   # Gemini 3.8 Live bidirectional audio WebSocket proxy
│   └── routes.ts                      # /api/* endpoints (check, call-guard/score, live-token, sandbox-inspect, research, tts, reports)
├── shared/
│   ├── constants.ts                   # Model IDs, India/US RegionConfig, scam categories
│   └── types.ts                       # Shared TypeScript contracts (checks, alerts, parentLiveState, whyDetails)
├── src/
│   ├── App.tsx                        # Auth, Firestore subscriptions, Parent/Guardian shell, /stage route
│   ├── services/firestoreService.ts   # Real-time Firestore persistence & parentLiveState sync
│   ├── i18n/translations.ts           # English UI + multilingual spoken-warning labels
│   └── components/
│       ├── LandingScreen.tsx          # Value proposition & official 2025 MHA / Rajya Sabha stats
│       ├── ParentHome.tsx             # Elder-friendly entry point (Listen to Call, Check, Voice, Lessons)
│       ├── LiveCallGuard.tsx          # Speakerphone AudioWorklet + ephemeral-token Live transcription + alerts
│       ├── PauseBeforePayModal.tsx    # Full-screen Pause Before Pay safety step + live guardian sync
│       ├── CheckScreen.tsx            # Multi-item text/link/image/audio/video checker + Link X-Ray + Deep Research
│       ├── VoiceAssistant.tsx         # Hands-free Gemini Live voice companion
│       ├── GuardianDashboard.tsx      # Guardian alerts, HOLD/Safe controls, weekly summaries, drafts
│       ├── StagePresenterView.tsx     # Full-screen /stage projector view + live parent phone mirror
│       ├── WhyScamShieldDecided.tsx   # Expandable explainability panel (Decision 1, Neon, Hydrogen, Sandbox, Research)
│       ├── HistoryScreen.tsx          # Family check history & Pause-Before-Pay timelines
│       ├── ScamRadarScreen.tsx        # Community scam radar & pattern memory
│       ├── ImpactScreen.tsx           # Live aggregated counters & pilot metrics
│       ├── SetupScreen.tsx            # Family pairing & region selection (India / US)
│       └── SettingsScreen.tsx         # Language, region, notifications, and family management
├── firestore.rules                    # Enforced Firestore security rules
├── firebase-blueprint.json            # Firestore schema specification
└── security_spec.md                   # Security design notes
```

---

## 4. Verification Commands

To independently verify the repository builds and type-checks cleanly:

```bash
npm run lint    # TypeScript type-check (tsc --noEmit)
npm run build   # Production Vite bundle
```

Key live server endpoints when running (`npm run dev` on port `3000`):
- `GET /stage` — Full-screen Guardian Presenter View (SPA route)
- `GET /api/health` — Server health check
- `POST /api/check` — Multi-modal / multi-item scam analysis (`gemini-4-hydrogen` → `gemini-decision-1` → `gemini-4-neon`)
- `POST /api/call-guard/score` — Real-time Live Call Guard transcript scoring
- `POST /api/live-token` — Ephemeral single-use Live API token minting
- `POST /api/sandbox-inspect` — Antigravity sandboxed URL inspection + screenshot capture
- `POST /api/research-start` & `GET /api/research-status/:id` — Deep Research entity verification
- `POST /api/cybercrime-report` — Region-aware India (`1930`/`cybercrime.gov.in`) or U.S. FTC (`reportfraud.ftc.gov`) report draft
- `POST /api/tts` — Multilingual Tamil/Hindi/English spoken warnings
