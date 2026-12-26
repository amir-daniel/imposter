import type { PlayerGameSummary } from '@shared/engine/types';
import { CATEGORY_IDS } from '@shared/settings';
import { toast } from 'sonner';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { play } from './sound';

/** Lifetime stats on this device. There's no server database, so this is the only copy. */
export interface LifetimeStats {
  games: number;
  wins: number;
  imposterGames: number;
  imposterWins: number;
  crewGames: number;
  crewWins: number;
  imposterStreak: number;
  bestImposterStreak: number;
  sherlockStreak: number;
  spokenTurns: number;
  reactions: number;
  votesForInnocent: number;
  wordsGuessed: number;
  categories: string[];
  podiumsWon: number;
}

const emptyLifetime = (): LifetimeStats => ({
  games: 0,
  wins: 0,
  imposterGames: 0,
  imposterWins: 0,
  crewGames: 0,
  crewWins: 0,
  imposterStreak: 0,
  bestImposterStreak: 0,
  sherlockStreak: 0,
  spokenTurns: 0,
  reactions: 0,
  votesForInnocent: 0,
  wordsGuessed: 0,
  categories: [],
  podiumsWon: 0,
});

export const TIER_NAMES = ['Bronze', 'Silver', 'Gold'] as const;

export interface AchievementDef {
  id: string;
  emoji: string;
  name: string;
  description: string;
  group: 'Imposter' | 'Crew' | 'Clues' | 'Social';
  /** For counting achievements: thresholds for bronze, silver, gold. */
  tiers?: [number, number, number];
  progress?(s: LifetimeStats): number;
  /** One-off unlock check against the game that just ended. */
  check?(g: PlayerGameSummary, s: LifetimeStats, ctx: GameContext): boolean;
}

export interface GameContext {
  finishedAt: Date;
  finalPlace?: { place: number; last: boolean };
}

