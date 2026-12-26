import { NAME_MAX } from '@shared/engine/engine';
import { AVATARS } from '@shared/protocol';
import { motion } from 'motion/react';
import { useState } from 'react';
import { haptic } from '@/lib/device';
import { useProfile } from '@/lib/profile';
import { play } from '@/lib/sound';
import { Emoji } from './Emoji';
import { Button } from './ui';

interface ProfileFormProps {
  taken?: { names: string[]; emojis: string[] };
  message?: string;
  submitLabel?: string;
  onDone(p: { name: string; emoji: string }): void;
}

export function ProfileForm({ taken, message, submitLabel = "Let's go", onDone }: ProfileFormProps) {
  const profile = useProfile();
  const takenEmojis = new Set(taken?.emojis ?? []);
  const firstFree = AVATARS.find((a) => !takenEmojis.has(a)) ?? AVATARS[0];
  const [name, setName] = useState(profile.name);
  const [emoji, setEmoji] = useState<string>(profile.emoji && !takenEmojis.has(profile.emoji) ? profile.emoji : firstFree);
  const nameTaken = (taken?.names ?? []).some((n) => n.trim().toLowerCase() === name.trim().toLowerCase());
  const valid = name.trim().length > 0 && name.trim().length <= NAME_MAX && !!emoji && !nameTaken;

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        profile.setProfile({ name, emoji });
        onDone({ name: name.trim(), emoji });
      }}
    >
      {message && <p className="rounded-2xl border-[3px] border-ink bg-blush px-4 py-2 font-semibold">{message}</p>}
      <label className="flex flex-col gap-1.5">
        <span className="label">Your name</span>
        <div className="flex items-center gap-3">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-[3px] border-ink bg-mustard-soft shadow-chunky-sm">
            <Emoji char={emoji} size={40} />
          </span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value.slice(0, NAME_MAX))}
            maxLength={NAME_MAX}
            autoComplete="nickname"
            enterKeyHint="done"
            placeholder="e.g. Maya"
            className="h-14 min-w-0 flex-1 rounded-2xl border-[3px] border-ink bg-paper px-4 font-display text-xl font-semibold shadow-chunky-sm outline-none placeholder:text-ink-soft/50 focus:bg-mustard-soft/40"
          />
        </div>
        {nameTaken && <span className="text-sm font-semibold text-tomato">Someone in the room already has that name.</span>}
      </label>
      <fieldset className="flex flex-col gap-1.5">
        <legend className="label mb-1.5">Pick your emoji</legend>
        <div className="grid grid-cols-6 gap-2 sm:grid-cols-8">
          {AVATARS.map((a) => {
            const isTaken = takenEmojis.has(a) && a !== profile.emoji;
            const active = a === emoji;
            return (
              <motion.button
                key={a}
                type="button"
                disabled={isTaken}
                whileTap={{ scale: 0.85 }}
                aria-pressed={active}
                aria-label={isTaken ? `${a} (taken)` : a}
                onClick={() => {
                  play('pop');
                  haptic('tap', true);
                  setEmoji(a);
                }}
                className={`flex aspect-square items-center justify-center rounded-2xl border-[3px] transition-all ${
                  active ? 'scale-105 border-ink bg-mustard shadow-chunky-sm' : 'border-transparent bg-paper/70 hover:border-ink/30'
                } ${isTaken ? 'opacity-25 grayscale' : ''}`}
              >
                <Emoji char={a} size={34} />
              </motion.button>
            );
          })}
        </div>
      </fieldset>
      <Button type="submit" tone="tomato" size="lg" block disabled={!valid}>
        {submitLabel}
      </Button>
    </form>
  );
}
