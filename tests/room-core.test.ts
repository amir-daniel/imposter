import type { ServerMessage } from '@shared/protocol';
import { createRng } from '@shared/rng';
import type { WordBank } from '@shared/words/bank';
import { describe, expect, it } from 'vitest';
import { type Conn, RoomCore, SEAT_HOLD_MS } from '../worker/room-core';

const bank: WordBank = {
  packs: [
    {
      id: 'food',
      name: 'Food & Drinks',
      emoji: '🍕',
      words: [
        {
          word: 'Pizza',
          hint: 'Italy',
          decoy: 'Lasagna',
          difficulty: 'easy',
          definition: 'Italian flatbread',
          decoyDefinition: 'Layered pasta bake',
        },
      ],
    },
  ],
};

function room() {
  let now = 5_000_000;
  let scheduled: number | null = null;
  const core = new RoomCore('WXYZ', {
    now: () => now,
    rng: createRng(7),
    words: bank,
    schedule: (at) => {
      scheduled = at;
    },
  });
  const connect = () => {
    const msgs: ServerMessage[] = [];
    const conn: Conn = { send: (m) => msgs.push(m), close: () => {} };
    core.onConnect(conn);
    return {
      conn,
      msgs,
      send: (m: unknown) => core.onMessage(conn, JSON.stringify(m)),
      lastView: () => [...msgs].reverse().find((m) => m.t === 'view') as Extract<ServerMessage, { t: 'view' }> | undefined,
      last: () => msgs.at(-1),
    };
  };
  const join = (token: string, name: string, emoji: string) => {
    const c = connect();
    c.send({ t: 'hello', token, kind: 'player', name, emoji });
    return c;
  };
  return {
    core,
    connect,
    join,
    advance(ms: number) {
      now += ms;
      if (scheduled !== null && now >= scheduled) core.onTimer();
    },
  };
}

const TOKEN = (n: number) => `token-${n}-abcdefghijklmnop`;

describe('RoomCore', () => {
  it('asks new players for a profile and seats them once they send one', () => {
    const r = room();
    const c = r.connect();
    c.send({ t: 'hello', token: TOKEN(1), kind: 'player' });
    expect(c.last()).toMatchObject({ t: 'needProfile' });
    c.send({ t: 'hello', token: TOKEN(1), kind: 'player', name: 'Ann', emoji: '🦊' });
    expect(c.lastView()?.view.me).toMatchObject({ isHost: true, kind: 'player' });
  });

  it('sends each connection only its own secret', () => {
    const r = room();
    const players = [r.join(TOKEN(1), 'Ann', '🦊'), r.join(TOKEN(2), 'Ben', '🐼'), r.join(TOKEN(3), 'Cat', '🐸')];
    const tv = r.connect();
    tv.send({ t: 'hello', token: TOKEN(9), kind: 'tv' });
    players[0]?.send({ t: 'cmd', seq: 1, cmd: { type: 'startGame' } });
    const cards = players.map((p) => p.lastView()?.view.card);
    expect(cards.filter((c) => c?.kind === 'imposter')).toHaveLength(1);
    expect(cards.filter((c) => c?.word === 'Pizza')).toHaveLength(2);
    const imposterConn = players[cards.findIndex((c) => c?.kind === 'imposter')];
    expect(JSON.stringify(imposterConn?.lastView())).not.toContain('Pizza');
    expect(JSON.stringify(tv.lastView())).not.toContain('Pizza');
    expect(tv.lastView()?.view.tvCount).toBe(1);
  });

  it('returns a reconnecting player to their seat and replaces an older tab', () => {
    const r = room();
    const first = r.join(TOKEN(1), 'Ann', '🦊');
    r.join(TOKEN(2), 'Ben', '🐼');
    r.core.onClose(first.conn);
    expect(r.core.state.players.find((p) => p.name === 'Ann')?.connected).toBe(false);
    const again = r.connect();
    again.send({ t: 'hello', token: TOKEN(1), kind: 'player' });
    expect(again.lastView()?.view.me.id).toBe(first.lastView()?.view.me.id);
    const third = r.connect();
    third.send({ t: 'hello', token: TOKEN(1), kind: 'player' });
    expect(again.last()).toEqual({ t: 'bye', reason: 'replaced' });
    expect(r.core.state.players).toHaveLength(2);
  });

  it('keeps a reconnected socket when the old socket closes after it', () => {
    const r = room();
    const old = r.join(TOKEN(1), 'Ann', '🦊');
    const fresh = r.connect();
    r.core.onClose(old.conn);
    fresh.send({ t: 'hello', token: TOKEN(1), kind: 'player' });
    expect(fresh.lastView()?.view.me.id).toBe(old.lastView()?.view.me.id);
    expect(r.core.state.players[0]?.connected).toBe(true);
    r.advance(SEAT_HOLD_MS + 1);
    expect(r.core.state.players).toHaveLength(1);
    expect(r.core.isIdle()).toBe(false);
  });

  it('frees a seat once the hold expires', () => {
    const r = room();
    r.join(TOKEN(1), 'Ann', '🦊');
    const ben = r.join(TOKEN(2), 'Ben', '🐼');
    r.core.onClose(ben.conn);
    r.advance(SEAT_HOLD_MS + 1);
    expect(r.core.state.players.map((p) => p.name)).toEqual(['Ann']);
  });

  it('disconnects and bans a kicked player', () => {
    const r = room();
    const ann = r.join(TOKEN(1), 'Ann', '🦊');
    const ben = r.join(TOKEN(2), 'Ben', '🐼');
    const benId = ben.lastView()?.view.me.id as string;
    ann.send({ t: 'cmd', seq: 1, cmd: { type: 'kick', playerId: benId } });
    expect(ben.msgs).toContainEqual({ t: 'bye', reason: 'kicked' });
    const back = r.connect();
    back.send({ t: 'hello', token: TOKEN(2), kind: 'player', name: 'Ben', emoji: '🐼' });
    expect(back.last()).toEqual({ t: 'bye', reason: 'banned' });
  });

  it('broadcasts every reaction, however fast they come, and answers each one', () => {
    const r = room();
    const ann = r.join(TOKEN(1), 'Ann', '🦊');
    const ben = r.join(TOKEN(2), 'Ben', '🐼');
    for (let i = 0; i < 30; i++) ann.send({ t: 'cmd', seq: i, cmd: { type: 'react', emoji: '🔥' } });
    expect(ben.msgs.filter((m) => m.t === 'reaction')).toHaveLength(30);
    expect(ann.msgs.filter((m) => m.t === 'ack')).toHaveLength(30);
    expect(ann.msgs.some((m) => m.t === 'error')).toBe(false);
  });

  it('rejects malformed messages without crashing', () => {
    const r = room();
    const c = r.connect();
    r.core.onMessage(c.conn, '{not json');
    c.send({ t: 'cmd', seq: 1, cmd: { type: 'nope' } });
    expect(c.msgs.every((m) => m.t === 'error')).toBe(true);
  });
});
