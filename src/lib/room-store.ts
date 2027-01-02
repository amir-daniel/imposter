import type { Command } from '@shared/engine/engine';
import type { RoomView } from '@shared/engine/view';
import type { ServerMessage } from '@shared/protocol';
import PartySocket from 'partysocket';
import { toast } from 'sonner';
import { create } from 'zustand';
import { roomHost } from './config';
import { useProfile } from './profile';

export type ConnStatus = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'not-found' | 'kicked' | 'banned' | 'full' | 'replaced' | 'left';

export interface FlyingReaction {
  key: string;
  from: string;
  emoji: string;
  at: number;
}

type Result = { ok: true } | { ok: false; error: string };

interface RoomStore {
  code: string | null;
  kind: 'player' | 'tv';
  status: ConnStatus;
  view: RoomView | null;
  needProfile: { names: string[]; emojis: string[]; message?: string } | null;
  /** serverTime ≈ Date.now() + offset */
  offset: number;
  reactions: FlyingReaction[];
  connect(code: string, kind: 'player' | 'tv'): void;
  disconnect(): void;
  /** Re-send hello, e.g. after the profile form is submitted. */
  hello(): void;
  send(cmd: Command): Promise<Result>;
  leave(): void;
}

const ROOM_NOT_FOUND = 4404;
let socket: PartySocket | null = null;
let seq = 0;
const pending = new Map<number, (r: Result) => void>();
let pingTimer: ReturnType<typeof setInterval> | null = null;
let bestRtt = Number.POSITIVE_INFINITY;
let lastHeard = 0;
let lastPing = 0;
/** A pong normally comes back well within a second, so a ping unanswered this long means the socket is dead. */
const PONG_TIMEOUT_MS = 10_000;

export const useRoom = create<RoomStore>()((set, get) => ({
  code: null,
  kind: 'player',
  status: 'idle',
  view: null,
  needProfile: null,
  offset: 0,
  reactions: [],

  connect(code, kind) {
    const current = get();
    if (socket && current.code === code && current.kind === kind) return;
    get().disconnect();
    bestRtt = Number.POSITIVE_INFINITY;
    set({ code, kind, status: 'connecting', view: null, needProfile: null, reactions: [] });
    const ws = new PartySocket({ host: roomHost, party: 'room', room: code, maxRetries: 50 });
    socket = ws;

    ws.addEventListener('open', () => {
      if (socket !== ws) return;
      lastHeard = Date.now();
      set({ status: 'open' });
      get().hello();
      ping();
      if (pingTimer) clearInterval(pingTimer);
      let n = 0;
      pingTimer = setInterval(() => {
        n++;
        // Checked against an unanswered ping rather than plain silence: background tabs run timers
        // rarely, and a quiet room would otherwise look dead and get reconnected for nothing.
        if (ws.readyState === WebSocket.OPEN && lastPing > lastHeard && Date.now() - lastPing > PONG_TIMEOUT_MS) {
          ws.reconnect();
          return;
        }
        if (n < 4 || n % 10 === 0) ping();
      }, 2_000);
    });

    ws.addEventListener('message', (ev: MessageEvent) => {
      if (socket !== ws || typeof ev.data !== 'string') return;
      lastHeard = Date.now();
      let msg: ServerMessage;
      try {
        msg = JSON.parse(ev.data) as ServerMessage;
      } catch {
        return;
      }
      handle(msg);
    });

    ws.addEventListener('close', (ev: CloseEvent) => {
      if (socket !== ws) return;
      if (ev.code === ROOM_NOT_FOUND) {
        ws.close();
        socket = null;
        set({ status: 'not-found' });
        return;
      }
      const status = get().status;
      if (status === 'open' || status === 'connecting') set({ status: 'reconnecting' });
    });
  },

  disconnect() {
    if (pingTimer) clearInterval(pingTimer);
    pingTimer = null;
    socket?.close();
    socket = null;
    for (const resolve of pending.values()) resolve({ ok: false, error: 'Disconnected.' });
    pending.clear();
    set({ status: 'idle', view: null, needProfile: null, code: null });
  },

  hello() {
    const { kind } = get();
    const p = useProfile.getState();
    raw({
      t: 'hello',
      token: p.token,
      kind,
      ...(kind === 'player' && p.name && p.emoji ? { name: p.name, emoji: p.emoji } : {}),
    });
  },

  send(cmd) {
    if (!socket || get().status !== 'open') return Promise.resolve({ ok: false, error: 'Reconnecting… try again in a second.' });
    const id = ++seq;
    return new Promise<Result>((resolve) => {
      pending.set(id, resolve);
      raw({ t: 'cmd', seq: id, cmd });
      setTimeout(() => {
        if (pending.delete(id)) resolve({ ok: false, error: 'The room did not answer. Check your connection.' });
      }, 8_000);
    });
  },

  leave() {
    raw({ t: 'leave' });
    setTimeout(() => get().disconnect(), 150);
  },
}));

function raw(msg: unknown) {
  if (socket && socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(msg));
}

function ping() {
  lastPing = Date.now();
  raw({ t: 'ping', at: lastPing });
}

/** Reactions are fire-and-forget: there's nothing to wait for and no error worth a toast. */
export function react(emoji: string) {
  raw({ t: 'cmd', seq: ++seq, cmd: { type: 'react', emoji } });
}

// Phones often wake up with a socket that still looks open but is dead: check it straight away.
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    const ws = socket;
    if (document.visibilityState !== 'visible' || !ws || ws.readyState !== WebSocket.OPEN) return;
    const sent = Date.now();
    ping();
    setTimeout(() => {
      if (socket === ws && ws.readyState === WebSocket.OPEN && lastHeard < sent) ws.reconnect();
    }, 4_000);
  });
}

function handle(msg: ServerMessage) {
  const set = useRoom.setState;
  switch (msg.t) {
    case 'view':
      set({ view: msg.view, needProfile: null });
      return;
    case 'ack':
      pending.get(msg.seq)?.({ ok: true });
      pending.delete(msg.seq);
      return;
    case 'error':
      if (msg.seq !== undefined && pending.has(msg.seq)) {
        pending.get(msg.seq)?.({ ok: false, error: msg.message });
        pending.delete(msg.seq);
      } else toast.error(msg.message);
      return;
    case 'pong': {
      const now = Date.now();
      const rtt = now - msg.at;
      if (rtt <= bestRtt * 1.5 || !Number.isFinite(bestRtt)) {
        bestRtt = Math.min(bestRtt, rtt);
        set({ offset: msg.serverNow + rtt / 2 - now });
      }
      return;
    }
    case 'reaction': {
      const now = Date.now();
      set((s) => ({
        reactions: [...s.reactions.filter((r) => now - r.at < 4_000), { key: msg.key, from: msg.from, emoji: msg.emoji, at: now }],
      }));
      return;
    }
    case 'needProfile':
      set({ needProfile: { ...msg.taken, message: msg.message } });
      return;
    case 'bye': {
      const status: ConnStatus = msg.reason;
      socket?.close();
      socket = null;
      set({ status });
      return;
    }
  }
}

/** Sends a command and toasts the error, for fire-and-forget buttons. */
export async function act(cmd: Command): Promise<boolean> {
  const res = await useRoom.getState().send(cmd);
  if (!res.ok) toast.error(res.error);
  return res.ok;
}
