# Nagar Sathi 55555 — Complete Architecture, Data Flow & Backend Guide

This document explains every moving part of **Nagar Sathi 55555**: how data flows end-to-end from a button press or voice recording to the Officer Desk and back as an SMS, how the current local backend/storage works, and how to upgrade it to a real telecom + database deployment in Nepal.

---

## 1. Complete End-to-End Data Flow

```mermaid
flowchart LR
    subgraph Citizen["Citizen Device (55555 Phone)"]
        KP["Keypad 2G IVR\n(DTMF 0-9 * #)"]
        VR["Voice Msg Mode\n(MediaRecorder Mic)"]
        AI["AI Voice Mode\n(SpeechRecognition / Text)"]
        SMS["Citizen SMS Inbox\n(+ Arrival Chime)"]
    end

    subgraph Frontend["Browser Audio & UI Engines"]
        DTMF["lib/dtmfEngine.js\nWeb Audio DTMF / Ringback / SMS Chime"]
        MP3["public/ivr/prompt-00..48.mp3\nne-NP-HemkalaNeural Clips"]
        BR["BridgeVisualizer.js\nLive 4-Stage Pipeline Trace"]
    end

    subgraph Backend["Next.js API Layer (app/api/)"]
        API_STATE["GET / POST /api/state\nState Machine & SMS Push"]
        API_AUDIO["POST /api/audio\nGET /api/audio/[file]"]
        API_VA["POST /api/ivr/voice-agent\nlib/voiceIntentEngine.js"]
        API_WH["GET / POST /api/ivr/webhook\nlib/ivrMachine.js (Twilio TwiML)"]
    end

    subgraph Storage["Local Persistence Layer"]
        JSON[".ivr-store.json\n(Atomic tmp + rename)"]
        AUDIO_DIR[".ivr-audio/\nUUID .webm/.wav/.ogg/.mp3"]
    end

    subgraph Officer["Ward Officer Desk (WebMirrorPanel.js)"]
        PLAY["HTML5 Audio Player\nListen to Citizen Voice"]
        REPLY["Send Direct SMS Reply\n(action: sms_reply)"]
        STAT["Update Status / Notice\n/ Office Open-Close"]
    end

    KP --> DTMF
    KP --> MP3
    KP --> BR
    KP --> API_STATE

    VR -->|"1. multipart/form-data"| API_AUDIO
    API_AUDIO --> AUDIO_DIR
    VR -->|"2. POST audioUrl + ward/type"| API_STATE

    AI --> API_VA
    API_VA -->|"Optional Gemini/OpenAI"| API_VA
    API_VA --> API_STATE

    API_STATE --> JSON
    API_WH --> JSON

    JSON -->|"Poll every 2.5s"| Officer
    AUDIO_DIR -->|"Stream bytes"| PLAY
    REPLY -->|"action: sms_reply"| API_STATE
    STAT -->|"status / notice / office"| API_STATE
    API_STATE -->|"appendSms() → smsInbox[]"| SMS
```

### Step-by-Step Flow for Every Feature

1. **Keypad 2G IVR (`KeypadPhone.js` → `lib/dtmfEngine.js` → `app/api/state/route.js`)**
   - User dials `55555` and presses **CALL** → plays ringback tone (`440 + 480 Hz`), starts call timer, plays `prompt-34.mp3` + `prompt-01.mp3`.
   - Pressing a key triggers its authentic dual-tone DTMF frequency (e.g., `2` = `697 + 1336 Hz`), updates `BridgeVisualizer`, and runs the finite-state machine in `handleKeyPress()`.
   - Pressing **END** (or `Esc`) immediately runs `endCallSession()`, which cancels MP3 playback, browser TTS, `SpeechRecognition`, and any active `MediaRecorder` safely (even if `busy` is true or in another tab).
   - Writes (complaints, callbacks, feedback, ratings, appointment bookings) POST to `/api/state`, which writes `.ivr-store.json` atomically and appends an SMS receipt into `smsInbox`.

