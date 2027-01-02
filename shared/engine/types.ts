import type { Settings } from '../settings';

export type PlayerId = string;
export type Role = 'crew' | 'imposter';

export interface SessionStats {
  imposterWins: number;
  correctVotes: number;
  suspicion: number;
  typedClueMs: number;
  typedClues: number;
  reactions: number;
  loneWolf: number;
  games: number;
}

export const emptyStats = (): SessionStats => ({
  imposterWins: 0,
  correctVotes: 0,
  suspicion: 0,
  typedClueMs: 0,
  typedClues: 0,
  reactions: 0,
  loneWolf: 0,
  games: 0,
});

export interface Player {
  id: PlayerId;
  name: string;
  emoji: string;
  connected: boolean;
  /** Joined while a game was running; plays from the next game. */
  spectator: boolean;
  score: number;
  stats: SessionStats;
  joinedAt: number;
}

export interface Clue {
  playerId: PlayerId;
  cycle: number;
  round: number;
  /** Typed text, or null for spoken / missed turns. */
  text: string | null;
  kind: 'typed' | 'spoken' | 'missed';
  at: number;
}

export interface Turn {
  playerId: PlayerId;
  startedAt: number;
  minEndsAt: number;
  endsAt: number | null;
  submittedAt: number | null;
  /** Hidden typed clue waiting for the minimum time. */
  pending: string | null;
  done: boolean;
  graceEndsAt: number | null;
}

export interface Petition {
  callerId: PlayerId;
  startedAt: number;
  endsAt: number;
  agree: PlayerId[];
  disagree: PlayerId[];
}

export interface VoteState {
  candidates: PlayerId[];
  includeNone: boolean;
  votes: Record<PlayerId, string>;
  locked: PlayerId[];
  endsAt: number;
  runoff: boolean;
  startedAt: number;
}

export const NONE_VOTE = '__none__';

export interface VoteRecord {
  cycle: number;
  runoff: boolean;
  open: boolean;
  candidates: PlayerId[];
  votes: Record<PlayerId, string>;
  tally: Record<string, number>;
  ejected: PlayerId | null;
  noneWon: boolean;
  wasImposter: boolean | null;
  tie: boolean;
  /** Player whose early vote call/tap triggered this vote, if any. */
  calledBy: PlayerId | null;
}

export type Outcome = 'caught' | 'guessed' | 'wrong-eject' | 'tie' | 'parity' | 'fled' | 'none-correct' | 'none-wrong' | 'zero-innocent';

export type Winner = 'crew' | 'imposters' | 'nobody';

export interface LastChance {
  imposterId: PlayerId;
  mode: 'choice' | 'free';
  options: string[] | null;
  startedAt: number;
  endsAt: number;
  guess: string | null;
  judging: { yes: PlayerId[]; no: PlayerId[] } | null;
  result: boolean | null;
  /** When the result screen hands over to the game results. */
  holdUntil: number | null;
}

export type GamePhase = 'reveal' | 'turns' | 'discussion' | 'voting' | 'voteReveal' | 'lastChance';

export interface PendingAfterReveal {
  kind: 'continue' | 'runoff' | 'lastChance' | 'over';
  outcome?: Outcome;
  runoffCandidates?: PlayerId[];
  runoffIncludeNone?: boolean;
  lastImposter?: PlayerId;
}

export interface Game {
  id: number;
  categoryId: string;
  categoryName: string;
  wordKey: string;
  word: string;
  hint: string | null;
  decoy: string;
  definition: string | null;
  decoyDefinition: string | null;
  undercover: boolean;
  chaos: boolean;
  imposters: PlayerId[];
  order: PlayerId[];
  ghosts: PlayerId[];
  left: PlayerId[];
  phase: GamePhase;
  startedAt: number;
  cycle: number;
  round: number;
  roundsThisCycle: number;
  roundsCompleted: number;
  turnIdx: number;
  turn: Turn | null;
  clues: Clue[];
  drafts: Record<PlayerId, string>;
  typing: PlayerId[];
  revealReady: PlayerId[];
  wantVote: PlayerId[];
  petition: Petition | null;
  calledThisRound: PlayerId[];
  pausedAt: number | null;
  discussion: { endsAt: number | null; ready: PlayerId[] } | null;
  vote: VoteState | null;
  voteCalledBy: PlayerId | null;
  history: VoteRecord[];
  reveal: { record: VoteRecord; endsAt: number; next: PendingAfterReveal } | null;
  lastChance: LastChance | null;
  firstPlayer: PlayerId;
  timedOut: PlayerId[];
  typedMs: Record<PlayerId, number[]>;
  spokenTurns: Record<PlayerId, number>;
  reactions: Record<PlayerId, number>;
}

export interface PlayerGameSummary {
  role: Role;
  won: boolean;
  undercover: boolean;
  chaos: boolean;
  imposterTeamSize: number;
  votesAgainst: number;
  guessedWord: boolean;
  wentFirst: boolean;
  ejected: boolean;
  puppetMaster: boolean;
  hiveMind: boolean;
  calledItRight: boolean;
  correctNone: boolean;
  caughtImposter: boolean;
  votesForInnocent: number;
  fastestTypedMs: number | null;
  timedOut: boolean;
  spokenTurns: number;
  reactions: number;
  hostedPlayers: number | null;
  gamesInRoom: number;
  tvConnected: boolean;
  categoryId: string;
}

export interface GameResult {
  gameId: number;
  winner: Winner;
  outcome: Outcome;
  word: string;
  /** Null when definitions were turned off for the game. */
  definition: string | null;
  decoy: string;
  undercover: boolean;
  categoryId: string;
  categoryName: string;
  imposters: PlayerId[];
  order: PlayerId[];
  history: VoteRecord[];
  clues: Clue[];
  guess: { imposterId: PlayerId; guess: string | null; correct: boolean } | null;
  points: Record<PlayerId, number>;
  totalsBefore: Record<PlayerId, number>;
  summaries: Record<PlayerId, PlayerGameSummary>;
  endedAt: number;
}

export type RoomPhase = 'lobby' | 'game' | 'results' | 'final';

export interface RoomState {
  code: string;
  createdAt: number;
  settings: Settings;
  players: Player[];
  /** Players who left; kept (greyed) on the scoreboard until scores are reset. */
  departed: Player[];
  hostId: PlayerId | null;
  phase: RoomPhase;
  gameNo: number;
  startIndex: number | null;
  usedWords: string[];
  game: Game | null;
  result: GameResult | null;
  /** Player ids banned until the given game number starts. */
  kicked: Record<PlayerId, number>;
  tvCount: number;
  /** Local (pass-and-play) rooms run on one device; everyone counts as connected. */
  local: boolean;
}
