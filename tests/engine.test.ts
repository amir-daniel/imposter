import { type Command, createRoomState, Engine } from '@shared/engine/engine';
import { NONE_VOTE, type PlayerId } from '@shared/engine/types';
import { buildView } from '@shared/engine/view';
import { createRng } from '@shared/rng';
import { type SettingsPatch, SKIP_DISCUSSION } from '@shared/settings';
import type { WordBank } from '@shared/words/bank';
import { describe, expect, it } from 'vitest';

const bank: WordBank = {
  packs: [
    {
      id: 'food',
      name: 'Food & Drinks',
      emoji: '🍕',
      words: Array.from({ length: 12 }, (_, i) => ({
        word: `Food${i}`,
        hint: `Hint${i}`,
        decoy: `Decoy${i}`,
        difficulty: 'easy' as const,
        definition: `Meaning of food ${i}`,
        decoyDefinition: `Meaning of decoy ${i}`,
      })),
    },
  ],
};

const EMOJIS = ['🦊', '🐼', '🐸', '🐙', '🦄', '🐯', '🐶', '🐱'];

function setup(n: number, patch: SettingsPatch = {}, seed = 1) {
  let now = 1_000_000;
  const engine = new Engine(createRoomState('ABCD', now), { words: bank, rng: createRng(seed) });
  const ids: PlayerId[] = [];
  for (let i = 0; i < n; i++) {
    const id = `p${i}`;
    ids.push(id);
    expect(engine.addPlayer({ id, name: `Player ${i}`, emoji: EMOJIS[i] as string }, now).ok).toBe(true);
  }
  const host = ids[0] as PlayerId;
  const settings = { categories: ['food'], minTurnSec: 0, turnLimitSec: 0, ...patch };
  expect(engine.apply(host, { type: 'updateSettings', patch: settings }, now).ok).toBe(true);

  const t = {
    engine,
    ids,
    host,
    get now() {
      return now;
    },
    get game() {
      const g = engine.state.game;
      if (!g) throw new Error('no game');
      return g;
    },
    advance(ms: number) {
      now += ms;
      engine.tick(now);
    },
    act(actor: PlayerId, cmd: Command) {
      return engine.apply(actor, cmd, now);
    },
    start() {
      expect(engine.apply(host, { type: 'startGame' }, now)).toEqual({ ok: true });
      for (const id of engine.state.game?.order ?? []) engine.apply(id, { type: 'revealReady' }, now);
      expect(engine.state.game?.phase).toBe('turns');
    },
    imposters() {
      return engine.state.game?.imposters ?? [];
    },
    crew() {
      return (engine.state.game?.order ?? []).filter((id) => !engine.state.game?.imposters.includes(id));
    },
    /** Plays typed turns until the phase changes away from turns. */
    playRounds() {
      let guard = 0;
      while (engine.state.game?.phase === 'turns' && guard++ < 100) {
        const turn = engine.state.game.turn;
        if (!turn) break;
        expect(engine.apply(turn.playerId, { type: 'submitClue', text: `clue${guard}` }, now).ok).toBe(true);
      }
    },
    voteAll(target: (voter: PlayerId) => PlayerId) {
      for (const id of engine.alive()) {
        engine.apply(id, { type: 'castVote', target: target(id) }, now);
        engine.apply(id, { type: 'lockVote' }, now);
      }
    },
    toVoting() {
      t.playRounds();
      expect(engine.state.game?.phase).toBe('discussion');
      for (const id of engine.alive()) engine.apply(id, { type: 'toggleReady' }, now);
      expect(engine.state.game?.phase).toBe('voting');
    },
    finishReveal() {
      const r = engine.state.game?.reveal;
      if (r) t.advance(r.endsAt - now);
    },
    /** Completes the first round so early voting opens. */
    finishRoundOne() {
      for (let i = 0; i < n; i++) t.act(t.game.turn?.playerId as PlayerId, { type: 'submitClue', text: 'x' });
      expect(t.game.roundsCompleted).toBe(1);
    },
  };
  return t;
}

