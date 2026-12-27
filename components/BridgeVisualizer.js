'use client';

/**
 * components/BridgeVisualizer.js
 * ------------------------------------------------------------
 * Center column visualizer that proves the core innovation live:
 *   Keypad / Voice Input → IVR / AI Translator → Gov Web API → Voice + SMS Reply
 *
 * Animates a glowing signal packet sequentially from box to box on every
 * keypress, AI voice query, or Officer SMS reply, and keeps the full session
 * translation trace log below.
 */

import { useEffect, useState } from 'react';
import {
  Check,
  Cpu,
  MessageSquareText,
  PhoneCall,
  Radio,
  Server,
} from 'lucide-react';

export default function BridgeVisualizer({ latestEvent, events, onClearEvents, isNepali }) {
  const targetStage = latestEvent?.stage ?? 0;
  const eventId = latestEvent?.id ?? null;

  const [visibleStage, setVisibleStage] = useState(0);
  const [animatingEdge, setAnimatingEdge] = useState(null);
  const [arrivalPulseStage, setArrivalPulseStage] = useState(null);
  const [pulseKey, setPulseKey] = useState(0);

  // Step the signal smoothly from box to box whenever a new event arrives
  useEffect(() => {
    if (!eventId || targetStage === 0) {
      setVisibleStage(0);
      setAnimatingEdge(null);
      setArrivalPulseStage(null);
      return;
    }

    const startStage =
      latestEvent?.direction === 'officer-to-phone'
        ? Math.min(3, targetStage)
        : 1;

    const timers = [];
    setVisibleStage(startStage);
    setArrivalPulseStage(startStage);
    setAnimatingEdge(null);
    setPulseKey((prev) => prev + 1);

    let delay = 0;
    for (let next = startStage + 1; next <= targetStage; next += 1) {
      const edgeFrom = next - 1;
      timers.push(
        setTimeout(() => {
          setAnimatingEdge(edgeFrom);
        }, delay + 140)
      );
      delay += 340;
      timers.push(
        setTimeout(() => {
          setVisibleStage(next);
          setArrivalPulseStage(next);
          setAnimatingEdge(null);
        }, delay)
      );
    }

    timers.push(
      setTimeout(() => {
        setArrivalPulseStage(null);
      }, delay + 520)
    );

    return () => {
      timers.forEach((timerId) => clearTimeout(timerId));
    };
  }, [eventId, latestEvent?.direction, targetStage]);

  const nodes = [
    {
      stage: 1,
      Icon: PhoneCall,
      title: isNepali ? 'किप्याड / आवाज इनपुट' : 'Keypad / Voice Input',
      value:
        latestEvent?.inputLabel ||
        (isNepali ? '५५५५५ डायल गर्न तयार' : 'Ready to dial 55555'),
      meta: latestEvent?.dtmfMeta || '2G DTMF • 35s Voice Note',
    },
    {
      stage: 2,
      Icon: Cpu,
      title: isNepali ? 'IVR अनुवादक' : 'IVR State Machine',
      value:
        latestEvent?.translatorLabel ||
        (isNepali ? 'मेनु र अडियो नेभिगेसन इन्जिन' : 'Maps keypad presses to web actions'),
      meta: latestEvent?.engineLabel || 'Keypad IVR FSM',
    },
    {
      stage: 3,
      Icon: Server,
      title: isNepali ? 'सरकारी वेब API कल' : 'Gov Web API Action',
      value:
        latestEvent?.apiLabel ||
        (isNepali ? 'अफिसर ड्यासबोर्डसँग लाइभ सिंक' : 'Live sync with Ward Officer Desk'),
      meta: 'REST / Audio Storage / Store',
    },
    {
      stage: 4,
      Icon: MessageSquareText,
      title: isNepali ? 'आवाज + SMS जवाफ' : 'Voice + SMS Reply',
      value:
        latestEvent?.replyLabel ||
        (isNepali ? 'नेपाली अडियो + Darta SMS रसिद' : 'Nepali MP3 reply + SMS receipt'),
      meta: 'Spoken Prompt • Bullet SMS',
    },
  ];

  return (
    <section className="surface-card flex flex-col rounded-2xl p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-2 border-b border-[var(--border-color)] pb-2.5">
        <div className="flex items-center gap-2">
          <span
            className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
              visibleStage > 0
                ? 'bg-emerald-600 text-white'
                : 'bg-emerald-600/10 text-emerald-700 dark:text-emerald-300'
            }`}
          >
            <Radio className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-bold leading-tight">
              {isNepali ? 'आवाज → वेब ब्रिज' : 'Live Voice-to-Web Bridge'}
            </h2>
            <p className="text-[11px] text-[var(--text-muted)]">
              {isNepali
                ? 'फोनको प्रत्येक थिचाइ सिधै वेबमा अनुवाद'
                : 'Watch every call & click travel live'}
            </p>
          </div>
        </div>
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide transition-colors ${
            visibleStage > 0
              ? 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-300'
              : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
          }`}
        >
          {visibleStage > 0 ? 'Signal Live' : 'Standby'}
        </span>
      </div>

      {/* 4-Stage Animated Pipeline */}
      <div className="flex flex-col">
        {nodes.map((node, index) => {
          const isReached = visibleStage >= node.stage;
          const isCurrent = visibleStage === node.stage;
          const isArriving = arrivalPulseStage === node.stage;
          const isEdgeAnimating = animatingEdge === node.stage;
          const isEdgeComplete = visibleStage > node.stage;
          const IconComponent = node.Icon;

          return (
            <div key={node.stage} className="flex flex-col items-stretch">
              <div
                key={`${node.stage}-${isArriving ? pulseKey : 'static'}`}
                className={`rounded-xl border p-2.5 transition-all duration-300 ${
                  isArriving ? 'bridge-card-arrive' : ''
                } ${
                  isCurrent
                    ? 'border-emerald-600 bg-emerald-50/95 shadow-md shadow-emerald-600/10 dark:border-emerald-400 dark:bg-emerald-950/60'
                    : isReached
                      ? 'border-emerald-500/50 bg-emerald-50/40 dark:border-emerald-700/60 dark:bg-emerald-950/25'
                      : 'border-[var(--border-color)] bg-[var(--bg-subtle)]/60 opacity-85'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <div
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-all duration-300 ${
                      isCurrent
                        ? 'scale-105 bg-emerald-600 text-white shadow-sm'
                        : isReached
                          ? 'bg-emerald-700 text-white'
                          : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    <IconComponent className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                        {node.stage}. {node.title}
                      </span>
                      {isReached && (
                        <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-emerald-600/15 text-emerald-700 dark:text-emerald-300">
                          <Check className="h-2.5 w-2.5 stroke-[3]" />
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 break-words text-xs font-semibold leading-snug">
                      {node.value}
                    </p>
                    <p className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                      {node.meta}
                    </p>
                  </div>
                </div>
              </div>

              {/* Animated vertical signal rail between boxes */}
              {index < nodes.length - 1 && (
                <div className="relative mx-auto flex h-7 w-6 items-center justify-center">
                  {/* Base neutral track */}
                  <div className="h-full w-[3px] rounded-full bg-slate-300/70 dark:bg-slate-700/80" />

                  {/* Active emerald track fill */}
                  {(isEdgeAnimating || isEdgeComplete) && (
                    <div
                      key={`fill-${node.stage}-${pulseKey}`}
                      className={`absolute top-0 h-full w-[3px] rounded-full bg-emerald-500 ${
                        isEdgeAnimating ? 'bridge-track-fill' : ''
                      }`}
                    />
                  )}

                  {/* Glowing moving signal packet */}
                  {isEdgeAnimating && (
                    <span
                      key={`pkt-${node.stage}-${pulseKey}`}
                      className="bridge-packet absolute left-1/2 h-3 w-3 rounded-full bg-emerald-400 shadow-[0_0_12px_rgba(16,185,129,0.95)] ring-2 ring-white dark:ring-emerald-950"
                    />
                  )}

                  {/* Static small arrow tip at bottom of rail */}
                  <span
                    className={`absolute -bottom-0.5 left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 border-b-2 border-r-2 transition-colors duration-200 ${
                      isEdgeComplete || isEdgeAnimating
                        ? 'border-emerald-500'
                        : 'border-slate-300 dark:border-slate-700'
                    }`}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Session Activity / Translation Trace Log */}
      <div className="mt-4 flex flex-1 flex-col border-t border-[var(--border-color)] pt-3">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-[11px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
            {isNepali ? 'सेसन र अनुवाद लग' : 'Session Activity Log'}
          </h3>
          {events.length > 0 && (
            <button
              type="button"
              onClick={onClearEvents}
              className="text-[11px] font-semibold text-emerald-700 hover:underline dark:text-emerald-300"
            >
              {isNepali ? 'सफा गर्नुहोस्' : 'Clear'}
            </button>
          )}
        </div>

        {events.length === 0 ? (
          <div className="subtle-card rounded-xl p-3 text-center text-[11px] text-[var(--text-muted)]">
            {isNepali
              ? 'फोनमा Call थिच्नुहोस् र बटन नेभिगेसन गर्नुहोस्।'
              : 'Press Call on the phone and navigate with keypad buttons to see live session events.'}
          </div>
        ) : (
          <ol className="flex max-h-56 flex-col gap-1.5 overflow-y-auto pr-1">
            {events.map((event) => (
              <li
                key={event.id}
                className="subtle-card rounded-lg px-2.5 py-2 text-[11px] leading-snug"
              >
                <div className="flex items-center justify-between gap-2 text-[10px] text-[var(--text-muted)]">
                  <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                    {event.badge}
                  </span>
                  <time>{event.time}</time>
                </div>
                <p className="mt-0.5 font-medium">{event.summary}</p>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
