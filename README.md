# ScamShield

**Put a suspicious call on speaker. ScamShield listens, warns in Tamil, Hindi, or English, and alerts you before any money moves.**

[![TypeScript](https://img.shields.io/badge/TypeScript-5%2B-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![Express](https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=white)](https://expressjs.com/)
[![Firebase](https://img.shields.io/badge/Firebase-Auth%20%26%20Firestore-FFCA28?logo=firebase&logoColor=black)](https://firebase.google.com/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![PWA](https://img.shields.io/badge/PWA-Installable-5A0FC8)](https://web.dev/progressive-web-apps/)

---

## Why ScamShield

Scammers target parents first—exploiting urgency during live phone calls, WhatsApp forwards, fake links, and payment requests.

- **₹22,495 crore** lost to cyber fraud reported in India in 2025 *(Ministry of Home Affairs)*
- **1,03,488 senior citizens** reported fraud worth **₹4,005 crore** in 2025 *(MHA, Rajya Sabha)*

ScamShield pairs an **elder-friendly Parent app** with a **real-time Guardian Dashboard** and full-screen **`/stage` Presenter View**, combining sub-second scam triage, live speakerphone call monitoring, sandboxed link inspection, and a human-in-the-loop **Pause Before Pay** gate across **India** and the **United States**.

---

## System Architecture

```mermaid
flowchart TB
    subgraph Clients["Client Layer (React 19 + Vite PWA)"]
        Parent["Parent App<br/>Live Call Guard · Multi-Item Check<br/>Voice Assistant · Pause Before Pay"]
        Guardian["Guardian Dashboard<br/>Live Alerts · HOLD / Safe Controls<br/>Weekly Trends · Report Drafts"]
        Stage["Presenter View (/stage)<br/>Full-Screen Guardian Dashboard<br/>+ Live Parent Phone Mirror"]
    end

    subgraph Firebase["Firebase (Auth + Cloud Firestore)"]
        Auth["Firebase Authentication<br/>Google Sign-In"]
        DB[("Cloud Firestore<br/>families · parentLiveState<br/>alerts · checks · summaries<br/>radarReports · scamPatterns")]
    end

    subgraph Server["Backend Server (Express + TypeScript, Port 3000)"]
        API["REST API (/api/*)<br/>server/routes.ts"]
        WS["Live Audio WebSocket Proxy<br/>server/liveGuard.ts"]
        Orch["Scam Orchestration Engine<br/>server/scamService.ts"]
    end

    subgraph Gemini["Gemini Model & Agent Suite (Server-Side API Key)"]
        D1["gemini-decision-1<br/>Decisions API (v1beta)<br/>Sub-second calibrated triage"]
        Neon["gemini-4-neon<br/>Interactions API<br/>Escalation · Video · Drafts"]
        Hydro["gemini-4-hydrogen<br/>Interactions API (Parallel)<br/>Per-item fan-out workers"]
        Live["gemini-3.5-transcribe-live<br/>& gemini-3.8-live<br/>Ephemeral Token + Live Audio"]
        Sandbox["antigravity-preview-09-2026<br/>Sandboxed Link X-Ray<br/>Redirects & Screenshots"]
        Research["deep-research-preview-04-2026<br/>Investment Entity Registry<br/>Verification + Citations"]
        TTS["gemini-3.8-flash-lite-tts<br/>Tamil / Hindi / English<br/>Spoken Warnings"]
    end

    Parent <-->|"Real-time onSnapshot"| DB
    Guardian <-->|"Real-time onSnapshot"| DB
    Stage <-->|"Live Mirror + Controls"| DB
    Clients --> Auth

    Parent -->|"HTTPS /api/*"| API
    Guardian -->|"HTTPS /api/*"| API
    Stage -->|"HTTPS /api/*"| API
    Parent <-->|"PCM Audio Stream"| WS
    Parent -.->|"Single-Use Ephemeral Token"| Live

    API --> Orch
    WS --> Live
    Orch --> D1
    Orch --> Neon
    Orch --> Hydro
    Orch --> Sandbox
    API --> Research
    API --> TTS
```

---

## Core User & Detection Flows

### 1. Live Call Guard + Pause Before Pay Flow

```mermaid
sequenceDiagram
    autonumber
    actor Parent as Parent (Speakerphone)
    participant App as Parent App (LiveCallGuard)
    participant Server as Express Server
    participant Live as Gemini Live API
    participant D1 as Decision 1 / Neon
    participant FS as Cloud Firestore
    actor Guardian as Guardian Dashboard / /stage

    Parent->>App: Tap "Listen to this call"
    App->>Server: POST /api/live-token
    Server-->>App: Single-use ephemeral token (model-locked)
    App->>FS: parentLiveState = { phase: "listening" }
    FS-->>Guardian: /stage mirror updates to LISTENING

    loop Real-time speakerphone audio (16kHz 16-bit PCM mono)
        Parent->>App: AudioWorklet mic stream
        App->>Live: Stream PCM audio
        Live-->>App: Live high-contrast captions
        App->>FS: Stream latest caption to parentLiveState
    end

    loop Every 5s or finalized segment
        App->>Server: POST /api/call-guard/score (transcript)
        Server->>D1: gemini-decision-1 (is_scam, asks_for, scam_type, authority)
        alt Low confidence or high-risk demand
            Server->>D1: Escalate to gemini-4-neon (thinking_level)
        end
        D1-->>Server: Calibrated verdict + red flags + Why details
        Server-->>App: Risk score & action
    end

    rect rgba(220, 38, 38, 0.12)
        Note over App,Guardian: Scam or money/OTP/remote-app demand detected
        App->>Server: POST /api/tts (Tamil / Hindi / English)
        Server-->>App: Spoken warning audio
        App->>Parent: Full-screen red alert + vibrate + spoken warning
        App->>FS: Create urgent Pause-Before-Pay alert + phase: "paused"
        FS-->>Guardian: Urgent alert + chime + /stage mirror shows PAUSED
        App->>Parent: "Stop. Call Guardian before you pay or share anything."
    end

    Guardian->>FS: Tap "HOLD — it's a scam" or "It's safe"
    FS-->>App: Instant parent screen update + safety timeline logged
    FS-->>Guardian: /stage mirror updates to GUARDIAN DECISION
    Guardian->>Server: Optional: POST /api/cybercrime-report (IN 1930 or US FTC draft)
```

---

### 2. Multi-Item Parallel Check, Link X-Ray & Explainability Flow

```mermaid
flowchart LR
    Input["Forwarded Message<br/>Text · Multiple Links<br/>Screenshots · Audio · Video"] --> CheckAPI["POST /api/check"]

    CheckAPI --> Split{"Multiple items<br/>(links / images / text)?"}

    Split -->|"Yes (Parallel Fan-Out)"| Workers["Promise.all()<br/>gemini-4-hydrogen Workers<br/>thinking_level: medium<br/>Structured JSON Schema"]
    Split -->|"Single Item"| Triage["gemini-decision-1<br/>Decisions API (v1beta)<br/>Calibrated Probabilities"]

    Workers --> Flagged{"needs_sandbox<br/>== true?"}
    Flagged -->|"Yes (Parallel)"| Antigravity["antigravity-preview-09-2026<br/>Sandboxed Browser Inspection<br/>Final URL · Redirect Chain<br/>Domain Age · Screenshot"]
    Flagged -->|"No"| Triage
    Antigravity --> Triage

    Triage --> Route{"Confidence < 0.85<br/>or High Risk?"}
    Route -->|"Confident"| Output["Final Verdict +<br/>Why ScamShield Decided"]
    Route -->|"Escalate"| Neon["gemini-4-neon<br/>Deep Reasoning & Red Flags"]
    Neon --> Output

    Output --> Investment{"Investment Scam<br/>Named Entity?"}
    Investment -->|"Yes"| DeepRes["deep-research-preview-04-2026<br/>SEBI / RBI (IN) or SEC / FINRA (US)<br/>Cited Registration Check"]
    DeepRes --> Output

    Output --> PauseCheck{"Asks for Money, OTP,<br/>Remote App, ID, Gift Card?"}
    PauseCheck -->|"Yes"| PauseModal["Trigger Pause Before Pay<br/>+ Live Guardian Alert"]
    PauseCheck -->|"No"| ResultCard["Verdict Card + Audio Readout"]
```

---

### 3. Firestore Data Model & Live Mirror Sync

```mermaid
erDiagram
    FAMILIES ||--o{ CHECKS : "has subcollection"
    FAMILIES ||--o{ ALERTS : "has subcollection"
    FAMILIES ||--o{ SUMMARIES : "has subcollection"
    USERS }o--|| FAMILIES : "paired via familyId"

    FAMILIES {
        string id PK
        string parentUid
        string guardianUid
        string parentName
        string guardianName
        string guardianPhone
        string language "ta | hi | en"
        string region "IN | US"
        string pairCode "6-digit code"
        number protectedInr
        number scamsCaughtCount
        number checksCount
        object parentLiveState "phase, caption, scamType, asksFor, alertId, guardianDecision"
    }

    CHECKS {
        string id PK
        string sourceType "text | screenshot | audio | video | live_call | share"
        string verdict "SCAM | SUSPICIOUS | SAFE"
        string scamType
        string asksFor
        number decisionLatencyMs
        boolean escalatedToNeon
        object whyDetails "Decision 1 bars, Neon reason, Hydrogen items"
        object linkXray "finalUrl, redirects, screenshot"
        object researchReport "status, cited sources"
    }

    ALERTS {
        string id PK
        string checkId
        string verdict
        string scamType
        boolean urgent
        boolean pauseBeforePay
        string status "new | confirmed_scam | false_alarm"
        string guardianDecision "hold_scam | safe"
        string decidedBy
        array pauseTimeline "detected -> paused -> decision"
        object cybercrimeDraft "IN 1930 or US FTC draft"
    }

    SUMMARIES {
        string id PK
        string summaryText
        string riskTrend "rising | stable | improving"
        number checksAnalyzed
        number scamsBlocked
    }

    USERS {
        string uid PK
        string role "parent | guardian"
        string familyId FK
    }
```

---

## Key Features

| Feature | Description |
|---|---|
| **Live Call Guard** | Captures speakerphone audio via `AudioWorklet` (16 kHz 16-bit PCM), streams live captions using short-lived server-minted ephemeral tokens, scores transcripts every 5s/segment, vibrates & plays multilingual spoken alerts, and never stores call audio. |
| **Pause Before Pay** | Full-screen human-in-the-loop safety hold when money, OTP/PIN, remote-access apps, ID documents, or gift cards/crypto are demanded. Syncs live with the Guardian's **HOLD** / **Safe** decision and logs the full timeline. Includes a 10-minute secondary confirmation escape hatch so parents are never trapped. |
| **Why ScamShield Decided** | Expandable explainability panel on every check, alert, and call summary. Shows simple language for parents and full technical detail for guardians (Decision 1 probability bars & latency, Neon escalation reasoning, parallel Hydrogen worker statuses, Antigravity Sandbox Link X-Ray screenshots, and Deep Research citations). |
| **Parallel Multi-Item Checking** | Multiple links, screenshots, and mixed forwards are processed concurrently with `gemini-4-hydrogen` workers + parallel Antigravity sandbox inspections before final Decision 1 synthesis. |
| **Guardian Presenter View (`/stage`)** | Full-screen projector layout for a signed-in guardian with large typography, live KPI metrics, interactive HOLD/Safe alert controls, and a real-time Firestore mirror of the paired parent's phone (`idle`, `listening`, `warning`, `paused`, `guardian_decision`). |
| **India & United States Region Support** | Per-family region toggle across Setup, Settings, and `/stage`. Adapts helplines, report portals, currency formatting, registry research agencies, and scam classifier categories. |
| **Voice Assistant** | Hands-free bidirectional audio assistant (`gemini-3.8-live`) over a server WebSocket proxy speaking Tamil, Hindi, or English. |

---

## India & United States Region Matrix

| Capability | India (`IN`) | United States (`US`) |
|---|---|---|
| **Primary Helpline** | `1930 Cyber Helpline` (`tel:1930`) | `Report to the FTC` (`reportfraud.ftc.gov`) |
| **Report Draft Format** | Indian National Cybercrime Portal (`cybercrime.gov.in`) | Federal Trade Commission Fraud Report (`reportfraud.ftc.gov`) |
| **Investment Verification** | SEBI / RBI registry checks | SEC / FINRA / CFTC / FTC registry checks |
| **Currency Display** | `₹` (`en-IN`) | `$` (`en-US`) |
| **Scam Categories** | Digital Arrest / Police, Fake Investment Tips, KYC Update, UPI Collect Request, Parcel/Customs, Fake Job, Lottery/Prize, Relative Impersonation | Plus `toll_or_delivery` (unpaid toll / fake package texts), `bank_impersonation`, `tech_support`, `government_impersonation` (IRS / SSA) |

---

## Gemini Models & API Architecture

All AI calls execute server-side (or via server-minted single-use ephemeral tokens). `GEMINI_API_KEY` is never exposed to the browser.

| Model ID | API Surface | Role |
|---|---|---|
| `gemini-decision-1` | Decisions API (`v1beta`) | Sub-second calibrated scam triage (`is_scam`, `asks_for`, `scam_type`, `impersonates_authority`) |
| `gemini-4-neon` | Interactions API (`thinking_level`) | Escalation reasoning, video/screenshot analysis, cybercrime/FTC drafts, weekly trends, scam lessons |
| `gemini-4-hydrogen` | Interactions API (`thinking_level: "medium"`) | Parallel per-item worker fan-out for multi-link / multi-image / mixed forwards |
| `gemini-3.5-transcribe-live` / `gemini-3.8-live` | Live API | Real-time speakerphone transcription (ephemeral token) & bidirectional Voice Assistant |
| `antigravity-preview-09-2026` | Interactions API (Managed Sandbox) | Safe off-device URL inspection, redirect chains, domain age, credential checks, and landing-page screenshots |
| `deep-research-preview-04-2026` | Interactions API (Deep Research) | Background regulatory verification for investment companies/apps with cited URLs |
| `gemini-3.8-flash-lite-tts` / `gemini-3.8-flash-tts` | `generateContent` (Audio) | Spoken warnings in Tamil, Hindi, and English |

---

## API Reference

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/health` | Service health check |
| `POST` | `/api/check` | Single or parallel multi-item scam check (text, links, screenshots, audio) |
| `POST` | `/api/call-guard/score` | Live Call Guard transcript scoring & escalation |
| `POST` | `/api/live-token` | Mints short-lived, single-use ephemeral token locked to Live transcription model |
| `POST` | `/api/sandbox-inspect` | Sandboxed URL inspection via Antigravity (returns redirect chain & screenshot path) |
| `GET` | `/api/sandbox-screenshot/:filename` | Serves sandbox-captured landing-page screenshots |
| `POST` | `/api/video-check` | Uploaded video scam analysis |
| `POST` | `/api/research-start` | Starts Deep Research entity verification (`IN` or `US` regulators) |
| `GET` | `/api/research-status/:interactionId` | Polls Deep Research status and returns cited findings |
| `POST` | `/api/cybercrime-report` | Generates editable India (`1930`) or U.S. FTC (`reportfraud.ftc.gov`) report draft |
| `POST` | `/api/weekly-summary` | Computes guardian weekly trend digest |
| `POST` | `/api/tts` | Synthesizes spoken warning audio in Tamil, Hindi, or English |

---

## Project Structure

```text
├── server.ts                          # Express + Vite SPA server & WebSocket attachment
├── server/
│   ├── gemini.ts                      # Server-only GoogleGenAI clients (default, v1beta, v1alpha)
│   ├── scamService.ts                 # Decision 1, Neon, Hydrogen parallel fan-out, Sandbox, Call Guard
│   ├── liveGuard.ts                   # Gemini Live WebSocket proxy for Voice Assistant
│   └── routes.ts                      # REST endpoints (/api/*)
├── shared/
│   ├── constants.ts                   # Model IDs, RegionConfig (IN/US), scam types
│   └── types.ts                       # Shared TypeScript interfaces
├── src/
│   ├── App.tsx                        # Auth, Firestore listeners, Parent/Guardian shell, /stage route
│   ├── firebase.ts                    # Firebase SDK init & Google Auth helpers
│   ├── services/firestoreService.ts   # Family, alert, check, and parentLiveState Firestore sync
│   ├── i18n/translations.ts           # UI copy & scam category labels
│   └── components/
│       ├── LandingScreen.tsx          # Public landing page with official 2025 MHA stats
│       ├── ParentHome.tsx             # Elder-first home screen
│       ├── LiveCallGuard.tsx          # Speakerphone AudioWorklet + live captions + warnings
│       ├── PauseBeforePayModal.tsx    # Full-screen Pause Before Pay safety step
│       ├── CheckScreen.tsx            # Message, link, screenshot, audio, and video checker
│       ├── VoiceAssistant.tsx         # Hands-free Gemini Live voice companion
│       ├── GuardianDashboard.tsx      # Guardian alerts, HOLD/Safe controls, weekly summary, drafts
│       ├── StagePresenterView.tsx     # Full-screen /stage projector view + live parent phone mirror
│       ├── WhyScamShieldDecided.tsx   # Expandable explainability panel (parent & guardian modes)
│       ├── HistoryScreen.tsx          # Family check history & Pause-Before-Pay timelines
│       ├── ScamRadarScreen.tsx        # Community scam radar & pattern memory
│       ├── ImpactScreen.tsx           # Aggregated protection counters
│       ├── SetupScreen.tsx            # 6-digit / QR family pairing & region selection
│       └── SettingsScreen.tsx         # Language, region, theme, and family controls
├── firestore.rules                    # Enforced Firestore security rules
├── firebase-blueprint.json            # Firestore data schema blueprint
├── agent.md                           # Technical guide for automated reviewers & AI agents
└── security_spec.md                   # Security design notes
```

---

## Getting Started

### Prerequisites

- Node.js 20+
- A Gemini API key (`GEMINI_API_KEY`)
- A Firebase project configured in `firebase-applet-config.json` (Authentication + Cloud Firestore)

### Installation & Local Development

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env` and set your secrets:
   ```env
   GEMINI_API_KEY="your-server-side-gemini-api-key"
   APP_URL="http://localhost:3000"
   ```

3. **Run the development server (port 3000):**
   ```bash
   npm run dev
   ```

4. **Type-check and build for production:**
   ```bash
   npm run lint
   npm run build
   npm start
   ```

5. **Open Presenter View:**
   Sign in as a paired guardian and click **Presenter View (`/stage`)** on the Guardian Dashboard, or navigate directly to `/stage`.

---

## Safety & Privacy Principles

- **No call audio stored:** Live Call Guard processes audio strictly in memory/stream and asks for explicit consent before saving any call transcript.
- **No autonomous money or legal actions:** ScamShield never transfers money, never contacts scammers, and never auto-submits government reports—cybercrime and FTC reports stay editable drafts submitted by the family.
- **No browser exposure to malicious links:** Suspicious URLs are opened exclusively inside the isolated Antigravity sandbox; users only see the safe text report and captured screenshot.
- **No secrets in client code:** `GEMINI_API_KEY` remains strictly server-side; browser live transcription uses single-use, short-lived ephemeral tokens.
- **Zero lock-in:** During Pause Before Pay, if a guardian cannot respond within 10 minutes, the parent can proceed after a deliberate second confirmation.
