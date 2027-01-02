import { type Rng, randomInt, shuffle } from '../rng';
import {
  CATEGORY_IDS,
  CUSTOM_CATEGORY,
  DEFAULT_SETTINGS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  maxImpostersFor,
  type Settings,
  type SettingsPatch,
  SKIP_DISCUSSION,
  thresholdNeeded,
} from '../settings';
import { checkClue, judgeGuess, textKey, tidy } from '../text';
import { chooseWord, guessOptions, type WordBank } from '../words/bank';
import {
  type Clue,
  emptyStats,
  type Game,
  type GameResult,
  NONE_VOTE,
  type Outcome,
  type PendingAfterReveal,
  type Player,
  type PlayerGameSummary,
  type PlayerId,
  type RoomState,
  type VoteRecord,
  type Winner,
} from './types';

export const PETITION_MS = 15_000;
export const GRACE_MS = 20_000;
export const LAST_CHANCE_MS = 30_000;
export const RESULT_HOLD_MS = 4_000;
export const FREE_GUESS_HOLD_MS = 8_000;
export const NAME_MAX = 16;

/** How long the dramatic vote reveal takes; the client animation is timed from the same numbers. */
export const VOTE_REVEAL = { intro: 1_800, perVote: 900, accused: 4_200, noEject: 2_600 };
export function voteRevealDuration(record: Pick<VoteRecord, 'votes' | 'ejected' | 'noneWon' | 'open'>): number {
  const votes = record.open ? 1 : Object.keys(record.votes).length;
  const end = record.ejected || record.noneWon ? VOTE_REVEAL.accused : VOTE_REVEAL.noEject;
  return VOTE_REVEAL.intro + votes * VOTE_REVEAL.perVote + end;
}

export type Command =
  | { type: 'updateProfile'; name: string; emoji: string }
  | { type: 'updateSettings'; patch: SettingsPatch }
  | { type: 'startGame' }
  | { type: 'kick'; playerId: PlayerId }
  | { type: 'shuffleSeats' }
  | { type: 'resetScores' }
  | { type: 'revealReady' }
  | { type: 'forceStart' }
  | { type: 'draft'; text: string }
  | { type: 'submitClue'; text: string }
  | { type: 'doneSpeaking' }
  | { type: 'skipTurn' }
  | { type: 'toggleWantVote' }
  | { type: 'callVote' }
  | { type: 'respondPetition'; agree: boolean }
  | { type: 'toggleReady' }
  | { type: 'forceVote' }
  | { type: 'castVote'; target: string }
  | { type: 'lockVote' }
  | { type: 'openVote'; target: string }
  | { type: 'submitGuess'; guess: string }
  | { type: 'judgeGuess'; correct: boolean }
  | { type: 'overrideGuess'; correct: boolean }
  | { type: 'continue' }
  | { type: 'rematch' }
  | { type: 'toLobby' }
  | { type: 'endSession' }
  | { type: 'newSession' }
  | { type: 'abortGame' }
  | { type: 'react'; emoji: string };

export type Result = { ok: true } | { ok: false; error: string };
const ok: Result = { ok: true };
const fail = (error: string): Result => ({ ok: false, error });

const HOST_ONLY = new Set<Command['type']>([
  'updateSettings',
  'startGame',
  'kick',
  'shuffleSeats',
  'resetScores',
  'forceStart',
  'skipTurn',
  'forceVote',
  'overrideGuess',
  'continue',
  'rematch',
  'toLobby',
  'endSession',
  'newSession',
  'abortGame',
]);

export function createRoomState(code: string, now: number, local = false): RoomState {
  return {
    code,
    createdAt: now,
    settings: structuredClone(DEFAULT_SETTINGS),
    players: [],
    departed: [],
    hostId: null,
    phase: 'lobby',
    gameNo: 0,
    startIndex: null,
    usedWords: [],
    game: null,
    result: null,
    kicked: {},
    tvCount: 0,
    local,
  };
}

export interface EngineDeps {
  words: WordBank;
  rng: Rng;
}

export class Engine {
  constructor(
    public state: RoomState,
    private deps: EngineDeps,
  ) {}

  // ---------------------------------------------------------------- queries

  player(id: PlayerId): Player | undefined {
    return this.state.players.find((p) => p.id === id);
  }

  isConnected(id: PlayerId): boolean {
    if (this.state.local) return true;
    return this.player(id)?.connected ?? false;
  }

  /** Participants still in the game (not ejected, not departed). */
  alive(game: Game = this.requireGame()): PlayerId[] {
    return game.order.filter((id) => !game.ghosts.includes(id) && !game.left.includes(id));
  }

  /** Alive participants who are connected; thresholds are computed against them. */
  eligible(game: Game = this.requireGame()): PlayerId[] {
    const alive = this.alive(game);
    const connected = alive.filter((id) => this.isConnected(id));
    return connected.length ? connected : alive;
  }

  isImposter(id: PlayerId): boolean {
    return this.state.game?.imposters.includes(id) ?? false;
  }

  isBanned(id: PlayerId): boolean {
    const until = this.state.kicked[id];
    if (until === undefined) return false;
    return this.state.gameNo < until || (this.state.gameNo === until && this.state.phase === 'game');
  }

  earlyVoteAvailable(): boolean {
    const g = this.state.game;
    return !!g && g.phase === 'turns' && g.roundsCompleted >= 1 && this.state.settings.earlyVote !== 'off';
  }

  private requireGame(): Game {
    if (!this.state.game) throw new Error('no game');
    return this.state.game;
  }

  // ------------------------------------------------------------- membership

  addPlayer(input: { id: PlayerId; name: string; emoji: string }, now: number): Result {
    const existing = this.player(input.id);
    if (existing) {
      existing.connected = true;
      this.onReconnect(existing.id, now);
      this.settle(now);
      return ok;
    }
    if (this.isBanned(input.id)) return fail('You were removed by the host. Try again after the next game.');
    if (this.state.players.length >= MAX_PLAYERS) return fail('This room is full (12 players).');
    const profile = this.validateProfile(input.id, input.name, input.emoji);
    if (!profile.ok) return profile;
    const back = this.state.departed.find((p) => p.id === input.id);
    this.state.departed = this.state.departed.filter((p) => p.id !== input.id);
    const player: Player = {
      id: input.id,
      name: tidy(input.name),
      emoji: input.emoji,
      connected: true,
      spectator: this.state.phase === 'game',
      score: back?.score ?? 0,
      stats: back?.stats ?? emptyStats(),
      joinedAt: now,
    };
    this.state.players.push(player);
    if (!this.state.hostId) this.state.hostId = player.id;
    return ok;
  }

