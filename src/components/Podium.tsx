import type { PublicPlayer } from '@shared/engine/view';
import confetti from 'canvas-confetti';
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import { useEffect } from 'react';
import { rankPlayers } from '@/lib/awards';
import { play } from '@/lib/sound';
import { Avatar } from './Avatar';
import { Emoji } from './Emoji';

export interface PodiumRow {
  player: PublicPlayer;
  score: number;
  delta?: number;
  before?: number;
}

const MEDALS = ['🥇', '🥈', '🥉'];
const BAR_TONES = ['bg-mustard', 'bg-sky-soft', 'bg-blush'];

export function Podium({ rows, big, celebrate = true }: { rows: PodiumRow[]; big?: boolean; celebrate?: boolean }) {
  const ranked = rankPlayers(rows);
  const top = ranked.filter((r) => r.place <= 3).slice(0, 3);
  const rest = ranked.filter((r) => !top.includes(r));
  // Classic podium order: 2nd, 1st, 3rd.
  const stage = [top[1], top[0], top[2]].filter((r): r is (typeof top)[number] => !!r);
  const max = Math.max(1, ...top.map((r) => r.score));

  useEffect(() => {
    if (!celebrate) return;
    play('podium');
    const t = setTimeout(() => {
      play('confetti');
      void confetti({
        particleCount: big ? 260 : 140,
        spread: 100,
        startVelocity: 45,
        origin: { y: 0.45 },
        colors: ['#e84a2f', '#f5b53d', '#1b9c8c', '#58a84b', '#4aa3df'],
        disableForReducedMotion: true,
      });
    }, 1_700);
    return () => clearTimeout(t);
  }, [celebrate, big]);

  const avatar = big ? 120 : 68;
  const barMax = big ? 300 : 170;

  return (
    <div className="flex w-full flex-col items-center gap-5">
      <ol className="flex w-full items-end justify-center gap-2 sm:gap-4" aria-label="Podium">
        {stage.map((r) => {
          const idx = r.place - 1;
          const delay = idx === 0 ? 1.2 : idx === 1 ? 0.6 : 0.1;
          const height = Math.max(big ? 90 : 56, (r.score / max) * barMax * (idx === 0 ? 1 : idx === 1 ? 0.8 : 0.65));
          return (
            <li key={r.player.id} className="flex w-1/3 max-w-[220px] flex-col items-center">
              <motion.div
                initial={{ y: -200, opacity: 0, rotate: -20 }}
                animate={{ y: 0, opacity: 1, rotate: 0 }}
                transition={{ delay: delay + 0.45, type: 'spring', stiffness: 260, damping: 12 }}
                className="relative mb-2 flex flex-col items-center"
              >
                {idx === 0 && (
                  <span className="absolute -top-8 z-10">
                    <Emoji char="👑" size={big ? 64 : 40} animated />
                  </span>
                )}
                <Avatar player={r.player} size={avatar} animated />
                <span className={`mt-1 max-w-full truncate font-display font-bold ${big ? 'text-3xl' : 'text-base'}`}>{r.player.name}</span>
                {r.delta ? (
                  <motion.span
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ delay: delay + 0.9, type: 'spring', stiffness: 500 }}
                    className={`chip bg-leaf text-paper ${big ? 'text-2xl' : ''}`}
                  >
                    +{r.delta}
                  </motion.span>
                ) : null}
              </motion.div>
              <motion.div
                initial={{ height: 0 }}
                animate={{ height }}
                transition={{ delay, type: 'spring', stiffness: 120, damping: 16 }}
                className={`flex w-full flex-col items-center justify-start overflow-hidden rounded-t-3xl border-[3px] border-b-0 border-ink pt-2 shadow-chunky ${BAR_TONES[idx]}`}
              >
                <Emoji char={MEDALS[idx] as string} size={big ? 64 : 36} />
                <CountUp
                  from={r.before ?? r.score}
                  to={r.score}
                  delay={delay + 0.8}
                  className={`font-display font-bold tabular-nums ${big ? 'text-6xl' : 'text-3xl'}`}
                />
              </motion.div>
            </li>
          );
        })}
      </ol>
      {rest.length > 0 && (
        <ol className="flex w-full flex-col gap-2">
          {rest.map((r, i) => (
            <motion.li
              key={r.player.id}
              initial={{ x: -30, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{ delay: 1.8 + i * 0.08 }}
              className={`flex items-center gap-3 rounded-2xl border-[3px] border-ink bg-paper px-3 py-2 shadow-chunky-sm ${r.player.departed ? 'opacity-50' : ''}`}
            >
              <span className={`w-8 text-center font-display font-bold text-ink-soft ${big ? 'text-3xl' : 'text-lg'}`}>{r.place}</span>
              <Emoji char={r.player.emoji} size={big ? 48 : 30} />
              <span className={`flex-1 truncate font-semibold ${big ? 'text-2xl' : ''}`}>{r.player.name}</span>
              {r.delta ? <span className="chip bg-leaf-soft !shadow-none">+{r.delta}</span> : null}
              <span className={`font-display font-bold tabular-nums ${big ? 'text-4xl' : 'text-2xl'}`}>{r.score}</span>
            </motion.li>
          ))}
        </ol>
      )}
    </div>
  );
}

function CountUp({ from, to, delay, className }: { from: number; to: number; delay: number; className?: string }) {
  const reduce = useReducedMotion();
  const mv = useMotionValue(reduce ? to : from);
  const rounded = useTransform(mv, (v) => Math.round(v));
  useEffect(() => {
    if (reduce) {
      mv.set(to);
      return;
    }
    const controls = animate(mv, to, { delay, duration: 0.9, ease: 'easeOut' });
    return () => controls.stop();
  }, [mv, to, delay, reduce]);
  return <motion.span className={className}>{rounded}</motion.span>;
}
