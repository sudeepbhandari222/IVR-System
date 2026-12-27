/**
 * lib/serverStore.js
 * ------------------------------------------------------------
 * Server-side JSON persistence and audio storage for Nagar Sathi 55555.
 * Uses atomic writes (`.tmp` + rename) to `.ivr-store.json` and stores
 * citizen voice recordings safely inside `.ivr-audio/` using UUID names.
 */

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import {
  APPOINTMENT_SLOTS,
  DEFAULT_CALLER_PHONE,
  EVENT_STATUSES,
  HELPLINE_NUMBER,
  MAX_VOICE_RECORDING_SEC,
  STATUS_TRANSITIONS,
  createSeedState,
} from './ivrData';
import { calculatePriorityScore, getPriorityTier } from './priority';

const STORE_FILE = join(process.cwd(), '.ivr-store.json');
const AUDIO_DIR = join(process.cwd(), '.ivr-audio');
const MAX_SMS_COUNT = 20;
const SAFE_AUDIO_REGEX = /^[0-9a-f-]{36}\.(webm|ogg|wav|m4a|mp3|mp4)$/i;

/**
 * sanitizeText(value, maxLength)
 * Purpose: Safely trims incoming strings and prevents oversized payloads.
 */
function sanitizeText(value, maxLength = 400) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

/**
 * loadStore()
 * Purpose: Loads the live state from `.ivr-store.json`, auto-seeding if missing.
 */
export function loadStore() {
  if (!existsSync(STORE_FILE)) {
    const initial = createSeedState();
    saveStore(initial);
    return initial;
  }
  try {
    const raw = readFileSync(STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.cases)) {
      const initial = createSeedState();
      saveStore(initial);
      return initial;
    }
    if (!Array.isArray(parsed.smsInbox)) parsed.smsInbox = [];
    if (!Array.isArray(parsed.projects)) parsed.projects = createSeedState().projects;
    if (!Array.isArray(parsed.events)) parsed.events = createSeedState().events;
    return parsed;
  } catch {
    const initial = createSeedState();
    saveStore(initial);
    return initial;
  }
}

/**
 * saveStore(state)
 * Purpose: Atomically writes the store JSON to disk.
 */
export function saveStore(state) {
  const tempFile = `${STORE_FILE}.tmp`;
  writeFileSync(tempFile, JSON.stringify(state, null, 2), 'utf8');
  renameSync(tempFile, STORE_FILE);
}

/**
 * resetStore()
 * Purpose: Restores the clean Tilottama Ward 5 demo state.
 */
export function resetStore() {
  const initial = createSeedState();
  saveStore(initial);
  return initial;
}

/**
 * appendSms(state, { to, title, body, points, category, refId })
 * Purpose: Pushes a simulated SMS notification into the keypad phone inbox
 *   with clear bullet points so everyday citizens can read it easily.
 */