  private validateProfile(id: PlayerId, rawName: string, emoji: string): Result {
    const name = tidy(rawName);
    if (!name) return fail('Pick a name.');
    if (name.length > NAME_MAX) return fail(`Names can be up to ${NAME_MAX} characters.`);
    if (!emoji || emoji.length > 16) return fail('Pick an emoji.');
    const others = this.state.players.filter((p) => p.id !== id);
    if (others.some((p) => p.emoji === emoji)) return fail('That emoji is taken.');
    if (others.some((p) => textKey(p.name) === textKey(name))) return fail('That name is taken.');
    return ok;
  }

  setConnected(id: PlayerId, connected: boolean, now: number): void {
    const p = this.player(id);
    if (!p || p.connected === connected) return;
    p.connected = connected;
    if (connected) this.onReconnect(id, now);
    else {
      const g = this.state.game;
      if (g?.turn?.playerId === id && g.turn.endsAt === null && !g.turn.done && g.turn.submittedAt === null) {
        g.turn.graceEndsAt = now + GRACE_MS;
      }
    }
    this.settle(now);
  }

  private onReconnect(id: PlayerId, now: number): void {
    const g = this.state.game;
    if (g?.turn?.playerId === id) g.turn.graceEndsAt = null;
    void now;
  }

  /** Player is gone for good (seat-hold expired, left, or kicked). Only then does the host role move on. */
  removePlayer(id: PlayerId, now: number, reason: 'left' | 'kicked' = 'left'): void {
    const idx = this.state.players.findIndex((p) => p.id === id);
    if (idx < 0) return;
    const [p] = this.state.players.splice(idx, 1);
    if (p && (p.score > 0 || p.stats.games > 0)) this.state.departed.push({ ...p, connected: false });
    if (reason === 'kicked') this.state.kicked[id] = this.state.phase === 'game' ? this.state.gameNo : this.state.gameNo + 1;
    if (this.state.hostId === id) this.migrateHost();

    const g = this.state.game;
    if (g && this.state.phase === 'game' && g.order.includes(id) && !g.left.includes(id)) {
      g.left.push(id);
      this.scrub(g, id, now);
      if (g.turn?.playerId === id) this.finishTurn(now, 'missed', null);
      if (g.phase === 'lastChance' && g.lastChance?.imposterId === id && g.lastChance.result === null) {
        this.endGame(now, 'caught');
        return;
      }
      if (this.state.phase === 'game') this.checkRemaining(now);
    }
    this.settle(now);
  }

  private scrub(g: Game, id: PlayerId, now: number): void {
    const drop = (list: PlayerId[]) => list.filter((x) => x !== id);
    g.wantVote = drop(g.wantVote);
    g.revealReady = drop(g.revealReady);
    g.typing = drop(g.typing);
    if (g.petition) {
      g.petition.agree = drop(g.petition.agree);
      g.petition.disagree = drop(g.petition.disagree);
      if (g.petition.callerId === id) this.failPetition(now);
    }
    if (g.discussion) g.discussion.ready = drop(g.discussion.ready);
    if (g.vote) {
      delete g.vote.votes[id];
      g.vote.locked = drop(g.vote.locked);
      g.vote.candidates = drop(g.vote.candidates);
      for (const [voter, target] of Object.entries(g.vote.votes)) if (target === id) delete g.vote.votes[voter];
    }
  }

  /** After someone leaves mid-game: imposters fled, or imposters reached parity. */
  private checkRemaining(now: number): void {
    const g = this.requireGame();
    if (g.phase === 'voteReveal' || g.phase === 'lastChance') return;
    const alive = this.alive(g);
    const aliveImposters = alive.filter((id) => g.imposters.includes(id)).length;
    const aliveCrew = alive.length - aliveImposters;
    if (g.imposters.length > 0 && aliveImposters === 0) this.endGame(now, 'fled');
    else if (g.imposters.length > 0 && aliveImposters >= aliveCrew) this.endGame(now, 'parity');
    else if (alive.length < 2) this.endGame(now, g.imposters.length ? 'parity' : 'zero-innocent');
  }

  private migrateHost(): void {
    const candidates = [...this.state.players].sort((a, b) => Number(a.spectator) - Number(b.spectator));
    const next = candidates.find((p) => p.connected) ?? candidates[0];
    this.state.hostId = next?.id ?? null;
  }

  // --------------------------------------------------------------- commands

  apply(actor: PlayerId, cmd: Command, now: number): Result {
    if (!this.state.local) {
      if (!this.player(actor)) return fail('You are not in this room.');
      if (HOST_ONLY.has(cmd.type) && this.state.hostId !== actor) return fail('Only the host can do that.');
    }
    const res = this.dispatch(actor, cmd, now);
    if (res.ok) this.settle(now);
    return res;
  }

