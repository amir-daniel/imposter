import { usePrefs } from './prefs';

/**
 * A soft generated lounge loop (no audio files): jazzy seventh chords, a walking bass and quiet
 * hi-hats. Off by default; toggled from the home screen.
 */
const BPM = 92;
const BEAT = 60 / BPM;
// Cmaj7 – Am7 – Dm7 – G7, as MIDI notes.
const CHORDS = [
  [60, 64, 67, 71],
  [57, 60, 64, 67],
  [62, 65, 69, 72],
  [55, 59, 62, 65],
];
const BASS = [36, 33, 38, 31];

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let nextTime = 0;
let step = 0;

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

function note(at: number, midi: number, dur: number, type: OscillatorType, vol: number) {
  if (!ctx || !master) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = hz(midi);
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(vol, at + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(gain).connect(master);
  osc.start(at);
  osc.stop(at + dur + 0.05);
}

function hat(at: number) {
  if (!ctx || !master) return;
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 0.03, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.value = 7000;
  const gain = ctx.createGain();
  gain.gain.value = 0.05;
  src.connect(filter).connect(gain).connect(master);
  src.start(at);
}

function schedule() {
  if (!ctx) return;
  while (nextTime < ctx.currentTime + 0.4) {
    const bar = Math.floor(step / 8) % CHORDS.length;
    const eighth = step % 8;
    const chord = CHORDS[bar] as number[];
    if (eighth === 0) for (const n of chord) note(nextTime, n, BEAT * 3.6, 'sine', 0.05);
    if (eighth % 2 === 0) note(nextTime, (BASS[bar] as number) + (eighth === 4 ? 7 : eighth === 6 ? 5 : 0), BEAT * 0.9, 'triangle', 0.16);
    if (eighth === 3 || eighth === 7) note(nextTime, (chord[(step >> 3) % 4] as number) + 12, BEAT * 0.6, 'triangle', 0.035);
    if (eighth % 2 === 1) hat(nextTime);
    nextTime += BEAT / 2;
    step++;
  }
}

export function startMusic(): void {
  if (timer) return;
  ctx ??= new AudioContext();
  if (!master) {
    master = ctx.createGain();
    master.gain.value = 0.5;
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 2400;
    master.connect(lowpass).connect(ctx.destination);
  }
  void ctx.resume();
  nextTime = ctx.currentTime + 0.1;
  timer = setInterval(schedule, 100);
}

export function stopMusic(): void {
  if (timer) clearInterval(timer);
  timer = null;
}

/** Keeps the music in sync with the preferences (needs a user gesture before it can start). */
export function initMusic(): void {
  const sync = () => {
    const { music, sound } = usePrefs.getState();
    if (music && sound) startMusic();
    else stopMusic();
  };
  usePrefs.subscribe(sync);
  window.addEventListener('pointerdown', sync, { once: true });
}