export function appendSms(
  state,
  { to = DEFAULT_CALLER_PHONE, title, body, points = null, category = 'update', refId = null }
) {
  const cleanBody = sanitizeText(body, 280);
  const cleanPoints = Array.isArray(points)
    ? points.map((line) => sanitizeText(String(line || ''), 180)).filter(Boolean).slice(0, 5)
    : cleanBody
        .split(/(?<=[.?!।])\s+/)
        .map((line) => line.trim())
        .filter(Boolean)
        .slice(0, 4);

  const sms = {
    id: `SMS-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    from: HELPLINE_NUMBER,
    to: sanitizeText(to, 24) || DEFAULT_CALLER_PHONE,
    title: sanitizeText(title, 60),
    category: sanitizeText(category, 24) || 'update',
    body: cleanBody,
    points: cleanPoints.length > 0 ? cleanPoints : [cleanBody],
    refId,
    timestamp: new Date().toISOString(),
  };
  state.smsInbox = [sms, ...(state.smsInbox || [])].slice(0, MAX_SMS_COUNT);
  return sms;
}

/**
 * findCaseByNumericRef(cases, identifier)
 * Purpose: Matches either a full ID (`SS-2041`) or numeric suffix (`2041`).
 */
export function findCaseByNumericRef(cases, identifier) {
  const clean = sanitizeText(String(identifier || ''), 32).toUpperCase();
  if (!clean) return null;
  return (
    cases.find((item) => item.id.toUpperCase() === clean) ||
    cases.find((item) => item.id.split('-')[1] === clean) ||
    null
  );
}

/**
 * findDuplicateOpenComplaint(cases, { ward, type, area })
 * Purpose: Finds an already-open complaint with the same Ward, Category,
 *   and Landmark so repeat reports MERGE into one high-priority ticket
 *   instead of flooding the Ward Officer Desk with duplicates.
 */
function findDuplicateOpenComplaint(cases, { ward, type, area }) {
  const closedStatuses = new Set(['Closed', 'Completed']);
  const normType = String(type || '').trim().toLowerCase();
  const normArea = String(area || '').trim().toLowerCase();
  const wardName = `ward ${Number(ward)}`;

  return (
    cases.find((item) => {
      if (!item.id?.startsWith('CMP-')) return false;
      if (closedStatuses.has(item.status)) return false;

      const sameWard =
        Number(item.ward) === Number(ward) ||
        String(item.name || '').trim().toLowerCase() === wardName;
      const sameType = String(item.type || '').trim().toLowerCase() === normType;
      const sameArea = String(item.location?.area || '').trim().toLowerCase() === normArea;

      return sameWard && sameType && sameArea;
    }) || null
  );
}

/**
 * generateNextCaseId(cases, prefix)
 * Purpose: Computes the next sequential ID for CMP, CB, or NS records.
 */
function generateNextCaseId(cases, prefix) {
  if (prefix === 'CMP') {
    const maxNum = Math.max(
      1023,
      ...cases
        .filter((item) => item.id.startsWith('CMP-'))
        .map((item) => Number(item.id.split('-')[1]) || 0)
    );
    return `CMP-${maxNum + 1}`;
  }
  if (prefix === 'CB') {
    const maxNum = Math.max(
      6000,
      ...cases
        .filter((item) => item.id.startsWith('CB-'))
        .map((item) => Number(item.id.split('-')[1]) || 0)
    );
    return `CB-${maxNum + 1}`;
  }
  const maxNum = Math.max(
    10245,
    ...cases
      .filter((item) => item.id.startsWith('NS-'))
      .map((item) => Number(item.id.split('-')[1]) || 0)
  );
  return `NS-${maxNum + 1}`;
}

/**
 * applyAction(payload)
 * Purpose: Applies any validated citizen IVR, AI Voice, or Ward Officer action
 *   against `.ivr-store.json` and emits an SMS receipt to the keypad phone.
 * Returns: `{ ok: true, state, selected, smsDelivered }` OR `{ ok: false, status, error }`.
 */
export function applyAction(payload) {
  if (!payload || typeof payload !== 'object') {
    return { ok: false, status: 400, error: 'Invalid request body.' };
  }

  const action = sanitizeText(payload.action, 60);
  if (!action) {
    return { ok: false, status: 400, error: 'Missing action field.' };
  }

  // 1. Reset demo state
  if (action === 'reset') {
    const fresh = resetStore();
    return { ok: true, state: fresh, selected: null, smsDelivered: null };
  }

  const state = loadStore();
  let smsDelivered = null;

  // 2. Toggle ward office open / closed
  if (action === 'office') {
    state.closed = !state.closed;
    if (state.closed) {
      const postponedCases = state.cases.filter((item) => item.slot);
      smsDelivered = appendSms(state, {
        title: 'Ward Office Closed',
        category: 'notice',
        body: postponedCases.length
          ? `Notice: Ward 5 is temporarily closed. Booked appointments (${postponedCases.map((c) => c.id).join(', ')}) are postponed.`
          : 'Notice: Ward 5 office is temporarily closed. Helpline 55555 remains open 24/7.',
        points: postponedCases.length
          ? [
              'Ward 5 office is temporarily closed',
              `Postponed cases: ${postponedCases.map((c) => c.id).join(', ')}`,
              'Helpline 55555 stays open for reports & status checks',
            ]
          : [
              'Ward 5 office is temporarily closed',
              'In-person visits are paused until reopened',
              'Helpline 55555 remains open 24/7',
            ],
        refId: postponedCases[0]?.id || null,
      });
    } else {
      smsDelivered = appendSms(state, {
        title: 'Ward Office Open',
        category: 'notice',
        body: 'Tilottama Ward 5 office is now open. Appointment booking is active again on 55555 option 7.',
        points: [
          'Tilottama Ward 5 office is open again',
          'Book Monday visits via 55555 → Press 7',
        ],
      });
    }
    saveStore(state);
    return { ok: true, state, selected: null, smsDelivered };
  }

  // 3. Publish a new live ward notice (immediately spoken on 55555 option 4)
  if (action === 'notice') {
    const note = sanitizeText(payload.note, 360);
    if (!note) {
      return { ok: false, status: 400, error: 'Notice text cannot be empty.' };
    }
    state.notice = note;
    if (payload.noteNe) {
      state.noticeNe = sanitizeText(payload.noteNe, 360);
    }
    smsDelivered = appendSms(state, {
      title: 'New Ward Notice',
      category: 'notice',
      body: note,
      points: [
        note,
        ...(payload.noteNe ? [sanitizeText(payload.noteNe, 220)] : []),
        'Replay anytime: Dial 55555 → Press 4',
      ],
    });
    saveStore(state);
    return { ok: true, state, selected: null, smsDelivered };
  }

  // 3b. Update live status of a Ward authority event
  if (action === 'event_status') {
    const targetEvent = (state.events || []).find((item) => item.id === payload.id);
    if (!targetEvent) {
      return { ok: false, status: 404, error: `Event "${payload.id}" not found.` };
    }
    const nextStatus = sanitizeText(payload.status, 30);
    if (!EVENT_STATUSES.includes(nextStatus)) {
      return { ok: false, status: 400, error: 'Invalid event status.' };
    }
    targetEvent.status = nextStatus;
    const note = sanitizeText(payload.note, 260);
    if (note) targetEvent.note = note;

    smsDelivered = appendSms(state, {
      title: `Event Update: ${targetEvent.titleEn.slice(0, 36)}`,
      category: 'notice',
      body: `${targetEvent.titleEn} is now ${nextStatus}.`,
      points: [
        `Event: ${targetEvent.titleEn}`,
        `New status: ${nextStatus}`,
        `When & where: ${targetEvent.dateLabel} • ${targetEvent.venue}`,
        'Listen anytime: Dial 55555 → Press *',
      ],
      refId: targetEvent.id,
    });
    saveStore(state);
    return { ok: true, state, selected: targetEvent.id, smsDelivered };
  }

  // 3c. Add a new Ward authority event
  if (action === 'add_event') {
    const titleEn = sanitizeText(payload.titleEn, 100);
    const authority = sanitizeText(payload.authority, 80) || 'Ward 5 Office';
    const dateLabel = sanitizeText(payload.dateLabel, 80);
    const venue = sanitizeText(payload.venue, 100);
    const status = EVENT_STATUSES.includes(payload.status) ? payload.status : 'Upcoming';
    if (!titleEn || !dateLabel || !venue) {
      return { ok: false, status: 400, error: 'Event title, date/time, and venue are required.' };
    }

    const nextNum = Math.max(
      4,
      ...(state.events || []).map((item) => Number(String(item.id).split('-')[1]) || 0)
    ) + 1;
    const newEvent = {
      id: `EVT-${String(nextNum).padStart(2, '0')}`,
      titleEn,
      titleNe: sanitizeText(payload.titleNe, 100) || titleEn,
      status,
      authority,
      dateLabel,
      venue,
      note: sanitizeText(payload.note, 260) || `Organized by ${authority}.`,
    };
    state.events = [newEvent, ...(state.events || [])];

    smsDelivered = appendSms(state, {
      title: `New Event: ${titleEn.slice(0, 36)}`,
      category: 'notice',
      body: `${titleEn} (${status}) at ${venue}.`,
      points: [
        `Event: ${titleEn}`,
        `Status: ${status} • ${authority}`,
        `When & where: ${dateLabel} • ${venue}`,
        'Dial 55555 → Press * for live updates',
      ],
      refId: newEvent.id,
    });
    saveStore(state);
    return { ok: true, state, selected: newEvent.id, smsDelivered };
  }

  // 4. Create a new complaint or callback ticket
  if (action === 'report' || action === 'callback') {
    const isReport = action === 'report';
    const audioUrl =
      typeof payload.audioUrl === 'string' && payload.audioUrl.startsWith('/api/audio/')
        ? payload.audioUrl
        : null;
    const rawNote = sanitizeText(payload.note, 500);
    const note =
      rawNote ||
      (isReport && audioUrl
        ? 'Voice recording submitted by citizen — play audio in Officer Desk.'
        : '');
    if (!note) {
      return { ok: false, status: 400, error: 'Please include a short description or voice recording.' };
    }

    const ward = Number(payload.ward ?? 5);
    if (isReport && (!Number.isInteger(ward) || ward < 1 || ward > 17)) {
      return { ok: false, status: 400, error: 'Ward number must be between 1 and 17.' };
    }

    const callerPhone = sanitizeText(payload.callerPhone, 24) || DEFAULT_CALLER_PHONE;
    const area = sanitizeText(payload.area, 120) || `Ward ${ward} Area`;
    const type = isReport ? sanitizeText(payload.type, 80) || 'Drainage' : 'Callback';
    const durationNum = Number(payload.audioDurationSec);
    const audioDurationSec =
      Number.isFinite(durationNum) && durationNum > 0
        ? Math.min(MAX_VOICE_RECORDING_SEC, Math.round(durationNum))
        : null;

    // Duplicate Detection: if another citizen already reported the EXACT same
    // open problem (same Ward + Category + Landmark), merge into it and boost priority!
    if (isReport) {
      const existing = findDuplicateOpenComplaint(state.cases, { ward, type, area });
      if (existing) {
        existing.ward = ward;
        existing.reportCount = (Number(existing.reportCount) || 1) + 1;

        if (!Array.isArray(existing.voiceNotes)) {
          existing.voiceNotes = existing.audioUrl
            ? [
                {
                  url: existing.audioUrl,
                  durationSec: existing.audioDurationSec || null,
                  callerPhone: existing.callerPhone || DEFAULT_CALLER_PHONE,
                  timestamp: existing.createdAt || new Date().toISOString(),
                },
              ]
            : [];
        }
        if (audioUrl) {
          existing.voiceNotes.push({
            url: audioUrl,
            durationSec: audioDurationSec,
            callerPhone,
            timestamp: new Date().toISOString(),
          });
          if (!existing.audioUrl) {
            existing.audioUrl = audioUrl;
            existing.audioDurationSec = audioDurationSec;
          }
        }

        existing.priorityScore = calculatePriorityScore(existing);
        existing.priority = getPriorityTier(existing);
        existing.history.unshift(
          `Merged report #${existing.reportCount} • Another citizen (${callerPhone}) reported the same issue — priority boosted to ${existing.priority} (${existing.priorityScore}/100).`
        );

        const suffix = existing.id.split('-')[1];
        smsDelivered = appendSms(state, {
          to: callerPhone,
          title: `Joined Report ${existing.id}`,
          category: 'receipt',
          body: `Already reported (${type}, Ward ${ward}, ${area}). Merged into ${existing.id} (${existing.reportCount} citizens). Priority: ${existing.priority}.`,
          points: [
            `Same issue already open: ${type} — Ward ${ward} (${area})`,
            `Merged into ${existing.id} (no duplicate ticket created)`,
            `Total reports: ${existing.reportCount} citizens — ranked ${existing.priority} priority`,
            `Track status: Dial 55555 → Press 3 → ${suffix}# (PIN 1234)`,
          ],
          refId: existing.id,
        });

        saveStore(state);
        return {
          ok: true,
          state,
          selected: existing.id,
          merged: true,
          reportCount: existing.reportCount,
          priority: existing.priority,
          smsDelivered,
        };
      }
    }

    const prefix = isReport ? 'CMP' : 'CB';
    const newId = generateNextCaseId(state.cases, prefix);
    const channel = ['keypad-ivr', 'voice-recording', 'web'].includes(payload.channel)
      ? payload.channel
      : 'keypad-ivr';
    const status = isReport ? 'Reported' : 'Callback requested';
    const nowIso = new Date().toISOString();

    const draftCase = {
      id: newId,
      name: isReport ? `Ward ${ward}` : callerPhone,
      ...(isReport ? { ward } : {}),
      type,
      status,
      channel,
      reportCount: 1,
      note,
      callerPhone,
      ...(isReport ? { location: { area } } : {}),
      ...(audioUrl ? { audioUrl } : {}),
      ...(audioUrl && audioDurationSec ? { audioDurationSec } : {}),
      ...(audioUrl
        ? {
            voiceNotes: [
              {
                url: audioUrl,
                durationSec: audioDurationSec,
                callerPhone,
                timestamp: nowIso,
              },
            ],
          }
        : { voiceNotes: [] }),
      ...(payload.transcript ? { transcript: sanitizeText(payload.transcript, 400) } : {}),
      officerReplies: [],
      history: [`${status} • ${note}`],
      createdAt: nowIso,
    };

    const newCase = {
      ...draftCase,
      priorityScore: calculatePriorityScore(draftCase),
      priority: getPriorityTier(draftCase),
    };

    state.cases.unshift(newCase);
    const suffix = newId.split('-')[1];
    smsDelivered = appendSms(state, {
      to: callerPhone,
      title: isReport ? `Darta ${newId}` : `Callback ${newId}`,
      category: 'receipt',
      body: isReport
        ? channel === 'voice-recording'
          ? `Ward ${ward} voice recording (${type}) received as ${newId}. Officer will listen and reply via SMS. Track: 55555 → 3 → ${suffix}# (PIN 1234).`
          : `Ward ${ward} ${type} registered (${area}). Track anytime: dial 55555 → 3 → ${suffix}# (PIN 1234).`
        : `Callback request ${newId} received for ${callerPhone}. An officer will call back shortly.`,
      points: isReport
        ? audioUrl
          ? [
              `Issue: ${type} — Ward ${ward} (${area})`,
              `Voice description attached (${audioDurationSec || 1}s) for Ward Officer`,
              `Next step: Officer will listen and reply to you by SMS`,
              `Track status: Dial 55555 → Press 3 → ${suffix}# (PIN 1234)`,
            ]
          : [
              `Issue: ${type} — Ward ${ward} (${area})`,
              `Reference ID: ${newId}`,
              `Track status: Dial 55555 → Press 3 → ${suffix}# (PIN 1234)`,
            ]
        : [
            `Callback ID: ${newId}`,
            `Phone to call back: ${callerPhone}`,
            `Next step: A Ward 5 officer will call you shortly`,
          ],
      refId: newId,
    });

    saveStore(state);
    return {
      ok: true,
      state,
      selected: newId,
      merged: false,
      reportCount: 1,
      priority: newCase.priority,
      smsDelivered,
    };
  }

  // 5. Case transition / SMS reply / feedback / rating / appointment booking
  const targetCase = findCaseByNumericRef(state.cases, payload.id);
  if (!targetCase) {
    return { ok: false, status: 404, error: `Case "${payload.id}" not found.` };
  }

  // Direct Officer-to-Citizen SMS reply (works in any status, optionally transitions status)
  if (action === 'sms_reply') {
    const message = sanitizeText(payload.message || payload.note, 360);
    if (!message) {
      return { ok: false, status: 400, error: 'SMS reply message cannot be empty.' };
    }
    if (!Array.isArray(targetCase.officerReplies)) {
      targetCase.officerReplies = [];
    }
    targetCase.officerReplies.unshift({
      id: `REP-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      text: message,
      timestamp: new Date().toISOString(),
    });

    const requestedNext = sanitizeText(payload.nextStatus, 60);
    const allowedTransitions = STATUS_TRANSITIONS[targetCase.status] || [];
    if (requestedNext && allowedTransitions.includes(requestedNext)) {
      targetCase.status = requestedNext;
    }

    targetCase.note = message;
    targetCase.history.unshift(`Officer SMS • ${message}`);
    const replySuffix = targetCase.id.split('-')[1];
    smsDelivered = appendSms(state, {
      to: targetCase.callerPhone || DEFAULT_CALLER_PHONE,
      title: `Officer Reply (${targetCase.id})`,
      category: 'officer-reply',
      body: message,
      points: [
        `Message: ${message}`,
        `Case: ${targetCase.id} (${targetCase.status})`,
        `Follow-up: Dial 55555 → Press 6 → ${replySuffix}# (PIN 1234)`,
      ],
      refId: targetCase.id,
    });

    saveStore(state);
    return { ok: true, state, selected: targetCase.id, smsDelivered };
  }

  // Service satisfaction rating (1–5)
  if (action === 'rate') {
    const rating = Number(payload.rating);
    if (!['Closed', 'Completed', 'Contacted'].includes(targetCase.status)) {
      return { ok: false, status: 409, error: 'Rating is available after resolution.' };
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return { ok: false, status: 400, error: 'Rating must be between 1 and 5.' };
    }
    targetCase.rating = rating;
    targetCase.history.unshift(`Rated • ${rating}/5 stars by citizen via 55555`);
    smsDelivered = appendSms(state, {
      to: targetCase.callerPhone || DEFAULT_CALLER_PHONE,
      title: `Thanks for rating ${targetCase.id}`,
      category: 'update',
      body: `We recorded your ${rating}/5 feedback for ${targetCase.id}. Dhanyabad!`,
      points: [
        `Case: ${targetCase.id}`,
        `Your rating: ${rating} out of 5 stars`,
        'Thank you for helping improve Ward 5 services!',
      ],
      refId: targetCase.id,
    });
    saveStore(state);
    return { ok: true, state, selected: targetCase.id, smsDelivered };
  }

  // Standard status transitions
  const allowedNext = STATUS_TRANSITIONS[targetCase.status] || [];
  if (!allowedNext.includes(action)) {
    return {
      ok: false,
      status: 409,
      error: `Cannot move ${targetCase.id} from "${targetCase.status}" to "${action}".`,
    };
  }

  const note = sanitizeText(payload.note, 360);
  if (action === 'Appointment booked') {
    if (state.closed) {
      return { ok: false, status: 409, error: 'Ward office is currently closed.' };
    }
    const slot = note;
    if (!APPOINTMENT_SLOTS.includes(slot)) {
      return { ok: false, status: 400, error: 'Select a valid Monday appointment slot.' };
    }
    const alreadyTaken = state.cases.some((item) => item.id !== targetCase.id && item.slot === slot);
    if (alreadyTaken) {
      return { ok: false, status: 409, error: `${slot} is already booked.` };
    }
    targetCase.slot = slot;
  }

  if (['Ready to book', 'Completed'].includes(action)) {
    delete targetCase.slot;
  }

  targetCase.status = action;
  if (note) {
    targetCase.note = note;
  }
  targetCase.history.unshift(note ? `${action} • ${note}` : action);

  const suffix = targetCase.id.split('-')[1];
  const smsBody =
    action === 'Awaiting confirmation'
      ? `${targetCase.id} marked ready. Dial 55555 → 6 → ${suffix}# (PIN 1234) to confirm resolved or reopen.`
      : action === 'Appointment booked'
        ? `${targetCase.id} appointment booked for Monday at ${targetCase.slot}. Bring original documents.`
        : action === 'Reopened'
          ? `${targetCase.id} reopened for re-inspection by Ward 5 team.`
          : `${targetCase.id} status updated to "${action}". ${note || ''}`.trim();

  const smsPoints =
    action === 'Awaiting confirmation'
      ? [
          `Case: ${targetCase.id} marked as fixed / ready`,
          note ? `Officer note: ${note}` : 'Please check if the problem is solved',
          `Confirm or reopen: Dial 55555 → Press 6 → ${suffix}# (PIN 1234)`,
        ]
      : action === 'Appointment booked'
        ? [
            `Case: ${targetCase.id}`,
            `Visit time: Monday at ${targetCase.slot}`,
            'Bring original documents to Ward 5 desk',
          ]
        : action === 'Reopened'
          ? [
              `Case: ${targetCase.id} has been reopened`,
              'Ward 5 team will inspect the issue again',
              `Track anytime: Dial 55555 → Press 3 → ${suffix}# (PIN 1234)`,
            ]
          : [
              `Case: ${targetCase.id}`,
              `New status: ${action}`,
              ...(note ? [`Note: ${note}`] : []),
            ];

  smsDelivered = appendSms(state, {
    to: targetCase.callerPhone || DEFAULT_CALLER_PHONE,
    title: `Update: ${targetCase.id}`,
    category: 'update',
    body: smsBody,
    points: smsPoints,
    refId: targetCase.id,
  });

  saveStore(state);
  return { ok: true, state, selected: targetCase.id, smsDelivered };
}

