import type { Settings } from '../settings';
import { maxImpostersFor } from '../settings';
import { voteRevealDuration } from './engine';
import type { Clue, Game, GameResult, LastChance, PlayerId, RoomPhase, RoomState, SessionStats, VoteRecord } from './types';

export type ViewerKind = 'player' | 'tv';

export interface PublicPlayer {
  id: PlayerId;
  name: string;
  emoji: string;
  connected: boolean;
  spectator: boolean;
  score: number;
  departed: boolean;
  /** Session stats for podium awards (only change when a game ends). */
  stats: SessionStats;
}

export interface SecretCard {
  /** In undercover mode everybody's card says "crew" — nobody knows. */
  kind: 'word' | 'imposter';
  word: string | null;
  category: string | null;
  hint: string | null;
  /** Short explanation of `word`; null for the imposter or when definitions are off. */
  definition: string | null;
  teammates: PlayerId[];
}

export interface TurnView {
  playerId: PlayerId;
  startedAt: number;
  minEndsAt: number;
  endsAt: number | null;
  graceEndsAt: number | null;
  submitted: boolean;
  paused: boolean;
}

export interface GameView {
  id: number;
  phase: Game['phase'];
  order: PlayerId[];
  ghosts: PlayerId[];
  left: PlayerId[];
  cycle: number;
  round: number;
  roundsThisCycle: number;
  roundsCompleted: number;
  turn: TurnView | null;
  clues: Clue[];
  typing: PlayerId[];
  revealReady: PlayerId[];
  /** Imposter count, hidden in chaos mode. */
  imposterCount: number | null;
  chaos: boolean;
  undercover: boolean;
  earlyVote: {
    available: boolean;
    style: Settings['earlyVote'];
    needed: number;
    eligible: number;
    want: PlayerId[];
    petition: { callerId: PlayerId; endsAt: number; agree: PlayerId[]; disagree: PlayerId[] } | null;
    calledThisRound: PlayerId[];
  };
  discussion: { endsAt: number | null; ready: PlayerId[]; needed: number } | null;
  vote: {
    candidates: PlayerId[];
    includeNone: boolean;
    voted: PlayerId[];
    locked: PlayerId[];
    endsAt: number;
    runoff: boolean;
    myVote: string | null;
  } | null;
  reveal: {
    record: VoteRecord;
    endsAt: number;
    startedAt: number;
    ejectedRole: 'imposter' | 'crew' | null;
    /** What happens after the reveal (players learn it seconds later anyway). */
    next: 'continue' | 'runoff' | 'lastChance' | 'over';
  } | null;
  lastChance: {
    imposterId: PlayerId;
    mode: LastChance['mode'];
    options: string[] | null;
    endsAt: number;
    guess: string | null;
    judging: { yes: PlayerId[]; no: PlayerId[] } | null;
    result: boolean | null;
    holdUntil: number | null;
  } | null;
  pausedAt: number | null;
  /** Clue I've typed but that's still hidden from others. */
  myPending: string | null;
}

export interface RoomView {
  code: string;
  serverNow: number;
  phase: RoomPhase;
  settings: Settings;
  hostId: PlayerId | null;
  players: PublicPlayer[];
  tvCount: number;
  gameNo: number;
  maxImposters: number;
  me: { id: PlayerId | null; kind: ViewerKind; isHost: boolean; spectator: boolean; ghost: boolean };
  card: SecretCard | null;
  game: GameView | null;
  result: GameResult | null;
  local: boolean;
}

/** Builds what one viewer is allowed to see. Secrets never leave the server for the wrong person. */
export function buildView(state: RoomState, viewer: { id: PlayerId | null; kind: ViewerKind }, now: number): RoomView {
  const g = state.game;
  const me = viewer.id ? state.players.find((p) => p.id === viewer.id) : undefined;
  const inGame = !!(g && viewer.id && g.order.includes(viewer.id));
  const players: PublicPlayer[] = [
    ...state.players.map((p) => ({
      id: p.id,
      name: p.name,
      emoji: p.emoji,
      connected: state.local || p.connected,
      spectator: p.spectator,
      score: p.score,
      departed: false,
      stats: p.stats,
    })),
    ...state.departed.map((p) => ({
      id: p.id,
      name: p.name,
      emoji: p.emoji,
      connected: false,
      spectator: false,
      score: p.score,
      departed: true,
      stats: p.stats,
    })),
  ];
  const activeCount = state.players.filter((p) => state.local || p.connected).length;

  return {
    code: state.code,
    serverNow: now,
    phase: state.phase,
    settings: state.settings,
    hostId: state.hostId,
    players,
    tvCount: state.tvCount,
    gameNo: state.gameNo,
    maxImposters: maxImpostersFor(Math.max(3, activeCount)),
    me: {
      id: viewer.id,
      kind: viewer.kind,
      isHost: !!viewer.id && state.hostId === viewer.id,
      spectator: viewer.kind === 'player' && (!!me?.spectator || (!!g && !inGame)),
      ghost: !!(g && viewer.id && g.ghosts.includes(viewer.id)),
    },
    card: g && viewer.kind === 'player' && viewer.id && inGame ? cardFor(state, g, viewer.id) : null,
    game: g && state.phase === 'game' ? gameView(state, g, viewer) : null,
    result: state.result,
    local: state.local,
  };
}

