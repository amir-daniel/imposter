import { apiBase } from './config';

export async function createRoom(): Promise<string> {
  const res = await fetch(`${apiBase}/api/rooms`, { method: 'POST' });
  const body = (await res.json().catch(() => ({}))) as { code?: string; error?: string };
  if (!res.ok || !body.code) throw new Error(body.error ?? 'Could not create a room. Check your connection.');
  return body.code;
}

export async function roomExists(code: string): Promise<boolean> {
  try {
    const res = await fetch(`${apiBase}/api/rooms/${encodeURIComponent(code)}`);
    return res.ok;
  } catch {
    return true; // Let the socket decide when the network is flaky.
  }
}
