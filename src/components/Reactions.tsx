import type { PublicPlayer } from '@shared/engine/view';
import { REACTIONS } from '@shared/protocol';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { haptic } from '@/lib/device';
import { type FlyingReaction, useRoom } from '@/lib/room-store';
import { play } from '@/lib/sound';
import { Emoji } from './Emoji';

export function ReactionBar({ onReact, compact }: { onReact(emoji: string): void; compact?: boolean }) {
  return (
    <div
      className="no-scrollbar flex justify-between gap-1 overflow-x-auto rounded-2xl border-[3px] border-ink bg-paper p-1.5 shadow-chunky-sm"
      role="toolbar"
      aria-label="Reactions"
    >
      {REACTIONS.map((r) => (
        <motion.button
          key={r}
          type="button"
          whileTap={{ scale: 1.4, rotate: -10 }}
          aria-label={`React ${r}`}
          onClick={() => {
            haptic('tap', true);
            onReact(r);
          }}
          className="flex shrink-0 items-center justify-center rounded-xl p-1 hover:bg-sand"
        >
          <Emoji char={r} size={compact ? 28 : 34} />
        </motion.button>
      ))}
    </div>
  );
}

const hash = (s: string) => {
  let h = 0;
  for (const c of s) h = (h * 33 + c.charCodeAt(0)) >>> 0;
  return h;
};

/** Floating reactions from everyone in the room. */
export function ReactionLayer({ players, big }: { players: PublicPlayer[]; big?: boolean }) {
  const reactions = useRoom((s) => s.reactions);
  const [shown, setShown] = useState<FlyingReaction[]>([]);
  useEffect(() => {
    const now = Date.now();
    const fresh = reactions.filter((r) => now - r.at < 3_200);
    setShown(fresh);
    if (fresh.length && fresh.at(-1) && now - (fresh.at(-1) as FlyingReaction).at < 200) play('reaction');
    const id = setTimeout(() => setShown((s) => s.filter((r) => Date.now() - r.at < 3_200)), 3_300);
    return () => clearTimeout(id);
  }, [reactions]);
  const byId = new Map(players.map((p) => [p.id, p]));
  return (
    <div className="pointer-events-none fixed inset-0 z-30 overflow-hidden" aria-hidden>
      <AnimatePresence>
        {shown.map((r) => {
          const h = hash(r.key);
          const left = 8 + (h % 80);
          const drift = ((h >> 4) % 60) - 30;
          const from = byId.get(r.from);
          return (
            <motion.div
              key={r.key}
              initial={{ y: 0, opacity: 0, scale: 0.4 }}
              animate={{ y: big ? -700 : -460, x: drift, opacity: [0, 1, 1, 0], scale: [0.4, 1.2, 1, 0.9] }}
              transition={{ duration: 3, ease: 'easeOut' }}
              className="absolute bottom-24 flex flex-col items-center"
              style={{ left: `${left}%` }}
            >
              <Emoji char={r.emoji} size={big ? 88 : 52} animated />
              {from && (
                <span className="rounded-full border-2 border-ink bg-paper px-2 text-xs font-bold">
                  {from.emoji} {from.name}
                </span>
              )}
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