  private dispatch(actor: PlayerId, cmd: Command, now: number): Result {
    const s = this.state;
    switch (cmd.type) {
      case 'updateProfile': {
        if (s.phase === 'game' && !this.player(actor)?.spectator) return fail('You can change your profile between games.');
        const v = this.validateProfile(actor, cmd.name, cmd.emoji);
        if (!v.ok) return v;
        const p = this.player(actor);
        if (!p) return fail('Unknown player.');
        p.name = tidy(cmd.name);
        p.emoji = cmd.emoji;
        return ok;
      }
      case 'updateSettings':
        return this.updateSettings(cmd.patch);
      case 'startGame':
      case 'rematch':
        return this.startGame(now);
      case 'kick': {
        if (cmd.playerId === actor && !s.local) return fail("You can't kick yourself.");
        if (!this.player(cmd.playerId)) return fail('Unknown player.');
        this.removePlayer(cmd.playerId, now, 'kicked');
        return ok;
      }
      case 'shuffleSeats': {
        if (s.phase === 'game') return fail('Seats can be shuffled between games.');
        s.players = shuffle(this.deps.rng, s.players);
        return ok;
      }
      case 'resetScores': {
        for (const p of s.players) {
          p.score = 0;
          p.stats = emptyStats();
        }
        s.departed = [];
        if (s.phase === 'final') s.phase = 'lobby';
        return ok;
      }
      case 'toLobby': {
        if (s.phase === 'game') return fail('Finish the game first.');
        s.phase = 'lobby';
        return ok;
      }
      case 'endSession': {
        if (s.phase === 'game') return fail('Finish the game first.');
        s.phase = 'final';
        return ok;
      }
      case 'newSession': {
        for (const p of s.players) {
          p.score = 0;
          p.stats = emptyStats();
        }
        s.departed = [];
        s.result = null;
        s.phase = 'lobby';
        return ok;
      }
      case 'abortGame': {
        if (s.phase !== 'game') return fail('No game is running.');
        s.game = null;
        s.phase = 'lobby';
        return ok;
      }
      case 'react': {
        const g = s.game;
        if (g && s.phase === 'game') g.reactions[actor] = (g.reactions[actor] ?? 0) + 1;
        return ok;
      }
      default:
        return this.dispatchGame(actor, cmd, now);
    }
  }

  private dispatchGame(actor: PlayerId, cmd: Command, now: number): Result {
    const g = this.state.game;
    if (!g || this.state.phase !== 'game') return fail('No game is running.');
    const alive = this.alive(g);
    const isAlive = alive.includes(actor);
    switch (cmd.type) {
      case 'revealReady': {
        if (g.phase !== 'reveal') return fail('Too late.');
        if (!g.order.includes(actor)) return fail('You are watching this game.');
        if (!g.revealReady.includes(actor)) g.revealReady.push(actor);
        return ok;
      }
      case 'forceStart': {
        if (g.phase !== 'reveal') return fail('Already started.');
        this.startTurns(now);
        return ok;
      }
      case 'draft': {
        const t = g.turn;
        if (g.phase !== 'turns' || !t || t.playerId !== actor || t.submittedAt !== null) return ok;
        const text = cmd.text.slice(0, 60);
        g.drafts[actor] = text;
        g.typing = text.trim() ? [actor] : [];
        return ok;
      }
      case 'submitClue': {
        const t = g.turn;
        if (this.state.settings.clueMode !== 'typed') return fail('Clues are spoken this game.');
        if (g.phase !== 'turns' || !t || t.playerId !== actor) return fail("It's not your turn.");
        if (t.submittedAt !== null) return fail('Already locked in.');
        const check = checkClue(cmd.text, this.state.settings.clueMaxWords, this.secretFor(actor));
        if (!check.ok) return fail(CLUE_ERRORS[check.reason](this.state.settings.clueMaxWords));
        t.pending = check.text;
        t.submittedAt = now;
        g.typing = [];
        return ok;
      }
      case 'doneSpeaking': {
        const t = g.turn;
        if (g.phase !== 'turns' || !t || (t.playerId !== actor && !this.state.local)) return fail("It's not your turn.");
        if (t.done) return ok;
        t.done = true;
        t.submittedAt = now;
        return ok;
      }
      case 'skipTurn': {
        if (g.phase !== 'turns' || !g.turn) return fail('No turn to skip.');
        if (g.petition) return fail('Wait for the vote call to finish.');
        this.finishTurn(now, 'missed', null);
        return ok;
      }
      case 'toggleWantVote': {
        if (!this.earlyVoteAvailable()) return fail('Early voting opens after the first round.');
        if (!this.state.local && this.state.settings.earlyVote !== 'counter') return fail('Use the call-a-vote button.');
        if (!isAlive) return fail('Ghosts cannot vote.');
        g.wantVote = g.wantVote.includes(actor) ? g.wantVote.filter((x) => x !== actor) : [...g.wantVote, actor];
        return ok;
      }
      case 'callVote': {
        if (!this.earlyVoteAvailable()) return fail('Early voting opens after the first round.');
        if (this.state.settings.earlyVote !== 'petition') return fail('Tap the vote counter instead.');
        if (!isAlive) return fail('Ghosts cannot vote.');
        if (g.petition) return fail('A vote call is already running.');
        if (g.calledThisRound.includes(actor)) return fail('You can call again next round.');
        g.petition = { callerId: actor, startedAt: now, endsAt: now + PETITION_MS, agree: [actor], disagree: [] };
        g.pausedAt = now;
        return ok;
      }
      case 'respondPetition': {
        const p = g.petition;
        if (!p) return fail('No vote call is running.');
        if (!isAlive) return fail('Ghosts cannot vote.');
        if (actor === p.callerId) return ok;
        p.agree = p.agree.filter((x) => x !== actor);
        p.disagree = p.disagree.filter((x) => x !== actor);
        (cmd.agree ? p.agree : p.disagree).push(actor);
        return ok;
      }
      case 'toggleReady': {
        if (g.phase !== 'discussion' || !g.discussion) return fail('Not discussing right now.');
        if (!isAlive) return fail('Ghosts cannot vote.');
        const r = g.discussion.ready;
        g.discussion.ready = r.includes(actor) ? r.filter((x) => x !== actor) : [...r, actor];
        return ok;
      }
      case 'forceVote': {
        if (g.phase !== 'turns' && g.phase !== 'discussion') return fail('Not discussing right now.');
        if (g.phase === 'turns') this.startDiscussion(now, null);
        if (g.phase === 'discussion') this.startVoting(now, this.alive(g), false, this.noneAllowed(g));
        return ok;
      }
      case 'castVote': {
        const v = g.vote;
        if (g.phase !== 'voting' || !v) return fail('Voting is closed.');
        if (!isAlive) return fail('Ghosts cannot vote.');
        if (v.locked.includes(actor)) return fail('Your vote is locked.');
        if (cmd.target === actor) return fail("You can't vote for yourself.");
        const valid = v.candidates.includes(cmd.target) || (cmd.target === NONE_VOTE && v.includeNone);
        if (!valid) return fail('Pick one of the suspects.');
        v.votes[actor] = cmd.target;
        return ok;
      }
      case 'lockVote': {
        const v = g.vote;
        if (g.phase !== 'voting' || !v) return fail('Voting is closed.');
        if (!v.votes[actor]) return fail('Pick someone first.');
        if (!v.locked.includes(actor)) v.locked.push(actor);
        return ok;
      }
      case 'openVote': {
        if (!this.state.local) return fail('Open voting is for pass-and-play.');
        if (g.phase === 'discussion') this.startVoting(now, this.alive(g), false, this.noneAllowed(g));
        const v = g.vote;
        if (g.phase !== 'voting' || !v) return fail('Voting is closed.');
        const valid = v.candidates.includes(cmd.target) || (cmd.target === NONE_VOTE && v.includeNone);
        if (!valid) return fail('Pick one of the suspects.');
        this.resolveVote(now, { [cmd.target]: 1 }, {}, true);
        return ok;
      }
      case 'submitGuess': {
        const lc = g.lastChance;
        if (g.phase !== 'lastChance' || !lc) return fail('No guess right now.');
        if (lc.imposterId !== actor && !this.state.local) return fail('Only the caught imposter guesses.');
        if (lc.result !== null || lc.guess !== null) return fail('Already guessed.');
        const guess = tidy(cmd.guess).slice(0, 40);
        if (!guess) return fail('Type a guess.');
        if (lc.mode === 'choice') {
          if (!lc.options?.includes(guess)) return fail('Pick one of the options.');
          lc.guess = guess;
          this.setGuessResult(now, textKey(guess) === textKey(g.word), RESULT_HOLD_MS);
        } else {
          lc.guess = guess;
          if (this.state.settings.clueMode === 'typed' && !this.state.local) {
            this.setGuessResult(now, judgeGuess(guess, g.word), FREE_GUESS_HOLD_MS);
          }
        }
        return ok;
      }
      case 'judgeGuess': {
        const lc = g.lastChance;
        if (g.phase !== 'lastChance' || !lc) return fail('No guess right now.');
        if (lc.result !== null) return ok;
        if (this.state.local) {
          this.setGuessResult(now, cmd.correct, RESULT_HOLD_MS);
          return ok;
        }
        if (!lc.judging) return fail('This guess is judged automatically.');
        if (g.imposters.includes(actor) || !g.order.includes(actor)) return fail('Only the crew judges.');
        lc.judging.yes = lc.judging.yes.filter((x) => x !== actor);
        lc.judging.no = lc.judging.no.filter((x) => x !== actor);
        (cmd.correct ? lc.judging.yes : lc.judging.no).push(actor);
        return ok;
      }
      case 'overrideGuess': {
        const lc = g.lastChance;
        if (g.phase !== 'lastChance' || !lc || lc.result === null) return fail('Nothing to override.');
        this.setGuessResult(now, cmd.correct, RESULT_HOLD_MS);
        return ok;
      }
      case 'continue': {
        const lc = g.lastChance;
        if (g.phase === 'lastChance' && lc && lc.result !== null) {
          this.endGame(now, lc.result ? 'guessed' : 'caught');
          return ok;
        }
        if (g.phase === 'voteReveal' && g.reveal) {
          g.reveal.endsAt = now;
          return ok;
        }
        return fail('Nothing to skip.');
      }
      default:
        return fail('Unknown command.');
    }
  }