const isImposterWin = (g: PlayerGameSummary) => g.role === 'imposter' && g.won;

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'smooth-criminal', emoji: '🕵️', name: 'Smooth Criminal', description: 'Win a game as the imposter.', group: 'Imposter', check: isImposterWin },
  {
    id: 'ghost',
    emoji: '👻',
    name: 'Ghost',
    description: 'Win as the imposter without a single vote against you.',
    group: 'Imposter',
    check: (g) => isImposterWin(g) && g.votesAgainst === 0,
  },
  {
    id: 'mind-reader',
    emoji: '🎯',
    name: 'Mind Reader',
    description: 'Get caught, then guess the secret word.',
    group: 'Imposter',
    check: (g) => g.guessedWord,
  },
  {
    id: 'serial-liar',
    emoji: '🔥',
    name: 'Serial Liar',
    description: 'Win 3 imposter games in a row.',
    group: 'Imposter',
    check: (_g, s) => s.imposterStreak >= 3,
  },
  {
    id: 'ice-cold',
    emoji: '🥶',
    name: 'Ice Cold',
    description: 'Win as the imposter after going first.',
    group: 'Imposter',
    check: (g) => isImposterWin(g) && g.wentFirst,
  },
  {
    id: 'accidental-genius',
    emoji: '🎭',
    name: 'Accidental Genius',
    description: 'Win as an undercover imposter without knowing it.',
    group: 'Imposter',
    check: (g) => isImposterWin(g) && g.undercover,
  },
  {
    id: 'puppet-master',
    emoji: '🪆',
    name: 'Puppet Master',
    description: 'Watch everyone vote out an innocent player.',
    group: 'Imposter',
    check: (g) => g.role === 'imposter' && g.puppetMaster,
  },
  {
    id: 'double-trouble',
    emoji: '👥',
    name: 'Double Trouble',
    description: 'Win on a team of two or more imposters.',
    group: 'Imposter',
    check: (g) => isImposterWin(g) && g.imposterTeamSize >= 2,
  },
  {
    id: 'sherlock',
    emoji: '🔍',
    name: 'Sherlock',
    description: 'Catch the imposter 3 games in a row.',
    group: 'Crew',
    check: (_g, s) => s.sherlockStreak >= 3,
  },
  { id: 'hive-mind', emoji: '🧠', name: 'Hive Mind', description: 'Everyone votes for the imposter.', group: 'Crew', check: (g) => g.hiveMind },
  {
    id: 'called-it',
    emoji: '🚨',
    name: 'Called It',
    description: 'Start an early vote that catches an imposter.',
    group: 'Crew',
    check: (g) => g.calledItRight,
  },
  {
    id: 'nothing-to-see',
    emoji: '🙅',
    name: 'Nothing to See Here',
    description: 'Correctly vote “No imposter”.',
    group: 'Crew',
    check: (g) => g.correctNone,
  },
  {
    id: 'wrongly-accused',
    emoji: '😇',
    name: 'Wrongly Accused',
    description: 'Get voted out while innocent.',
    group: 'Crew',
    check: (g) => g.role === 'crew' && g.ejected,
  },
  {
    id: 'trust-issues',
    emoji: '🤦',
    name: 'Trust Issues',
    description: 'Vote for innocent players 3 times.',
    group: 'Crew',
    check: (_g, s) => s.votesForInnocent >= 3,
  },
  {
    id: 'quick-draw',
    emoji: '⚡',
    name: 'Quick Draw',
    description: 'Lock in a typed clue in under 3 seconds.',
    group: 'Clues',
    check: (g) => g.fastestTypedMs !== null && g.fastestTypedMs < 3_000,
  },
  {
    id: 'clock-watcher',
    emoji: '⏰',
    name: 'Clock Watcher',
    description: 'Let the timer run out on your turn.',
    group: 'Clues',
    check: (g) => g.timedOut,
  },
  {
    id: 'orator',
    emoji: '🎤',
    name: 'Orator',
    description: 'Give spoken clues.',
    group: 'Clues',
    tiers: [25, 100, 500],
    progress: (s) => s.spokenTurns,
  },
  {
    id: 'party-starter',
    emoji: '🎉',
    name: 'Party Starter',
    description: 'Host a game with 8 or more players.',
    group: 'Social',
    check: (g) => (g.hostedPlayers ?? 0) >= 8,
  },
  { id: 'marathon', emoji: '🏃', name: 'Marathon', description: 'Play 10 games in one room.', group: 'Social', check: (g) => g.gamesInRoom >= 10 },
  {
    id: 'champion',
    emoji: '🏆',
    name: 'Champion',
    description: 'Finish #1 on a final podium.',
    group: 'Social',
    check: (_g, _s, c) => c.finalPlace?.place === 1,
  },
  {
    id: 'wooden-spoon',
    emoji: '🥄',
    name: 'Wooden Spoon',
    description: 'Finish last on a final podium.',
    group: 'Social',
    check: (_g, _s, c) => !!c.finalPlace?.last,
  },
  {
    id: 'big-screen',
    emoji: '📺',
    name: 'Big Screen',
    description: 'Play with a TV showing the game.',
    group: 'Social',
    check: (g) => g.tvConnected,
  },
  {
    id: 'agent-of-chaos',
    emoji: '🌪️',
    name: 'Agent of Chaos',
    description: 'Win a chaos-mode game.',
    group: 'Social',
    check: (g) => g.chaos && g.won,
  },
  {
    id: 'night-owl',
    emoji: '🦉',
    name: 'Night Owl',
    description: 'Finish a game between midnight and 5am.',
    group: 'Social',
    check: (_g, _s, c) => c.finishedAt.getHours() < 5,
  },
  { id: 'veteran', emoji: '💯', name: 'Veteran', description: 'Play games.', group: 'Social', tiers: [10, 50, 100], progress: (s) => s.games },
  {
    id: 'emoji-storm',
    emoji: '💬',
    name: 'Emoji Storm',
    description: 'Send 50 reactions in one game.',
    group: 'Social',
    check: (g) => g.reactions >= 50,
  },
  {
    id: 'collector',
    emoji: '🧩',
    name: 'Collector',
    description: 'Play a game in every category.',
    group: 'Social',
    check: (_g, s) => CATEGORY_IDS.every((c) => s.categories.includes(c)),
  },
];

