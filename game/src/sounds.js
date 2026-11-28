// Tiny WebAudio cues, generated with oscillators: no sound files, nothing
// loaded over the network. The context is created lazily on the first player
// gesture so browsers allow it to start.

let context = null;

function audio() {
  if (!context) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    context = new AudioCtor();
  }
  if (context.state === 'suspended') context.resume().catch(() => {});
  return context;
}

function blip(freq, endFreq, duration, type, volume) {
  const ctx = audio();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + duration);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

const CUES = {
  break: () => blip(180, 90, 0.09, 'square', 0.05),
  place: () => blip(260, 320, 0.07, 'triangle', 0.06),
  jump: () => blip(330, 540, 0.13, 'sine', 0.07),
  hurt: () => blip(320, 90, 0.22, 'sawtooth', 0.06),
  crystal: () => {
    blip(660, 990, 0.16, 'sine', 0.09);
    setTimeout(() => blip(990, 1480, 0.18, 'sine', 0.07), 90);
  },
  flip: () => blip(220, 660, 0.28, 'triangle', 0.08),
  deny: () => blip(110, 80, 0.08, 'sawtooth', 0.035),
  win: () => {
    [523, 659, 784, 1047].forEach((freq, i) => {
      setTimeout(() => blip(freq, freq * 1.01, 0.3, 'sine', 0.08), i * 150);
    });
  },
  lose: () => {
    [392, 330, 262, 196].forEach((freq, i) => {
      setTimeout(() => blip(freq, freq * 0.86, 0.34, 'triangle', 0.08), i * 170);
    });
  },
};

export const SOUND_NAMES = Object.keys(CUES);

export function playSound(name) {
  try {
    CUES[name]?.();
  } catch {
    // Audio is polish, never a reason for the game to stop.
  }
}