  private updateSettings(patch: SettingsPatch): Result {
    const s = this.state;
    if (s.phase === 'game') return fail('Settings can be changed between games.');
    const next: Settings = { ...s.settings, ...patch };
    if (patch.preset === undefined) next.preset = 'custom';
    const known = new Set<string>([...CATEGORY_IDS, CUSTOM_CATEGORY]);
    next.categories = [...new Set(next.categories.filter((c) => known.has(c)))];
    next.difficulties = [...new Set(next.difficulties)];
    if (s.local) next.clueMode = 'spoken';
    s.settings = next;
    return ok;
  }

  // ------------------------------------------------------------- game flow

  private secretFor(id: PlayerId): string | null {
    const g = this.state.game;
    if (!g) return null;
    if (!g.imposters.includes(id)) return g.word;
    return g.undercover ? g.decoy : null;
  }

  private noneAllowed(g: Game): boolean {
    return g.chaos && this.state.settings.chaosAllowZero;
  }

  startGame(now: number): Result {
    const s = this.state;
    if (s.phase === 'game') return fail('A game is already running.');
    const settings = s.settings;
    const hasCategory = settings.categories.some((c) => c !== CUSTOM_CATEGORY);
    const hasCustom = settings.categories.includes(CUSTOM_CATEGORY) && settings.customWords.length > 0;
    if (!hasCategory && !hasCustom) return fail('Pick at least one category or add custom words.');
    for (const p of s.players) if (p.spectator) p.spectator = false;
    const seats = s.players.filter((p) => this.isConnected(p.id)).map((p) => p.id);
    if (seats.length < MIN_PLAYERS) return fail(`You need at least ${MIN_PLAYERS} players.`);

    s.gameNo += 1;
    for (const [id, until] of Object.entries(s.kicked)) if (until < s.gameNo) delete s.kicked[id];
    const rng = this.deps.rng;
    s.startIndex = s.startIndex === null ? randomInt(rng, seats.length) : s.startIndex + 1;
    let order = rotate(seats, s.startIndex % seats.length);

    const cap = maxImpostersFor(seats.length);
    const count = settings.chaos
      ? (settings.chaosAllowZero ? 0 : 1) + randomInt(rng, cap + 1 - (settings.chaosAllowZero ? 0 : 1))
      : Math.min(settings.imposterCount, cap);
    const imposters = shuffle(rng, order).slice(0, count);
    if (!settings.imposterCanStart && imposters.length < order.length) {
      let guard = 0;
      while (imposters.includes(order[0] as PlayerId) && guard++ < order.length) order = rotate(order, 1);
    }

    const chosen = chooseWord(this.deps.words, settings, new Set(s.usedWords), rng);
    s.usedWords.push(chosen.key);

    s.game = {
      id: s.gameNo,
      categoryId: chosen.categoryId,
      categoryName: chosen.categoryName,
      wordKey: chosen.key,
      word: chosen.word,
      hint: chosen.hint,
      decoy: chosen.decoy,
      definition: chosen.definition,
      decoyDefinition: chosen.decoyDefinition,
      undercover: settings.gameMode === 'undercover',
      chaos: settings.chaos,
      imposters,
      order,
      ghosts: [],
      left: [],
      phase: 'reveal',
      startedAt: now,
      cycle: 0,
      round: 1,
      roundsThisCycle: settings.rounds,
      roundsCompleted: 0,
      turnIdx: 0,
      turn: null,
      clues: [],
      drafts: {},
      typing: [],
      revealReady: [],
      wantVote: [],
      petition: null,
      calledThisRound: [],
      pausedAt: null,
      discussion: null,
      vote: null,
      voteCalledBy: null,
      history: [],
      reveal: null,
      lastChance: null,
      firstPlayer: order[0] as PlayerId,
      timedOut: [],
      typedMs: {},
      spokenTurns: {},
      reactions: {},
    };
    s.phase = 'game';
    s.result = null;
    return ok;
  }

