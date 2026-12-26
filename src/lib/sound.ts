import { Howl, Howler } from 'howler';
import { usePrefs } from './prefs';

export type SoundName =
  | 'click'
  | 'pop'
  | 'leave'
  | 'card-flip'
  | 'reveal'
  | 'tick'
  | 'turn'
  | 'submit'
  | 'clue'
  | 'timeup'
  | 'siren'
  | 'vote'
  | 'flip'
  | 'drumroll'
  | 'sting'
  | 'crew-win'
  | 'imposter-win'
  | 'achievement'
  | 'podium'
  | 'confetti'
  | 'reaction'
  | 'error'
  | 'countdown'
  | 'whoosh';

const VOLUME: Partial<Record<SoundName, number>> = {
  tick: 0.35,
  click: 0.5,
  reaction: 0.45,
  clue: 0.6,
  drumroll: 0.7,
};

const cache = new Map<SoundName, Howl>();
const missing = new Set<SoundName>();

function howl(name: SoundName): Howl | null {
  if (missing.has(name)) return null;
  let h = cache.get(name);
  if (!h) {
    h = new Howl({
      src: [`/sounds/${name}.mp3`],
      volume: VOLUME[name] ?? 0.8,
      preload: true,
      onloaderror: () => {
        missing.add(name);
        if (name === 'drumroll') synthDrumroll();
      },
    });
    cache.set(name, h);
  }
  return h;
}

export function play(name: SoundName): void {
  if (!usePrefs.getState().sound) return;
  if (name === 'drumroll' && missing.has('drumroll')) {
    synthDrumroll();
    return;
  }
  howl(name)?.play();
}

/** Warm up the most common sounds after the first user gesture (mobile browsers need one). */
export function preloadSounds(): void {
  for (const n of ['click', 'pop', 'card-flip', 'turn', 'submit', 'clue', 'tick', 'vote', 'flip'] as const) howl(n);
}

usePrefs.subscribe((s) => Howler.mute(!s.sound));

let ctx: AudioContext | null = null;
/** Fallback snare roll built from short noise bursts. */
function synthDrumroll(duration = 2.2) {
  if (!usePrefs.getState().sound) return;
  ctx ??= new AudioContext();
  const ac = ctx;
  const buffer = ac.createBuffer(1, ac.sampleRate * 0.05, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const start = ac.currentTime;
  for (let t = 0; t < duration; t += 0.045) {
    const src = ac.createBufferSource();
    src.buffer = buffer;
    const gain = ac.createGain();
    gain.gain.value = 0.08 + 0.25 * (t / duration);
    const filter = ac.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1200;
    src.connect(filter).connect(gain).connect(ac.destination);
    src.start(start + t);
  }
}
