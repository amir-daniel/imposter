/**
 * Where the room server (Cloudflare Worker) lives. In development the Vite plugin runs the Worker
 * on the same origin; in production the app on Vercel talks to the workers.dev host.
 */
const configured = (import.meta.env.VITE_ROOM_SERVER as string | undefined)?.trim();

export const roomHost = configured || window.location.host;
export const apiBase = configured ? `${configured.startsWith('localhost') ? 'http' : 'https'}://${configured}` : '';
export const appUrl = (import.meta.env.VITE_APP_URL as string | undefined)?.trim() || window.location.origin;

export const roomLink = (code: string) => `${appUrl}/r/${code}`;
