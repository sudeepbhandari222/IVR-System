# Nagar Sathi — Judge Q&A Code Map

Quick lookup table mapping every feature on screen to its exact file and function. For the full architecture diagram and database schema, see [ARCHITECTURE_AND_DATAFLOW.md](./ARCHITECTURE_AND_DATAFLOW.md).

## 1. Core IVR & Backend Engines (`lib/`)

| Feature on Screen | Exact File | Exact Function / Export | Plain-English Explanation |
| :--- | :--- | :--- | :--- |
| Helpline prompts, ward landmarks, events & seed data | `lib/ivrData.js` | `IVR_MENUS`, `WARD_LANDMARKS`, `getLandmarksForWard()`, `EVENT_STATUSES`, `MAX_VOICE_RECORDING_SEC`, `createSeedState()` | Central catalog including distinct landmarks for all 17 Tilottama wards, 6 services, 6 issue types, 4 authority events, and 35s recording cap. |
| Smart priority & auto-ranking | `lib/priority.js` | `calculatePriorityScore()`, `getPriorityTier()`, `sortCasesByPriority()` | Scores open issues (0–100) by urgency + repeat citizen reports + reopened status so multi-reported issues rise to #1 automatically. |
| Real telephone DTMF & SMS chime | `lib/dtmfEngine.js` | `getDtmfFrequencies(key)`, `createDtmfEngine()` | Web Audio API synthesizer generating DTMF keypad tones, ringback, SMS arrival chime, and hang-up tone. |
| JSON database, duplicate merging & SMS | `lib/serverStore.js` | `findDuplicateOpenComplaint()`, `applyAction()`, `appendSms()`, `saveAudioBuffer()` | Merges repeat complaints (same ward + category + landmark) into one ticket with `reportCount` and `voiceNotes[]`, boosts priority, and sends bullet-point SMS. |
| Telecom TwiML webhook builder | `lib/ivrMachine.js` | `buildTwimlResponse({ digits, baseUrl, state })` | Generates Twilio TwiML XML & SIP JSON from the exact same live state (ready for real phone lines). |
| Bundled Nepali voice clip mapping | `lib/voiceClips.json` | JSON map → `/public/ivr/prompt-00.mp3`..`prompt-48.mp3` | Maps exact Nepali prompt text to pre-recorded `ne-NP-HemkalaNeural` MP3 files. |

## 2. Full-Stack API Routes (`app/api/`)

| Endpoint | Exact File | Handler | Purpose |
| :--- | :--- | :--- | :--- |
| `GET / POST /api/state` | `app/api/state/route.js` | `GET()`, `POST(request)` | Reads/updates ward records, authority events, notices, office state, officer SMS replies (`sms_reply`), and bullet-point citizen SMS inbox. |
| `POST /api/audio` | `app/api/audio/route.js` | `POST(request)` | Accepts recorded citizen voice descriptions (≤ 35s / 10 MB) and saves them safely under `.ivr-audio/<uuid>.<ext>`. |
| `GET /api/audio/[file]` | `app/api/audio/[file]/route.js` | `GET(request, context)` | Streams stored citizen voice recordings to HTML5 `<audio>` players in the Mirror & Officer Desk. |
| `GET / POST /api/ivr/webhook` | `app/api/ivr/webhook/route.js` | `GET(request)`, `POST(request)` | Carrier webhook endpoint compatible with Twilio TwiML XML and Asterisk/SIP JSON. |

## 3. Focused UI Components (`components/`)

| Screen Area | Exact File | Component / Key Function | Purpose |
| :--- | :--- | :--- | :--- |
| Studio layout & polling sync | `components/IvrStudio.js` | `IvrStudio`, `sendAction()`, `handleIncomingState()`, `pushBridgeEvent()` | Coordinates the 3-column studio, 2.5s polling sync, auto-opens Events tab on `*`, theme/language toggles, and bullet-point SMS toast + chime. |
| Centerpiece keypad phone | `components/KeypadPhone.js` | `KeypadPhone`, `speakMixedQueue()`, `endCallSession()`, `handleKeyPress()`, `startVoiceNoteRecording()` | 2 modes (`Keypad`, `SMS`), unconditional `END` call reset, reads every visible option aloud (MP3 + smart TTS), `*` opens live Ward Events, voice recording gated strictly at the final complaint step with 35s hard auto-cutoff, and bullet-point SMS Inbox. |
| Center animated pipeline visualizer | `components/BridgeVisualizer.js` | `BridgeVisualizer` | Sequentially animates a glowing signal packet box-to-box (`1→2→3→4`, or `3→4` for officer SMS/events) and keeps the Session Activity Log. |
| Right web mirror, events & officer desk | `components/WebMirrorPanel.js` | `WebMirrorPanel`, `handleSendSmsReply()`, `handleAddEvent()` | Live Web Mirror + live Authority Events directory (`Ongoing`, `Upcoming`, `Completed`, `Postponed`) + Officer Desk (SMS reply box, voice playback, and event management). |
