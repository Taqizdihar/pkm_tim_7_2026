// Web Audio API organic sound generator for Dewi Sri Agro-Companion
// Lightweight, zero external files, delightful tactile audio feedback

let audioCtx: AudioContext | null = null;
let appSoundEnabled = true;
let primedPetContext: AudioContext | null = null;
let petNoise: AudioBuffer | undefined;
const activePetVoices = new Set<() => void>();

export function setAudioEnabled(enabled: boolean) {
  appSoundEnabled = enabled;
  if (!enabled) activePetVoices.forEach(cancel => cancel());
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function primePetAudio(soundEnabled = true) {
  if (!appSoundEnabled || !soundEnabled) return;
  try {
    primedPetContext = getAudioContext();
  } catch {
    primedPetContext = null;
  }
}

type PetVoice =
  | { filter: number; resonance: number; volume: number; duration: number; delay?: number }
  | { pitch: [number, number]; wave?: OscillatorType; volume: number; duration: number; delay?: number };

const petVoices: Record<string, PetVoice[]> = {
  'hen-feed-peck': [
    {filter: 1150, resonance: 1.25, volume: .075, duration: .085},
    {pitch: [310, 190], volume: .025, duration: .061},
  ],
  'hen-feed-rustle': [
    {filter: 1320, resonance: .7, volume: .048, duration: .20},
    {filter: 1680, resonance: .8, volume: .024, duration: .12, delay: .075},
  ],
  'hen-drink': [
    {pitch: [405, 760], volume: .039, duration: .15},
    {pitch: [465, 850], volume: .025, duration: .11, delay: .087},
    {filter: 1150, resonance: .7, volume: .022, duration: .17},
  ],
  'hen-petting': [
    {pitch: [290, 440], wave: 'triangle', volume: .038, duration: .077},
    {pitch: [410, 260], wave: 'triangle', volume: .051, duration: .12, delay: .068},
    {pitch: [340, 245], wave: 'triangle', volume: .033, duration: .10, delay: .198},
    {filter: 950, resonance: 1.4, volume: .022, duration: .105, delay: .085},
  ],
  'hen-wing-flutter': [
    {filter: 680, resonance: .75, volume: .058, duration: .18},
    {filter: 930, resonance: .8, volume: .045, duration: .17, delay: .105},
    {filter: 790, resonance: .7, volume: .027, duration: .14, delay: .22},
  ],
  'hen-scratch': [
    {filter: 980, resonance: .8, volume: .048, duration: .13},
    {filter: 540, resonance: 1, volume: .021, duration: .09, delay: .07},
  ],
  'hen-feather-settle': [
    {filter: 1430, resonance: .65, volume: .024, duration: .16},
    {filter: 810, resonance: .6, volume: .017, duration: .13, delay: .07},
  ],
  'hen-step': [
    {filter: 475, resonance: .8, volume: .055, duration: .105},
    {pitch: [170, 102], volume: .027, duration: .08},
  ],
  'hen-clean': [
    {filter: 1450, resonance: .55, volume: .051, duration: .32},
    {filter: 1120, resonance: .75, volume: .034, duration: .25, delay: .17},
  ],
  'lele-pet': [
    {pitch: [230, 435], wave: 'sine', volume: .030, duration: .14},
    {pitch: [310, 515], volume: .014, duration: .11, delay: .10},
  ],
  'lele-feed-approach': [{filter: 440, resonance: .9, volume: .019, duration: .19}],
  'lele-feed-bite': [
    {pitch: [435, 230], volume: .031, duration: .075},
    {filter: 1010, resonance: 1.2, volume: .017, duration: .11, delay: .03},
  ],
  'lele-water-flow': [
    {filter: 520, resonance: .7, volume: .036, duration: .38},
    {filter: 890, resonance: .9, volume: .020, duration: .36, delay: .15},
  ],
  'lele-water-settle': [{filter: 355, resonance: .8, volume: .018, duration: .23}],
  'lele-clean': [
    {filter: 1230, resonance: .55, volume: .025, duration: .27},
    {filter: 725, resonance: .66, volume: .022, duration: .31, delay: .12},
  ],
  'lele-bubble': [{pitch: [265, 485], volume: .021, duration: .085}],
  'plant-water-start': [
    {pitch: [360, 635], volume: .022, duration: .128},
    {filter: 710, resonance: .87, volume: .026, duration: .25, delay: .04},
  ],
  'plant-water-pour': [
    {filter: 735, resonance: .72, volume: .035, duration: .36},
    {filter: 1120, resonance: 1.12, volume: .017, duration: .19, delay: .085},
    {pitch: [410, 670], volume: .012, duration: .081, delay: .17},
  ],
  'plant-water-end': [
    {filter: 585, resonance: .85, volume: .021, duration: .22},
    {pitch: [520, 315], volume: .016, duration: .11, delay: .065},
  ],
  'plant-fertilize': [
    {filter: 1310, resonance: 1.16, volume: .030, duration: .119},
    {filter: 1770, resonance: .90, volume: .019, duration: .14, delay: .076},
    {filter: 1015, resonance: 1.21, volume: .016, duration: .089, delay: .16},
  ],
  'plant-sunlight': [
    {pitch: [392, 440], wave: 'triangle', volume: .023, duration: .17},
    {pitch: [587, 659], volume: .019, duration: .22, delay: .105},
  ],
  'plant-petting': [
    {filter: 1290, resonance: 1.03, volume: .029, duration: .154},
    {filter: 940, resonance: .88, volume: .016, duration: .17, delay: .11},
  ],
  'plant-leaf-rustle': [
    {filter: 870, resonance: .74, volume: .027, duration: .31},
    {filter: 1610, resonance: .69, volume: .018, duration: .19, delay: .17},
  ],
};

function noiseBuffer(ctx: AudioContext) {
  if (petNoise) return petNoise;
  petNoise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * .4), ctx.sampleRate);
  const samples = petNoise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  return petNoise;
}