describe('game setup', () => {
  it('needs three connected players and picks one imposter by default', () => {
    const t = setup(2);
    expect(t.act(t.host, { type: 'startGame' })).toEqual({ ok: false, error: 'You need at least 3 players.' });
    const t3 = setup(3);
    t3.start();
    expect(t3.imposters()).toHaveLength(1);
  });

  it('caps imposters below half the players', () => {
    const t = setup(4, { imposterCount: 3 });
    t.start();
    expect(t.imposters()).toHaveLength(1);
    const t7 = setup(7, { imposterCount: 3 });
    t7.start();
    expect(t7.imposters()).toHaveLength(3);
  });

  it('rotates the starting player between games', () => {
    const t = setup(4, { rounds: 1, lastChance: 'off' });
    t.start();
    const first = t.game.firstPlayer;
    const imp = t.imposters()[0] as PlayerId;
    t.toVoting();
    t.voteAll((v) => (v === imp ? (t.crew()[0] as PlayerId) : imp));
    t.finishReveal();
    expect(t.engine.state.phase).toBe('results');
    t.act(t.host, { type: 'rematch' });
    expect(t.game.order.indexOf(first)).toBe(t.game.order.length - 1);
  });

  it('never lets the imposter start when that is disabled', () => {
    for (let seed = 1; seed < 15; seed++) {
      const t = setup(3, { imposterCanStart: false }, seed);
      t.start();
      expect(t.imposters()).not.toContain(t.game.order[0]);
    }
  });
});

describe('secret cards', () => {
  it('shows the word to the crew and only the category to the imposter by default', () => {
    const t = setup(4);
    t.start();
    const imp = t.imposters()[0] as PlayerId;
    const crew = t.crew()[0] as PlayerId;
    expect(buildView(t.engine.state, { id: crew, kind: 'player' }, t.now).card).toMatchObject({ kind: 'word', word: t.game.word });
    expect(buildView(t.engine.state, { id: imp, kind: 'player' }, t.now).card).toMatchObject({
      kind: 'imposter',
      word: null,
      category: 'Food & Drinks',
      hint: null,
    });
    const tv = buildView(t.engine.state, { id: null, kind: 'tv' }, t.now);
    expect(tv.card).toBeNull();
    expect(JSON.stringify(tv)).not.toContain(t.game.word);
    expect(JSON.stringify(buildView(t.engine.state, { id: imp, kind: 'player' }, t.now))).not.toContain(t.game.word);
  });

  it('respects the imposter info setting', () => {
    const t = setup(4, { imposterInfo: 'hint', hintOnlyIfFirst: false });
    t.start();
    const card = buildView(t.engine.state, { id: t.imposters()[0] as PlayerId, kind: 'player' }, t.now).card;
    expect(card).toMatchObject({ category: null, hint: t.game.hint });
  });

  it('gives the hint only to an imposter who takes the first turn', () => {
    let firstImposters = 0;
    for (let seed = 1; seed < 20; seed++) {
      const t = setup(5, { imposterInfo: 'category+hint', imposterCount: 2 }, seed);
      t.start();
      for (const id of t.imposters()) {
        const first = id === t.game.firstPlayer;
        if (first) firstImposters++;
        const card = buildView(t.engine.state, { id, kind: 'player' }, t.now).card;
        expect(card).toMatchObject({ category: 'Food & Drinks', hint: first ? t.game.hint : null });
      }
    }
    expect(firstImposters).toBeGreaterThan(0);
  });

  it('gives the undercover imposter the decoy on an identical-looking card', () => {
    const t = setup(4, { gameMode: 'undercover' });
    t.start();
    const card = buildView(t.engine.state, { id: t.imposters()[0] as PlayerId, kind: 'player' }, t.now).card;
    expect(card).toEqual({
      kind: 'word',
      word: t.game.decoy,
      category: 'Food & Drinks',
      hint: null,
      definition: t.game.decoyDefinition,
      teammates: [],
    });
  });

  it('explains the word to the crew only, and again at the end, unless definitions are off', () => {
    const t = setup(4, { rounds: 1, lastChance: 'off' });
    t.start();
    const imp = t.imposters()[0] as PlayerId;
    const cardOf = (id: PlayerId) => buildView(t.engine.state, { id, kind: 'player' }, t.now).card;
    expect(cardOf(t.crew()[0] as PlayerId)?.definition).toBe(t.game.definition);
    expect(t.game.definition).toMatch(/^Meaning of food/);
    expect(cardOf(imp)?.definition).toBeNull();
    t.toVoting();
    t.voteAll((v) => (v === imp ? (t.crew()[0] as PlayerId) : imp));
    t.finishReveal();
    expect(t.engine.state.result?.definition).toMatch(/^Meaning of food/);

    const off = setup(4, { showDefinition: false, gameMode: 'undercover', rounds: 1, lastChance: 'off' });
    off.start();
    for (const id of off.game.order) expect(buildView(off.engine.state, { id, kind: 'player' }, off.now).card?.definition).toBeNull();
    const offImp = off.imposters()[0] as PlayerId;
    off.toVoting();
    off.voteAll((v) => (v === offImp ? (off.crew()[0] as PlayerId) : offImp));
    off.finishReveal();
    expect(off.engine.state.result?.definition).toBeNull();
  });

  it('lets imposters see each other unless disabled', () => {
    const t = setup(7, { imposterCount: 2 });
    t.start();
    const [a, b] = t.imposters() as [PlayerId, PlayerId];
    expect(buildView(t.engine.state, { id: a, kind: 'player' }, t.now).card?.teammates).toEqual([b]);
    const t2 = setup(7, { imposterCount: 2, impostersKnowEachOther: false });
    t2.start();
    const card = buildView(t2.engine.state, { id: t2.imposters()[0] as PlayerId, kind: 'player' }, t2.now).card;
    expect(card?.teammates).toEqual([]);
  });
});

