import type { Clue } from '@shared/engine/types';
import type { PublicPlayer } from '@shared/engine/view';
import { AnimatePresence, motion } from 'motion/react';
import { Avatar } from './Avatar';
import { Emoji } from './Emoji';

interface ClueBoardProps {
  clues: Clue[];
  players: PublicPlayer[];
  spoken: boolean;
  big?: boolean;
  emptyText?: string;
}

export function ClueBoard({ clues, players, spoken, big, emptyText = 'Clues will appear here.' }: ClueBoardProps) {
  const byId = new Map(players.map((p) => [p.id, p]));
  const groups = new Map<string, Clue[]>();
  for (const c of clues) {
    const key = `${c.cycle}:${c.round}`;
    groups.set(key, [...(groups.get(key) ?? []), c]);
  }
  if (!clues.length) {
    return <p className="rounded-2xl border-2 border-dashed border-ink/30 p-4 text-center text-ink-soft">{emptyText}</p>;
  }
  return (
    <div className="flex flex-col gap-3">
      {[...groups.entries()].map(([key, list]) => {
        const first = list[0] as Clue;
        return (
          <section key={key} aria-label={`Round ${first.round}`}>
            <h4 className="label mb-1.5">
              {first.cycle > 0 ? `After vote ${first.cycle} · ` : ''}Round {first.round}
            </h4>
            <ul className={`grid gap-2 ${big ? 'grid-cols-2 xl:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2'}`}>
              <AnimatePresence initial={false}>
                {list.map((c) => {
                  const p = byId.get(c.playerId);
                  if (!p) return null;
                  return (
                    <motion.li
                      key={`${c.playerId}-${c.at}`}
                      layout
                      initial={{ opacity: 0, scale: 0.6, rotate: -4 }}
                      animate={{ opacity: 1, scale: 1, rotate: 0 }}
                      transition={{ type: 'spring', stiffness: 420, damping: 22 }}
                      className="flex items-center gap-3 rounded-2xl border-[3px] border-ink bg-paper px-3 py-2 shadow-chunky-sm"
                    >
                      <Avatar player={p} size={big ? 52 : 36} />
                      <div className="min-w-0">
                        <div className={`truncate text-ink-soft ${big ? 'text-lg' : 'text-xs'}`}>{p.name}</div>
                        {c.kind === 'typed' && <div className={`truncate font-display font-bold ${big ? 'text-3xl' : 'text-xl'}`}>{c.text}</div>}
                        {c.kind === 'spoken' && (
                          <div className={`flex items-center gap-1 font-display font-semibold text-teal ${big ? 'text-2xl' : 'text-base'}`}>
                            <Emoji char="🎤" size={big ? 26 : 18} /> {spoken ? 'Said it' : 'Spoke'}
                          </div>
                        )}
                        {c.kind === 'missed' && (
                          <div className={`flex items-center gap-1 font-display font-semibold text-tomato ${big ? 'text-2xl' : 'text-base'}`}>
                            <Emoji char="⏰" size={big ? 26 : 18} /> No clue
                          </div>
                        )}
                      </div>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ul>
          </section>
        );
      })}
    </div>
  );
}