  private startTurns(now: number): void {
    const g = this.requireGame();
    g.phase = 'turns';
    g.round = 1;
    g.turnIdx = 0;
    this.beginTurn(now);
  }

  private beginTurn(now: number): void {
    const g = this.requireGame();
    const settings = this.state.settings;
    while (g.turnIdx < g.order.length) {
      const id = g.order[g.turnIdx] as PlayerId;
      if (!g.ghosts.includes(id) && !g.left.includes(id)) {
        const limit = settings.turnLimitSec * 1000;
        g.turn = {
          playerId: id,
          startedAt: now,
          minEndsAt: now + settings.minTurnSec * 1000,
          endsAt: limit ? now + limit : null,
          submittedAt: null,
          pending: null,
          done: false,
          graceEndsAt: !limit && !this.isConnected(id) ? now + GRACE_MS : null,
        };
        g.drafts[id] = '';
        g.typing = [];
        return;
      }
      g.turnIdx += 1;
    }
    this.endRound(now);
  }

  private finishTurn(now: number, kind: Clue['kind'], text: string | null): void {
    const g = this.requireGame();
    const t = g.turn;
    if (!t) return;
    g.clues.push({ playerId: t.playerId, cycle: g.cycle, round: g.round, text, kind, at: now });
    if (kind === 'typed' && t.submittedAt !== null) {
      g.typedMs[t.playerId] = [...(g.typedMs[t.playerId] ?? []), t.submittedAt - t.startedAt];
    }
    if (kind === 'spoken') g.spokenTurns[t.playerId] = (g.spokenTurns[t.playerId] ?? 0) + 1;
    g.turn = null;
    g.typing = [];
    delete g.drafts[t.playerId];
    g.turnIdx += 1;
    this.beginTurn(now);
  }

  private endRound(now: number): void {
    const g = this.requireGame();
    g.turn = null;
    g.roundsCompleted += 1;
    g.round += 1;
    g.calledThisRound = [];
    if (g.round > g.roundsThisCycle) {
      this.startDiscussion(now, null);
      return;
    }
    g.turnIdx = 0;
    this.beginTurn(now);
  }

  /** Flush the in-progress turn when play is interrupted by an early vote. */
  private flushTurn(now: number): void {
    const g = this.requireGame();
    const t = g.turn;
    if (!t) return;
    if (t.pending) g.clues.push({ playerId: t.playerId, cycle: g.cycle, round: g.round, text: t.pending, kind: 'typed', at: now });
    else if (t.done) g.clues.push({ playerId: t.playerId, cycle: g.cycle, round: g.round, text: null, kind: 'spoken', at: now });
    g.turn = null;
    g.typing = [];
  }

  private startDiscussion(now: number, calledBy: PlayerId | null): void {
    const g = this.requireGame();
    this.flushTurn(now);
    g.petition = null;
    g.pausedAt = null;
    g.wantVote = [];
    g.voteCalledBy = calledBy;
    const sec = this.state.settings.discussionSec;
    if (sec === SKIP_DISCUSSION) {
      this.startVoting(now, this.alive(g), false, this.noneAllowed(g));
      return;
    }
    g.phase = 'discussion';
    g.discussion = { endsAt: sec ? now + sec * 1000 : null, ready: [] };
  }

  private startVoting(now: number, candidates: PlayerId[], runoff: boolean, includeNone: boolean): void {
    const g = this.requireGame();
    g.phase = 'voting';
    g.discussion = null;
    g.vote = {
      candidates,
      includeNone,
      votes: {},
      locked: [],
      endsAt: now + this.state.settings.voteSec * 1000,
      runoff,
      startedAt: now,
    };
  }

  private closeVote(now: number): void {
    const g = this.requireGame();
    const v = g.vote;
    if (!v) return;
    const alive = new Set(this.alive(g));
    const votes: Record<PlayerId, string> = {};
    const tally: Record<string, number> = {};
    for (const [voter, target] of Object.entries(v.votes)) {
      if (!alive.has(voter)) continue;
      votes[voter] = target;
      tally[target] = (tally[target] ?? 0) + 1;
    }
    this.resolveVote(now, tally, votes, false);
  }