describe('typed turns', () => {
  it('holds an early clue until the minimum time, hidden from others', () => {
    const t = setup(3, { minTurnSec: 10, turnLimitSec: 45 });
    t.start();
    const turn = t.game.turn;
    if (!turn) throw new Error('no turn');
    t.advance(2_000);
    expect(t.act(turn.playerId, { type: 'submitClue', text: 'spicy' }).ok).toBe(true);
    const other = t.game.order.find((id) => id !== turn.playerId) as PlayerId;
    const otherView = buildView(t.engine.state, { id: other, kind: 'player' }, t.now);
    expect(otherView.game?.turn?.submitted).toBe(true);
    expect(JSON.stringify(otherView)).not.toContain('spicy');
    expect(t.game.clues).toHaveLength(0);
    t.advance(8_000);
    expect(t.game.clues[0]).toMatchObject({ playerId: turn.playerId, text: 'spicy', kind: 'typed' });
    expect(t.game.turn?.playerId).not.toBe(turn.playerId);
  });

  it('submits the draft when the time limit runs out, or marks a missed turn', () => {
    const t = setup(3, { turnLimitSec: 20 });
    t.start();
    const first = t.game.turn?.playerId as PlayerId;
    t.act(first, { type: 'draft', text: 'crunchy' });
    t.advance(20_000);
    expect(t.game.clues[0]).toMatchObject({ playerId: first, text: 'crunchy', kind: 'typed' });
    const second = t.game.turn?.playerId as PlayerId;
    t.advance(20_000);
    expect(t.game.clues[1]).toMatchObject({ playerId: second, kind: 'missed', text: null });
    expect(t.game.timedOut).toEqual([first, second]);
  });

  it("rejects clues that contain the player's secret word, and extra words", () => {
    const t = setup(3, { imposterCanStart: false });
    t.start();
    const turn = t.game.turn?.playerId as PlayerId;
    expect(t.act(turn, { type: 'submitClue', text: t.game.word })).toEqual({
      ok: false,
      error: "Nice try, you can't use the secret word!",
    });
    expect(t.act(turn, { type: 'submitClue', text: 'two words' })).toEqual({ ok: false, error: 'One word only!' });
  });

  it('moves to discussion after the configured rounds', () => {
    const t = setup(4, { rounds: 2 });
    t.start();
    t.playRounds();
    expect(t.game.phase).toBe('discussion');
    expect(t.game.clues).toHaveLength(8);
    expect(t.game.roundsCompleted).toBe(2);
  });
});

describe('spoken turns', () => {
  it('ends the turn at the later of Done and the minimum time', () => {
    const t = setup(3, { clueMode: 'spoken', minTurnSec: 5 });
    t.start();
    const first = t.game.turn?.playerId as PlayerId;
    t.advance(1_000);
    t.act(first, { type: 'doneSpeaking' });
    t.advance(3_000);
    expect(t.game.turn?.playerId).toBe(first);
    t.advance(1_000);
    expect(t.game.clues[0]).toMatchObject({ playerId: first, kind: 'spoken' });
  });
});