2. **Voice Recording → Officer Listens → SMS Reply**
   - Citizen opens **Voice Msg** (or Option `2` → `voiceNote`), selects Ward & Issue Category, records via `MediaRecorder`.
   - On **Stop**, the browser uploads the audio blob as `multipart/form-data` to `POST /api/audio`.
   - `app/api/audio/route.js` checks size (≤ 10 MB), detects format (`webm`/`ogg`/`wav`/`mp4`/`mp3`), and saves a UUID filename inside `.ivr-audio/`.
   - Citizen clicks **Send Voice Recording to Ward Officer** → `POST /api/state` creates `CMP-XXXX` with `channel: 'voice-recording'`, `audioUrl: '/api/audio/<uuid>.webm'`, `audioDurationSec`, and immediately pushes a Darta SMS confirmation to `smsInbox`.
   - Officer opens **Officer Desk (SMS)** → filters by **Voice Notes** → plays the recording directly via `GET /api/audio/<uuid>.webm` → types or picks a quick Nepali template → clicks **Send SMS**.
   - `POST /api/state` (`action: 'sms_reply'`) saves the reply in `targetCase.officerReplies[]`, updates `history[]`, and pushes `"Officer Reply (CMP-XXXX)"` into `smsInbox[]`.
   - Within the response (or within 2.5s on another tab/browser), the citizen phone plays the SMS arrival chime, increments the unread SMS badge, and pops a toast banner.

3. **AI Voice Agent (`KeypadPhone.js` → `app/api/ivr/voice-agent/route.js` → `lib/voiceIntentEngine.js`)**
   - Browser `SpeechRecognition` transcribes Nepali (`ne-NP`) or English (`en-US`) speech (or user clicks a sample/types).
   - `parseLocalVoiceIntent()` converts Devanagari digits (`०–९` → `0–9`), detects intent (`check_status`, `report_issue`, `service_info`, `read_notice`, `project_status`, `book_appointment`, `request_callback`), and extracts entities (ward, category, landmark, phone, reference ID).
   - If `GEMINI_API_KEY` or `OPENAI_API_KEY` exists in `.env.local`, `enhanceWithLlmIfConfigured()` polishes the bilingual reply without inventing IDs or fees.
   - Actionable intents (`report_issue`, `request_callback`) execute `applyAction()` directly on the store and send an SMS receipt.

4. **Real Telecom Webhook (`app/api/ivr/webhook/route.js` → `lib/ivrMachine.js`)**
   - Kept live as a backend API ready for Twilio / Asterisk / Nepal Telecom SIP trunks (removed from the citizen UI to keep the demo focused). Accepts form-encoded `Digits` or JSON and returns TwiML XML (`<Response><Gather>/<Record>/<Play>`).

---

## 2. Current Local Backend & Storage Schema

### Why JSON + File Storage right now?
- Zero external setup, works 100% offline during presentations, persists across server restarts, and uses **atomic writes** (write `.ivr-store.json.tmp` → `renameSync`) so partial writes cannot corrupt data.

### `.ivr-store.json` Structure
```json
{
  "closed": false,
  "notice": "English live notice...",
  "noticeNe": "नेपाली लाइभ सूचना...",
  "projects": [
    { "id": "PRJ-01", "titleEn": "...", "titleNe": "...", "progress": 60, "budgetLabel": "NPR 18.5 Lakh", "updated": "..." }
  ],
  "cases": [
    {
      "id": "CMP-1024",
      "name": "Ward 5",
      "type": "Drainage",
      "status": "Reported",
      "channel": "voice-recording | keypad-ivr | ai-voice | web",
      "priority": "Critical | High | Medium | Normal",
      "note": "Summary or latest officer reply",
      "callerPhone": "9847-550123",
      "location": { "area": "Ward 5 Area" },
      "audioUrl": "/api/audio/<uuid>.webm",
      "audioDurationSec": 8,
      "transcript": "optional spoken transcript",
      "officerReplies": [
        { "id": "REP-...", "text": "हामीले तपाईंको आवाज सन्देश सुन्यौं...", "timestamp": "ISO-8601" }
      ],
      "slot": "10:30 AM",
      "rating": 5,
      "history": ["Officer SMS • ...", "Reported • ..."],
      "createdAt": "ISO-8601"
    }
  ],
  "smsInbox": [
    {
      "id": "SMS-...",
      "from": "55555",
      "to": "9847-550123",
      "title": "Officer Reply (CMP-1024)",
      "body": "...",
      "refId": "CMP-1024",
      "timestamp": "ISO-8601"
    }
  ]
}
```

