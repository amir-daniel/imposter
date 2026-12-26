import { createRoomState, Engine } from '../shared/engine/engine';
import type { PlayerId } from '../shared/engine/types';
import { buildView } from '../shared/engine/view';
import { REACTIONS, type ServerMessage } from '../shared/protocol';
import { type Rng, randomId } from '../shared/rng';
import { clientMessageSchema } from '../shared/schemas';
import { MAX_PLAYERS } from '../shared/settings';
import type { WordBank } from '../shared/words/bank';

/** How long a disconnected player keeps their seat. */
export const SEAT_HOLD_MS = 60_000;
const REACTION_WINDOW_MS = 2_000;
const REACTIONS_PER_WINDOW = 6;

/**
 * One socket. Tracked by object identity rather than by id: partysocket reuses its id on every
 * reconnect, and the new socket can open before the old one's close arrives.
 */
export interface Conn {
  send(msg: ServerMessage): void;
  close(): void;
}

interface ConnInfo {
  conn: Conn;
  kind: 'player' | 'tv' | null;
  token: string | null;
  playerId: PlayerId | null;
  reactions: number[];
}

export interface RoomCoreDeps {
  now(): number;
  rng: Rng;
  words: WordBank;
  /** Ask the host runtime to call `onTimer()` at (or after) this time; null cancels. */
  schedule(at: number | null): void;
}

type Hello = { token: string; kind: 'player' | 'tv'; name?: string | undefined; emoji?: string | undefined };

/**
 * Everything about a room that isn't game rules: connections, identity, reconnects, seat holds,
 * reactions, and sending each connection its own view. Runtime-agnostic so it can be unit-tested.
 */
export class RoomCore {
  readonly engine: Engine;
  private conns = new Map<Conn, ConnInfo>();
  private tokens = new Map<string, PlayerId>();
  private seatHolds = new Map<PlayerId, number>();

  constructor(
    code: string,
    private deps: RoomCoreDeps,
  ) {
    this.engine = new Engine(createRoomState(code, deps.now()), { words: deps.words, rng: deps.rng });
  }

  get state() {
    return this.engine.state;
  }

  onConnect(conn: Conn): void {
    this.conns.set(conn, { conn, kind: null, token: null, playerId: null, reactions: [] });
  }

  onClose(conn: Conn): void {
    const info = this.conns.get(conn);
    if (!info) return;
    this.conns.delete(conn);
    const now = this.deps.now();
    if (info.kind === 'tv') this.updateTvCount();
    if (info.playerId && !this.hasOtherConnection(info.playerId, conn)) {
      this.engine.setConnected(info.playerId, false, now);
      this.seatHolds.set(info.playerId, now + SEAT_HOLD_MS);
    }
    this.flush();
  }

  onMessage(conn: Conn, raw: string): void {
    const info = this.conns.get(conn);
    if (!info) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      info.conn.send({ t: 'error', message: 'Bad message.' });
      return;
    }
    const res = clientMessageSchema.safeParse(parsed);
    if (!res.success) {
      info.conn.send({ t: 'error', message: 'Bad message.' });
      return;
    }
    const msg = res.data;
    const now = this.deps.now();

