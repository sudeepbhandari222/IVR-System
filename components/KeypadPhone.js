'use client';

/**
 * components/KeypadPhone.js
 * ------------------------------------------------------------
 * Centerpiece feature phone simulator for Nagar Sathi.
 *
 * Audio architecture (100% single consistent voice: `ne-NP-HemkalaNeural`):
 *   - Uses explicit `speechTurn` triggers (never reactive state dependencies),
 *     so 2.5s background polling can NEVER restart or repeat the welcome audio.
 *   - Plays `prompt-34.mp3` ("नगर साथीमा स्वागत छ।") ONLY ONCE on CALL connect.
 *   - Every menu option, event, notice, and 35s voice prompt uses either a
 *     bundled `prompt-00..70.mp3` clip or `/api/tts` (same `ne-NP-HemkalaNeural`
 *     voice cached on disk) — ZERO jarring robotic browser fallback voices.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Mail,
  Mic,
  Phone,
  PhoneOff,
  Send,
  Square,
} from 'lucide-react';
import {
  APPOINTMENT_SLOTS,
  DEFAULT_CALLER_PHONE,
  DEMO_PIN,
  HELPLINE_NUMBER,
  ISSUE_CATEGORIES,
  IVR_MENUS,
  MAX_VOICE_RECORDING_SEC,
  SERVICE_CATALOG,
  STATUS_VOICE_NE,
  WARD_LANDMARK_MP3,
  getLandmarksForWard,
} from '../lib/ivrData';
import { createDtmfEngine } from '../lib/dtmfEngine';
import voiceClips from '../lib/voiceClips.json';

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || '';
const IS_STATIC = process.env.NEXT_PUBLIC_STATIC_EXPORT === '1';

const DIGIT_WORDS_NE = [
  'शून्य',
  'एक',
  'दुई',
  'तीन',
  'चार',
  'पाँच',
  'छ',
  'सात',
  'आठ',
  'नौ',
];

const DEFAULT_NOTICE_EN =
  'Ward 5 consultation: Drainage upgrade near Manigram School this Friday at 11 AM. Senior citizen allowance renewal is open all week.';

const EVENT_MP3_MAP = {
  'EVT-01': 'prompt-57.mp3',
  'EVT-02': 'prompt-58.mp3',
  'EVT-03': 'prompt-59.mp3',
  'EVT-04': 'prompt-60.mp3',
};

const EVENT_STATUS_MP3 = {
  Ongoing: 'prompt-61.mp3',
  Upcoming: 'prompt-62.mp3',
  Completed: 'prompt-63.mp3',
  Postponed: 'prompt-64.mp3',
};

const KEYPAD_KEYS = [
  { digit: '1', letters: 'SVC' },
  { digit: '2', letters: 'ABC' },
  { digit: '3', letters: 'DEF' },
  { digit: '4', letters: 'GHI' },
  { digit: '5', letters: 'JKL' },
  { digit: '6', letters: 'MNO' },
  { digit: '7', letters: 'PQRS' },
  { digit: '8', letters: 'TUV' },
  { digit: '9', letters: 'WXYZ' },
  { digit: '*', letters: 'EVT' },
  { digit: '0', letters: 'MENU' },
  { digit: '#', letters: 'OK' },
];

const SMS_CATEGORY_META = {
  'officer-reply': {
    label: 'Officer Reply',
    cardCls:
      'border-emerald-500 bg-emerald-50/85 dark:border-emerald-600 dark:bg-emerald-950/40',
    badgeCls: 'bg-emerald-700 text-white',
  },
  receipt: {
    label: 'Darta Receipt',
    cardCls: 'subtle-card',
    badgeCls: 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-200',
  },
  notice: {
    label: 'Ward Notice / Event',
    cardCls: 'subtle-card',
    badgeCls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200',
  },
  welcome: {
    label: 'Guide',
    cardCls: 'subtle-card',
    badgeCls: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
  update: {
    label: 'Status Update',
    cardCls: 'subtle-card',
    badgeCls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200',
  },
};

function formatTimer(totalSeconds) {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getSmsPoints(sms) {
  if (Array.isArray(sms.points) && sms.points.length > 0) {
    return sms.points;
  }
  return String(sms.body || '')
    .split(/(?<=[.?!।])\s+/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function digitClipSegments(textWithDigits) {
  return Array.from(String(textWithDigits || '').matchAll(/[0-9]/g), (match) => {
    const file = voiceClips[DIGIT_WORDS_NE[Number(match[0])]];
    return file ? { type: 'mp3', file } : null;
  }).filter(Boolean);
}

/**
 * Default bundled `ne-NP-HemkalaNeural` clip(s) for each menu step.
 */
function clipsForStep(stepName) {
  switch (stepName) {
    case 'main':
      return [{ type: 'mp3', file: 'prompt-49.mp3' }];
    case 'service':
      return [{ type: 'mp3', file: 'prompt-02.mp3' }];
    case 'issue':
      return [{ type: 'mp3', file: 'prompt-50.mp3' }];
    case 'ward':
      return [{ type: 'mp3', file: 'prompt-51.mp3' }];
    case 'place':
      return [{ type: 'mp3', file: 'prompt-52.mp3' }];
    case 'voiceNote':
      return [{ type: 'mp3', file: 'prompt-53.mp3' }];
    case 'callback':
      return [{ type: 'mp3', file: 'prompt-54.mp3' }];
    case 'callbackPhone':
      return [{ type: 'mp3', file: 'prompt-55.mp3' }];
    case 'ref':
      return [{ type: 'mp3', file: 'prompt-68.mp3' }];
    case 'pin':
      return [{ type: 'mp3', file: 'prompt-69.mp3' }];
    case 'feedback':
      return [{ type: 'mp3', file: 'prompt-08.mp3' }];
    case 'rate':
      return [{ type: 'mp3', file: 'prompt-09.mp3' }];
    case 'slot':
      return [{ type: 'mp3', file: 'prompt-67.mp3' }];
    default:
      return [];
  }
}