describe('early votes', () => {
  it('opens the live counter only after round one and moves on at a majority', () => {
    const t = setup(4, { earlyVote: 'counter', earlyVoteThreshold: 'majority', rounds: 3 });
    t.start();
    const [a, b, c] = t.ids as [PlayerId, PlayerId, PlayerId];
    expect(t.act(a, { type: 'toggleWantVote' }).ok).toBe(false);
    t.finishRoundOne();
    expect(t.act(a, { type: 'toggleWantVote' }).ok).toBe(true);
    t.act(b, { type: 'toggleWantVote' });
    t.act(b, { type: 'toggleWantVote' });
    expect(t.game.wantVote).toEqual([a]);
    t.act(b, { type: 'toggleWantVote' });
    expect(t.game.phase).toBe('turns');
    t.act(c, { type: 'toggleWantVote' });
    expect(t.game.phase).toBe('discussion');
  });

  it('pauses the turn during a vote call and resumes with the time that was left', () => {
    const t = setup(4, { earlyVote: 'petition', earlyVoteThreshold: 'everyone', rounds: 3, turnLimitSec: 30 });
    t.start();
    t.finishRoundOne();
    const turn = t.game.turn;
    if (!turn) throw new Error('no turn');
    const endsAt = turn.endsAt as number;
    const caller = t.ids.find((id) => id !== turn.playerId) as PlayerId;
    t.advance(1_000);
    expect(t.act(caller, { type: 'callVote' }).ok).toBe(true);
    t.advance(4_000);
    const someone = t.ids.find((id) => id !== caller) as PlayerId;
    t.act(someone, { type: 'respondPetition', agree: false });
    expect(t.game.petition).toBeNull();
    expect(t.game.turn?.endsAt).toBe(endsAt + 4_000);
    expect(t.act(caller, { type: 'callVote' })).toEqual({ ok: false, error: 'You can call again next round.' });
  });

  it('starts the discussion when enough players agree', () => {
    const t = setup(4, { earlyVote: 'petition', earlyVoteThreshold: 'majority', rounds: 3 });
    t.start();
    t.finishRoundOne();
    const [a, b, c] = t.ids as [PlayerId, PlayerId, PlayerId];
    t.act(a, { type: 'callVote' });
    t.act(b, { type: 'respondPetition', agree: true });
    expect(t.game.phase).toBe('turns');
    t.act(c, { type: 'respondPetition', agree: true });
    expect(t.game.phase).toBe('discussion');
    expect(t.game.voteCalledBy).toBe(a);
  });

  it('fails a vote call when its countdown runs out', () => {
    const t = setup(4, { earlyVote: 'petition', rounds: 3 });
    t.start();
    t.finishRoundOne();
    t.act(t.ids[0] as PlayerId, { type: 'callVote' });
    t.advance(15_000);
    expect(t.game.petition).toBeNull();
    expect(t.game.phase).toBe('turns');
  });
});

describe('skipping the discussion', () => {
  it('goes straight to the vote after the last round', () => {
    const t = setup(4, { discussionSec: SKIP_DISCUSSION });
    t.start();
    t.playRounds();
    expect(t.game.phase).toBe('voting');
    expect(t.game.vote?.candidates).toEqual(t.game.order);
  });

  it('goes straight to the vote when an early vote passes, remembering who called it', () => {
    const t = setup(4, { discussionSec: SKIP_DISCUSSION, earlyVote: 'petition', earlyVoteThreshold: 'majority', rounds: 3 });
    t.start();
    t.finishRoundOne();
    const [a, b, c] = t.ids as [PlayerId, PlayerId, PlayerId];
    t.act(a, { type: 'callVote' });
    t.act(b, { type: 'respondPetition', agree: true });
    t.act(c, { type: 'respondPetition', agree: true });
    expect(t.game.phase).toBe('voting');
    expect(t.game.voteCalledBy).toBe(a);
  });

  it('lets the host force the vote mid-round', () => {
    const t = setup(4, { discussionSec: SKIP_DISCUSSION, rounds: 3 });
    t.start();
    expect(t.act(t.host, { type: 'forceVote' })).toEqual({ ok: true });
    expect(t.game.phase).toBe('voting');
  });
});

