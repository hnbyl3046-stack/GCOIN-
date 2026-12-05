// Web Audio API notification & alert chime synthesizer (zero external audio files required)
let sharedAudioCtx: AudioContext | null = null;
let lastSoundAt = 0;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function initAudioUnlock(): () => void {
  if (typeof window === 'undefined') return () => {};
  const unlock = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
  return () => {
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
}

export type SoundKind = 'info' | 'success' | 'error' | 'alert';

export function playNotificationSound(kind: SoundKind = 'info') {
  try {
    const nowMs = Date.now();
    // Prevent overlapping chimes within 180ms
    if (nowMs - lastSoundAt < 180) return;
    lastSoundAt = nowMs;

    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const notes: Array<{ freq: number; start: number; duration: number; gain: number }> =
      kind === 'error'
        ? [
            { freq: 392, start: 0, duration: 0.12, gain: 0.08 },
            { freq: 311.13, start: 0.11, duration: 0.18, gain: 0.08 },
          ]
        : kind === 'success'
        ? [
            { freq: 659.25, start: 0, duration: 0.11, gain: 0.07 },
            { freq: 880, start: 0.09, duration: 0.18, gain: 0.08 },
          ]
        : kind === 'alert'
        ? [
            { freq: 783.99, start: 0, duration: 0.1, gain: 0.085 },
            { freq: 1046.5, start: 0.09, duration: 0.12, gain: 0.09 },
            { freq: 1318.5, start: 0.19, duration: 0.2, gain: 0.075 },
          ]
        : [
            { freq: 587.33, start: 0, duration: 0.1, gain: 0.07 },
            { freq: 880, start: 0.08, duration: 0.16, gain: 0.075 },
          ];

    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();
      osc.type = kind === 'error' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(n.freq, now + n.start);

      gainNode.gain.setValueAtTime(0.0001, now + n.start);
      gainNode.gain.exponentialRampToValueAtTime(n.gain, now + n.start + 0.015);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.duration);

      osc.connect(gainNode);
      gainNode.connect(ctx.destination);
      osc.start(now + n.start);
      osc.stop(now + n.start + n.duration + 0.02);
    }
  } catch {
    // Audio playback silently ignored if blocked by browser policy
  }
}
