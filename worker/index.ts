import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { type Connection, getServerByName, routePartykitRequest, Server, type WSMessage } from 'partyserver';
import type { Rng } from '../shared/rng';
import { isRoomCode, roomCode } from '../shared/rng';
import { wordBank } from '../shared/words/data';
import { type Conn, RoomCore } from './room-core';

export interface Env {
  Room: DurableObjectNamespace<Room>;
}

const cryptoRng: Rng = () => {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return (buf[0] ?? 0) / 4294967296;
};

/** WebSocket close code sent when a room code doesn't belong to an open room. */
export const ROOM_NOT_FOUND = 4404;

/** One Durable Object per room. State lives only in memory: when the object goes away, so does the room. */
export class Room extends Server<Env> {
  static override options = { hibernate: false };

  private core: RoomCore | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private conns = new WeakMap<Connection, Conn>();

  /** Called through RPC by the create-room endpoint. */
  async open(): Promise<boolean> {
    if (this.core) return false;
    this.core = new RoomCore(this.name, {
      now: () => Date.now(),
      rng: cryptoRng,
      words: wordBank,
      schedule: (at) => this.schedule(at),
    });
    return true;
  }

  async info(): Promise<{ open: boolean; players: number; phase: string | null }> {
    const s = this.core?.state;
    return { open: !!this.core, players: s?.players.length ?? 0, phase: s?.phase ?? null };
  }

  override onConnect(conn: Connection): void {
    if (!this.core) {
      conn.close(ROOM_NOT_FOUND, 'Room not found');
      return;
    }
    const c: Conn = { send: (m) => conn.send(JSON.stringify(m)), close: () => conn.close() };
    this.conns.set(conn, c);
    this.core.onConnect(c);
  }

  override onMessage(conn: Connection, message: WSMessage): void {
    const c = this.conns.get(conn);
    if (typeof message !== 'string' || !c) return;
    this.core?.onMessage(c, message);
  }

  override onClose(conn: Connection): void {
    this.drop(conn);
  }

  override onError(conn: Connection): void {
    this.drop(conn);
  }

  private drop(conn: Connection): void {
    const c = this.conns.get(conn);
    this.conns.delete(conn);
    if (c) this.core?.onClose(c);
    this.maybeForget();
  }

  private schedule(at: number | null): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (at === null) return;
    this.timer = setTimeout(
      () => {
        this.timer = null;
        this.core?.onTimer();
        this.maybeForget();
      },
      Math.max(0, at - Date.now()) + 5,
    );
  }

  private maybeForget(): void {
    if (this.core?.isIdle()) {
      if (this.timer) clearTimeout(this.timer);
      this.timer = null;
      this.core = null;
    }
  }
}

const app = new Hono<{ Bindings: Env }>();
app.use('/api/*', cors());

app.get('/api/health', (c) => c.json({ ok: true }));

app.post('/api/rooms', async (c) => {
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = roomCode(cryptoRng);
    const stub = await getServerByName(c.env.Room, code);
    if (await stub.open()) return c.json({ code });
  }
  return c.json({ error: 'Could not find a free room code, try again.' }, 503);
});

app.get('/api/rooms/:code', async (c) => {
  const code = c.req.param('code').toUpperCase();
  if (!isRoomCode(code)) return c.json({ open: false }, 404);
  const stub = await getServerByName(c.env.Room, code);
  const info = await stub.info();
  return c.json(info, info.open ? 200 : 404);
});

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const party = await routePartykitRequest(request, env, { cors: true });
    if (party) return party;
    return app.fetch(request, env);
  },
} satisfies ExportedHandler<Env>;