describe('voting and scoring', () => {
  it('lets a caught imposter steal the win by picking the word', () => {
    const t = setup(4, { rounds: 1, lastChance: 'choice' });
    t.start();
    const imp = t.imposters()[0] as PlayerId;
    t.toVoting();
    t.voteAll((v) => (v === imp ? (t.crew()[0] as PlayerId) : imp));
    t.finishReveal();
    expect(t.game.phase).toBe('lastChance');
    expect(t.game.lastChance?.options).toHaveLength(8);
    expect(t.game.lastChance?.options).toContain(t.game.word);
    t.act(imp, { type: 'submitGuess', guess: t.game.word });
    t.advance(4_000);
    expect(t.engine.state.result).toMatchObject({ winner: 'imposters', outcome: 'guessed' });
    expect(t.engine.state.result?.points[imp]).toBe(2);
  });

  it('judges free-text guesses leniently', () => {
    const t = setup(4, { rounds: 1, lastChance: 'free' });
    t.start();
    const imp = t.imposters()[0] as PlayerId;
    t.toVoting();
    t.voteAll((v) => (v === imp ? (t.crew()[0] as PlayerId) : imp));
    t.finishReveal();
    t.act(imp, { type: 'submitGuess', guess: `  ${t.game.word.toLowerCase()}s ` });
    expect(t.game.lastChance?.result).toBe(true);
    t.act(t.host, { type: 'overrideGuess', correct: false });
    t.act(t.host, { type: 'continue' });
    expect(t.engine.state.result).toMatchObject({ outcome: 'caught' });
  });

  it('gives the crew a point each plus a point per correct vote when the imposter is caught', () => {
    const t = setup(4, { rounds: 1, lastChance: 'off' });
    t.start();
    const imp = t.imposters()[0] as PlayerId;
    const crew = t.crew();
    t.toVoting();
    t.voteAll((v) => (v === imp ? (crew[0] as PlayerId) : imp));
    t.finishReveal();
    const result = t.engine.state.result;
    expect(result).toMatchObject({ winner: 'crew', outcome: 'caught' });
    for (const id of crew) expect(result?.points[id]).toBe(2);
    expect(result?.points[imp]).toBe(0);
  });

  it('ends with an imposter win after a wrong ejection, or keeps playing when enabled', () => {
    const t = setup(5, { rounds: 1 });
    t.start();
    const imp = t.imposters()[0] as PlayerId;
    const [goat, other] = t.crew() as [PlayerId, PlayerId];
    t.toVoting();
    t.voteAll((v) => (v === goat ? other : goat));
    t.finishReveal();
    expect(t.engine.state.result).toMatchObject({ winner: 'imposters', outcome: 'wrong-eject' });
    // +3 for escaping, +1 for getting through the vote without a single vote.
    expect(t.engine.state.result?.points[imp]).toBe(4);

    const k = setup(5, { rounds: 1, continueAfterWrongEject: true });
    k.start();
    const [g2, o2] = k.crew() as [PlayerId, PlayerId];
    k.toVoting();
    k.voteAll((v) => (v === g2 ? o2 : g2));
    k.finishReveal();
    expect(k.game.phase).toBe('turns');
    expect(k.game.ghosts).toEqual([g2]);
    expect(k.game.roundsThisCycle).toBe(1);
    expect(k.act(g2, { type: 'toggleReady' }).ok).toBe(false);
  });

  it('runs one runoff on a tie and gives the imposters the win if it ties again', () => {
    const t = setup(4, { rounds: 1 });
    t.start();
    const [a, b, c, d] = t.ids as [PlayerId, PlayerId, PlayerId, PlayerId];
    t.toVoting();
    const choice: Record<PlayerId, PlayerId> = { [a]: b, [b]: a, [c]: a, [d]: b };
    t.voteAll((v) => choice[v] as PlayerId);
    t.finishReveal();
    expect(t.game.phase).toBe('voting');
    expect(t.game.vote?.runoff).toBe(true);
    expect([...(t.game.vote?.candidates ?? [])].sort()).toEqual([a, b].sort());
    t.voteAll((v) => choice[v] as PlayerId);
    t.finishReveal();
    expect(t.engine.state.result).toMatchObject({ winner: 'imposters', outcome: 'tie' });
  });

  it('plays elimination with several imposters until parity', () => {
    const t = setup(5, { rounds: 1, imposterCount: 2 });
    t.start();
    expect(t.imposters()).toHaveLength(2);
    const [victim, other] = t.crew() as [PlayerId, PlayerId];
    t.toVoting();
    t.voteAll((v) => (v === victim ? other : victim));
    t.finishReveal();
    expect(t.engine.state.result).toMatchObject({ winner: 'imposters', outcome: 'parity' });
  });

  it('rewards a correct "no imposter" vote in chaos mode', () => {
    let t = setup(4, { chaos: true, chaosAllowZero: true, rounds: 1 });
    for (let seed = 1; seed < 80; seed++) {
      t = setup(4, { chaos: true, chaosAllowZero: true, rounds: 1 }, seed);
      t.start();
      if (t.imposters().length === 0) break;
    }
    expect(t.imposters()).toHaveLength(0);
    t.toVoting();
    expect(t.game.vote?.includeNone).toBe(true);
    t.voteAll(() => NONE_VOTE);
    t.finishReveal();
    expect(t.engine.state.result).toMatchObject({ winner: 'crew', outcome: 'none-correct' });
    for (const id of t.ids) expect(t.engine.state.result?.points[id]).toBe(3);
  });

  it('gives the crew the win when the imposter leaves', () => {
    const t = setup(4);
    t.start();
    t.engine.removePlayer(t.imposters()[0] as PlayerId, t.now);
    expect(t.engine.state.result).toMatchObject({ winner: 'crew', outcome: 'fled' });
  });

  it('adds up scores across games and resets them', () => {
    const t = setup(4, { rounds: 1, lastChance: 'off' });
    t.start();
    const imp = t.imposters()[0] as PlayerId;
    t.toVoting();
    t.voteAll((v) => (v === imp ? (t.crew()[0] as PlayerId) : imp));
    t.finishReveal();
    expect(t.engine.state.players.reduce((a, p) => a + p.score, 0)).toBe(6);
    t.act(t.host, { type: 'resetScores' });
    expect(t.engine.state.players.every((p) => p.score === 0)).toBe(true);
  });
});

