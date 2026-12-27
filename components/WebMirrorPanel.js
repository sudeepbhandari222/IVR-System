'use client';

/**
 * components/WebMirrorPanel.js
 * ------------------------------------------------------------
 * Right column panel with three focused tabs:
 *   1. `mirror`  — Live Web Mirror synchronized with whatever the citizen
 *                  dials or records on the keypad phone.
 *   2. `events`  — Live directory of Ward Authority Events & Campaigns
 *                  where citizens check status (`Ongoing`, `Upcoming`,
 *                  `Completed`, `Postponed`), synced with pressing `*` on the phone.
 *   3. `officer` — Officer Desk (SMS): listen to citizen voice recordings,
 *                  send direct SMS replies, update case statuses, publish notices,
 *                  and update/add authority events.
 */

import { useState } from 'react';
import {
  Building2,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  FileText,
  Globe,
  MapPin,
  Megaphone,
  MessageSquareReply,
  Mic,
  PhoneCall,
  Plus,
  Power,
  Send,
  ShieldCheck,
  Star,
  Users,
} from 'lucide-react';
import {
  APPOINTMENT_SLOTS,
  EVENT_STATUSES,
  SERVICE_CATALOG,
  STATUS_LABELS_NE,
  STATUS_TRANSITIONS,
} from '../lib/ivrData';
import {
  calculatePriorityScore,
  getPriorityTier,
  sortCasesByPriority,
} from '../lib/priority';

const QUICK_SMS_REPLIES = [
  'हामीले तपाईंको आवाज सन्देश सुन्यौं, टोली पठाउँदैछौं।',
  'तपाईंको गुनासो समाधान भयो। ५५५५५ मा ६ थिचेर पुष्टि गर्नुहोस्।',
  'कृपया सोमबार १०:३० बजे सक्कल कागजात सहित वडा कार्यालय आउनुहोस्।',
];

function statusBadgeClass(status) {
  if (['Closed', 'Completed', 'Contacted'].includes(status)) {
    return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200';
  }
  if (['In progress', 'Originals verified', 'Appointment booked'].includes(status)) {
    return 'bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-200';
  }
  if (['Correction needed', 'Reopened'].includes(status)) {
    return 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-200';
  }
  return 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200';
}

function priorityBadgeClass(tier) {
  if (tier === 'Critical') {
    return 'bg-red-600 text-white';
  }
  if (tier === 'High') {
    return 'bg-amber-500 text-white';
  }
  if (tier === 'Medium') {
    return 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-200';
  }
  return 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
}

function eventStatusBadgeClass(status) {
  if (status === 'Ongoing') {
    return 'bg-emerald-600 text-white';
  }
  if (status === 'Upcoming') {
    return 'bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-200';
  }
  if (status === 'Postponed') {
    return 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-200';
  }
  return 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
}

function channelBadge(channel) {
  if (channel === 'voice-recording') {
    return {
      label: 'Voice Note',
      cls: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200',
    };
  }
  if (channel === 'keypad-ivr') {
    return {
      label: 'Keypad 2G',
      cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200',
    };
  }
  return {
    label: 'Web',
    cls: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  };
}