export function playPetAudioCue(id: string, soundEnabled = true): (() => void) | undefined {
  const ctx = primedPetContext;
  if (!appSoundEnabled || !soundEnabled || !ctx || ctx.state !== 'running' ||
      !Object.hasOwn(petVoices, id) || activePetVoices.size >= 2) return;

  const nodes = new Set<AudioScheduledSourceNode>();
  const cancel = () => {
    if (!activePetVoices.delete(cancel)) return;
    for (const node of nodes) {
      node.stop();
      node.disconnect();
    }
  };
  activePetVoices.add(cancel);
  try {
    for (const voice of petVoices[id]) {
      const start = ctx.currentTime + (voice.delay ?? 0);
      const end = start + voice.duration;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(.0001, start);
      gain.gain.exponentialRampToValueAtTime(voice.volume, start + Math.min(.035, voice.duration * .18));
      gain.gain.exponentialRampToValueAtTime(.0001, end);
      gain.connect(ctx.destination);

      let source: AudioScheduledSourceNode;
      let filter: BiquadFilterNode | undefined;
      if ('filter' in voice) {
        const noise = ctx.createBufferSource();
        noise.buffer = noiseBuffer(ctx);
        filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = voice.filter;
        filter.Q.value = voice.resonance;
        noise.connect(filter).connect(gain);
        source = noise;
      } else {
        const tone = ctx.createOscillator();
        tone.type = voice.wave ?? 'sine';
        tone.frequency.setValueAtTime(voice.pitch[0], start);
        tone.frequency.exponentialRampToValueAtTime(voice.pitch[1], end);
        tone.connect(gain);
        source = tone;
      }
      source.onended = () => {
        source.disconnect();
        filter?.disconnect();
        gain.disconnect();
        nodes.delete(source);
        if (!nodes.size) activePetVoices.delete(cancel);
      };
      source.start(start);
      nodes.add(source);
      source.stop(end);
    }
    return cancel;
  } catch {
    cancel();
  }
}

export function playWaterDrop(soundEnabled = true) {
  if (!appSoundEnabled || !soundEnabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    const now = ctx.currentTime;
    osc.frequency.setValueAtTime(600, now);
    osc.frequency.exponentialRampToValueAtTime(1200, now + 0.12);

    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.14);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.15);
  } catch {
    // Audio context not allowed or supported
  }
}

export function playSparkle(soundEnabled = true) {
  if (!appSoundEnabled || !soundEnabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = ctx.currentTime + idx * 0.04;

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.12, start);
      gain.gain.exponentialRampToValueAtTime(0.005, start + 0.15);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(start);
      osc.stop(start + 0.16);
    });
  } catch {
    // Audio context fallback
  }
}

export function playWarmSun(soundEnabled = true) {
  if (!appSoundEnabled || !soundEnabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const notes = [392.0, 493.88, 587.33]; // G4, B4, D5
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = ctx.currentTime + idx * 0.05;

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.15, start);
      gain.gain.exponentialRampToValueAtTime(0.01, start + 0.22);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(start);
      osc.stop(start + 0.24);
    });
  } catch {
    // Audio fallback
  }
}

export function playHeartPop(soundEnabled = true) {
  if (!appSoundEnabled || !soundEnabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.09);

    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.12);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.13);
  } catch {
    // Audio fallback
  }
}

export function playPop(soundEnabled = true) {
  if (!appSoundEnabled || !soundEnabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    const now = ctx.currentTime;
    osc.frequency.setValueAtTime(400, now);
    osc.frequency.exponentialRampToValueAtTime(800, now + 0.04);
    osc.frequency.exponentialRampToValueAtTime(300, now + 0.08);

    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.08);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.09);
  } catch {
    // Fallback
  }
}

export function playLevelUpFanfare(soundEnabled = true) {
  if (!appSoundEnabled || !soundEnabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const fanfare = [
      { freq: 440, delay: 0, dur: 0.1 },
      { freq: 554.37, delay: 0.1, dur: 0.1 },
      { freq: 659.25, delay: 0.2, dur: 0.12 },
      { freq: 880, delay: 0.32, dur: 0.35 },
    ];

    fanfare.forEach(({ freq, delay, dur }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = ctx.currentTime + delay;

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.2, start);
      gain.gain.exponentialRampToValueAtTime(0.01, start + dur);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(start);
      osc.stop(start + dur + 0.02);
    });
  } catch {
    // Fallback
  }
}
