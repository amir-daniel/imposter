import { z } from 'zod';
import type { Command } from './engine/engine';
import {
  CATEGORY_IDS,
  CUSTOM_DEFINITION_MAX,
  DISCUSSION_OPTIONS,
  MAX_IMPOSTERS,
  MIN_TURN_OPTIONS,
  type Settings,
  TURN_LIMIT_OPTIONS,
  VOTE_TIME_OPTIONS,
} from './settings';

/** Runtime validation for everything a client sends. Server-only, so Zod stays out of the app bundle. */
const oneOf = <T extends readonly number[]>(values: T) =>
  z.number().refine((v) => (values as readonly number[]).includes(v), { message: `must be one of ${values.join(', ')}` });

export const customWordSchema = z.object({
  word: z.string().trim().min(1).max(24),
  hint: z.string().trim().max(24).optional(),
  definition: z.string().trim().max(CUSTOM_DEFINITION_MAX).optional(),
});

export const settingsSchema = z.object({
  preset: z.enum(['quick', 'classic', 'party', 'custom']),
  clueMode: z.enum(['typed', 'spoken']),
  gameMode: z.enum(['classic', 'undercover']),
  imposterInfo: z.enum(['nothing', 'category', 'hint', 'category+hint']),
  hintOnlyIfFirst: z.boolean(),
  showDefinition: z.boolean(),
  imposterCount: z.number().int().min(1).max(MAX_IMPOSTERS),
  chaos: z.boolean(),
  chaosAllowZero: z.boolean(),
  impostersKnowEachOther: z.boolean(),
  imposterCanStart: z.boolean(),
  rounds: z.number().int().min(1).max(5),
  minTurnSec: oneOf(MIN_TURN_OPTIONS),
  turnLimitSec: oneOf(TURN_LIMIT_OPTIONS),
  clueMaxWords: z.number().int().min(1).max(3),
  earlyVote: z.enum(['off', 'counter', 'petition']),
  earlyVoteThreshold: z.enum(['anyone', 'majority', 'everyone']),
  discussionSec: oneOf(DISCUSSION_OPTIONS),
  voteSec: oneOf(VOTE_TIME_OPTIONS),
  lastChance: z.enum(['off', 'choice', 'free']),
  continueAfterWrongEject: z.boolean(),
  categories: z.array(z.string()).max(CATEGORY_IDS.length + 1),
  difficulties: z.array(z.enum(['easy', 'medium', 'hard'])).min(1),
  customWords: z.array(customWordSchema).max(200),
  passVote: z.enum(['secret', 'open']),
}) satisfies z.ZodType<Settings>;
export const settingsPatchSchema = settingsSchema.partial();

const id = z.string().min(1).max(64);
const emoji = z.string().min(1).max(16);

export const commandSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('updateProfile'), name: z.string().max(40), emoji }),
  z.object({ type: z.literal('updateSettings'), patch: settingsPatchSchema }),
  z.object({ type: z.literal('startGame') }),
  z.object({ type: z.literal('kick'), playerId: id }),
  z.object({ type: z.literal('shuffleSeats') }),
  z.object({ type: z.literal('resetScores') }),
  z.object({ type: z.literal('revealReady') }),
  z.object({ type: z.literal('forceStart') }),
  z.object({ type: z.literal('draft'), text: z.string().max(200) }),
  z.object({ type: z.literal('submitClue'), text: z.string().max(200) }),
  z.object({ type: z.literal('doneSpeaking') }),
  z.object({ type: z.literal('skipTurn') }),
  z.object({ type: z.literal('toggleWantVote') }),
  z.object({ type: z.literal('callVote') }),
  z.object({ type: z.literal('respondPetition'), agree: z.boolean() }),
  z.object({ type: z.literal('toggleReady') }),
  z.object({ type: z.literal('forceVote') }),
  z.object({ type: z.literal('castVote'), target: id }),
  z.object({ type: z.literal('lockVote') }),
  z.object({ type: z.literal('openVote'), target: id }),
  z.object({ type: z.literal('submitGuess'), guess: z.string().max(80) }),
  z.object({ type: z.literal('judgeGuess'), correct: z.boolean() }),
  z.object({ type: z.literal('overrideGuess'), correct: z.boolean() }),
  z.object({ type: z.literal('continue') }),
  z.object({ type: z.literal('rematch') }),
  z.object({ type: z.literal('toLobby') }),
  z.object({ type: z.literal('endSession') }),
  z.object({ type: z.literal('newSession') }),
  z.object({ type: z.literal('abortGame') }),
  z.object({ type: z.literal('react'), emoji }),
]) satisfies z.ZodType<Command>;

export const clientMessageSchema = z.discriminatedUnion('t', [
  z.object({
    t: z.literal('hello'),
    token: z.string().min(16).max(64),
    kind: z.enum(['player', 'tv']),
    name: z.string().max(40).optional(),
    emoji: emoji.optional(),
  }),
  z.object({ t: z.literal('cmd'), seq: z.number().int().nonnegative(), cmd: commandSchema }),
  z.object({ t: z.literal('ping'), at: z.number() }),
  z.object({ t: z.literal('leave') }),
]);
export type ClientMessage = z.infer<typeof clientMessageSchema>;