interface Unlock {
  /** 0 = unlocked (or bronze), 1 = silver, 2 = gold. */
  tier: number;
  at: number;
}

interface AchievementStore {
  stats: LifetimeStats;
  unlocked: Record<string, Unlock>;
  processed: string[];
  record(key: string, g: PlayerGameSummary, ctx: GameContext): AchievementDef[];
  recordFinal(key: string, place: number, last: boolean): AchievementDef[];
}

function tierFor(def: AchievementDef, s: LifetimeStats): number {
  if (!def.tiers || !def.progress) return -1;
  const v = def.progress(s);
  return def.tiers.reduce((t, threshold, i) => (v >= threshold ? i : t), -1);
}

export const useAchievements = create<AchievementStore>()(
  persist(
    (set, get) => ({
      stats: emptyLifetime(),
      unlocked: {},
      processed: [],
      record(key, g, ctx) {
        if (get().processed.includes(key)) return [];
        const s = { ...get().stats, categories: [...get().stats.categories] };
        s.games += 1;
        if (g.won) s.wins += 1;
        if (g.role === 'imposter') {
          s.imposterGames += 1;
          if (g.won) {
            s.imposterWins += 1;
            s.imposterStreak += 1;
            s.bestImposterStreak = Math.max(s.bestImposterStreak, s.imposterStreak);
          } else s.imposterStreak = 0;
        } else {
          s.crewGames += 1;
          if (g.won) s.crewWins += 1;
          s.sherlockStreak = g.caughtImposter ? s.sherlockStreak + 1 : 0;
        }
        s.spokenTurns += g.spokenTurns;
        s.reactions += g.reactions;
        s.votesForInnocent += g.votesForInnocent;
        if (g.guessedWord) s.wordsGuessed += 1;
        if (g.categoryId && !s.categories.includes(g.categoryId)) s.categories.push(g.categoryId);
        return commit(set, get, key, s, (def) => def.check?.(g, s, ctx) ?? false);
      },
      recordFinal(key, place, last) {
        if (get().processed.includes(key)) return [];
        const s = { ...get().stats, podiumsWon: get().stats.podiumsWon + (place === 1 ? 1 : 0) };
        const ctx: GameContext = { finishedAt: new Date(), finalPlace: { place, last } };
        return commit(
          set,
          get,
          key,
          s,
          (def) => (def.id === 'champion' || def.id === 'wooden-spoon') && !!def.check?.({} as PlayerGameSummary, s, ctx),
        );
      },
    }),
    { name: 'imposter.achievements', version: 1 },
  ),
);

function commit(
  set: (p: Partial<AchievementStore>) => void,
  get: () => AchievementStore,
  key: string,
  stats: LifetimeStats,
  oneOff: (def: AchievementDef) => boolean,
): AchievementDef[] {
  const unlocked = { ...get().unlocked };
  const fresh: AchievementDef[] = [];
  const now = Date.now();
  for (const def of ACHIEVEMENTS) {
    const prev = unlocked[def.id];
    if (def.tiers) {
      const tier = tierFor(def, stats);
      if (tier >= 0 && (!prev || prev.tier < tier)) {
        unlocked[def.id] = { tier, at: now };
        fresh.push(def);
      }
    } else if (!prev && oneOff(def)) {
      unlocked[def.id] = { tier: 0, at: now };
      fresh.push(def);
    }
  }
  set({ stats, unlocked, processed: [...get().processed, key].slice(-200) });
  return fresh;
}

export function announce(defs: AchievementDef[]): void {
  defs.forEach((def, i) => {
    setTimeout(
      () => {
        play('achievement');
        const tier = useAchievements.getState().unlocked[def.id]?.tier ?? 0;
        toast.success(`${def.emoji} ${def.name}${def.tiers ? ` · ${TIER_NAMES[tier]}` : ''}`, {
          description: def.description,
          duration: 4_500,
        });
      },
      900 + i * 1_400,
    );
  });
}