export default function WebMirrorPanel({
  state,
  mirrorFocus,
  sendAction,
  onBridgeEvent,
  isNepali,
  activeTab,
  onTabChange,
}) {
  const [filter, setFilter] = useState('all');
  const [eventFilter, setEventFilter] = useState('all');
  const [smsDrafts, setSmsDrafts] = useState({});
  const [noticeDraft, setNoticeDraft] = useState('');
  const [noticeNeDraft, setNoticeNeDraft] = useState('');
  const [actionFeedback, setActionFeedback] = useState('');

  // Quick-add authority event form inside Officer Desk
  const [showAddEvent, setShowAddEvent] = useState(false);
  const [newEventTitle, setNewEventTitle] = useState('');
  const [newEventAuthority, setNewEventAuthority] = useState('Ward 5 Office');
  const [newEventDate, setNewEventDate] = useState('');
  const [newEventVenue, setNewEventVenue] = useState('');
  const [newEventStatus, setNewEventStatus] = useState('Upcoming');

  const cases = sortCasesByPriority(state.cases || []);
  const projects = state.projects || [];
  const events = state.events || [];
  const bookedSlots = new Set(cases.map((item) => item.slot).filter(Boolean));
  const ivrCount = cases.filter((item) => item.channel !== 'web').length;
  const ongoingEventCount = events.filter((ev) => ev.status === 'Ongoing').length;

  const filteredCases = sortCasesByPriority(
    cases.filter((item) => {
      if (filter === 'voice') return Boolean(item.audioUrl) || item.channel === 'voice-recording';
      if (filter === 'complaints') return item.id.startsWith('CMP-');
      if (filter === 'applications') return item.id.startsWith('NS-') || item.id.startsWith('SS-');
      if (filter === 'callbacks') return item.id.startsWith('CB-');
      return true;
    })
  );

  const filteredEvents = events.filter((ev) =>
    eventFilter === 'all' ? true : ev.status === eventFilter
  );

  async function runOfficerAction(action, payload, feedbackText) {
    setActionFeedback('');
    const result = await sendAction(action, payload);
    if (result?.ok !== false && !result?.error) {
      setActionFeedback(feedbackText || 'Updated & SMS delivered to phone!');
      if (onBridgeEvent) {
        onBridgeEvent({
          stage: 4,
          direction: 'officer-to-phone',
          badge:
            action === 'sms_reply'
              ? 'SMS REPLY'
              : action === 'event_status' || action === 'add_event'
                ? 'EVENT'
                : action.toUpperCase(),
          inputLabel: payload?.id ? `Ref ${payload.id}` : 'Ward Officer Desk',
          dtmfMeta: 'Officer Action → Citizen',
          translatorLabel:
            action === 'sms_reply'
              ? 'Officer sent direct SMS reply'
              : action === 'event_status'
                ? `Event status changed to ${payload.status}`
                : action === 'add_event'
                  ? `Published new event: ${payload.titleEn}`
                  : `Officer executed: ${action}`,
          engineLabel: 'Officer Desk',
          apiLabel: `POST /api/state • ${action}`,
          replyLabel: 'Bullet SMS delivered to citizen phone',
          summary: feedbackText || `Officer updated ${payload?.id || 'ward state'} & sent SMS.`,
        });
      }
      return true;
    }
    setActionFeedback(result.error || 'Action failed.');
    return false;
  }

  async function handleSendSmsReply(caseId) {
    const message = (smsDrafts[caseId] || '').trim();
    if (!message) return;
    const ok = await runOfficerAction(
      'sms_reply',
      { id: caseId, message },
      `SMS reply sent to citizen for ${caseId}!`
    );
    if (ok) {
      setSmsDrafts((prev) => ({ ...prev, [caseId]: '' }));
    }
  }

  async function handleAddEvent(event) {
    event.preventDefault();
    if (!newEventTitle.trim() || !newEventDate.trim() || !newEventVenue.trim()) return;
    const ok = await runOfficerAction(
      'add_event',
      {
        titleEn: newEventTitle.trim(),
        authority: newEventAuthority.trim() || 'Ward 5 Office',
        dateLabel: newEventDate.trim(),
        venue: newEventVenue.trim(),
        status: newEventStatus,
      },
      `New event "${newEventTitle.trim()}" published & SMS sent!`
    );
    if (ok) {
      setNewEventTitle('');
      setNewEventDate('');
      setNewEventVenue('');
      setNewEventStatus('Upcoming');
      setShowAddEvent(false);
    }
  }

  function renderMirrorSpotlight() {
    if (mirrorFocus?.type === 'service') {
      const service =
        SERVICE_CATALOG.find((item) => item.slug === mirrorFocus.serviceSlug) || SERVICE_CATALOG[0];
      return (
        <div className="subtle-card rounded-xl p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
              <FileText className="h-3 w-3" /> Synced from 55555 → Option 1
            </span>
            <span className="text-[11px] font-bold">
              {service.feeNpr === 0 ? 'Free' : `NPR ${service.feeNpr}`}
            </span>
          </div>
          <h3 className="mt-2 text-base font-extrabold">
            {isNepali ? service.titleNe : service.titleEn}
          </h3>
          <p className="text-xs text-[var(--text-muted)]">{service.wardDesk}</p>
          <ul className="mt-3 space-y-1.5 text-xs">
            {(isNepali ? service.documentsNe : service.documentsEn).map((doc) => (
              <li key={doc} className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span>{doc}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[11px] text-[var(--text-muted)]">
            Processing time: <strong>{service.processingDays} day(s)</strong>
          </p>
        </div>
      );
    }

    if (mirrorFocus?.type === 'complaint-draft') {
      const draft = mirrorFocus.draft || {};
      return (
        <div className="subtle-card rounded-xl p-4">
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-200">
            <PhoneCall className="h-3 w-3" /> Live Draft From Keypad
          </span>
          <h3 className="mt-2 text-base font-extrabold">Filing Civic Complaint</h3>
          <dl className="mt-2 grid grid-cols-2 gap-2 text-xs">
            <div className="surface-card rounded-lg p-2">
              <dt className="text-[10px] text-[var(--text-muted)]">Category</dt>
              <dd className="font-bold">{draft.type || 'Selecting...'}</dd>
            </div>
            <div className="surface-card rounded-lg p-2">
              <dt className="text-[10px] text-[var(--text-muted)]">Ward</dt>
              <dd className="font-bold">Ward {draft.ward || 5}</dd>
            </div>
            <div className="surface-card rounded-lg p-2">
              <dt className="text-[10px] text-[var(--text-muted)]">Landmark</dt>
              <dd className="font-bold">{draft.area || 'Selecting...'}</dd>
            </div>
            <div className="surface-card rounded-lg p-2">
              <dt className="text-[10px] text-[var(--text-muted)]">Priority</dt>
              <dd className="font-bold">{draft.priority || 'Pending'}</dd>
            </div>
          </dl>
        </div>
      );
    }

    if (mirrorFocus?.type === 'case' && mirrorFocus.caseId) {
      const found = cases.find((item) => item.id === mirrorFocus.caseId);
      if (found) {
        const ch = channelBadge(found.channel);
        return (
          <div className="subtle-card rounded-xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-sm font-extrabold">{found.id}</span>
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${ch.cls}`}>
                  {ch.label}
                </span>
              </div>
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${statusBadgeClass(found.status)}`}>
                {isNepali ? STATUS_LABELS_NE[found.status] || found.status : found.status}
              </span>
            </div>
            <h3 className="mt-2 text-sm font-bold">
              {found.type} • {found.name}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">{found.note}</p>

            {found.audioUrl && (
              <div className="mt-2 rounded-lg border border-rose-300/60 bg-rose-50/70 p-2 dark:border-rose-800 dark:bg-rose-950/30">
                <span className="mb-1 inline-flex items-center gap-1 text-[10px] font-bold text-rose-700 dark:text-rose-300">
                  <Mic className="h-3 w-3" /> Citizen Voice Recording
                  {found.audioDurationSec ? ` (${found.audioDurationSec}s / 35s)` : ''}
                </span>
                <audio controls src={found.audioUrl} className="h-8 w-full" />
              </div>
            )}

            {Array.isArray(found.officerReplies) && found.officerReplies.length > 0 && (
              <div className="mt-2 rounded-lg border border-emerald-400/60 bg-emerald-50/70 p-2 dark:border-emerald-800 dark:bg-emerald-950/30">
                <span className="text-[10px] font-bold uppercase text-emerald-800 dark:text-emerald-300">
                  Latest Officer SMS Reply
                </span>
                <p className="mt-0.5 text-xs font-medium">{found.officerReplies[0].text}</p>
              </div>
            )}

            <div className="mt-3 border-t border-[var(--border-color)] pt-2">
              <span className="text-[10px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                Status Timeline
              </span>
              <ol className="mt-1 space-y-1 text-[11px]">
                {(found.history || []).slice(0, 4).map((entry, idx) => (
                  <li key={`${entry}-${idx}`} className="flex items-start gap-1.5">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600" />
                    <span>{entry}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        );
      }
    }

    if (mirrorFocus?.type === 'notice') {
      return (
        <div className="subtle-card rounded-xl p-4">
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
            <Megaphone className="h-3 w-3" /> Live Ward Notice (Option 4)
          </span>
          <p className="mt-2 text-sm font-bold leading-snug">{state.notice}</p>
          {state.noticeNe && (
            <p className="devanagari mt-1.5 text-xs text-[var(--text-muted)]">{state.noticeNe}</p>
          )}
        </div>
      );
    }

    if (mirrorFocus?.type === 'projects') {
      return (
        <div className="subtle-card space-y-3 rounded-xl p-4">
          <span className="inline-flex items-center gap-1 rounded-full bg-blue-600/15 px-2 py-0.5 text-[10px] font-bold text-blue-700 dark:text-blue-300">
            Ward 5 Development Projects (Option 5)
          </span>
          {projects.map((project) => (
            <div key={project.id}>
              <div className="flex justify-between text-xs font-bold">
                <span>{isNepali ? project.titleNe : project.titleEn}</span>
                <span>{project.progress}%</span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div
                  className="h-full rounded-full bg-emerald-600"
                  style={{ width: `${project.progress}%` }}
                />
              </div>
              <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                {project.budgetLabel} • {project.updated}
              </p>
            </div>
          ))}
        </div>
      );
    }

    if (mirrorFocus?.type === 'appointments') {
      return (
        <div className="subtle-card rounded-xl p-4">
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
            <CalendarDays className="h-3 w-3" /> Monday Appointment Slots (Option 7)
          </span>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {APPOINTMENT_SLOTS.map((slot) => {
              const taken = bookedSlots.has(slot);
              return (
                <div
                  key={slot}
                  className={`rounded-lg border p-2 text-center text-xs font-bold ${
                    taken
                      ? 'border-red-300 bg-red-50 text-red-700 line-through dark:border-red-900 dark:bg-red-950/30 dark:text-red-300'
                      : 'border-emerald-400 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200'
                  }`}
                >
                  {slot}
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    return (
      <div className="subtle-card rounded-xl p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-300">
            <ShieldCheck className="h-4 w-4" />
            {isNepali ? 'डिजिटल वडा पोर्टल सिंक भयो' : 'Live Government Portal Mirror'}
          </span>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
              state.closed
                ? 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200'
                : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200'
            }`}
          >
            {state.closed ? 'Office Closed' : 'Office Open'}
          </span>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
          {isNepali
            ? '५५५५५ मा कल गर्नुहोस्। गुनासो (२) भित्र समस्याको ३५ सेकेन्डसम्म आवाज रेकर्ड गर्नुहोस्, वा कार्यक्रमहरू (*) हेर्नुहोस्।'
            : 'Dial 55555 → Press 2 to navigate & record a 35s voice complaint, or press * to check live Ward authority events.'}
        </p>
      </div>
    );
  }

  return (
    <section className="surface-card flex flex-col rounded-2xl p-4 shadow-sm">
      {/* Focused 3-Tab Header */}
      <div className="mb-3 grid grid-cols-3 gap-1 rounded-xl bg-[var(--bg-subtle)] p-1">
        {[
          { id: 'mirror', label: isNepali ? 'वेब मिरर' : 'Live Web Mirror', Icon: Globe },
          {
            id: 'events',
            label: isNepali ? `कार्यक्रम (${events.length})` : `Events (${events.length})`,
            Icon: CalendarClock,
          },
          { id: 'officer', label: isNepali ? 'अफिसर (SMS)' : 'Officer Desk (SMS)', Icon: Building2 },
        ].map((tab) => {
          const TabIcon = tab.Icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-[11px] font-bold transition ${
                activeTab === tab.id
                  ? 'bg-[var(--bg-surface)] text-[var(--text-main)] shadow-sm'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
              }`}
            >
              <TabIcon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: LIVE WEB MIRROR */}
      {activeTab === 'mirror' && (
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-3 gap-2">
            <div className="subtle-card rounded-xl p-2.5 text-center">
              <div className="text-lg font-extrabold">{cases.length}</div>
              <div className="text-[10px] font-semibold text-[var(--text-muted)]">Total Cases</div>
            </div>
            <div className="subtle-card rounded-xl p-2.5 text-center">
              <div className="text-lg font-extrabold text-emerald-700 dark:text-emerald-300">
                {ivrCount}
              </div>
              <div className="text-[10px] font-semibold text-[var(--text-muted)]">IVR / Voice</div>
            </div>
            <div className="subtle-card rounded-xl p-2.5 text-center">
              <div className="text-lg font-extrabold text-blue-700 dark:text-blue-300">
                {ongoingEventCount}
              </div>
              <div className="text-[10px] font-semibold text-[var(--text-muted)]">Live Events</div>
            </div>
          </div>

          {renderMirrorSpotlight()}

          <div>
            <h3 className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
              {isNepali ? 'प्राथमिकता अनुसार गुनासा र दर्ता' : 'Priority-Ranked Ward Queue'}
            </h3>
            <ul className="flex max-h-72 flex-col gap-2 overflow-y-auto pr-1">
              {cases.slice(0, 6).map((item) => {
                const ch = channelBadge(item.channel);
                const reportCount = Math.max(1, Number(item.reportCount) || 1);
                const tier = getPriorityTier(item);
                const score = calculatePriorityScore(item);
                return (
                  <li key={item.id} className="subtle-card rounded-xl p-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-extrabold">{item.id}</span>
                        <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold ${ch.cls}`}>
                          {ch.label}
                        </span>
                        {score > 0 && (
                          <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold ${priorityBadgeClass(tier)}`}>
                            {tier} • {score}
                          </span>
                        )}
                      </div>
                      <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${statusBadgeClass(item.status)}`}>
                        {item.status}
                      </span>
                    </div>
                    <p className="mt-1 font-semibold">
                      {item.type} • {item.name}
                      {item.location?.area ? (
                        <span className="ml-1 font-normal text-[var(--text-muted)]">
                          ({item.location.area})
                        </span>
                      ) : null}
                    </p>
                    {reportCount >= 2 && (
                      <div className="mt-1 inline-flex items-center gap-1 rounded-md bg-red-600/10 px-1.5 py-0.5 text-[10px] font-bold text-red-700 dark:text-red-300">
                        <Users className="h-3 w-3" />
                        {reportCount} citizens reported this issue
                      </div>
                    )}
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-[var(--text-muted)]">{item.note}</p>
                    {item.audioUrl && (
                      <audio controls src={item.audioUrl} className="mt-1.5 h-7 w-full" />
                    )}
                    {item.rating && (
                      <p className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-amber-600">
                        <Star className="h-3 w-3 fill-amber-400" /> {item.rating}/5 citizen rating
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}

      {/* TAB 2: AUTHORITY EVENTS & LIVE STATUS */}
      {activeTab === 'events' && (
        <div className="flex flex-col gap-3">
          <div className="subtle-card rounded-xl p-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-emerald-700 dark:text-emerald-300">
                {isNepali ? 'सरकारी / वडा कार्यक्रम र अवस्था' : 'Ward Authority Events & Live Status'}
              </span>
              <span className="rounded-full bg-emerald-600/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                Dial 55555 → *
              </span>
            </div>
            <p className="mt-1 text-[11px] text-[var(--text-muted)]">
              {isNepali
                ? 'बटन फोन प्रयोग गर्ने नागरिकले ५५५५५ डायल गरी * थिचेर यी कार्यक्रमहरूको लाइभ अवस्था सुन्न सक्छन्।'
                : 'Citizens on keypad phones can dial 55555 and press * to hear these events and their live status read out loud.'}
            </p>
          </div>

          {/* Event Status Filter Pills */}
          <div className="flex flex-wrap gap-1.5">
            {['all', ...EVENT_STATUSES].map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setEventFilter(status)}
                className={`rounded-full px-2.5 py-1 text-[10px] font-bold capitalize ${
                  eventFilter === status
                    ? 'bg-emerald-700 text-white'
                    : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                }`}
              >
                {status}
              </button>
            ))}
          </div>

          <ul className="flex max-h-[460px] flex-col gap-2.5 overflow-y-auto pr-1">
            {filteredEvents.map((ev, idx) => {
              const isHighlighted = mirrorFocus?.type === 'events' && mirrorFocus?.eventId === ev.id;
              return (
                <li
                  key={ev.id}
                  className={`rounded-xl border p-3 text-xs transition-all ${
                    isHighlighted
                      ? 'border-emerald-600 bg-emerald-50/80 ring-2 ring-emerald-500/20 dark:border-emerald-400 dark:bg-emerald-950/40'
                      : 'subtle-card'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5">
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-slate-900 text-[10px] font-bold text-white">
                        {idx + 1}
                      </span>
                      <span className="font-mono text-[10px] font-bold text-[var(--text-muted)]">
                        {ev.id}
                      </span>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold ${eventStatusBadgeClass(
                        ev.status
                      )}`}
                    >
                      {ev.status === 'Ongoing' && (
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
                      )}
                      {ev.status}
                    </span>
                  </div>

                  <h3 className="mt-2 text-sm font-bold leading-snug">
                    {isNepali ? ev.titleNe : ev.titleEn}
                  </h3>
                  {!isNepali && ev.titleNe !== ev.titleEn && (
                    <p className="devanagari text-[11px] text-[var(--text-muted)]">{ev.titleNe}</p>
                  )}

                  <div className="mt-2 grid gap-1 text-[11px] text-[var(--text-muted)] sm:grid-cols-2">
                    <span className="inline-flex items-center gap-1">
                      <CalendarClock className="h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-300" />
                      {ev.dateLabel}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-300" />
                      {ev.venue}
                    </span>
                  </div>

                  <p className="mt-1.5 text-[11px] leading-relaxed">
                    <strong className="text-[var(--text-main)]">{ev.authority}:</strong> {ev.note}
                  </p>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* TAB 3: OFFICER DESK (SMS REPLY + VOICE PLAYBACK + EVENT CONTROLS) */}
      {activeTab === 'officer' && (
        <div className="flex flex-col gap-3">
          {/* Office Status + Notice Publisher */}
          <div className="subtle-card space-y-2.5 rounded-xl p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold">
                Ward Office:{' '}
                <span className={state.closed ? 'text-red-600' : 'text-emerald-700 dark:text-emerald-300'}>
                  {state.closed ? 'CLOSED' : 'OPEN'}
                </span>
              </span>
              <button
                type="button"
                onClick={() =>
                  runOfficerAction(
                    'office',
                    {},
                    state.closed ? 'Ward reopened & SMS sent!' : 'Ward closed — postponed SMS sent!'
                  )
                }
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold text-white ${
                  state.closed ? 'bg-emerald-700 hover:bg-emerald-800' : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                <Power className="h-3 w-3" />
                {state.closed ? 'Reopen Office' : 'Close Office'}
              </button>
            </div>

            <div className="space-y-1.5 border-t border-[var(--border-color)] pt-2">
              <label className="text-[10px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                Publish Live Notice (Spoken on 55555 → Option 4 + SMS)
              </label>
              <input
                type="text"
                value={noticeDraft}
                onChange={(event) => setNoticeDraft(event.target.value)}
                placeholder="English notice (e.g. Water supply paused tomorrow 9–11 AM)"
                className="w-full rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs outline-none focus:border-emerald-600"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={noticeNeDraft}
                  onChange={(event) => setNoticeNeDraft(event.target.value)}
                  placeholder="नेपाली सूचना (ऐच्छिक)"
                  className="devanagari min-w-0 flex-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs outline-none focus:border-emerald-600"
                />
                <button
                  type="button"
                  disabled={!noticeDraft.trim()}
                  onClick={async () => {
                    const ok = await runOfficerAction(
                      'notice',
                      { note: noticeDraft, noteNe: noticeNeDraft },
                      'Live notice published & SMS broadcast!'
                    );
                    if (ok) {
                      setNoticeDraft('');
                      setNoticeNeDraft('');
                    }
                  }}
                  className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-40"
                >
                  Publish
                </button>
              </div>
            </div>
          </div>

          {actionFeedback && (
            <div className="rounded-lg bg-emerald-600/15 px-3 py-1.5 text-[11px] font-bold text-emerald-800 dark:text-emerald-200">
              {actionFeedback}
            </div>
          )}

          {/* Filter Pills */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'all', label: 'All' },
                { id: 'voice', label: 'Voice Notes' },
                { id: 'complaints', label: 'Complaints' },
                { id: 'applications', label: 'Applications' },
                { id: 'callbacks', label: 'Callbacks' },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFilter(item.id)}
                  className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                    filter === item.id
                      ? 'bg-emerald-700 text-white'
                      : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <span className="text-[10px] font-semibold text-[var(--text-muted)]">
              Auto-ranked by report count & urgency
            </span>
          </div>

          {/* Interactive Officer Case Cards (sorted by Smart Priority Score) */}
          <ul className="flex max-h-[380px] flex-col gap-2.5 overflow-y-auto pr-1">
            {filteredCases.map((item, idx) => {
              const transitions = (STATUS_TRANSITIONS[item.status] || []).filter(
                (next) => next !== 'Appointment booked'
              );
              const ch = channelBadge(item.channel);
              const replies = item.officerReplies || [];
              const reportCount = Math.max(1, Number(item.reportCount) || 1);
              const score = calculatePriorityScore(item);
              const tier = getPriorityTier(item);
              const voiceClipsList =
                Array.isArray(item.voiceNotes) && item.voiceNotes.length > 0
                  ? item.voiceNotes
                  : item.audioUrl
                    ? [{ url: item.audioUrl, durationSec: item.audioDurationSec, callerPhone: item.callerPhone }]
                    : [];

              return (
                <li
                  key={item.id}
                  className={`rounded-xl border p-3 text-xs ${
                    idx === 0 && score >= 45
                      ? 'border-red-400 bg-red-50/40 dark:border-red-700 dark:bg-red-950/20'
                      : 'subtle-card'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {score > 0 && (
                        <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[9px] font-bold text-white">
                          #{idx + 1}
                        </span>
                      )}
                      <span className="font-mono font-extrabold">{item.id}</span>
                      <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold ${ch.cls}`}>
                        {ch.label}
                      </span>
                      {score > 0 && (
                        <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold ${priorityBadgeClass(tier)}`}>
                          {tier} ({score})
                        </span>
                      )}
                    </div>
                    <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${statusBadgeClass(item.status)}`}>
                      {item.status}
                    </span>
                  </div>

                  <p className="mt-1 font-semibold">
                    {item.type} • {item.name}
                    {item.location?.area ? (
                      <span className="ml-1 font-normal text-[var(--text-muted)]">
                        — {item.location.area}
                      </span>
                    ) : null}
                  </p>

                  {reportCount >= 2 && (
                    <div className="mt-1 inline-flex items-center gap-1 rounded-md bg-red-600/15 px-2 py-0.5 text-[10px] font-extrabold text-red-700 dark:text-red-300">
                      <Users className="h-3 w-3" />
                      {reportCount} citizens reported this same issue (merged)
                    </div>
                  )}

                  <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">{item.note}</p>

                  {voiceClipsList.length > 0 && (
                    <div className="mt-2 space-y-1.5 rounded-lg border border-rose-300/70 bg-rose-50/70 p-2 dark:border-rose-800 dark:bg-rose-950/30">
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-700 dark:text-rose-300">
                        <Mic className="h-3 w-3" /> Citizen Voice Recording
                        {voiceClipsList.length > 1 ? `s (${voiceClipsList.length})` : ''}
                      </span>
                      {voiceClipsList.map((clip, clipIdx) => (
                        <div key={`${clip.url}-${clipIdx}`} className="space-y-0.5">
                          {voiceClipsList.length > 1 && (
                            <p className="text-[9px] font-semibold text-rose-800 dark:text-rose-200">
                              Caller #{clipIdx + 1} ({clip.callerPhone || 'Citizen'})
                              {clip.durationSec ? ` • ${clip.durationSec}s / 35s` : ''}
                            </p>
                          )}
                          <audio controls src={clip.url} className="h-8 w-full" />
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Direct Officer-to-Citizen SMS Reply Box */}
                  <div className="mt-2.5 space-y-1.5 border-t border-[var(--border-color)] pt-2">
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                      <MessageSquareReply className="h-3 w-3" /> Reply via SMS to Citizen
                    </span>

                    <div className="flex flex-wrap gap-1">
                      {QUICK_SMS_REPLIES.map((template, idx) => (
                        <button
                          key={template}
                          type="button"
                          onClick={() =>
                            setSmsDrafts((prev) => ({ ...prev, [item.id]: template }))
                          }
                          className="devanagari rounded-md border border-[var(--border-color)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[9px] font-semibold hover:border-emerald-600"
                        >
                          Quick {idx + 1}
                        </button>
                      ))}
                    </div>

                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={smsDrafts[item.id] || ''}
                        onChange={(event) =>
                          setSmsDrafts((prev) => ({
                            ...prev,
                            [item.id]: event.target.value,
                          }))
                        }
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') handleSendSmsReply(item.id);
                        }}
                        placeholder="Type SMS reply in Nepali or English..."
                        className="devanagari min-w-0 flex-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-2 py-1.5 text-[11px] outline-none focus:border-emerald-600"
                      />
                      <button
                        type="button"
                        disabled={!(smsDrafts[item.id] || '').trim()}
                        onClick={() => handleSendSmsReply(item.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-[10px] font-bold text-white hover:bg-emerald-800 disabled:opacity-40"
                      >
                        <Send className="h-3 w-3" />
                        Send SMS
                      </button>
                    </div>

                    {replies.length > 0 && (
                      <div className="space-y-1 pt-1">
                        {replies.slice(0, 2).map((reply) => (
                          <div
                            key={reply.id}
                            className="rounded-md bg-emerald-600/10 px-2 py-1 text-[10px]"
                          >
                            <span className="font-bold text-emerald-800 dark:text-emerald-300">
                              Sent SMS:
                            </span>{' '}
                            {reply.text}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {transitions.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5 border-t border-[var(--border-color)] pt-2">
                      {transitions.map((nextStatus) => (
                        <button
                          key={nextStatus}
                          type="button"
                          onClick={() =>
                            runOfficerAction(
                              nextStatus,
                              {
                                id: item.id,
                                note:
                                  smsDrafts[item.id] ||
                                  `Moved to ${nextStatus} by Ward 5 Officer.`,
                              },
                              `${item.id} → ${nextStatus} (SMS sent!)`
                            )
                          }
                          className="rounded-lg bg-slate-900 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-emerald-700 dark:bg-slate-800 dark:hover:bg-emerald-700"
                        >
                          → {nextStatus}
                        </button>
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          {/* Compact Authority Events Management inside Officer Desk */}
          <div className="subtle-card space-y-2 rounded-xl p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                Manage Authority Events
              </span>
              <button
                type="button"
                onClick={() => setShowAddEvent((prev) => !prev)}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2 py-1 text-[10px] font-bold text-white"
              >
                <Plus className="h-3 w-3" /> {showAddEvent ? 'Cancel' : 'Add Event'}
              </button>
            </div>

            {showAddEvent && (
              <form onSubmit={handleAddEvent} className="space-y-1.5 border-t border-[var(--border-color)] pt-2">
                <input
                  type="text"
                  value={newEventTitle}
                  onChange={(e) => setNewEventTitle(e.target.value)}
                  placeholder="Event title (e.g. Blood Donation Drive)"
                  className="w-full rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] outline-none"
                />
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="text"
                    value={newEventAuthority}
                    onChange={(e) => setNewEventAuthority(e.target.value)}
                    placeholder="Authority"
                    className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] outline-none"
                  />
                  <select
                    value={newEventStatus}
                    onChange={(e) => setNewEventStatus(e.target.value)}
                    className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] outline-none"
                  >
                    {EVENT_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="text"
                    value={newEventDate}
                    onChange={(e) => setNewEventDate(e.target.value)}
                    placeholder="Date / Time"
                    className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] outline-none"
                  />
                  <input
                    type="text"
                    value={newEventVenue}
                    onChange={(e) => setNewEventVenue(e.target.value)}
                    placeholder="Venue"
                    className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full rounded-lg bg-slate-900 py-1.5 text-[10px] font-bold text-white hover:bg-emerald-700"
                >
                  Publish Event & Notify Citizens
                </button>
              </form>
            )}

            <ul className="space-y-1.5 border-t border-[var(--border-color)] pt-2">
              {events.map((ev) => (
                <li
                  key={ev.id}
                  className="flex flex-wrap items-center justify-between gap-2 text-[11px]"
                >
                  <span className="min-w-0 flex-1 truncate font-semibold">{ev.titleEn}</span>
                  <select
                    value={ev.status}
                    onChange={(e) =>
                      runOfficerAction(
                        'event_status',
                        { id: ev.id, status: e.target.value },
                        `${ev.titleEn} → ${e.target.value} (SMS sent!)`
                      )
                    }
                    className="rounded-md border border-[var(--border-color)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] font-bold outline-none"
                  >
                    {EVENT_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}