export function cardFor(state: RoomState, g: Game, id: PlayerId): SecretCard {
  const isImposter = g.imposters.includes(id);
  const defs = state.settings.showDefinition;
  if (!isImposter)
    return { kind: 'word', word: g.word, category: g.categoryName, hint: null, definition: defs ? (g.definition ?? null) : null, teammates: [] };
  if (g.undercover)
    return {
      kind: 'word',
      word: g.decoy,
      category: g.categoryName,
      hint: null,
      definition: defs ? (g.decoyDefinition ?? null) : null,
      teammates: [],
    };
  const info = state.settings.imposterInfo;
  const getsHint = (info === 'hint' || info === 'category+hint') && (!state.settings.hintOnlyIfFirst || g.firstPlayer === id);
  return {
    kind: 'imposter',
    word: null,
    category: info === 'category' || info === 'category+hint' ? g.categoryName : null,
    hint: getsHint ? (g.hint ?? null) : null,
    definition: null,
    teammates: state.settings.impostersKnowEachOther ? g.imposters.filter((x) => x !== id) : [],
  };
}

function gameView(state: RoomState, g: Game, viewer: { id: PlayerId | null; kind: ViewerKind }): GameView {
  const settings = state.settings;
  const alive = g.order.filter((id) => !g.ghosts.includes(id) && !g.left.includes(id));
  const connected = alive.filter((id) => state.local || state.players.find((p) => p.id === id)?.connected);
  const eligible = connected.length ? connected.length : alive.length;
  const threshold = state.local ? 'anyone' : settings.earlyVoteThreshold;
  const needed = threshold === 'anyone' ? 1 : threshold === 'everyone' ? eligible : Math.floor(eligible / 2) + 1;
  const t = g.turn;
  const p = g.petition;
  const v = g.vote;
  const lc = g.lastChance;
  const record = g.reveal?.record;

  return {
    id: g.id,
    phase: g.phase,
    order: g.order,
    ghosts: g.ghosts,
    left: g.left,
    cycle: g.cycle,
    round: g.round,
    roundsThisCycle: g.roundsThisCycle,
    roundsCompleted: g.roundsCompleted,
    turn: t
      ? {
          playerId: t.playerId,
          startedAt: t.startedAt,
          minEndsAt: t.minEndsAt,
          endsAt: t.endsAt,
          graceEndsAt: t.graceEndsAt,
          submitted: t.submittedAt !== null,
          paused: g.pausedAt !== null,
        }
      : null,
    clues: g.clues,
    typing: g.typing,
    revealReady: g.revealReady,
    imposterCount: g.chaos ? null : g.imposters.length,
    chaos: g.chaos,
    undercover: g.undercover,
    earlyVote: {
      available: g.phase === 'turns' && g.roundsCompleted >= 1 && settings.earlyVote !== 'off',
      style: state.local ? 'counter' : settings.earlyVote,
      needed,
      eligible,
      want: g.wantVote,
      petition: p ? { callerId: p.callerId, endsAt: p.endsAt, agree: p.agree, disagree: p.disagree } : null,
      calledThisRound: g.calledThisRound,
    },
    discussion: g.discussion ? { endsAt: g.discussion.endsAt, ready: g.discussion.ready, needed: eligible } : null,
    vote: v
      ? {
          candidates: v.candidates,
          includeNone: v.includeNone,
          voted: Object.keys(v.votes),
          locked: v.locked,
          endsAt: v.endsAt,
          runoff: v.runoff,
          myVote: state.local ? null : viewer.id ? (v.votes[viewer.id] ?? null) : null,
        }
      : null,
    reveal:
      g.reveal && record
        ? {
            record,
            endsAt: g.reveal.endsAt,
            startedAt: g.reveal.endsAt - revealLength(record),
            ejectedRole: record.ejected ? (record.wasImposter ? 'imposter' : 'crew') : null,
            next: g.reveal.next.kind,
          }
        : null,
    lastChance: lc
      ? {
          imposterId: lc.imposterId,
          mode: lc.mode,
          options: lc.options,
          endsAt: lc.endsAt,
          guess: lc.guess,
          judging: lc.judging,
          result: lc.result,
          holdUntil: lc.holdUntil,
        }
      : null,
    pausedAt: g.pausedAt,
    myPending: t && viewer.id && t.playerId === viewer.id ? t.pending : null,
  };
}

const revealLength = (record: VoteRecord) => voteRevealDuration(record);
