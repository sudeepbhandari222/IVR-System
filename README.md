# Nagar Sathi — Voice-to-Web IVR Bridge

**Nagar Sathi** bridges basic 2G keypad mobile phones and modern digital government portals in Nepal. Rural and elderly citizens who do not use touchscreens or mobile apps can dial **`55555`** to hear guided Nepali voice prompts, report civic issues with a **35-second voice recording**, check live **ward authority events**, track application statuses, and receive clear **bullet-point SMS replies** directly from Ward Officers.

*(Student prototype using fictional Tilottama Ward 5 demo records only.)*

## Key Features

- **Unified Nepali Voice (`ne-NP-HemkalaNeural`):** 72 bundled MP3 clips (`public/ivr/prompt-00.mp3`–`prompt-71.mp3`) plus a cached dynamic TTS route (`POST /api/tts`) so every menu option, event, notice, and confirmation sounds consistent.
- **Tactile Keypad Phone Simulator:** Dial `55555` with authentic Web Audio DTMF tones, ringback, hangup beep, and SMS arrival chime. Unconditional `END` button cancels all active audio, timers, and mic recording immediately.
- **17 Ward-Specific Landmark Sets:** Entering any Tilottama ward (`1–17#`) displays and speaks that exact ward's 4 distinct local landmarks (e.g., Ward 1 → `Shankarnagar Chowk`, Ward 5 → `Near School Gate`, Ward 15 → `Kotihawa Chowk`).
- **Gated 35-Second Voice Recording:** Inside Complaint (`2` → Category → Ward# → Landmark), citizens record a voice description up to 35 seconds (with live timer, progress bar, and hard auto-cutoff) saved securely under `.ivr-audio/`.
- **Smart Duplicate Merging & Auto-Priority Ranking:** Repeat reports of the same open issue (**Ward + Category + Landmark**) merge into one ticket instead of creating duplicates, combine all caller voice notes (`voiceNotes[]`), boost the urgency score (`lib/priority.js`), and auto-rank the most-reported problems at `#1` in both the **Live Web Mirror** and **Officer Desk (SMS)**.
- **Live Authority Events (`*` Key + Website Tab):** Citizens dial `*` to hear ongoing/upcoming Ward events and their live statuses. Officers can update statuses or publish new events inside **Officer Desk (SMS)**.
- **Direct Officer SMS Replies & Bullet-Point Inbox:** Officers listen to citizen voice notes and reply via SMS (with quick Nepali templates). Citizens receive structured, checkmark bullet-point SMS messages in the phone's **SMS** inbox.
- **Animated Live Voice-to-Web Bridge:** Visualizes every call, keypress, API call, and officer SMS reply flowing step-by-step across the 4-stage pipeline, complete with a **Session Activity Log**.
- **Twilio / Asterisk Webhook Ready:** Includes `GET/POST /api/ivr/webhook` emitting valid TwiML XML and SIP JSON from the exact same live store.

## Run Locally

```bash
npm install
npm run dev
```

Open **http://localhost:3210** in your browser.

### Quick Demo Walkthrough
- **Dial `55555` → `CALL`** → Press **`2`** (Complaint) → **`1`** (Drainage) → **`1#`** (Ward 1 landmarks) → **`1`** (Shankarnagar Chowk) → record up to 35s → **`1`** (Submit). Repeat the same steps to watch it **merge** into the same ticket and boost priority!
- **Press `*`** during a live call to hear authority events and open the **Events** tab.
- **Press `3` → `2041#` → `1234#`** to check Maya Thapa's Social Security Allowance status.
- Open **Officer Desk (SMS)** to listen to voice recordings and send a direct SMS reply back to the citizen phone.

## Documentation

- [CODE_MAP.md](./CODE_MAP.md) — Exact file and function lookup table for every feature.
- [ARCHITECTURE_AND_DATAFLOW.md](./ARCHITECTURE_AND_DATAFLOW.md) — End-to-end data flow, storage schema, and production Nepal telecom roadmap.

## Tech Stack

- **Frontend:** Next.js 15 (App Router, JavaScript), React 19, Tailwind CSS, Lucide Icons, bundled Inter + Noto Sans Devanagari fonts
- **Audio & Telephony:** Web Audio API DTMF synthesizer, `MediaRecorder`, 72 `ne-NP-HemkalaNeural` MP3 clips, `edge-tts` dynamic TTS endpoint (`/api/tts`), TwiML webhook (`/api/ivr/webhook`)
- **Local Storage:** Atomic JSON store (`.ivr-store.json`) and UUID-validated audio storage (`.ivr-audio/`) — ignored by Git
