'use client';

/**
 * components/IvrStudio.js
 * ------------------------------------------------------------
 * Main client shell coordinating the focused 3-column IVR-First Studio:
 *   Left   → KeypadPhone (55555 phone + Voice Msg recorder + AI Voice + SMS Inbox)
 *   Center → BridgeVisualizer (live 4-stage Keypad/Voice → Web API pipeline)
 *   Right  → WebMirrorPanel (Live Web Mirror & Officer Desk with SMS replies)
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Globe, Moon, PhoneCall, RotateCcw, Sun } from 'lucide-react';
import BridgeVisualizer from './BridgeVisualizer';
import KeypadPhone from './KeypadPhone';
import WebMirrorPanel from './WebMirrorPanel';
import { createSeedState } from '../lib/ivrData';
import {
  CLIENT_STORE_KEY,
  applyClientAction,
  loadClientState,
  refreshClientStateFromStorage,
} from '../lib/clientStore';

const IS_STATIC = process.env.NEXT_PUBLIC_STATIC_EXPORT === '1';

export default function IvrStudio() {
  const [state, setState] = useState(() => createSeedState());
  const [isNepali, setIsNepali] = useState(false);
  const [theme, setTheme] = useState('light');
  const [phoneMode, setPhoneMode] = useState('keypad');
  const [rightTab, setRightTab] = useState('mirror');
  const [mirrorFocus, setMirrorFocus] = useState({ type: 'overview' });
  const [bridgeEvents, setBridgeEvents] = useState([]);
  const [latestEvent, setLatestEvent] = useState(null);
  const [smsUnread, setSmsUnread] = useState(0);
  const [smsToast, setSmsToast] = useState(null);

  const lastSmsIdRef = useRef(null);
  const lastStateSnapshotRef = useRef('');
  const dtmfRefExternal = useRef(null);

  // Sync initial theme attribute from localStorage
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('ns-ivr-theme') || 'light';
      setTheme(saved);
      document.documentElement.dataset.theme = saved;
    } catch {
      // Ignore storage restrictions
    }
  }, []);

  /**
   * pushBridgeEvent(event)
   * Updates the center Bridge Visualizer and mirrors focus on the right panel.
   */
  const pushBridgeEvent = useCallback((event) => {
    const stamped = {
      ...event,
      id: `${Date.now()}-${Math.random()}`,
      time: new Date().toLocaleTimeString(),
    };
    setLatestEvent(stamped);
    setBridgeEvents((prev) => [stamped, ...prev].slice(0, 10));
    if (event.mirrorFocus) {
      setMirrorFocus(event.mirrorFocus);
      if (event.mirrorFocus.type === 'events') {
        setRightTab('events');
      }
    }
  }, []);

  /**
   * handleIncomingState(nextState, notifySms)
   * Replaces state and triggers SMS badge + chime whenever a new SMS arrives.
   */
  const handleIncomingState = useCallback((nextState, allowAlert = true) => {
    if (!nextState || !Array.isArray(nextState.cases)) return;
    const newestSms = nextState.smsInbox?.[0];

    if (newestSms && lastSmsIdRef.current && newestSms.id !== lastSmsIdRef.current && allowAlert) {
      setSmsUnread((count) => count + 1);
      setSmsToast(newestSms);
      dtmfRefExternal.current?.playSmsChime();
      setTimeout(() => setSmsToast(null), 5000);
    }
    if (newestSms) {
      lastSmsIdRef.current = newestSms.id;
    }

    // Skip state update if nothing changed so polling never triggers re-renders
    const snapshot = JSON.stringify({
      closed: nextState.closed,
      notice: nextState.notice,
      noticeNe: nextState.noticeNe,
      cases: nextState.cases,
      events: nextState.events,
      projects: nextState.projects,
      smsInbox: nextState.smsInbox,
    });
    if (snapshot === lastStateSnapshotRef.current) return;
    lastStateSnapshotRef.current = snapshot;
    setState(nextState);
  }, []);

  /**
   * fetchLatestState()
   * Polls `/api/state` every 2.5s so multi-tab demos stay completely in sync.
   */
  const fetchLatestState = useCallback(async (allowAlert = true) => {
    try {
      const response = await fetch('/api/state', { cache: 'no-store' });
      if (response.ok) {
        const data = await response.json();
        handleIncomingState(data, allowAlert);
      }
    } catch {
      // Keep current view if momentarily offline
    }
  }, [handleIncomingState]);

  useEffect(() => {
    if (IS_STATIC) {
      handleIncomingState(loadClientState(), false);
      const onStorage = (event) => {
        if (event.key === CLIENT_STORE_KEY) {
          handleIncomingState(refreshClientStateFromStorage(), true);
        }
      };
      window.addEventListener('storage', onStorage);
      return () => window.removeEventListener('storage', onStorage);
    }
    fetchLatestState(false);
    const interval = setInterval(() => fetchLatestState(true), 2500);
    return () => clearInterval(interval);
  }, [fetchLatestState, handleIncomingState]);

  /**
   * sendAction(action, fields)
   * Sends a validated state transition/write to POST /api/state (or localStorage
   * via `lib/clientStore.js` when running as a static GitHub Pages export).
   */
  const sendAction = useCallback(
    async (action, fields = {}) => {
      if (IS_STATIC) {
        const data = applyClientAction({ action, ...fields });
        if (!data.ok) {
          return { ok: false, error: data.error || 'Action failed.' };
        }
        handleIncomingState(data.state, action !== 'reset');
        return {
          ok: true,
          selected: data.selected,
          merged: Boolean(data.merged),
          reportCount: data.reportCount ?? null,
          priority: data.priority ?? null,
          smsDelivered: data.smsDelivered,
        };
      }
      try {
        const response = await fetch('/api/state', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action, ...fields }),
        });
        const data = await response.json();
        if (!response.ok) {
          return { ok: false, error: data.error || 'Action failed.' };
        }
        handleIncomingState(data, action !== 'reset');
        return {
          ok: true,
          selected: data.selected,
          merged: Boolean(data.merged),
          reportCount: data.reportCount ?? null,
          priority: data.priority ?? null,
          smsDelivered: data.smsDelivered,
        };
      } catch {
        return { ok: false, error: 'Network error.' };
      }
    },
    [handleIncomingState]
  );

  function toggleTheme() {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try {
      window.localStorage.setItem('ns-ivr-theme', next);
    } catch {
      // Ignore storage errors
    }
  }

  async function handleResetDemo() {
    await sendAction('reset', {});
    setBridgeEvents([]);
    setLatestEvent(null);
    setMirrorFocus({ type: 'overview' });
    setSmsUnread(0);
    setSmsToast(null);
  }

  return (
    <div className="min-h-screen">
      {/* Slim IVR-First Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-color)] bg-[var(--bg-surface)]/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-700 text-white shadow-sm">
              <PhoneCall className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-extrabold tracking-tight">
                  {isNepali ? 'नगर साथी' : 'Nagar Sathi'}
                </span>
                <span className="rounded-full bg-red-600/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-red-700 dark:text-red-300">
                  IVR-First Bridge
                </span>
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">
                {isNepali
                  ? 'बटन फोनबाटै आधुनिक सरकारी वेब सेवा — कोही पनि पछि नपरोस्'
                  : 'Driving modern digital government portals from any basic keypad phone'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleResetDemo}
              className="subtle-card inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold hover:border-emerald-600"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {isNepali ? 'रिसेट' : 'Reset Demo'}
            </button>
            <button
              type="button"
              onClick={() => setIsNepali((prev) => !prev)}
              className="subtle-card inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold hover:border-emerald-600"
            >
              <Globe className="h-3.5 w-3.5" />
              {isNepali ? 'English' : 'नेपाली'}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="subtle-card inline-flex h-8 w-8 items-center justify-center rounded-lg hover:border-emerald-600"
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Incoming SMS Toast Banner */}
      {smsToast && (
        <div className="fixed bottom-4 right-4 z-50 max-w-xs rounded-2xl border border-emerald-500 bg-slate-950 p-3.5 text-white shadow-2xl">
          <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase text-emerald-400">
            <span>SMS from {smsToast.from}</span>
            <button
              type="button"
              onClick={() => {
                setPhoneMode('sms');
                setSmsUnread(0);
                setSmsToast(null);
              }}
              className="underline"
            >
              Open Inbox
            </button>
          </div>
          <p className="mt-1 text-xs font-bold">{smsToast.title}</p>
          {Array.isArray(smsToast.points) && smsToast.points.length > 0 ? (
            <ul className="mt-1 space-y-0.5 text-[11px] text-slate-300">
              {smsToast.points.slice(0, 3).map((point, idx) => (
                <li key={`${smsToast.id}-p-${idx}`} className="flex items-start gap-1.5">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-emerald-400" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-0.5 text-[11px] text-slate-300">{smsToast.body}</p>
          )}
        </div>
      )}

      {/* Hero Split-Screen Voice-to-Web Studio */}
      <main className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6">
        <div className="grid items-start gap-4 lg:grid-cols-[340px_290px_minmax(0,1fr)]">
          <KeypadPhone
            state={state}
            sendAction={sendAction}
            onBridgeEvent={pushBridgeEvent}
            smsUnread={smsUnread}
            onClearSmsUnread={() => setSmsUnread(0)}
            isNepali={isNepali}
            phoneMode={phoneMode}
            onPhoneModeChange={setPhoneMode}
            dtmfRefExternal={dtmfRefExternal}
          />

          <BridgeVisualizer
            latestEvent={latestEvent}
            events={bridgeEvents}
            onClearEvents={() => {
              setBridgeEvents([]);
              setLatestEvent(null);
            }}
            isNepali={isNepali}
          />

          <WebMirrorPanel
            state={state}
            mirrorFocus={mirrorFocus}
            sendAction={sendAction}
            onBridgeEvent={pushBridgeEvent}
            isNepali={isNepali}
            activeTab={rightTab}
            onTabChange={setRightTab}
          />
        </div>
      </main>

      <footer className="border-t border-[var(--border-color)] py-4 text-center text-xs text-[var(--text-muted)]">
        Nagar Sathi • Tilottama Ward 5 Voice-to-Web IVR Demo (fictional records only)
      </footer>
    </div>
  );
}
