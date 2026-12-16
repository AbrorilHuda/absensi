// Singleton Web Audio API scanner beep (outdoor-loud, unlocked on first user gesture)
let sharedCtx: AudioContext | null = null;
let soundEnabled = true;

function getAudioContext(): AudioContext | null {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedCtx || sharedCtx.state === 'closed') {
      sharedCtx = new AudioCtx();
    }
    if (sharedCtx.state === 'suspended') {
      void sharedCtx.resume();
    }
    return sharedCtx;
  } catch {
    return null;
  }
}

// Unlock AudioContext on first user interaction so auto-scan callbacks always play sound
if (typeof window !== 'undefined') {
  const unlock = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume();
    }
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('touchstart', unlock, { passive: true });
  window.addEventListener('click', unlock, { passive: true });
}

export function isSoundEnabled(): boolean {
  return soundEnabled;
}

export function setSoundEnabled(enabled: boolean): void {
  soundEnabled = enabled;
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  type: OscillatorType = 'sine',
  volume = 0.65
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);

  const start = ctx.currentTime + startOffset;
  const end = start + duration;
  gain.gain.setValueAtTime(0.001, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.001, end);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(end + 0.01);
}

export function playScanBeep(kind: 'hadir' | 'terlambat' | 'duplicate' | 'unknown') {
  if (!soundEnabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    if (kind === 'hadir') {
      // Crisp barcode-scanner double beep ("bip-bip!")
      playTone(ctx, 1320, 0, 0.09, 'sine', 0.65);
      playTone(ctx, 1760, 0.1, 0.14, 'sine', 0.7);
    } else if (kind === 'terlambat') {
      // Distinct two-step amber beep
      playTone(ctx, 988, 0, 0.11, 'triangle', 0.65);
      playTone(ctx, 740, 0.13, 0.16, 'triangle', 0.65);
    } else if (kind === 'duplicate') {
      // Short double warning tone
      playTone(ctx, 620, 0, 0.09, 'sine', 0.55);
      playTone(ctx, 620, 0.13, 0.09, 'sine', 0.55);
    } else {
      // Clear low error buzz
      playTone(ctx, 260, 0, 0.16, 'sawtooth', 0.45);
      playTone(ctx, 210, 0.18, 0.2, 'sawtooth', 0.45);
    }
  } catch {
    // Ignore audio errors
  }
}
