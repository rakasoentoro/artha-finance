const SOUND_MUTED_STORAGE_KEY = 'artha-celebration-sound-muted';

type AudioContextCtor = typeof AudioContext;

function resolveAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as Window & { webkitAudioContext?: AudioContextCtor };
  return window.AudioContext ?? win.webkitAudioContext ?? null;
}

export function isCelebrationSoundMuted(): boolean {
  try {
    return window.localStorage.getItem(SOUND_MUTED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setCelebrationSoundMuted(muted: boolean): void {
  try {
    if (muted) {
      window.localStorage.setItem(SOUND_MUTED_STORAGE_KEY, '1');
    } else {
      window.localStorage.removeItem(SOUND_MUTED_STORAGE_KEY);
    }
  } catch {
    // Storage might be unavailable in restricted/private browser contexts
  }
}

function scheduleTone(
  ctx: AudioContext,
  options: {
    freq: number;
    endFreq?: number;
    startTime: number;
    duration: number;
    peakGain: number;
    type?: OscillatorType;
  }
): void {
  const { freq, endFreq, startTime, duration, peakGain, type = 'sine' } = options;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, startTime);
  if (endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, startTime + duration);
  }

  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.exponentialRampToValueAtTime(peakGain, startTime + 0.018);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(startTime);
  osc.stop(startTime + duration + 0.02);
}

/**
 * Plays a gentle synthesized Web Audio chime for transaction confirmations.
 * Uses zero external audio files and respects user mute preference / autoplay rules.
 */
export function playCelebrationChime(type: 'income' | 'expense'): void {
  if (isCelebrationSoundMuted()) return;
  const AudioCtx = resolveAudioContextCtor();
  if (!AudioCtx) return;

  let ctx: AudioContext | null = null;
  try {
    ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {
        // Autoplay restriction — fail silently
      });
    }

    const now = ctx.currentTime + 0.03;

    if (type === 'income') {
      // Bright, warm ascending major triad arpeggio + sparkle overtone (C5 → E5 → G5 → C6)
      const notes = [
        { freq: 523.25, delay: 0, dur: 0.34, gain: 0.078, wave: 'triangle' as OscillatorType },
        { freq: 659.25, delay: 0.075, dur: 0.36, gain: 0.082, wave: 'sine' as OscillatorType },
        { freq: 783.99, delay: 0.15, dur: 0.42, gain: 0.086, wave: 'sine' as OscillatorType },
        { freq: 1046.5, delay: 0.23, dur: 0.58, gain: 0.09, wave: 'sine' as OscillatorType },
        // Soft shimmering overtone
        { freq: 1567.98, delay: 0.28, dur: 0.45, gain: 0.028, wave: 'sine' as OscillatorType },
      ];

      for (const note of notes) {
        scheduleTone(ctx, {
          freq: note.freq,
          startTime: now + note.delay,
          duration: note.dur,
          peakGain: note.gain,
          type: note.wave,
        });
      }
    } else {
      // Calm, tidy stamp thump + soft warm two-note marimba chime (G5 → E5)
      scheduleTone(ctx, {
        freq: 185,
        endFreq: 98,
        startTime: now,
        duration: 0.11,
        peakGain: 0.055,
        type: 'sine',
      });
      scheduleTone(ctx, {
        freq: 783.99,
        startTime: now + 0.06,
        duration: 0.3,
        peakGain: 0.068,
        type: 'sine',
      });
      scheduleTone(ctx, {
        freq: 659.25,
        startTime: now + 0.17,
        duration: 0.42,
        peakGain: 0.062,
        type: 'sine',
      });
    }

    const activeCtx = ctx;
    window.setTimeout(() => {
      void activeCtx.close().catch(() => {
        // Already closed
      });
    }, 1200);
  } catch {
    if (ctx) {
      void ctx.close().catch(() => {
        // Ignore cleanup failure
      });
    }
  }
}