  private resolveVote(now: number, tally: Record<string, number>, votes: Record<PlayerId, string>, open: boolean): void {
    const g = this.requireGame();
    const v = g.vote;
    const runoff = v?.runoff ?? false;
    const candidates = v?.candidates ?? this.alive(g);
    const top = Math.max(0, ...Object.values(tally));
    let leaders = top > 0 ? Object.keys(tally).filter((k) => tally[k] === top) : [...candidates];
    if (top === 0 && v?.includeNone) leaders = [...leaders, NONE_VOTE];

    const record: VoteRecord = {
      cycle: g.cycle,
      runoff,
      open,
      candidates: [...candidates],
      votes,
      tally,
      ejected: null,
      noneWon: false,
      wasImposter: null,
      tie: leaders.length !== 1,
      calledBy: g.voteCalledBy,
    };

    let next: PendingAfterReveal;
    if (leaders.length !== 1) {
      next = runoff
        ? { kind: 'over', outcome: 'tie' }
        : {
            kind: 'runoff',
            runoffCandidates: leaders.filter((l) => l !== NONE_VOTE),
            runoffIncludeNone: leaders.includes(NONE_VOTE),
          };
    } else if (leaders[0] === NONE_VOTE) {
      record.noneWon = true;
      next = { kind: 'over', outcome: g.imposters.length === 0 ? 'none-correct' : 'none-wrong' };
    } else {
      const ejected = leaders[0] as PlayerId;
      record.ejected = ejected;
      record.wasImposter = g.imposters.includes(ejected);
      g.ghosts.push(ejected);
      next = this.afterEjection(ejected, record.wasImposter);
    }

    g.history.push(record);
    g.vote = null;
    g.wantVote = [];
    g.phase = 'voteReveal';
    g.reveal = { record, endsAt: now + voteRevealDuration(record), next };
    const runoffOptions = (next.runoffCandidates?.length ?? 0) + (next.runoffIncludeNone ? 1 : 0);
    if (next.kind === 'runoff' && runoffOptions < 2) g.reveal.next = { kind: 'over', outcome: 'tie' };
  }

  private afterEjection(ejected: PlayerId, wasImposter: boolean): PendingAfterReveal {
    const g = this.requireGame();
    const alive = this.alive(g);
    const aliveImposters = alive.filter((id) => g.imposters.includes(id)).length;
    const aliveCrew = alive.length - aliveImposters;
    if (wasImposter) {
      if (aliveImposters === 0) {
        return this.state.settings.lastChance === 'off' ? { kind: 'over', outcome: 'caught' } : { kind: 'lastChance', lastImposter: ejected };
      }
      return aliveImposters >= aliveCrew ? { kind: 'over', outcome: 'parity' } : { kind: 'continue' };
    }
    if (g.imposters.length === 0) return { kind: 'over', outcome: 'zero-innocent' };
    const elimination = g.imposters.length > 1 || this.state.settings.continueAfterWrongEject;
    if (!elimination) return { kind: 'over', outcome: 'wrong-eject' };
    return aliveImposters >= aliveCrew ? { kind: 'over', outcome: 'parity' } : { kind: 'continue' };
  }

  private afterReveal(now: number): void {
    const g = this.requireGame();
    const next = g.reveal?.next;
    g.reveal = null;
    if (!next) return;
    switch (next.kind) {
      case 'continue':
        g.phase = 'turns';
        g.cycle += 1;
        g.round = 1;
        g.roundsThisCycle = 1;
        g.turnIdx = 0;
        g.calledThisRound = [];
        g.voteCalledBy = null;
        this.beginTurn(now);
        return;
      case 'runoff':
        this.startVoting(now, next.runoffCandidates ?? [], true, !!next.runoffIncludeNone);
        return;
      case 'lastChance':
        this.startLastChance(now, next.lastImposter as PlayerId);
        return;
      case 'over':
        this.endGame(now, next.outcome as Outcome);
        return;
    }
  }

  private startLastChance(now: number, imposterId: PlayerId): void {
    const g = this.requireGame();
    const settings = this.state.settings;
    const mode = settings.lastChance === 'free' ? 'free' : 'choice';
    const chosen = {
      key: g.wordKey,
      categoryId: g.categoryId,
      categoryName: g.categoryName,
      word: g.word,
      hint: g.hint,
      decoy: g.decoy,
      definition: g.definition ?? null,
      decoyDefinition: g.decoyDefinition ?? null,
    };
    g.phase = 'lastChance';
    g.lastChance = {
      imposterId,
      mode,
      options: mode === 'choice' ? guessOptions(this.deps.words, settings, chosen, this.deps.rng) : null,
      startedAt: now,
      endsAt: now + LAST_CHANCE_MS,
      guess: null,
      judging: mode === 'free' && settings.clueMode === 'spoken' && !this.state.local ? { yes: [], no: [] } : null,
      result: null,
      holdUntil: null,
    };
  }

  private setGuessResult(now: number, correct: boolean, hold: number): void {
    const lc = this.requireGame().lastChance;
    if (!lc) return;
    lc.result = correct;
    lc.holdUntil = now + hold;
  }

  private failPetition(now: number, resume = true): void {
    const g = this.requireGame();
    const p = g.petition;
    if (!p) return;
    if (!g.calledThisRound.includes(p.callerId)) g.calledThisRound.push(p.callerId);
    g.petition = null;
    if (resume) this.resume(now);
    else g.pausedAt = null;
  }

  private resume(now: number): void {
    const g = this.requireGame();
    if (g.pausedAt === null) return;
    const delta = now - g.pausedAt;
    g.pausedAt = null;
    const t = g.turn;
    if (!t) return;
    t.startedAt += delta;
    t.minEndsAt += delta;
    if (t.endsAt !== null) t.endsAt += delta;
    if (t.graceEndsAt !== null) t.graceEndsAt += delta;
  }

  // ---------------------------------------------------------- time + checks

  /** Applies every transition that is due at `now` (deadlines and thresholds). */
  settle(now: number): void {
    for (let i = 0; i < 50; i++) if (!this.step(now)) return;
  }

  tick(now: number): void {
    this.settle(now);
  }

