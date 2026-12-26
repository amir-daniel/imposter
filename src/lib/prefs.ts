import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface Prefs {
  sound: boolean;
  music: boolean;
  haptics: boolean;
  set(patch: Partial<Pick<Prefs, 'sound' | 'music' | 'haptics'>>): void;
}

export const usePrefs = create<Prefs>()(
  persist(
    (set) => ({
      sound: true,
      music: false,
      haptics: true,
      set: (patch) => set(patch),
    }),
    { name: 'imposter.prefs', version: 1 },
  ),
);
