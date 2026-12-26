import { type Command, createRoomState, Engine, type Result } from '@shared/engine/engine';
import type { RoomState } from '@shared/engine/types';
import type { Rng } from '@shared/rng';
import { DEFAULT_SETTINGS, type SettingsPatch } from '@shared/settings';
import type { WordBank } from '@shared/words/bank';
import { create } from 'zustand';

const STORAGE_KEY = 'imposter.local';

const cryptoRng: Rng = () => {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return (buf[0] ?? 0) / 4294967296;
};

let engine: Engine | null = null;
let words: WordBank | null = null;
let ticker: ReturnType<typeof setInterval> | null = null;

interface LocalStore {
  ready: boolean;
  /** Bumped on every change so React re-renders. */
  version: number;
  state: RoomState | null;
  load(): Promise<void>;
  addPlayer(name: string, emoji: string): Result;
  removePlayer(id: string): void;
  movePlayer(id: string, dir: -1 | 1): void;
  updateSettings(patch: SettingsPatch): void;
  apply(actor: string, cmd: Command): Result;
  reset(): void;
}

function persist(state: RoomState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage full or disabled: the game still works, it just won't survive a refresh.
  }
}

export const useLocal = create<LocalStore>()((set, get) => {
  const commit = () => {
    if (!engine) return;
    persist(engine.state);
    set({ state: structuredClone(engine.state), version: get().version + 1 });
  };

  const startTicker = () => {
    if (ticker) return;
    ticker = setInterval(() => {
      if (!engine) return;
      const due = engine.nextDeadline();
      if (due !== null && Date.now() >= due) {
        engine.tick(Date.now());
        commit();
      }
    }, 200);
  };

  return {
    ready: false,
    version: 0,
    state: null,
    async load() {
      if (engine) return;
      words ??= (await import('@shared/words/data')).wordBank;
      let state: RoomState | null = null;
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) state = JSON.parse(saved) as RoomState;
      } catch {
        state = null;
      }
      if (!state?.local) {
        state = createRoomState('LOCAL', Date.now(), true);
        state.settings = {
          ...state.settings,
          clueMode: 'spoken',
          earlyVote: 'counter',
          earlyVoteThreshold: 'anyone',
          minTurnSec: 5,
          turnLimitSec: 30,
        };
      } else {
        // Saves from older versions may miss newer settings.
        state.settings = { ...DEFAULT_SETTINGS, ...state.settings };
      }
      engine = new Engine(state, { words, rng: cryptoRng });
      engine.tick(Date.now());
      startTicker();
      set({ ready: true });
      commit();
    },
    addPlayer(name, emoji) {
      if (!engine) return { ok: false, error: 'Loading…' };
      const res = engine.addPlayer({ id: `L${Math.floor(cryptoRng() * 1e9).toString(36)}`, name, emoji }, Date.now());
      if (res.ok) commit();
      return res;
    },
    removePlayer(id) {
      engine?.removePlayer(id, Date.now());
      commit();
    },
    movePlayer(id, dir) {
      if (!engine) return;
      const list = engine.state.players;
      const i = list.findIndex((p) => p.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= list.length) return;
      [list[i], list[j]] = [list[j] as (typeof list)[number], list[i] as (typeof list)[number]];
      commit();
    },
    updateSettings(patch) {
      if (!engine) return;
      engine.apply('', { type: 'updateSettings', patch }, Date.now());
      commit();
    },
    apply(actor, cmd) {
      if (!engine) return { ok: false, error: 'Loading…' };
      const res = engine.apply(actor, cmd, Date.now());
      commit();
      return res;
    },
    reset() {
      localStorage.removeItem(STORAGE_KEY);
      engine = null;
      if (ticker) clearInterval(ticker);
      ticker = null;
      set({ ready: false, state: null });
      void get().load();
    },
  };
});