  private step(now: number): boolean {
    const s = this.state;
    const g = s.game;
    if (!g || s.phase !== 'game') return false;
    const settings = s.settings;
    switch (g.phase) {
      case 'reveal': {
        const eligible = this.eligible(g);
        if (eligible.every((id) => g.revealReady.includes(id))) {
          this.startTurns(now);
          return true;
        }
        return false;
      }
      case 'turns': {
        if (g.petition) {
          const p = g.petition;
          const eligible = this.eligible(g);
          const agree = p.agree.filter((id) => eligible.includes(id)).length;
          const disagree = p.disagree.filter((id) => eligible.includes(id)).length;
          const needed = thresholdNeeded(settings.earlyVoteThreshold, eligible.length);
          if (agree >= needed) {
            this.startDiscussion(now, p.callerId);
            return true;
          }
          if (disagree > eligible.length - needed || now >= p.endsAt) {
            this.failPetition(now);
            return true;
          }
          return false;
        }
        if (this.earlyVoteAvailable() && g.wantVote.length) {
          const eligible = this.eligible(g);
          const want = g.wantVote.filter((id) => eligible.includes(id)).length;
          const threshold = s.local ? 'anyone' : settings.earlyVoteThreshold;
          if (want >= thresholdNeeded(threshold, eligible.length)) {
            this.startDiscussion(now, g.wantVote[0] ?? null);
            return true;
          }
        }
        const t = g.turn;
        if (!t) return false;
        if (t.submittedAt !== null && now >= Math.max(t.minEndsAt, t.submittedAt)) {
          if (settings.clueMode === 'typed' && t.pending) this.finishTurn(now, 'typed', t.pending);
          else this.finishTurn(now, settings.clueMode === 'spoken' ? 'spoken' : 'missed', null);
          return true;
        }
        if (t.endsAt !== null && now >= t.endsAt && t.submittedAt === null) {
          g.timedOut.push(t.playerId);
          if (settings.clueMode === 'spoken') {
            this.finishTurn(now, 'spoken', null);
            return true;
          }
          const draft = g.drafts[t.playerId] ?? '';
          const check = checkClue(draft, settings.clueMaxWords, this.secretFor(t.playerId));
          if (check.ok) {
            t.pending = check.text;
            t.submittedAt = now;
            this.finishTurn(now, 'typed', check.text);
          } else this.finishTurn(now, 'missed', null);
          return true;
        }
        if (t.graceEndsAt !== null && now >= t.graceEndsAt && t.submittedAt === null) {
          this.finishTurn(now, 'missed', null);
          return true;
        }
        return false;
      }
      case 'discussion': {
        const d = g.discussion;
        if (!d) return false;
        const eligible = this.eligible(g);
        if ((d.endsAt !== null && now >= d.endsAt) || eligible.every((id) => d.ready.includes(id))) {
          this.startVoting(now, this.alive(g), false, this.noneAllowed(g));
          return true;
        }
        return false;
      }
      case 'voting': {
        const v = g.vote;
        if (!v) return false;
        if (s.local) {
          const voters = this.alive(g);
          if (voters.every((id) => v.locked.includes(id)) || now >= v.endsAt) {
            this.closeVote(now);
            return true;
          }
          return false;
        }
        const eligible = this.eligible(g);
        if (now >= v.endsAt || eligible.every((id) => v.locked.includes(id))) {
          this.closeVote(now);
          return true;
        }
        return false;
      }
      case 'voteReveal': {
        if (g.reveal && now >= g.reveal.endsAt) {
          this.afterReveal(now);
          return true;
        }
        return false;
      }
      case 'lastChance': {
        const lc = g.lastChance;
        if (!lc) return false;
        if (lc.result === null && lc.judging) {
          const judges = this.crewJudges(g);
          const voted = new Set([...lc.judging.yes, ...lc.judging.no]);
          if (judges.length && judges.every((id) => voted.has(id))) {
            this.setGuessResult(now, lc.judging.yes.length > lc.judging.no.length, RESULT_HOLD_MS);
            return true;
          }
        }
        if (lc.result === null && now >= lc.endsAt) {
          const correct = lc.judging ? lc.judging.yes.length > lc.judging.no.length : false;
          this.setGuessResult(now, correct, RESULT_HOLD_MS);
          return true;
        }
        if (lc.result !== null && lc.holdUntil !== null && now >= lc.holdUntil) {
          this.endGame(now, lc.result ? 'guessed' : 'caught');
          return true;
        }
        return false;
      }
    }
  }

  private crewJudges(g: Game): PlayerId[] {
    return g.order.filter((id) => !g.imposters.includes(id) && !g.left.includes(id) && this.isConnected(id));
  }

  /** Earliest timestamp at which `tick` has something to do. */
  nextDeadline(): number | null {
    const g = this.state.game;
    if (!g || this.state.phase !== 'game') return null;
    const times: (number | null | undefined)[] = [];
    switch (g.phase) {
      case 'turns': {
        if (g.petition) {
          times.push(g.petition.endsAt);
          break;
        }
        const t = g.turn;
        if (t) {
          if (t.submittedAt !== null) times.push(Math.max(t.minEndsAt, t.submittedAt));
          else times.push(t.endsAt, t.graceEndsAt);
        }
        break;
      }
      case 'discussion':
        times.push(g.discussion?.endsAt);
        break;
      case 'voting':
        times.push(g.vote?.endsAt);
        break;
      case 'voteReveal':
        times.push(g.reveal?.endsAt);
        break;
      case 'lastChance':
        times.push(g.lastChance?.result === null ? g.lastChance.endsAt : g.lastChance?.holdUntil);
        break;
      default:
        break;
    }
    const valid = times.filter((t): t is number => typeof t === 'number');
    return valid.length ? Math.min(...valid) : null;
  }

  // -------------------------------------------------------------- end game