### `.ivr-audio/` Binary Storage
- Stores raw uploaded audio clips named `<uuid>.<ext>`.
- Reads are strictly validated by `SAFE_AUDIO_REGEX` (`/^[0-9a-f-]{36}\.(webm|ogg|wav|m4a|mp3|mp4)$/i`) to prevent path traversal attacks.

---

## 3. Real-World Nepal Production Architecture

To turn this prototype into a live municipal helpline handling real keypad phones across Nepal:

| Layer | Current Prototype | Production Replacement |
| :--- | :--- | :--- |
| **Telephony / Voice Line** | In-browser Nokia simulator + `/api/ivr/webhook` | Nepal Telecom / Ncell toll-free SIP trunk → **Asterisk / FreeSWITCH** or **Twilio Voice** |
| **Database** | `.ivr-store.json` (single file) | **PostgreSQL (Supabase / Neon / RDS)** with tables: `cases`, `case_events`, `officer_replies`, `sms_logs`, `notices`, `projects`, `users` |
| **Voice Audio Storage** | `.ivr-audio/` local folder | **S3 / Cloudflare R2 / Supabase Storage** (private bucket + signed playback URLs) |
| **SMS Gateway** | `smsInbox[]` simulated array | **Sparrow SMS / Akash SMS / AakashTel / Twilio SMS** API with delivery webhooks |
| **Speech-to-Text (Nepali)** | Browser `SpeechRecognition` | **Whisper / Google Chirp 2 / ElevenLabs Scribe** (handles noisy 8kHz phone audio & regional Nepali accents) |
| **Text-to-Speech (Nepali)** | 49 bundled MP3s + browser TTS fallback | **Azure `ne-NP-HemkalaNeural` / Google TTS** cached on CDN so dynamic notices also sound natural |
| **Real-Time Sync** | 2.5s `setInterval` polling | **WebSockets / Server-Sent Events (SSE) / Supabase Realtime** |
| **Auth & Security** | Demo PIN `1234`, open Officer Desk | **OTP via SMS** for citizens; **RBAC + JWT / NextAuth** + audit logs for Ward Officers |

---

## 4. Prioritized Roadmap to Improve Even Further

1. **Real Nepali Phone-Quality STT + Auto-Transcription:** Automatically transcribe every uploaded voice recording into Nepali text inside the Officer Desk so officers can scan 50 tickets quickly before listening.
2. **Duplicate Issue Detection & Priority Auto-Ranking:** Group multiple calls from the same ward/category into one urgent ticket with a caller count (`+14 callers reported this`).
3. **Real SMS Delivery Integration:** Swap `appendSms()` to call Sparrow SMS / Twilio when `SMS_API_KEY` is present while keeping the in-app SMS inbox mirror.
4. **PostgreSQL + Auth Migration:** Move `lib/serverStore.js` behind a database repository interface (`cases`, `audio_assets`, `sms_messages`, `officers`).
5. **Callback Audio / Outbound Voice Notification:** Let officers send either an SMS reply **or** a spoken Nepali TTS callback update for elderly citizens who cannot read SMS.
6. **Ward Analytics & SLA Alerts:** Track average response time per ward, overdue `High`/`Critical` complaints, and IVR-vs-Web inclusion ratio.