    switch (msg.t) {
      case 'ping':
        info.conn.send({ t: 'pong', at: msg.at, serverNow: now });
        return;
      case 'hello':
        this.hello(info, msg, now);
        return;
      case 'leave': {
        const playerId = info.playerId;
        if (playerId) {
          // The token mapping is kept so a returning player gets their departed score back.
          this.engine.removePlayer(playerId, now, 'left');
          this.seatHolds.delete(playerId);
        }
        info.conn.send({ t: 'bye', reason: 'left' });
        info.playerId = null;
        info.kind = null;
        this.flush();
        return;
      }
      case 'cmd': {
        const playerId = info.playerId;
        if (!playerId) {
          info.conn.send({ t: 'error', message: 'Join the room first.', seq: msg.seq });
          return;
        }
        const cmd = msg.cmd;
        if (cmd.type === 'react') {
          if (!this.allowReaction(info, now) || !(REACTIONS as readonly string[]).includes(cmd.emoji)) return;
          this.engine.apply(playerId, cmd, now);
          this.broadcast({ t: 'reaction', from: playerId, emoji: cmd.emoji, key: randomId(this.deps.rng, 8) });
          return;
        }
        const target = cmd.type === 'kick' ? this.engine.player(cmd.playerId) : undefined;
        const result = this.engine.apply(playerId, cmd, now);
        if (!result.ok) {
          info.conn.send({ t: 'error', message: result.error, seq: msg.seq });
          return;
        }
        if (target) this.disconnectPlayer(target.id, 'kicked');
        info.conn.send({ t: 'ack', seq: msg.seq });
        this.flush();
        return;
      }
    }
  }

  private hello(info: ConnInfo, msg: Hello, now: number) {
    info.token = msg.token;
    if (msg.kind === 'tv') {
      info.kind = 'tv';
      info.playerId = null;
      this.updateTvCount();
      this.flush();
      return;
    }
    const known = this.tokens.get(msg.token);
    const existing = known ? this.engine.player(known) : undefined;
    if (known && existing) {
      // Another tab with the same identity takes over this seat.
      for (const other of this.conns.values()) {
        if (other !== info && other.playerId === known) {
          other.conn.send({ t: 'bye', reason: 'replaced' });
          other.playerId = null;
          other.kind = null;
          other.conn.close();
        }
      }
      info.kind = 'player';
      info.playerId = known;
      this.seatHolds.delete(known);
      this.engine.addPlayer({ id: known, name: existing.name, emoji: existing.emoji }, now);
      this.flush();
      return;
    }
    const playerId = known ?? randomId(this.deps.rng, 10);
    if (this.engine.isBanned(playerId)) {
      info.conn.send({ t: 'bye', reason: 'banned' });
      return;
    }
    if (this.state.players.length >= MAX_PLAYERS) {
      info.conn.send({ t: 'bye', reason: 'full' });
      return;
    }
    if (!msg.name || !msg.emoji) {
      info.conn.send({ t: 'needProfile', taken: this.taken() });
      return;
    }
    const added = this.engine.addPlayer({ id: playerId, name: msg.name, emoji: msg.emoji }, now);
    if (!added.ok) {
      info.conn.send({ t: 'needProfile', taken: this.taken(), message: added.error });
      return;
    }
    this.tokens.set(msg.token, playerId);
    info.kind = 'player';
    info.playerId = playerId;
    this.flush();
  }

  private taken() {
    return { names: this.state.players.map((p) => p.name), emojis: this.state.players.map((p) => p.emoji) };
  }

  private allowReaction(info: ConnInfo, now: number): boolean {
    info.reactions = info.reactions.filter((t) => now - t < REACTION_WINDOW_MS);
    if (info.reactions.length >= REACTIONS_PER_WINDOW) return false;
    info.reactions.push(now);
    return true;
  }

  private hasOtherConnection(playerId: PlayerId, except: Conn): boolean {
    for (const [conn, info] of this.conns) if (conn !== except && info.playerId === playerId) return true;
    return false;
  }

  private disconnectPlayer(playerId: PlayerId, reason: 'kicked'): void {
    for (const info of this.conns.values()) {
      if (info.playerId !== playerId) continue;
      info.conn.send({ t: 'bye', reason });
      info.playerId = null;
      info.kind = null;
    }
    this.seatHolds.delete(playerId);
    // Keep the token mapping so a kicked player is recognised (and banned) if they come back.
  }

  private updateTvCount(): void {
    let n = 0;
    for (const info of this.conns.values()) if (info.kind === 'tv') n++;
    this.state.tvCount = n;
  }

  /** Called by the runtime when a scheduled deadline is reached. */
  onTimer(): void {
    const now = this.deps.now();
    for (const [playerId, until] of this.seatHolds) {
      if (now < until) continue;
      this.seatHolds.delete(playerId);
      if (!this.engine.player(playerId)?.connected) this.engine.removePlayer(playerId, now, 'left');
    }
    this.engine.tick(now);
    this.flush();
  }

  /** Sends every connection its own view, then re-arms the timer. */
  flush(): void {
    const now = this.deps.now();
    this.engine.settle(now);
    for (const info of this.conns.values()) {
      if (!info.kind) continue;
      info.conn.send({ t: 'view', view: buildView(this.state, { id: info.playerId, kind: info.kind }, now) });
    }
    const deadlines = [this.engine.nextDeadline(), ...this.seatHolds.values()].filter((t): t is number => t !== null);
    this.deps.schedule(deadlines.length ? Math.min(...deadlines) : null);
  }

  private broadcast(msg: ServerMessage): void {
    for (const info of this.conns.values()) if (info.kind) info.conn.send(msg);
  }

  /** Nobody connected and no seats on hold: the room can be forgotten. */
  isIdle(): boolean {
    return this.conns.size === 0 && this.seatHolds.size === 0;
  }
}
