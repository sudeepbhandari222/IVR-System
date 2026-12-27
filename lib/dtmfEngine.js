/**
 * lib/dtmfEngine.js
 * ------------------------------------------------------------
 * Pure Web Audio API telephony synthesizer for the 55555 keypad phone.
 * Generates authentic DTMF dual-tone frequencies, telephone ringback,
 * SMS arrival chimes, and hang-up tones with zero external audio files.
 */

const DTMF_ROWS = [697, 770, 852, 941];
const DTMF_COLS = [1209, 1336, 1477];
const KEY_ORDER = '123456789*0#';

/**
 * getDtmfFrequencies(key)
 * Purpose: Returns the standard telecom low/high frequency pair for a key.
 * Input: Single keypad character ('0'–'9', '*', '#').
 * Output: `{ lowHz, highHz }` or `null` if invalid key.
 */
export function getDtmfFrequencies(key) {
  const index = KEY_ORDER.indexOf(String(key));
  if (index === -1) return null;
  return {
    lowHz: DTMF_ROWS[Math.floor(index / 3)],
    highHz: DTMF_COLS[index % 3],
  };
}

/**
 * createDtmfEngine()
 * Purpose: Creates a reusable Web Audio sound controller for one phone instance.
 * Automatically resumes suspended AudioContexts on user interaction.
 */
export function createDtmfEngine() {
  let audioCtx = null;

  function ensureContext() {
    if (typeof window === 'undefined') return null;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    if (!audioCtx || audioCtx.state === 'closed') {
      audioCtx = new AudioContextClass();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  /**
   * playTonePair(freqs, startOffset, duration, volume)
   * Helper to schedule one or more sine oscillators cleanly without clicks.
   */
  function playTonePair(freqs, startOffset = 0, duration = 0.095, volume = 0.04) {
    const ctx = ensureContext();
    if (!ctx) return;

    const startTime = ctx.currentTime + startOffset;
    const endTime = startTime + duration;

    freqs.forEach((frequency) => {
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(frequency, startTime);

      // Gentle envelope avoids speaker popping at start/end.
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.exponentialRampToValueAtTime(volume, startTime + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, endTime);

      oscillator.connect(gain);
      gain.connect(ctx.destination);
      oscillator.start(startTime);
      oscillator.stop(endTime + 0.02);
    });
  }

  return {
    /**
     * Plays a real telephone DTMF tone for the given keypad character
     * and returns `{ lowHz, highHz }` for display in the Bridge Visualizer.
     */
    playDtmf(key) {
      const pair = getDtmfFrequencies(key);
      if (!pair) return null;
      playTonePair([pair.lowHz, pair.highHz], 0, 0.095, 0.038);
      return pair;
    },

    /**
     * Plays a realistic North-America/Nepal-style ringback tone (440 + 480 Hz).
     */
    playRingback() {
      playTonePair([440, 480], 0, 0.55, 0.028);
    },

    /**
     * Plays a crisp two-note feature-phone SMS arrival chime.
     */
    playSmsChime() {
      playTonePair([1046.5], 0, 0.09, 0.03);
      playTonePair([1318.5], 0.11, 0.14, 0.03);
    },

    /**
     * Plays a brief call-ended disconnect beep.
     */
    playHangupTone() {
      playTonePair([480, 620], 0, 0.12, 0.025);
      playTonePair([480, 620], 0.18, 0.12, 0.025);
    },

    /**
     * Releases browser audio resources when the phone component unmounts.
     */
    close() {
      if (audioCtx && audioCtx.state !== 'closed') {
        audioCtx.close().catch(() => {});
      }
      audioCtx = null;
    },
  };
}