describe('membership', () => {
  it('rejects taken emojis and names', () => {
    const t = setup(3);
    expect(t.engine.addPlayer({ id: 'x', name: 'New', emoji: '🦊' }, t.now)).toEqual({ ok: false, error: 'That emoji is taken.' });
    expect(t.engine.addPlayer({ id: 'x', name: 'player 0', emoji: '🐳' }, t.now)).toEqual({ ok: false, error: 'That name is taken.' });
  });

  it('seats late joiners as spectators until the next game', () => {
    const t = setup(3);
    t.start();
    t.engine.addPlayer({ id: 'late', name: 'Late', emoji: '🐳' }, t.now);
    expect(t.engine.player('late')?.spectator).toBe(true);
    expect(t.game.order).not.toContain('late');
  });

  it('keeps the host while they are away and hands it on only once they are gone', () => {
    const t = setup(3);
    t.engine.setConnected(t.host, false, t.now);
    t.engine.setConnected('p1', false, t.now);
    t.engine.setConnected('p1', true, t.now);
    expect(t.engine.state.hostId).toBe(t.host);
    t.engine.setConnected(t.host, true, t.now);
    expect(t.engine.state.hostId).toBe(t.host);
    t.engine.removePlayer(t.host, t.now);
    expect(t.engine.state.hostId).toBe('p1');
  });

  it('bans a kicked player until the next game ends', () => {
    const t = setup(4);
    t.act(t.host, { type: 'kick', playerId: 'p3' });
    expect(t.engine.player('p3')).toBeUndefined();
    expect(t.engine.addPlayer({ id: 'p3', name: 'Player 3', emoji: '🐙' }, t.now).ok).toBe(false);
  });

  it('tells names apart in any alphabet, and names made only of emoji', () => {
    const t = setup(3);
    const add = (id: string, name: string, emoji: string) => t.engine.addPlayer({ id, name, emoji }, t.now);
    expect(add('h1', 'דני', '🐳')).toEqual({ ok: true });
    expect(add('h2', 'מאיה', '🐝')).toEqual({ ok: true });
    expect(add('h3', 'דני', '🦋')).toEqual({ ok: false, error: 'That name is taken.' });
    expect(add('e1', '🔥🔥', '🐌')).toEqual({ ok: true });
    expect(add('e2', '⭐', '🦀')).toEqual({ ok: true });
  });
});