  private endGame(now: number, outcome: Outcome): void {
    const s = this.state;
    const g = this.requireGame();
    const winner = winnerOf(outcome);
    const participants = g.order.filter((id) => !g.left.includes(id));
    const imposters = new Set(g.imposters);
    const points: Record<PlayerId, number> = Object.fromEntries(participants.map((id) => [id, 0]));
    const add = (id: PlayerId, n: number) => {
      if (id in points) points[id] = (points[id] ?? 0) + n;
    };

    if (winner === 'imposters') {
      for (const id of g.imposters) {
        if (outcome === 'guessed') add(id, 2);
        else add(id, g.ghosts.includes(id) ? 1 : 3);
      }
    }
    if (winner === 'crew') {
      for (const id of participants) if (!imposters.has(id)) add(id, 1);
      for (const rec of g.history) {
        if (rec.open) continue;
        for (const [voter, target] of Object.entries(rec.votes)) {
          if (!imposters.has(voter) && imposters.has(target)) add(voter, 1);
        }
      }
    }
    if (outcome === 'none-correct') {
      const deciding = g.history.at(-1);
      for (const [voter, target] of Object.entries(deciding?.votes ?? {})) if (target === NONE_VOTE) add(voter, 2);
    }
    // Imposters who slipped through a vote without a single vote against them.
    for (const rec of g.history) {
      if (rec.open || Object.keys(rec.votes).length === 0) continue;
      for (const id of g.imposters) if (rec.candidates.includes(id) && !(rec.tally[id] ?? 0)) add(id, 1);
    }

    const totalsBefore: Record<PlayerId, number> = {};
    for (const p of s.players) totalsBefore[p.id] = p.score;
    for (const p of s.players) {
      const pts = points[p.id];
      if (pts !== undefined) p.score += pts;
    }

    // Session stats feeding the podium awards.
    for (const p of s.players) {
      if (!g.order.includes(p.id)) continue;
      const st = p.stats;
      st.games += 1;
      if (winner === 'imposters' && imposters.has(p.id)) st.imposterWins += 1;
      const typed = g.typedMs[p.id] ?? [];
      st.typedClues += typed.length;
      st.typedClueMs += typed.reduce((a, b) => a + b, 0);
      st.reactions += g.reactions[p.id] ?? 0;
    }
    for (const rec of g.history) {
      if (rec.open) continue;
      const correctVoters: PlayerId[] = [];
      for (const [voter, target] of Object.entries(rec.votes)) {
        if (imposters.has(target)) {
          correctVoters.push(voter);
          const vp = this.player(voter);
          if (vp) vp.stats.correctVotes += 1;
        } else if (target !== NONE_VOTE) {
          const tp = this.player(target);
          if (tp) tp.stats.suspicion += 1;
        }
      }
      if (correctVoters.length === 1) {
        const lone = this.player(correctVoters[0] as PlayerId);
        if (lone) lone.stats.loneWolf += 1;
      }
    }

    const summaries: Record<PlayerId, PlayerGameSummary> = {};
    for (const id of participants) summaries[id] = this.summarize(g, id, winner, outcome);

    const lc = g.lastChance;
    const result: GameResult = {
      gameId: g.id,
      winner,
      outcome,
      word: g.word,
      definition: this.state.settings.showDefinition ? (g.definition ?? null) : null,
      decoy: g.decoy,
      undercover: g.undercover,
      categoryId: g.categoryId,
      categoryName: g.categoryName,
      imposters: g.imposters,
      order: g.order,
      history: g.history,
      clues: g.clues,
      guess: lc ? { imposterId: lc.imposterId, guess: lc.guess, correct: !!lc.result } : null,
      points,
      totalsBefore,
      summaries,
      endedAt: now,
    };
    s.result = result;
    s.game = null;
    s.phase = 'results';
  }

  private summarize(g: Game, id: PlayerId, winner: Winner, outcome: Outcome): PlayerGameSummary {
    const imposters = new Set(g.imposters);
    const role = imposters.has(id) ? 'imposter' : 'crew';
    const won = (winner === 'crew' && role === 'crew') || (winner === 'imposters' && role === 'imposter');
    let votesAgainst = 0;
    let puppetMaster = false;
    let hiveMind = false;
    let calledItRight = false;
    let caughtImposter = false;
    let votesForInnocent = 0;
    for (const rec of g.history) {
      votesAgainst += rec.tally[id] ?? 0;
      const voters = Object.keys(rec.votes);
      const unanimous = rec.ejected !== null && voters.length >= 2 && voters.every((v) => rec.votes[v] === rec.ejected);
      if (unanimous && rec.wasImposter === false && role === 'imposter') puppetMaster = true;
      if (unanimous && rec.wasImposter && role === 'crew' && rec.votes[id] === rec.ejected) hiveMind = true;
      if (rec.calledBy === id && rec.wasImposter) calledItRight = true;
      const mine = rec.votes[id];
      if (mine && rec.wasImposter && mine === rec.ejected && role === 'crew') caughtImposter = true;
      if (mine && mine !== NONE_VOTE && !imposters.has(mine)) votesForInnocent += 1;
    }
    const typed = g.typedMs[id] ?? [];
    const deciding = g.history.at(-1);
    return {
      role,
      won,
      undercover: g.undercover,
      chaos: g.chaos,
      imposterTeamSize: g.imposters.length,
      votesAgainst,
      guessedWord: outcome === 'guessed' && g.lastChance?.imposterId === id,
      wentFirst: g.firstPlayer === id,
      ejected: g.ghosts.includes(id),
      puppetMaster,
      hiveMind,
      calledItRight,
      correctNone: outcome === 'none-correct' && deciding?.votes[id] === NONE_VOTE,
      caughtImposter,
      votesForInnocent,
      fastestTypedMs: typed.length ? Math.min(...typed) : null,
      timedOut: g.timedOut.includes(id),
      spokenTurns: g.spokenTurns[id] ?? 0,
      reactions: g.reactions[id] ?? 0,
      hostedPlayers: this.state.hostId === id ? g.order.length : null,
      gamesInRoom: this.state.gameNo,
      tvConnected: this.state.tvCount > 0,
      categoryId: g.categoryId,
    };
  }
}

export function winnerOf(outcome: Outcome): Winner {
  switch (outcome) {
    case 'caught':
    case 'fled':
    case 'none-correct':
      return 'crew';
    case 'zero-innocent':
      return 'nobody';
    default:
      return 'imposters';
  }
}

const CLUE_ERRORS: Record<'empty' | 'too-long' | 'too-many-words' | 'contains-word', (maxWords: number) => string> = {
  empty: () => 'Type a clue first.',
  'too-long': () => 'That clue is too long.',
  'too-many-words': (n) => (n === 1 ? 'One word only!' : `Up to ${n} words.`),
  'contains-word': () => "Nice try, you can't use the secret word!",
};

function rotate<T>(items: T[], by: number): T[] {
  if (!items.length) return items;
  const k = ((by % items.length) + items.length) % items.length;
  return [...items.slice(k), ...items.slice(0, k)];
}