export default function KeypadPhone({
  state,
  sendAction,
  onBridgeEvent,
  smsUnread,
  onClearSmsUnread,
  isNepali,
  phoneMode,
  onPhoneModeChange,
  dtmfRefExternal,
}) {
  // IVR call state
  const [step, setStep] = useState('idle');
  const [dialBuffer, setDialBuffer] = useState(HELPLINE_NUMBER);
  const [numericInput, setNumericInput] = useState('');
  const [promptOverride, setPromptOverride] = useState(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [busy, setBusy] = useState(false);

  // Explicit audio turn: ONLY changes on user action, NEVER on background polling
  const [speechTurn, setSpeechTurn] = useState({ id: 0, segments: [] });

  // Voice recording state (ONLY unlocked at `step === 'voiceNote'`)
  const [isRecordingNote, setIsRecordingNote] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [recordedAudioUrl, setRecordedAudioUrl] = useState(null);
  const [recordedDurationSec, setRecordedDurationSec] = useState(0);
  const [recordingLabel, setRecordingLabel] = useState('');
  const [voiceDraftMeta, setVoiceDraftMeta] = useState({
    type: 'Drainage',
    ward: 5,
    area: 'Near School Gate',
    priority: 'High',
  });

  // Refs
  const callContextRef = useRef({});
  const audioPlayerRef = useRef(null);
  const playbackRunRef = useRef(0);
  const lastObjectUrlRef = useRef(null);
  const lastPlayedSegmentsRef = useRef([]);
  const dtmfRef = useRef(null);
  const inactivityTimerRef = useRef(null);
  const callStartRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const audioChunksRef = useRef([]);
  const cancelRecordingRef = useRef(false);
  const recordIntervalRef = useRef(null);
  const recordCutoffTimerRef = useRef(null);
  const recordStartRef = useRef(null);
  const autoCutoffHitRef = useRef(false);
  const eventsRef = useRef(state.events || []);

  useEffect(() => {
    eventsRef.current = state.events || [];
  }, [state.events]);

  const isCallLive = step !== 'idle';
  const isNumericStep = ['pin', 'ref', 'ward', 'callbackPhone'].includes(step);
  const menuEntry = IVR_MENUS[step] || IVR_MENUS.done;
  const displayNe = promptOverride?.[0] ?? menuEntry.ne;
  const displayEn = promptOverride?.[1] ?? menuEntry.en;
  const callTimerText = formatTimer(elapsedSeconds);

  const events = state.events || [];
  const bookedSlots = new Set((state.cases || []).map((item) => item.slot).filter(Boolean));
  const freeSlots = APPOINTMENT_SLOTS.filter((slot) => !bookedSlots.has(slot));
  const smsList = state.smsInbox || [];

  // Initialize shared DTMF synthesizer once
  useEffect(() => {
    const engine = createDtmfEngine();
    dtmfRef.current = engine;
    if (dtmfRefExternal) dtmfRefExternal.current = engine;
    return () => {
      clearTimeout(inactivityTimerRef.current);
      clearInterval(recordIntervalRef.current);
      clearTimeout(recordCutoffTimerRef.current);
      mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
      if (lastObjectUrlRef.current) URL.revokeObjectURL(lastObjectUrlRef.current);
      engine.close();
    };
  }, [dtmfRefExternal]);

  // Call duration timer
  useEffect(() => {
    if (!isCallLive) return;
    const handle = setInterval(() => {
      if (callStartRef.current) {
        setElapsedSeconds(Math.floor((Date.now() - callStartRef.current) / 1000));
      }
    }, 1000);
    return () => clearInterval(handle);
  }, [isCallLive]);

  /**
   * stopSpeech()
   * Immediately halts any playing MP3 clip and revokes temp blob URLs.
   */
  const stopSpeech = useCallback(() => {
    playbackRunRef.current += 1;
    const player = audioPlayerRef.current;
    if (player) {
      player.onended = null;
      player.onerror = null;
      player.pause();
      player.removeAttribute('src');
      player.load();
    }
    if (lastObjectUrlRef.current) {
      URL.revokeObjectURL(lastObjectUrlRef.current);
      lastObjectUrlRef.current = null;
    }
    setIsSpeaking(false);
  }, []);

  /**
   * playAudioSegments(segments)
   * Plays an ordered queue of `ne-NP-HemkalaNeural` audio segments:
   *   - `{ type: 'mp3', file: 'prompt-XX.mp3' }` (bundled static clip)
   *   - `{ type: 'dynamic', text: '...' }` (server-synthesized via /api/tts)
   */
  const playAudioSegments = useCallback(
    (segments) => {
      stopSpeech();
      if (!Array.isArray(segments) || segments.length === 0) return;

      lastPlayedSegmentsRef.current = segments;
      const runId = playbackRunRef.current;
      const queue = [...segments];

      const playNext = async () => {
        if (runId !== playbackRunRef.current) return;
        if (queue.length === 0) {
          setIsSpeaking(false);
          return;
        }
        const item = queue.shift();
        const player = audioPlayerRef.current;
        if (!player) return;

        if (item.type === 'mp3' && item.file) {
          player.src = `${BASE_PATH}/ivr/${item.file}`;
          player.onended = playNext;
          player.onerror = playNext;
          setIsSpeaking(true);
          player.play().catch(playNext);
          return;
        }

        if (item.type === 'dynamic' && item.text) {
          if (IS_STATIC) {
            playNext();
            return;
          }
          try {
            const response = await fetch('/api/tts', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ text: item.text }),
            });
            if (runId !== playbackRunRef.current) return;
            if (!response.ok) {
              playNext();
              return;
            }
            const blob = await response.blob();
            if (runId !== playbackRunRef.current) return;
            if (lastObjectUrlRef.current) URL.revokeObjectURL(lastObjectUrlRef.current);
            const url = URL.createObjectURL(blob);
            lastObjectUrlRef.current = url;
            player.src = url;
            player.onended = playNext;
            player.onerror = playNext;
            setIsSpeaking(true);
            player.play().catch(playNext);
            return;
          } catch {
            playNext();
            return;
          }
        }

        playNext();
      };

      playNext();
    },
    [stopSpeech]
  );

  // Trigger audio ONLY when `speechTurn.id` increments (never on polling!)
  useEffect(() => {
    if (speechTurn.id === 0) return;
    playAudioSegments(speechTurn.segments);
  }, [speechTurn, playAudioSegments]);

  /**
   * queueSpeech(segments)
   * Explicitly queues a new spoken prompt turn.
   */
  const queueSpeech = useCallback((segments) => {
    if (!Array.isArray(segments) || segments.length === 0) return;
    setSpeechTurn((prev) => ({ id: prev.id + 1, segments }));
  }, []);

  /**
   * clearRecordingTimers()
   * Stops both the UI timer and the 35s hard-cutoff timer.
   */
  const clearRecordingTimers = useCallback(() => {
    clearInterval(recordIntervalRef.current);
    clearTimeout(recordCutoffTimerRef.current);
    recordIntervalRef.current = null;
    recordCutoffTimerRef.current = null;
  }, []);

  /**
   * cancelActiveRecording()
   * Safely stops MediaRecorder WITHOUT uploading and releases the microphone.
   */
  const cancelActiveRecording = useCallback(() => {
    cancelRecordingRef.current = true;
    autoCutoffHitRef.current = false;
    clearRecordingTimers();
    recordStartRef.current = null;

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore already stopped
      }
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
    setIsRecordingNote(false);
    setRecordingSeconds(0);
  }, [clearRecordingTimers]);

  /**
   * endCallSession()
   * Unconditionally ends ANY active call, audio playback, or mic recording.
   */
  const endCallSession = useCallback(() => {
    const hadActivity = isCallLive || isSpeaking || isRecordingNote || phoneMode !== 'keypad';

    stopSpeech();
    cancelActiveRecording();

    clearTimeout(inactivityTimerRef.current);
    inactivityTimerRef.current = null;
    callStartRef.current = null;
    callContextRef.current = {};
    lastPlayedSegmentsRef.current = [];

    setBusy(false);
    setStep('idle');
    setDialBuffer(HELPLINE_NUMBER);
    setNumericInput('');
    setPromptOverride(null);
    setElapsedSeconds(0);
    setRecordedAudioUrl(null);
    setRecordedDurationSec(0);
    setRecordingLabel('');
    onPhoneModeChange('keypad');

    if (hadActivity) {
      dtmfRef.current?.playHangupTone();
      onBridgeEvent({
        stage: 1,
        badge: 'END',
        inputLabel: 'Call ended by caller',
        dtmfMeta: 'SIP BYE • Session Reset',
        translatorLabel: 'All audio, mic & timers stopped',
        engineLabel: 'Keypad IVR FSM',
        apiLabel: 'Idle',
        replyLabel: 'Ready for next call',
        mirrorFocus: { type: 'overview' },
        summary: 'Call ended and phone reset to idle.',
      });
    }
  }, [
    cancelActiveRecording,
    isCallLive,
    isRecordingNote,
    isSpeaking,
    onBridgeEvent,
    onPhoneModeChange,
    phoneMode,
    stopSpeech,
  ]);

  /**
   * transitionTo(nextStep, overridePair, audioSegments)
   * Moves the IVR state machine to `nextStep` and plays its exact audio once.
   */
  const transitionTo = useCallback(
    (nextStep, overridePair = null, audioSegments = null) => {
      setStep(nextStep);
      setPromptOverride(overridePair);
      setNumericInput('');
      if (nextStep !== 'voiceNote' && isRecordingNote) {
        cancelActiveRecording();
      }
      const nextAudio = audioSegments ?? clipsForStep(nextStep);
      if (nextAudio.length > 0) {
        queueSpeech(nextAudio);
      }
    },
    [cancelActiveRecording, isRecordingNote, queueSpeech]
  );

  /**
   * stopVoiceNoteRecording(hitLimit)
   */
  const stopVoiceNoteRecording = useCallback(
    (hitLimit = false) => {
      autoCutoffHitRef.current = hitLimit;
      clearRecordingTimers();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignore already stopped
        }
      }
      setIsRecordingNote(false);
    },
    [clearRecordingTimers]
  );

  /**
   * startVoiceNoteRecording()
   * Records up to MAX_VOICE_RECORDING_SEC (35s) and auto-stops & uploads cleanly.
   */
  async function startVoiceNoteRecording() {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setRecordingLabel('Microphone not supported in this browser.');
      return;
    }
    try {
      stopSpeech();
      cancelRecordingRef.current = false;
      autoCutoffHitRef.current = false;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      mediaRecorderRef.current = recorder;
      recordStartRef.current = Date.now();
      setRecordingSeconds(0);

      clearRecordingTimers();
      recordIntervalRef.current = setInterval(() => {
        if (!recordStartRef.current) return;
        const elapsed = (Date.now() - recordStartRef.current) / 1000;
        if (elapsed >= MAX_VOICE_RECORDING_SEC) {
          setRecordingSeconds(MAX_VOICE_RECORDING_SEC);
          stopVoiceNoteRecording(true);
        } else {
          setRecordingSeconds(Math.floor(elapsed));
        }
      }, 250);

      recordCutoffTimerRef.current = setTimeout(() => {
        setRecordingSeconds(MAX_VOICE_RECORDING_SEC);
        stopVoiceNoteRecording(true);
      }, MAX_VOICE_RECORDING_SEC * 1000);

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) audioChunksRef.current.push(event.data);
      };

      recorder.onstop = async () => {
        clearRecordingTimers();
        const rawSec = recordStartRef.current ? (Date.now() - recordStartRef.current) / 1000 : 1;
        const durationSec = Math.min(MAX_VOICE_RECORDING_SEC, Math.max(1, Math.round(rawSec)));
        const wasCutoff = autoCutoffHitRef.current;
        recordStartRef.current = null;
        autoCutoffHitRef.current = false;

        stream.getTracks().forEach((track) => track.stop());
        mediaStreamRef.current = null;

        if (cancelRecordingRef.current) {
          cancelRecordingRef.current = false;
          audioChunksRef.current = [];
          return;
        }

        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size === 0) {
          setRecordingLabel('No audio captured. Please try again.');
          return;
        }

        if (wasCutoff) {
          dtmfRef.current?.playHangupTone();
          queueSpeech([{ type: 'mp3', file: 'prompt-70.mp3' }]);
        }

        if (IS_STATIC) {
          setRecordingLabel(
            wasCutoff
              ? '35s limit reached — saving recording in browser...'
              : `Saving your ${durationSec}s voice recording...`
          );
          const reader = new FileReader();
          reader.onloadend = () => {
            const dataUrl = typeof reader.result === 'string' ? reader.result : '';
            if (!dataUrl || !dataUrl.startsWith('data:audio/')) {
              setRecordingLabel('Could not save recording in browser. Please try again.');
              return;
            }
            setRecordedAudioUrl(dataUrl);
            setRecordedDurationSec(durationSec);
            callContextRef.current.audioUrl = dataUrl;
            callContextRef.current.audioDurationSec = durationSec;
            setRecordingLabel(
              wasCutoff
                ? '35s max reached — recording saved! Press 1 to submit.'
                : `Recording ready (${durationSec}s) — press 1 to submit.`
            );
            onBridgeEvent({
              stage: 2,
              badge: `REC ${durationSec}s`,
              inputLabel: `Recorded ${durationSec}s problem description`,
              dtmfMeta: 'MediaRecorder → Data URL',
              translatorLabel: wasCutoff
                ? 'Auto-stopped at 35s max limit'
                : 'Audio attached to complaint draft',
              engineLabel: 'Voice Recorder',
              apiLabel: 'Browser localStorage audio (demo)',
              replyLabel: 'Ready — press 1 to send to Officer',
              summary: `Citizen recorded ${durationSec}s voice description${wasCutoff ? ' (35s limit)' : ''}.`,
            });
          };
          reader.onerror = () => {
            setRecordingLabel('Could not read recorded audio.');
          };
          reader.readAsDataURL(blob);
          return;
        }

        setRecordingLabel(
          wasCutoff
            ? '35s limit reached — uploading your recording...'
            : `Uploading your ${durationSec}s voice recording...`
        );

        try {
          const formData = new FormData();
          formData.append('audio', blob, 'voice-note.webm');
          const res = await fetch('/api/audio', { method: 'POST', body: formData });
          const data = await res.json();
          if (res.ok && data.url) {
            setRecordedAudioUrl(data.url);
            setRecordedDurationSec(durationSec);
            callContextRef.current.audioUrl = data.url;
            callContextRef.current.audioDurationSec = durationSec;
            setRecordingLabel(
              wasCutoff
                ? '35s max reached — recording saved! Press 1 to submit.'
                : `Recording ready (${durationSec}s) — press 1 to submit.`
            );
            onBridgeEvent({
              stage: 2,
              badge: `REC ${durationSec}s`,
              inputLabel: `Recorded ${durationSec}s problem description`,
              dtmfMeta: 'MediaRecorder → /api/audio',
              translatorLabel: wasCutoff
                ? 'Auto-stopped at 35s max limit'
                : 'Audio attached to complaint draft',
              engineLabel: 'Voice Recorder',
              apiLabel: `POST /api/audio → ${data.file.slice(0, 12)}...`,
              replyLabel: 'Ready — press 1 to send to Officer',
              summary: `Citizen recorded ${durationSec}s voice description${wasCutoff ? ' (35s limit)' : ''}.`,
            });
          } else {
            setRecordingLabel(data.error || 'Upload failed.');
          }
        } catch {
          setRecordingLabel('Network error while uploading audio.');
        }
      };

      recorder.start();
      setIsRecordingNote(true);
      setRecordingLabel(`Recording... auto-stops at ${MAX_VOICE_RECORDING_SEC} seconds.`);
    } catch {
      setRecordingLabel('Microphone permission denied. Allow mic access in browser settings.');
    }
  }

  /**
   * submitCaseAction(actionName, fields, bridgeMeta)
   */
  async function submitCaseAction(actionName, fields, bridgeMeta) {
    setBusy(true);
    try {
      const result = await sendAction(actionName, fields);
      if (result?.selected) {
        const suffix = result.selected.split('-')[1];
        const spacedDigits = suffix.split('').join(' ');
        setRecordedAudioUrl(null);
        setRecordedDurationSec(0);
        setRecordingLabel('');

        if (result.merged) {
          const totalReports = result.reportCount || 2;
          const tier = result.priority || 'High';
          onBridgeEvent({
            stage: 4,
            badge: `MERGED ×${totalReports}`,
            inputLabel: bridgeMeta.inputLabel,
            dtmfMeta: bridgeMeta.dtmfMeta,
            translatorLabel: `Duplicate detected → merged into ${result.selected}`,
            engineLabel: 'Duplicate & Priority Engine',
            apiLabel: `POST /api/state • ${result.selected} (${totalReports} reports, ${tier})`,
            replyLabel: `Priority boosted to ${tier} + SMS sent`,
            mirrorFocus: { type: 'case', caseId: result.selected },
            summary: `Merged into ${result.selected} (${totalReports} citizens reported — ${tier} priority).`,
          });

          transitionTo(
            'done',
            [
              `पहिले नै दर्ता (${spacedDigits}) • कुल ${totalReports} जनाको रिपोर्ट`,
              `Merged into ${result.selected} (no duplicate created) • ${totalReports} citizens reported • Priority: ${tier}`,
            ],
            [
              { type: 'mp3', file: 'prompt-71.mp3' },
              ...digitClipSegments(suffix),
              { type: 'mp3', file: 'prompt-66.mp3' },
            ]
          );
          return;
        }

        onBridgeEvent({
          stage: 4,
          badge: result.selected,
          inputLabel: bridgeMeta.inputLabel,
          dtmfMeta: bridgeMeta.dtmfMeta,
          translatorLabel: bridgeMeta.translatorLabel,
          engineLabel: 'Keypad IVR FSM',
          apiLabel: `POST /api/state • ${actionName} → ${result.selected}`,
          replyLabel: `Spoken ID "${spacedDigits}" + Bullet SMS sent`,
          mirrorFocus: { type: 'case', caseId: result.selected },
          summary: `${result.selected} saved & bullet-point SMS delivered.`,
        });

        transitionTo(
          'done',
          [
            `दर्ता भयो। नम्बर ${spacedDigits}`,
            `Saved as ${result.selected} • SMS receipt sent! Press 0 for main menu.`,
          ],
          [
            { type: 'mp3', file: 'prompt-23.mp3' },
            ...digitClipSegments(suffix),
            { type: 'mp3', file: 'prompt-66.mp3' },
          ]
        );
      } else {
        transitionTo(
          'done',
          ['विवरण मिलेन।', result?.error || 'Could not save action. Press 0.'],
          [{ type: 'mp3', file: 'prompt-24.mp3' }, { type: 'mp3', file: 'prompt-11.mp3' }]
        );
      }
    } finally {
      setBusy(false);
    }
  }

  /**
   * handleKeyPress(key)
   */
  async function handleKeyPress(key) {
    if (key === 'end') {
      endCallSession();
      return;
    }

    if (busy) return;

    if (phoneMode !== 'keypad' && key !== 'sms') {
      onPhoneModeChange('keypad');
    }

    let dtmfMeta = 'Control key';
    if (/^[0-9*#]$/.test(key)) {
      const pair = dtmfRef.current?.playDtmf(key);
      if (pair) dtmfMeta = `DTMF ${pair.lowHz} + ${pair.highHz} Hz`;
    }

    // Pre-call dialing
    if (!isCallLive) {
      if (key === 'call') {
        if (dialBuffer !== HELPLINE_NUMBER) {
          setPromptOverride(['५५५५५ डायल गर्नुहोस्।', `Please dial ${HELPLINE_NUMBER} to connect.`]);
          queueSpeech([{ type: 'mp3', file: 'prompt-22.mp3' }]);
          return;
        }
        dtmfRef.current?.playRingback();
        callStartRef.current = Date.now();
        setElapsedSeconds(0);
        callContextRef.current = {};
        onBridgeEvent({
          stage: 2,
          badge: 'CALL',
          inputLabel: `Dialed ${HELPLINE_NUMBER}`,
          dtmfMeta: 'Ringback 440 + 480 Hz',
          translatorLabel: 'Connected to Nagar Sathi Main Menu',
          engineLabel: 'Keypad IVR FSM',
          apiLabel: 'GET /api/state (synced)',
          replyLabel: 'Playing welcome + full menu once',
          mirrorFocus: { type: 'overview' },
          summary: `Connected to ${HELPLINE_NUMBER} Ward IVR helpline.`,
        });
        // Welcome clip (`prompt-34.mp3`) plays ONLY ONCE here on CALL connect!
        transitionTo('main', null, [
          { type: 'mp3', file: 'prompt-34.mp3' },
          { type: 'mp3', file: 'prompt-49.mp3' },
        ]);
        return;
      }

      setPromptOverride(null);
      if (key === 'clear') setDialBuffer('');
      else if (key === 'back') setDialBuffer((prev) => prev.slice(0, -1));
      else if (/^[0-9]$/.test(key)) {
        setDialBuffer((prev) => (prev.length >= 5 ? key : prev + key));
      }
      return;
    }

    clearTimeout(inactivityTimerRef.current);
    inactivityTimerRef.current = setTimeout(() => endCallSession(), 90000);

    // `*` opens live Ward Authority Events menu
    if (key === '*' && !isNumericStep) {
      const currentEvents = eventsRef.current;
      const isDefaultFour =
        currentEvents.length === 4 &&
        ['EVT-01', 'EVT-02', 'EVT-03', 'EVT-04'].every((id) =>
          currentEvents.some((ev) => ev.id === id)
        );
      const eventAudio = isDefaultFour
        ? [{ type: 'mp3', file: 'prompt-56.mp3' }]
        : [
            {
              type: 'dynamic',
              text:
                'वडा कार्यक्रमहरू: ' +
                currentEvents
                  .slice(0, 6)
                  .map((ev, idx) => `${idx + 1} ${ev.titleNe}`)
                  .join(', ') +
                '। अवस्था सुन्न सम्बन्धित अंक थिच्नुहोस्।',
            },
          ];

      onBridgeEvent({
        stage: 3,
        badge: 'EVENTS',
        inputLabel: 'Pressed * (Authority Events)',
        dtmfMeta,
        translatorLabel: 'Opened live Ward authority events list',
        engineLabel: 'Keypad IVR FSM',
        apiLabel: `GET /api/state → ${currentEvents.length} events`,
        replyLabel: 'Playing events menu in Nepali voice',
        mirrorFocus: { type: 'events' },
        summary: `Opened ${currentEvents.length} live Ward authority events.`,
      });
      transitionTo(
        'events',
        [
          `कार्यक्रमहरू: ${currentEvents.map((ev, i) => `${i + 1} ${ev.titleNe}`).join(' · ')}`,
          currentEvents.map((ev, i) => `${i + 1} ${ev.titleEn} (${ev.status})`).join(' · '),
        ],
        eventAudio
      );
      return;
    }

    if (key === 'call') {
      transitionTo('main');
      return;
    }
    if (key === 'clear') {
      return isNumericStep ? setNumericInput('') : transitionTo('main');
    }
    if (key === 'back') {
      return isNumericStep && numericInput
        ? setNumericInput((prev) => prev.slice(0, -1))
        : transitionTo('main');
    }

    const callCtx = callContextRef.current;

    // Numeric entry steps
    if (isNumericStep) {
      if (/^[0-9]$/.test(key)) {
        const maxLen = step === 'pin' ? 4 : step === 'ward' ? 2 : 10;
        setNumericInput((prev) => (prev + key).slice(0, maxLen));
        return;
      }
      if (key !== '#') return;

      if (step === 'ward') {
        const wardNum = Number(numericInput || '5');
        if (!Number.isInteger(wardNum) || wardNum < 1 || wardNum > 17) {
          setPromptOverride(['अमान्य अंक।', 'Enter ward 1 to 17 then #.']);
          setNumericInput('');
          queueSpeech([{ type: 'mp3', file: 'prompt-33.mp3' }, { type: 'mp3', file: 'prompt-51.mp3' }]);
          return;
        }
        const wardLandmarks = getLandmarksForWard(wardNum);
        callCtx.ward = wardNum;
        callCtx.wardLandmarks = wardLandmarks;
        setVoiceDraftMeta((prev) => ({ ...prev, ward: wardNum }));

        const placeNe = `वडा ${wardNum} मा: ${wardLandmarks
          .map((loc) => `${loc.key} ${loc.labelNe}`)
          .join(', ')}।`;
        const placeEn = `Ward ${wardNum} • ${wardLandmarks
          .map((loc) => `${loc.key} ${loc.labelEn}`)
          .join(' · ')}`;
        const wardClip = WARD_LANDMARK_MP3[wardNum];
        const placeAudio = wardClip
          ? [{ type: 'mp3', file: wardClip }]
          : [{ type: 'dynamic', text: placeNe }];

        onBridgeEvent({
          stage: 2,
          badge: `WARD ${wardNum}`,
          inputLabel: `Entered Ward ${wardNum}#`,
          dtmfMeta,
          translatorLabel: `Loaded Ward ${wardNum}-specific landmarks`,
          engineLabel: 'Keypad IVR FSM',
          apiLabel: `GET WARD_LANDMARKS[${wardNum}]`,
          replyLabel: `Speaking Ward ${wardNum} landmarks in Nepali`,
          mirrorFocus: { type: 'complaint-draft', draft: { ...callCtx } },
          summary: `Loaded 4 local landmarks specific to Ward ${wardNum}.`,
        });
        transitionTo('place', [placeNe, placeEn], placeAudio);
        return;
      }

      if (step === 'callbackPhone') {
        const phoneToCall = numericInput.length >= 7 ? numericInput : DEFAULT_CALLER_PHONE;
        await submitCaseAction(
          'callback',
          {
            note: 'Caller requested callback via 55555 keypad option 8.',
            callerPhone: phoneToCall,
            channel: 'keypad-ivr',
          },
          {
            inputLabel: `Callback phone: ${phoneToCall}#`,
            dtmfMeta,
            translatorLabel: 'Create officer callback ticket',
          }
        );
        return;
      }

      if (step === 'ref') {
        if (!numericInput) return;
        callCtx.ref = numericInput;
        onBridgeEvent({
          stage: 2,
          badge: `REF ${numericInput}`,
          inputLabel: `Entered Reference ${numericInput}#`,
          dtmfMeta,
          translatorLabel: 'Requesting demo PIN verification',
          engineLabel: 'Keypad IVR FSM',
          apiLabel: 'Pending PIN check (demo: 1234)',
          replyLabel: 'Prompting for PIN',
          summary: `Entered case reference ${numericInput} (awaiting PIN).`,
        });
        transitionTo('pin');
        return;
      }

      if (step === 'pin') {
        if (!numericInput) return;
        const matchedCase = (state.cases || []).find(
          (item) => item.id.split('-')[1] === callCtx.ref
        );
        if (!matchedCase || numericInput !== DEMO_PIN) {
          onBridgeEvent({
            stage: 4,
            badge: 'AUTH FAIL',
            inputLabel: 'PIN entered (•••• redacted)',
            dtmfMeta,
            translatorLabel: 'Reference or PIN did not match',
            engineLabel: 'Keypad IVR FSM',
            apiLabel: 'GET /api/state (no match)',
            replyLabel: 'Spoken error • Try 2041 + 1234',
            summary: 'Verification failed (PIN redacted).',
          });
          transitionTo(
            'done',
            ['विवरण मिलेन।', 'Check reference (2041/10245/1019) & PIN 1234.'],
            [{ type: 'mp3', file: 'prompt-24.mp3' }, { type: 'mp3', file: 'prompt-11.mp3' }]
          );
          return;
        }

        callCtx.caseId = matchedCase.id;

        if (callCtx.mode === '6' && matchedCase.status === 'Awaiting confirmation') {
          onBridgeEvent({
            stage: 3,
            badge: matchedCase.id,
            inputLabel: 'PIN verified (•••• redacted)',
            dtmfMeta,
            translatorLabel: 'Loaded case for resolution check',
            engineLabel: 'Keypad IVR FSM',
            apiLabel: `GET /api/state → ${matchedCase.id}`,
            replyLabel: 'Asking: 1 Resolved · 2 Reopen',
            mirrorFocus: { type: 'case', caseId: matchedCase.id },
            summary: `Opened ${matchedCase.id} for citizen feedback.`,
          });
          transitionTo('feedback');
          return;
        }

        if (
          callCtx.mode === '6' &&
          ['Closed', 'Completed', 'Contacted'].includes(matchedCase.status)
        ) {
          onBridgeEvent({
            stage: 3,
            badge: matchedCase.id,
            inputLabel: 'PIN verified (•••• redacted)',
            dtmfMeta,
            translatorLabel: 'Loaded resolved case for 1–5 rating',
            engineLabel: 'Keypad IVR FSM',
            apiLabel: `GET /api/state → ${matchedCase.id}`,
            replyLabel: 'Asking for 1–5 satisfaction rating',
            mirrorFocus: { type: 'case', caseId: matchedCase.id },
            summary: `Opened ${matchedCase.id} for rating.`,
          });
          transitionTo('rate');
          return;
        }

        if (
          callCtx.mode === '7' &&
          matchedCase.status === 'Ready to book' &&
          !state.closed &&
          freeSlots.length > 0
        ) {
          callCtx.slots = freeSlots;
          onBridgeEvent({
            stage: 3,
            badge: 'SLOTS',
            inputLabel: 'PIN verified (•••• redacted)',
            dtmfMeta,
            translatorLabel: 'Fetched live Monday appointment slots',
            engineLabel: 'Keypad IVR FSM',
            apiLabel: `GET /api/state → ${freeSlots.length} free slots`,
            replyLabel: `Reading ${freeSlots.join(', ')}`,
            mirrorFocus: { type: 'appointments' },
            summary: `Showing ${freeSlots.length} free appointment slots for ${matchedCase.id}.`,
          });
          transitionTo(
            'slot',
            [
              `सोमबार समय छान्नुहोस्। ${freeSlots.join(', ')}`,
              freeSlots.map((slot, i) => `${i + 1} ${slot}`).join(' · '),
            ],
            [{ type: 'mp3', file: 'prompt-67.mp3' }]
          );
          return;
        }

        const statusNe =
          state.closed && matchedCase.slot
            ? 'भेट स्थगित भयो।'
            : STATUS_VOICE_NE[matchedCase.status] || 'अवस्था';
        const statusClip = voiceClips[statusNe];
        const statusEn = `${matchedCase.id} • ${matchedCase.name} • ${
          state.closed && matchedCase.slot ? 'Postponed' : matchedCase.status
        }`;

        onBridgeEvent({
          stage: 4,
          badge: matchedCase.id,
          inputLabel: 'PIN verified (•••• redacted)',
          dtmfMeta,
          translatorLabel: 'Looked up live case status',
          engineLabel: 'Keypad IVR FSM',
          apiLabel: `GET /api/state → ${matchedCase.id} (${matchedCase.status})`,
          replyLabel: `Speaking status in Nepali voice`,
          mirrorFocus: { type: 'case', caseId: matchedCase.id },
          summary: `Read live status for ${matchedCase.id}: ${matchedCase.status}.`,
        });
        transitionTo(
          'done',
          [`${statusNe} ${matchedCase.slot || ''}`.trim(), statusEn],
          [
            ...(statusClip ? [{ type: 'mp3', file: statusClip }] : []),
            { type: 'mp3', file: 'prompt-11.mp3' },
          ]
        );
        return;
      }
    }

    // Global shortcuts
    if (key === '0') {
      onBridgeEvent({
        stage: 2,
        badge: 'KEY 0',
        inputLabel: 'Pressed 0 (Main Menu)',
        dtmfMeta,
        translatorLabel: 'Returned to main IVR menu',
        engineLabel: 'Keypad IVR FSM',
        apiLabel: 'Local FSM transition',
        replyLabel: 'Playing menu (no repeated welcome)',
        mirrorFocus: { type: 'overview' },
        summary: 'Returned to main menu.',
      });
      // Plays ONLY menu prompt (`prompt-49.mp3`), never repeating welcome!
      transitionTo('main', null, [{ type: 'mp3', file: 'prompt-49.mp3' }]);
      return;
    }

    if (key === '9') {
      queueSpeech(lastPlayedSegmentsRef.current);
      return;
    }

    // Main menu options (1–8)
    if (step === 'main') {
      callCtx.mode = key;

      if (key === '1') {
        onBridgeEvent({
          stage: 2,
          badge: 'OPT 1',
          inputLabel: 'Pressed 1 (Document Services)',
          dtmfMeta,
          translatorLabel: 'Opened 6-service ward checklist menu',
          engineLabel: 'Keypad IVR FSM',
          apiLabel: 'Local service catalog loaded',
          replyLabel: 'Playing all 6 services in Nepali voice',
          mirrorFocus: { type: 'service', serviceSlug: SERVICE_CATALOG[0].slug },
          summary: 'Opened Document Services menu.',
        });
        transitionTo('service');
        return;
      }
      if (key === '2') {
        callCtx.ward = 5;
        onBridgeEvent({
          stage: 2,
          badge: 'OPT 2',
          inputLabel: 'Pressed 2 (File Complaint)',
          dtmfMeta,
          translatorLabel: 'Started guided complaint wizard',
          engineLabel: 'Keypad IVR FSM',
          apiLabel: 'Drafting new CMP ticket',
          replyLabel: 'Playing all 6 categories in Nepali voice',
          mirrorFocus: { type: 'complaint-draft', draft: { ward: 5 } },
          summary: 'Started new complaint flow (voice recording at final step).',
        });
        transitionTo('issue');
        return;
      }
      if (key === '3' || key === '6' || key === '7') {
        const labels = {
          3: 'Track Status',
          6: 'Feedback / Reopen / Rate',
          7: 'Book Appointment',
        };
        onBridgeEvent({
          stage: 2,
          badge: `OPT ${key}`,
          inputLabel: `Pressed ${key} (${labels[key]})`,
          dtmfMeta,
          translatorLabel: 'Requesting numeric reference ID',
          engineLabel: 'Keypad IVR FSM',
          apiLabel: 'Awaiting case lookup',
          replyLabel: 'Try 2041, 10245, or 1019',
          summary: `Opened ${labels[key]} lookup.`,
        });
        transitionTo('ref');
        return;
      }
      if (key === '4') {
        const isDefaultNotice = state.notice === DEFAULT_NOTICE_EN;
        const noticeAudio = [];
        if (state.closed) noticeAudio.push({ type: 'mp3', file: 'prompt-28.mp3' });
        if (isDefaultNotice) {
          noticeAudio.push({ type: 'mp3', file: 'prompt-65.mp3' });
        } else if (IS_STATIC) {
          noticeAudio.push({ type: 'mp3', file: 'prompt-45.mp3' });
        } else {
          noticeAudio.push({ type: 'dynamic', text: state.noticeNe || state.notice });
        }
        noticeAudio.push({ type: 'mp3', file: 'prompt-11.mp3' });

        onBridgeEvent({
          stage: 4,
          badge: 'OPT 4',
          inputLabel: 'Pressed 4 (Live Ward Notice)',
          dtmfMeta,
          translatorLabel: 'Read live officer-published notice',
          engineLabel: 'Keypad IVR FSM',
          apiLabel: 'GET /api/state → notice',
          replyLabel: 'Playing ward notice in Nepali voice',
          mirrorFocus: { type: 'notice' },
          summary: 'Read live Ward 5 notice aloud.',
        });
        transitionTo(
          'done',
          [
            state.closed
              ? `कार्यालय बन्द छ। ${state.noticeNe || ''}`
              : state.noticeNe || state.notice,
            state.notice,
          ],
          noticeAudio
        );
        return;
      }
      if (key === '5') {
        onBridgeEvent({
          stage: 4,
          badge: 'OPT 5',
          inputLabel: 'Pressed 5 (Ward Projects)',
          dtmfMeta,
          translatorLabel: 'Read live infrastructure progress',
          engineLabel: 'Keypad IVR FSM',
          apiLabel: 'GET /api/state → projects',
          replyLabel: 'Playing project progress in Nepali voice',
          mirrorFocus: { type: 'projects' },
          summary: 'Read live Ward 5 project progress aloud.',
        });
        transitionTo(
          'done',
          [
            'विद्यालय नजिक ढल निर्माण साठी प्रतिशत सम्पन्न।',
            (state.projects || [])
              .map((proj) => `${proj.titleEn}: ${proj.progress}% (${proj.updated})`)
              .join(' · '),
          ],
          [{ type: 'mp3', file: 'prompt-29.mp3' }, { type: 'mp3', file: 'prompt-11.mp3' }]
        );
        return;
      }
      if (key === '8') {
        onBridgeEvent({
          stage: 2,
          badge: 'OPT 8',
          inputLabel: 'Pressed 8 (Callback Request)',
          dtmfMeta,
          translatorLabel: 'Ready to log officer callback',
          engineLabel: 'Keypad IVR FSM',
          apiLabel: 'Pending callback confirmation',
          replyLabel: 'Playing callback options in Nepali voice',
          mirrorFocus: { type: 'callback' },
          summary: 'Opened Officer Callback menu.',
        });
        transitionTo('callback');
        return;
      }
    }

    // Events selection (1..N) — plays matching HemkalaNeural clip + live status clip!
    if (step === 'events') {
      const idx = Number(key) - 1;
      const currentEvents = eventsRef.current;
      const chosen = idx >= 0 && idx < currentEvents.length ? currentEvents[idx] : null;
      if (chosen) {
        const eventClip = EVENT_MP3_MAP[chosen.id];
        const statusClip = EVENT_STATUS_MP3[chosen.status];
        const audioSegments = eventClip
          ? [
              { type: 'mp3', file: eventClip },
              ...(statusClip ? [{ type: 'mp3', file: statusClip }] : []),
              { type: 'mp3', file: 'prompt-11.mp3' },
            ]
          : [
              { type: 'dynamic', text: `${chosen.titleNe}। ${chosen.venue}। ${chosen.dateLabel}।` },
              ...(statusClip ? [{ type: 'mp3', file: statusClip }] : []),
              { type: 'mp3', file: 'prompt-11.mp3' },
            ];

        onBridgeEvent({
          stage: 4,
          badge: chosen.id,
          inputLabel: `Pressed ${key} (${chosen.titleEn})`,
          dtmfMeta,
          translatorLabel: `Fetched live status: ${chosen.status}`,
          engineLabel: 'Keypad IVR FSM',
          apiLabel: `GET /api/state → ${chosen.id} (${chosen.status})`,
          replyLabel: `Playing event + live status in Nepali voice`,
          mirrorFocus: { type: 'events', eventId: chosen.id },
          summary: `Read live details for ${chosen.titleEn} (${chosen.status}).`,
        });
        transitionTo(
          'done',
          [
            `${chosen.titleNe}। अवस्था: ${chosen.status}। ${chosen.dateLabel}`,
            `${chosen.titleEn} • ${chosen.status} • ${chosen.venue}`,
          ],
          audioSegments
        );
        return;
      }
    }

    // Service info selection (1–6)
    if (step === 'service') {
      const selectedService = SERVICE_CATALOG.find((item) => item.key === key);
      if (selectedService) {
        onBridgeEvent({
          stage: 4,
          badge: `SVC ${key}`,
          inputLabel: `Pressed ${key} (${selectedService.titleEn})`,
          dtmfMeta,
          translatorLabel: 'Matched bundled Nepali service MP3',
          engineLabel: 'Keypad IVR FSM',
          apiLabel: `Mirroring ${selectedService.slug} card`,
          replyLabel: `Playing requirements for ${selectedService.titleEn}`,
          mirrorFocus: { type: 'service', serviceSlug: selectedService.slug },
          summary: `Read document checklist for ${selectedService.titleEn}.`,
        });
        transitionTo(
          'done',
          [selectedService.voiceTextNe, selectedService.voiceTextEn],
          [
            { type: 'mp3', file: voiceClips[selectedService.voiceTextNe] },
            { type: 'mp3', file: 'prompt-11.mp3' },
          ]
        );
        return;
      }
    }

    // Complaint category selection (1–6)
    if (step === 'issue') {
      const selectedIssue = ISSUE_CATEGORIES.find((item) => item.key === key);
      if (selectedIssue) {
        callCtx.type = selectedIssue.id;
        callCtx.priority = selectedIssue.priority;
        callCtx.ward = 5;
        setVoiceDraftMeta((prev) => ({
          ...prev,
          type: selectedIssue.id,
          priority: selectedIssue.priority,
        }));
        onBridgeEvent({
          stage: 2,
          badge: selectedIssue.id.toUpperCase(),
          inputLabel: `Pressed ${key} (${selectedIssue.labelEn})`,
          dtmfMeta,
          translatorLabel: `Set category=${selectedIssue.id}, priority=${selectedIssue.priority}`,
          engineLabel: 'Keypad IVR FSM',
          apiLabel: 'Drafting complaint payload',
          replyLabel: 'Asking for Ward number (1–17)#',
          mirrorFocus: { type: 'complaint-draft', draft: { ...callCtx } },
          summary: `Selected complaint category: ${selectedIssue.labelEn}.`,
        });
        transitionTo('ward');
        return;
      }
    }

    // Landmark selection (1–4) specific to the entered Ward → unlocks 35s Voice step
    if (step === 'place') {
      const wardList = callCtx.wardLandmarks || getLandmarksForWard(callCtx.ward || 5);
      const landmark = wardList.find((item) => item.key === key);
      if (landmark) {
        callCtx.area = landmark.labelEn;
        setVoiceDraftMeta({
          type: callCtx.type || 'Drainage',
          ward: callCtx.ward || 5,
          area: landmark.labelEn,
          priority: callCtx.priority || 'High',
        });
        setRecordedAudioUrl(null);
        setRecordedDurationSec(0);
        setRecordingLabel('');
        onBridgeEvent({
          stage: 3,
          badge: 'DESCRIBE',
          inputLabel: `Pressed ${key} (${landmark.labelEn})`,
          dtmfMeta,
          translatorLabel: 'Unlocked 35s voice description recorder',
          engineLabel: 'Keypad IVR FSM',
          apiLabel: 'Ready: POST /api/audio + /api/state',
          replyLabel: 'Playing 35s voice prompt in Nepali voice',
          mirrorFocus: { type: 'complaint-draft', draft: { ...callCtx } },
          summary: `Reached voice description step for Ward ${callCtx.ward} (${landmark.labelEn}).`,
        });
        transitionTo('voiceNote', [
          'अब आफ्नो समस्या अधिकतम पैंतीस सेकेन्डसम्म आवाजमा रेकर्ड गर्नुहोस्, अनि गुनासो पठाउन एक थिच्नुहोस्।',
          `${callCtx.type} • Ward ${callCtx.ward} (${landmark.labelEn}) • Record below (max 35s), then press 1.`,
        ]);
        return;
      }
    }

    // Submit complaint from final voiceNote step
    if (step === 'voiceNote' && key === '1') {
      if (isRecordingNote) {
        stopVoiceNoteRecording(false);
        setRecordingLabel('Finishing recording — press 1 again once upload completes.');
        return;
      }
      await submitCaseAction(
        'report',
        {
          type: callCtx.type || voiceDraftMeta.type,
          ward: callCtx.ward || voiceDraftMeta.ward,
          area: callCtx.area || voiceDraftMeta.area,
          priority: callCtx.priority || voiceDraftMeta.priority,
          note: callCtx.audioUrl
            ? `Voice description (${callCtx.audioDurationSec || recordedDurationSec || 1}s) submitted for ${callCtx.type || voiceDraftMeta.type} near ${callCtx.area || voiceDraftMeta.area}.`
            : `${callCtx.type || voiceDraftMeta.type} issue reported via 55555 keypad (${callCtx.area || voiceDraftMeta.area}).`,
          callerPhone: DEFAULT_CALLER_PHONE,
          channel: callCtx.audioUrl ? 'voice-recording' : 'keypad-ivr',
          audioUrl: callCtx.audioUrl || null,
          audioDurationSec: callCtx.audioDurationSec || recordedDurationSec || null,
        },
        {
          inputLabel: 'Pressed 1 (Submit Complaint)',
          dtmfMeta,
          translatorLabel: `Submitting ${callCtx.type} report to Ward ${callCtx.ward}`,
        }
      );
      return;
    }

    // Feedback (1 Closed / 2 Reopened)
    if (step === 'feedback' && (key === '1' || key === '2')) {
      const nextStatus = key === '1' ? 'Closed' : 'Reopened';
      await submitCaseAction(
        nextStatus,
        {
          id: callCtx.caseId,
          note:
            key === '1'
              ? 'Citizen confirmed resolution via 55555 IVR.'
              : 'Citizen reported issue persists via 55555 IVR — reopened.',
        },
        {
          inputLabel: `Pressed ${key} (${nextStatus})`,
          dtmfMeta,
          translatorLabel: `Transition ${callCtx.caseId} → ${nextStatus}`,
        }
      );
      return;
    }

    // Rating (1–5)
    if (step === 'rate' && /^[1-5]$/.test(key)) {
      await submitCaseAction(
        'rate',
        { id: callCtx.caseId, rating: Number(key) },
        {
          inputLabel: `Pressed ${key} (${key}/5 stars)`,
          dtmfMeta,
          translatorLabel: `Recording rating for ${callCtx.caseId}`,
        }
      );
      return;
    }

    // Appointment slot booking
    if (step === 'slot' && callCtx.slots?.[Number(key) - 1]) {
      const chosenSlot = callCtx.slots[Number(key) - 1];
      await submitCaseAction(
        'Appointment booked',
        { id: callCtx.caseId, note: chosenSlot },
        {
          inputLabel: `Pressed ${key} (${chosenSlot})`,
          dtmfMeta,
          translatorLabel: `Booking ${chosenSlot} for ${callCtx.caseId}`,
        }
      );
      return;
    }

    // Callback confirm
    if (step === 'callback') {
      if (key === '1') {
        await submitCaseAction(
          'callback',
          {
            note: 'Phone assistance requested via 55555 keypad option 8.',
            callerPhone: DEFAULT_CALLER_PHONE,
            channel: 'keypad-ivr',
          },
          {
            inputLabel: 'Pressed 1 (Use Caller ID)',
            dtmfMeta,
            translatorLabel: 'Create callback request',
          }
        );
        return;
      }
      if (key === '2') {
        transitionTo('callbackPhone');
        return;
      }
    }

    setPromptOverride([
      `अमान्य अंक। ${displayNe.replace(/^अमान्य अंक।\s*/, '')}`,
      `Invalid key "${key}". ${displayEn.replace(/^Invalid key ".*?"\.\s*/, '')}`,
    ]);
    queueSpeech([{ type: 'mp3', file: 'prompt-33.mp3' }]);
  }

  // Physical keyboard support
  useEffect(() => {
    function onKeyDown(event) {
      if (
        event.repeat ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.target.closest?.('input,select,textarea,[contenteditable=true]')
      ) {
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        endCallSession();
        return;
      }
      if (/^[0-9*#]$/.test(event.key) || event.key === 'Backspace') {
        event.preventDefault();
        handleKeyPress(event.key === 'Backspace' ? 'back' : event.key);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const recordPercent = Math.min(
    100,
    Math.round((recordingSeconds / MAX_VOICE_RECORDING_SEC) * 100)
  );

  return (
    <section className="flex flex-col gap-3">
      {/* Clean 2-Tab Switcher above the phone (Keypad | SMS) */}
      <div className="surface-card grid grid-cols-2 gap-1 rounded-xl p-1 shadow-sm">
        <button
          type="button"
          onClick={() => onPhoneModeChange('keypad')}
          className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-bold transition ${
            phoneMode === 'keypad'
              ? 'bg-emerald-700 text-white shadow-sm'
              : 'text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]'
          }`}
        >
          <Phone className="h-3.5 w-3.5" />
          {isNepali ? 'किप्याड फोन' : 'Keypad'}
        </button>
        <button
          type="button"
          onClick={() => {
            onPhoneModeChange('sms');
            onClearSmsUnread();
          }}
          className={`relative flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-bold transition ${
            phoneMode === 'sms'
              ? 'bg-emerald-700 text-white shadow-sm'
              : 'text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]'
          }`}
        >
          <Mail className="h-3.5 w-3.5" />
          SMS ({smsList.length})
          {smsUnread > 0 && (
            <span className="ml-0.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[9px] font-bold text-white">
              {smsUnread}
            </span>
          )}
        </button>
      </div>

      {/* Tactile Nokia-style Feature Phone */}
      <div className="surface-card rounded-2xl p-4 shadow-sm">
        <audio ref={audioPlayerRef} hidden preload="none" />

        <div className="feature-phone" role="group" aria-label="Nagar Sathi keypad phone">
          <div className="fp-earpiece" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
            <span />
          </div>
          <div className="fp-brand-stamp">NAGAR SATHI</div>

          {/* Sage-green backlit LCD */}
          <div className="fp-bezel">
            <div className="fp-lcd">
              <div className="fp-lcd-top">
                <span className="fp-signal" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                  <i />
                </span>
                <span className="flex items-center gap-1.5">
                  {(isSpeaking || isRecordingNote) && (
                    <span className="inline-flex h-2.5 items-end gap-[1.5px]" aria-label="audio wave">
                      <span className="ivr-wave-bar h-full w-[2px] rounded bg-[#102412]" />
                      <span className="ivr-wave-bar h-full w-[2px] rounded bg-[#102412]" />
                      <span className="ivr-wave-bar h-full w-[2px] rounded bg-[#102412]" />
                      <span className="ivr-wave-bar h-full w-[2px] rounded bg-[#102412]" />
                      <span className="ivr-wave-bar h-full w-[2px] rounded bg-[#102412]" />
                    </span>
                  )}
                  {isRecordingNote
                    ? `● REC ${formatTimer(recordingSeconds)}/${formatTimer(MAX_VOICE_RECORDING_SEC)}`
                    : isCallLive
                      ? `55555 • ${callTimerText}`
                      : phoneMode === 'sms'
                        ? 'SMS INBOX'
                        : '2G VOICE'}
                </span>
                <span className="fp-batt" aria-hidden="true">
                  <b />
                </span>
              </div>

              <div className="fp-lcd-body">
                {phoneMode === 'sms' ? (
                  smsList[0] ? (
                    <div className="rounded border border-[#102412]/30 bg-white/35 p-1.5 text-[10px]">
                      <div className="font-extrabold">NEW: {smsList[0].title}</div>
                      <ul className="mt-1 space-y-0.5 leading-tight opacity-95">
                        {getSmsPoints(smsList[0]).slice(0, 2).map((pt, i) => (
                          <li key={i}>• {pt}</li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <div className="fp-lcd-sub">No SMS messages yet.</div>
                  )
                ) : !isCallLive ? (
                  <>
                    <div className="fp-lcd-dial">{dialBuffer || '_'}</div>
                    <div className="fp-lcd-sub">
                      {promptOverride
                        ? promptOverride[1]
                        : 'Press green CALL to dial 55555'}
                    </div>
                    <div className="fp-lcd-sub font-bold">
                      Demo IDs: 2041 • 10245 • 1019
                    </div>
                  </>
                ) : (
                  <>
                    {isNumericStep && (
                      <div className="fp-lcd-dial">
                        {step === 'pin' ? '•'.repeat(numericInput.length) || '_' : numericInput || '_'}
                      </div>
                    )}
                    <div className="fp-lcd-prompt-ne">{displayNe}</div>
                    <div className="fp-lcd-sub">{displayEn}</div>
                  </>
                )}
              </div>

              <div className="fp-lcd-softkeys">
                <span>
                  {phoneMode === 'sms' ? 'Close' : isNumericStep || !isCallLive ? 'Clear' : 'Menu'}
                </span>
                <span>{isCallLive ? 'Back' : 'SMS'}</span>
              </div>
            </div>
          </div>

          {/* Control Deck */}
          <div className="fp-control-deck">
            <div className="fp-deck-col">
              <button
                type="button"
                className="fp-soft-btn"
                onClick={() =>
                  phoneMode === 'sms'
                    ? onPhoneModeChange('keypad')
                    : handleKeyPress(isNumericStep || !isCallLive ? 'clear' : '0')
                }
              >
                {phoneMode === 'sms' ? 'Close' : isNumericStep || !isCallLive ? 'Clear' : 'Menu'}
              </button>
              <button
                type="button"
                className="fp-call-btn"
                onClick={() => handleKeyPress('call')}
                aria-label="Start call"
              >
                <Phone className="h-3.5 w-3.5" />
                CALL
              </button>
            </div>

            <div className="fp-dpad">
              <button
                type="button"
                className="fp-dpad-ok"
                onClick={() =>
                  isCallLive
                    ? isNumericStep
                      ? handleKeyPress('#')
                      : queueSpeech(lastPlayedSegmentsRef.current)
                    : handleKeyPress('call')
                }
                aria-label="OK"
              >
                OK
              </button>
            </div>

            <div className="fp-deck-col">
              <button
                type="button"
                className="fp-soft-btn"
                onClick={() => {
                  if (isCallLive) {
                    handleKeyPress('back');
                  } else {
                    onPhoneModeChange('sms');
                    onClearSmsUnread();
                  }
                }}
              >
                {isCallLive ? 'Back' : 'SMS'}
              </button>
              <button
                type="button"
                className="fp-end-btn"
                onClick={endCallSession}
                aria-label="End call"
              >
                <PhoneOff className="h-3.5 w-3.5" />
                END
              </button>
            </div>
          </div>

          {/* Numeric Keypad */}
          <div className="fp-keypad">
            {KEYPAD_KEYS.map((item) => (
              <button
                key={item.digit}
                type="button"
                className="fp-key"
                onClick={() => handleKeyPress(item.digit)}
                aria-label={`Key ${item.digit}`}
              >
                <strong>{item.digit}</strong>
                <small>{item.letters}</small>
              </button>
            ))}
          </div>
        </div>

        {/* Gated 35s Voice Description Recorder — ONLY visible at final Option 2 step */}
        {isCallLive && phoneMode === 'keypad' && step === 'voiceNote' && (
          <div className="subtle-card mt-3 space-y-2.5 rounded-xl border-red-300/70 p-3 dark:border-red-800/70">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-extrabold">
                  {isNepali ? 'समस्या आवाजमा वर्णन गर्नुहोस्' : 'Describe Your Problem by Voice'}
                </p>
                <p className="text-[10px] text-[var(--text-muted)]">
                  {voiceDraftMeta.type} • Ward {voiceDraftMeta.ward} • {voiceDraftMeta.area}
                </p>
              </div>
              <span className="rounded-full bg-red-600/10 px-2 py-0.5 font-mono text-[10px] font-bold text-red-700 dark:text-red-300">
                {formatTimer(recordingSeconds)} / {formatTimer(MAX_VOICE_RECORDING_SEC)}
              </span>
            </div>

            <div className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className={`h-full rounded-full transition-all duration-200 ${
                  recordingSeconds >= 28 ? 'bg-red-600' : 'bg-emerald-600'
                }`}
                style={{ width: `${recordPercent}%` }}
              />
            </div>

            <div className="flex gap-2">
              {!isRecordingNote ? (
                <button
                  type="button"
                  onClick={startVoiceNoteRecording}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-red-600 px-3 py-2 text-xs font-bold text-white hover:bg-red-700"
                >
                  <Mic className="h-4 w-4" />
                  {recordedAudioUrl ? 'Re-record (max 35s)' : 'Start Recording (max 35s)'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => stopVoiceNoteRecording(false)}
                  className="inline-flex flex-1 animate-pulse items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white"
                >
                  <Square className="h-3.5 w-3.5" />
                  Stop ({MAX_VOICE_RECORDING_SEC - recordingSeconds}s left)
                </button>
              )}
            </div>

            {recordingLabel && (
              <p className="text-[11px] font-medium text-[var(--text-muted)]">{recordingLabel}</p>
            )}

            {recordedAudioUrl && (
              <audio controls src={recordedAudioUrl} className="h-8 w-full" />
            )}

            <button
              type="button"
              disabled={busy || isRecordingNote}
              onClick={() => handleKeyPress('1')}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-45"
            >
              <Send className="h-3.5 w-3.5" />
              {recordedAudioUrl
                ? `Submit Complaint with Voice (${recordedDurationSec}s) — Press 1`
                : 'Submit Without Recording — Press 1'}
            </button>
          </div>
        )}

        {/* Clear, Point-Based Citizen SMS Inbox */}
        {phoneMode === 'sms' && (
          <div className="mt-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                {isNepali ? 'नागरिक SMS इनबक्स' : 'Your SMS Messages'}
              </span>
              <span className="text-[10px] font-semibold text-[var(--text-muted)]">
                {smsList.length} message(s)
              </span>
            </div>
            <ul className="flex max-h-72 flex-col gap-2.5 overflow-y-auto pr-1">
              {smsList.map((sms) => {
                const meta = SMS_CATEGORY_META[sms.category] || SMS_CATEGORY_META.update;
                const points = getSmsPoints(sms);
                return (
                  <li key={sms.id} className={`rounded-xl border p-3 text-xs ${meta.cardCls}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase ${meta.badgeCls}`}>
                        {meta.label}
                      </span>
                      <span className="text-[10px] text-[var(--text-muted)]">
                        {new Date(sms.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs font-extrabold">{sms.title}</p>
                    <ul className="mt-1.5 space-y-1 text-[11px] leading-snug">
                      {points.map((point, idx) => (
                        <li key={`${sms.id}-pt-${idx}`} className="flex items-start gap-1.5">
                          <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600 dark:text-emerald-400" />
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-2 border-t border-[var(--border-color)] pt-1 font-mono text-[9px] text-[var(--text-muted)]">
                      From {sms.from} → {sms.to}
                    </p>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {/* Quick-Click Navigation Hints during active Keypad call */}
        {isCallLive && phoneMode === 'keypad' && (
          <div className="mt-2.5 flex flex-wrap gap-1 border-t border-[var(--border-color)] pt-2">
            {step === 'main' &&
              ['1', '2', '3', '4', '5', '6', '7', '8', '*'].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => handleKeyPress(digit)}
                  className="subtle-card rounded-md px-2 py-0.5 text-[10px] font-bold hover:border-emerald-600"
                >
                  {digit === '*' ? '* Events' : digit}
                </button>
              ))}
            {step === 'ref' &&
              ['2041', '10245', '1019'].map((sampleId) => (
                <button
                  key={sampleId}
                  type="button"
                  onClick={() => setNumericInput(sampleId)}
                  className="subtle-card rounded-md px-2 py-0.5 text-[10px] font-bold hover:border-emerald-600"
                >
                  Fill {sampleId}
                </button>
              ))}
            {step === 'pin' && (
              <button
                type="button"
                onClick={() => setNumericInput(DEMO_PIN)}
                className="subtle-card rounded-md px-2 py-0.5 text-[10px] font-bold hover:border-emerald-600"
              >
                Fill PIN (1234)
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
