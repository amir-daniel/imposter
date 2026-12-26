import { VOTE_REVEAL } from '@shared/engine/engine';
import { NONE_VOTE, type VoteRecord } from '@shared/engine/types';
import type { PublicPlayer } from '@shared/engine/view';
import confetti from 'canvas-confetti';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef } from 'react';
import { useServerNow } from '@/lib/clock';
import { haptic } from '@/lib/device';
import { play } from '@/lib/sound';
import { Avatar } from './Avatar';
import { Emoji } from './Emoji';
import { FlipCard } from './FlipCard';

interface VoteRevealShowProps {
  record: VoteRecord;
  startedAt: number;
  players: PublicPlayer[];
  ejectedRole: 'imposter' | 'crew' | null;
  /** Bigger layout for the TV. */
  big?: boolean;
  /** Whether more imposters remain (elimination mode). */
  willContinue?: boolean;
}

export function VoteRevealShow({ record, startedAt, players, ejectedRole, big, willContinue }: VoteRevealShowProps) {
  const now = useServerNow(100);
  const elapsed = now - startedAt;
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);

  // Suspense: reveal the least-voted targets first so the leader's pile grows last.
  const ordered = useMemo(() => {
    const entries = Object.entries(record.votes);
    return entries.sort((a, b) => (record.tally[a[1]] ?? 0) - (record.tally[b[1]] ?? 0) || a[1].localeCompare(b[1]));
  }, [record]);
  const voteCount = record.open ? 1 : ordered.length;
  const shown = Math.max(0, Math.min(voteCount, Math.floor((elapsed - VOTE_REVEAL.intro) / VOTE_REVEAL.perVote) + 1));
  const finaleAt = VOTE_REVEAL.intro + voteCount * VOTE_REVEAL.perVote;
  const inFinale = elapsed >= finaleAt;
  const roleShown = elapsed >= finaleAt + 1_500;

  const lastShown = useRef(0);
  useEffect(() => {
    if (shown > lastShown.current && !record.open && elapsed > VOTE_REVEAL.intro) {
      play('flip');
      haptic('tap');
    }
    lastShown.current = shown;
  }, [shown, record.open, elapsed]);

  const fired = useRef(false);
  useEffect(() => {
    if (!roleShown || fired.current) return;
    fired.current = true;
    if (record.ejected) {
      play('sting');
      haptic(ejectedRole === 'imposter' ? 'success' : 'warn');
      if (ejectedRole === 'imposter') {
        play('confetti');
        void confetti({
          particleCount: big ? 220 : 120,
          spread: 90,
          origin: { y: 0.6 },
          colors: ['#e84a2f', '#f5b53d', '#1b9c8c', '#58a84b', '#fffaf0'],
          disableForReducedMotion: true,
        });
      }
    } else if (record.noneWon) play('sting');
  }, [roleShown, record, ejectedRole, big]);

  const tally = new Map<string, number>();
  for (const [, target] of ordered.slice(0, shown)) tally.set(target, (tally.get(target) ?? 0) + 1);
  const targets = [...new Set(Object.keys(record.tally))].sort((a, b) => (record.tally[b] ?? 0) - (record.tally[a] ?? 0));
  const ejected = record.ejected ? byId.get(record.ejected) : undefined;
  const avatar = big ? 96 : 56;

  return (
    <div className="flex flex-col items-center gap-5 text-center">
      <AnimatePresence mode="wait">
        {!inFinale ? (
          <motion.div
            key="tally"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            className="flex w-full flex-col items-center gap-4"
          >
            <h2 className={`font-display font-bold ${big ? 'text-6xl' : 'text-3xl'}`}>
              {record.open ? 'The group has decidedâ€¦' : 'The votes are inâ€¦'}
            </h2>
            {!record.open && (
              <div className={`grid w-full gap-3 ${big ? 'grid-cols-3 lg:grid-cols-4' : 'grid-cols-2 sm:grid-cols-3'}`}>
                {targets.map((t) => {
                  const p = byId.get(t);
                  const n = tally.get(t) ?? 0;
                  return (
                    <motion.div key={t} layout className="panel flex items-center gap-3 p-3">
                      {t === NONE_VOTE ? <Emoji char="ðŸ™…" size={avatar} /> : p ? <Avatar player={p} size={avatar} /> : null}
                      <div className="min-w-0 flex-1 text-left">
                        <div className={`truncate font-semibold ${big ? 'text-2xl' : ''}`}>{t === NONE_VOTE ? 'No imposter' : p?.name}</div>
                        <div className="flex flex-wrap gap-0.5">
                          {ordered
                            .slice(0, shown)
                            .filter(([, target]) => target === t)
                            .map(([voter]) => (
                              <motion.span
                                key={voter}
                                initial={{ scale: 0, rotate: -30 }}
                                animate={{ scale: 1, rotate: 0 }}
                                transition={{ type: 'spring', stiffness: 500, damping: 15 }}
                              >
                                <Emoji char={byId.get(voter)?.emoji ?? 'â”'} size={big ? 40 : 24} />
                              </motion.span>
                            ))}
                        </div>
                      </div>
                      <motion.span
                        key={n}
                        initial={{ scale: 1.6 }}
                        animate={{ scale: 1 }}
                        className={`font-display font-bold tabular-nums ${big ? 'text-6xl' : 'text-3xl'}`}
                      >
                        {n}
                      </motion.span>
                    </motion.div>
                  );
                })}
              </div>
            )}
            {record.open && <Emoji char="ðŸ¥" size={big ? 140 : 96} className="animate-wiggle" />}
          </motion.div>
        ) : (
          <motion.div
            key="finale"
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 220, damping: 16 }}
            className="flex flex-col items-center gap-4"
          >
            {ejected ? (
              <>
                <p className={`font-display font-semibold text-ink-soft ${big ? 'text-4xl' : 'text-xl'}`}>{ejected.name} wasâ€¦</p>
                <FlipCard
                  flipped={roleShown}
                  className={big ? 'h-[420px] w-[320px]' : 'h-[300px] w-[230px]'}
                  front={
                    <div className="flex h-full flex-col items-center justify-center gap-3 rounded-[1.8rem] border-[3px] border-ink bg-paper shadow-chunky-lg">
                      <Avatar player={ejected} size={big ? 180 : 120} animated />
                      <Emoji char="â“" size={big ? 64 : 44} className="animate-wiggle" />
                    </div>
                  }
                  back={
                    <div
                      className={`flex h-full flex-col items-center justify-center gap-3 rounded-[1.8rem] border-[3px] border-ink shadow-chunky-lg ${
                        ejectedRole === 'imposter' ? 'bg-tomato text-paper' : 'bg-leaf-soft'
                      }`}
                    >
                      <Emoji char={ejectedRole === 'imposter' ? 'ðŸ˜ˆ' : 'ðŸ˜‡'} size={big ? 150 : 100} animated />
                      <span className={`font-display font-bold uppercase leading-none ${big ? 'text-5xl' : 'text-3xl'}`}>
                        {ejectedRole === 'imposter' ? 'The imposter!' : 'Innocent!'}
                      </span>
                    </div>
                  }
                />
                {roleShown && willContinue && (
                  <motion.p
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className={`font-display font-semibold ${big ? 'text-3xl' : 'text-lg'}`}
                  >
                    {ejectedRole === 'imposter' ? 'But there are more impostersâ€¦ keep going!' : 'The imposter is still out thereâ€¦'}
                  </motion.p>
                )}
              </>
            ) : record.noneWon ? (
              <>
                <Emoji char="ðŸ™…" size={big ? 180 : 120} animated />
                <p className={`font-display font-bold ${big ? 'text-6xl' : 'text-3xl'}`}>The room says: no imposter!</p>
              </>
            ) : (
              <>
                <Emoji char="ðŸ¤" size={big ? 180 : 120} animated />
                <p className={`font-display font-bold ${big ? 'text-6xl' : 'text-3xl'}`}>It's a tie!</p>
                <p className={`text-ink-soft ${big ? 'text-3xl' : 'text-lg'}`}>
                  {record.runoff ? 'Still tied. Nobody is ejectedâ€¦' : 'Runoff vote between the tied playersâ€¦'}
                </p>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