/**
 * saveAudioBuffer(buffer, extension)
 * Purpose: Persists a recorded citizen voice note in `.ivr-audio/` with a UUID filename.
 */
export function saveAudioBuffer(buffer, extension) {
  const safeExt = ['webm', 'ogg', 'wav', 'm4a', 'mp3', 'mp4'].includes(extension)
    ? extension
    : 'webm';
  if (!existsSync(AUDIO_DIR)) {
    mkdirSync(AUDIO_DIR, { recursive: true });
  }
  const filename = `${randomUUID()}.${safeExt}`;
  writeFileSync(join(AUDIO_DIR, filename), buffer);
  return {
    file: filename,
    url: `/api/audio/${filename}`,
  };
}

/**
 * readAudioFile(filename)
 * Purpose: Safely reads a stored voice note buffer after strict UUID regex check.
 */
export function readAudioFile(filename) {
  if (!SAFE_AUDIO_REGEX.test(filename || '')) {
    return null;
  }
  const filePath = join(AUDIO_DIR, filename);
  if (!existsSync(filePath)) {
    return null;
  }
  const ext = filename.split('.').pop().toLowerCase();
  const mimeMap = {
    webm: 'audio/webm',
    ogg: 'audio/ogg',
    wav: 'audio/wav',
    m4a: 'audio/mp4',
    mp4: 'audio/mp4',
    mp3: 'audio/mpeg',
  };
  return {
    buffer: readFileSync(filePath),
    contentType: mimeMap[ext] || 'application/octet-stream',
  };
}
