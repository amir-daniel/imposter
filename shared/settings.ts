export const CATEGORY_IDS = [
  'food',
  'animals',
  'places',
  'jobs',
  'sports',
  'movies',
  'household',
  'geography',
  'people',
  'vehicles',
  'nature',
  'tech',
] as const;
export type CategoryId = (typeof CATEGORY_IDS)[number];
export const CUSTOM_CATEGORY = 'custom';

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 12;
export const MAX_IMPOSTERS = 3;

export const MIN_TURN_OPTIONS = [0, 5, 10, 15, 20] as const;
export const TURN_LIMIT_OPTIONS = [0, 20, 30, 45, 60, 90] as const;
/** Discussion length meaning "no discussion at all: go straight to the vote". */
export const SKIP_DISCUSSION = -1;
export const DISCUSSION_OPTIONS = [SKIP_DISCUSSION, 0, 60, 90, 120, 180] as const;
export const VOTE_TIME_OPTIONS = [20, 30, 45, 60] as const;
export const CUSTOM_DEFINITION_MAX = 80;

export interface CustomWord {
  word: string;
  hint?: string | undefined;
  definition?: string | undefined;
}

/** Room settings. Validated on the server by `settingsSchema` in schemas.ts (kept out of the client bundle). */
export interface Settings {
  preset: 'quick' | 'classic' | 'party' | 'custom';
  clueMode: 'typed' | 'spoken';
  gameMode: 'classic' | 'undercover';
  imposterInfo: 'nothing' | 'category' | 'hint' | 'category+hint';
  /** Only the imposter who takes the very first turn gets the hint; later ones have heard clues already. */
  hintOnlyIfFirst: boolean;
  /** Show a short line explaining the secret word on the card and when it's revealed. */
  showDefinition: boolean;
  imposterCount: number;
  chaos: boolean;
  chaosAllowZero: boolean;
  impostersKnowEachOther: boolean;
  imposterCanStart: boolean;
  rounds: number;
  minTurnSec: number;
  turnLimitSec: number;
  clueMaxWords: number;
  earlyVote: 'off' | 'counter' | 'petition';
  earlyVoteThreshold: 'anyone' | 'majority' | 'everyone';
  /** Seconds; 0 = no time limit, SKIP_DISCUSSION = straight to the vote. */
  discussionSec: number;
  voteSec: number;
  lastChance: 'off' | 'choice' | 'free';
  continueAfterWrongEject: boolean;
  categories: string[];
  difficulties: ('easy' | 'medium' | 'hard')[];
  customWords: CustomWord[];
  passVote: 'secret' | 'open';
}
export type SettingsPatch = Partial<Settings>;

export const DEFAULT_SETTINGS: Settings = {
  preset: 'classic',
  clueMode: 'typed',
  gameMode: 'classic',
  imposterInfo: 'category',
  hintOnlyIfFirst: true,
  showDefinition: true,
  imposterCount: 1,
  chaos: false,
  chaosAllowZero: false,
  impostersKnowEachOther: true,
  imposterCanStart: true,
  rounds: 2,
  minTurnSec: 10,
  turnLimitSec: 45,
  clueMaxWords: 1,
  earlyVote: 'petition',
  earlyVoteThreshold: 'majority',
  discussionSec: 90,
  voteSec: 30,
  lastChance: 'choice',
  continueAfterWrongEject: false,
  categories: [...CATEGORY_IDS],
  difficulties: ['easy', 'medium', 'hard'],
  customWords: [],
  passVote: 'secret',
};

type PresetId = Exclude<Settings['preset'], 'custom'>;
export const PRESETS: Record<PresetId, { label: string; blurb: string; patch: SettingsPatch }> = {
  quick: {
    label: 'Quick',
    blurb: '1 round, typed, 30s turns',
    patch: { rounds: 1, clueMode: 'typed', minTurnSec: 5, turnLimitSec: 30, discussionSec: 60, chaos: false },
  },
  classic: {
    label: 'Classic',
    blurb: '2 rounds, typed, 45s turns',
    patch: {
      rounds: 2,
      clueMode: 'typed',
      minTurnSec: 10,
      turnLimitSec: 45,
      discussionSec: 90,
      chaos: false,
      gameMode: 'classic',
    },
  },
  party: {
    label: 'Party',
    blurb: 'Spoken clues, chaos mode',
    patch: { rounds: 2, clueMode: 'spoken', minTurnSec: 5, turnLimitSec: 30, discussionSec: 90, chaos: true },
  },
};

export function applyPreset(settings: Settings, preset: PresetId): Settings {
  return { ...settings, ...PRESETS[preset].patch, preset };
}

/** Imposters must be fewer than half of the players. */
export const maxImpostersFor = (players: number) => Math.max(1, Math.min(MAX_IMPOSTERS, Math.floor((players - 1) / 2)));

/** Number of agreeing players needed for an early vote / threshold. */
export function thresholdNeeded(threshold: Settings['earlyVoteThreshold'], eligible: number): number {
  const n = Math.max(1, eligible);
  if (threshold === 'anyone') return 1;
  if (threshold === 'everyone') return n;
  return Math.floor(n / 2) + 1;
}
