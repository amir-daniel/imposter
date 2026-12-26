import type { RoomView } from './engine/view';

export type ServerMessage =
  | { t: 'view'; view: RoomView }
  | { t: 'ack'; seq: number }
  | { t: 'error'; message: string; seq?: number }
  | { t: 'pong'; at: number; serverNow: number }
  | { t: 'reaction'; from: string; emoji: string; key: string }
  | { t: 'needProfile'; taken: { names: string[]; emojis: string[] }; message?: string | undefined }
  | { t: 'bye'; reason: 'kicked' | 'replaced' | 'full' | 'banned' | 'left' };

/** Reactions players can throw during the game. */
export const REACTIONS = ['😂', '😱', '🤔', '🤨', '👀', '🔥', '👏', '💀'] as const;

/** Avatar emojis players pick from. */
export const AVATARS = [
  '🦊',
  '🐼',
  '🐸',
  '🐙',
  '🦄',
  '🐯',
  '🐶',
  '🐱',
  '🐵',
  '🐧',
  '🦉',
  '🐨',
  '🦁',
  '🐷',
  '🐮',
  '🐰',
  '🐻',
  '🐲',
  '🦖',
  '🐢',
  '🦈',
  '🐳',
  '🦩',
  '🦔',
  '🦥',
  '🦦',
  '🐝',
  '🦋',
  '🐌',
  '🦀',
  '👻',
  '👽',
  '🤖',
  '🤡',
  '🎃',
  '💩',
  '🍕',
  '🌮',
  '🍩',
  '🍉',
  '🥑',
  '🍄',
  '🌵',
  '🌻',
  '🔥',
  '⭐',
  '🌈',
  '🚀',
] as const;
