import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface Profile {
  /** Secret identity used to reclaim your seat after a refresh. Never shown to anyone. */
  token: string;
  name: string;
  emoji: string;
}

const newToken = () =>
  typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');

interface ProfileStore extends Profile {
  setProfile(p: { name: string; emoji: string }): void;
}

export const useProfile = create<ProfileStore>()(
  persist(
    (set) => ({
      token: newToken(),
      name: '',
      emoji: '',
      setProfile: ({ name, emoji }) => set({ name: name.trim(), emoji }),
    }),
    { name: 'imposter.profile', version: 1 },
  ),
);

export const hasProfile = (p: Pick<Profile, 'name' | 'emoji'>) => !!p.name.trim() && !!p.emoji;
