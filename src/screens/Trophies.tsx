import { ArrowLeft } from 'lucide-react';
import { motion } from 'motion/react';
import { useLocation } from 'wouter';
import { Emoji } from '@/components/Emoji';
import { IconButton } from '@/components/ui';
import { ACHIEVEMENTS, TIER_NAMES, useAchievements } from '@/lib/achievements';

const TIER_BG = ['bg-blush', 'bg-sky-soft', 'bg-mustard'];

export function Trophies() {
  const [, navigate] = useLocation();
  const { stats, unlocked } = useAchievements();
  const count = Object.keys(unlocked).length;
  const groups = ['Imposter', 'Crew', 'Clues', 'Social'] as const;
  const winRate = (w: number, n: number) => (n ? `${Math.round((w / n) * 100)}%` : '—');

  return (
    <main className="safe-top safe-bottom mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-5 px-4 sm:px-6">
      <header className="flex items-center gap-3 pt-1">
        <IconButton label="Back" onClick={() => navigate('/')}>
          <ArrowLeft size={20} strokeWidth={3} />
        </IconButton>
        <h1 className="font-display text-4xl font-bold">Trophy case</h1>
      </header>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: 'Games', value: stats.games, emoji: '🃏' },
          { label: 'Imposter wins', value: `${stats.imposterWins} · ${winRate(stats.imposterWins, stats.imposterGames)}`, emoji: '🤫' },
          { label: 'Crew wins', value: `${stats.crewWins} · ${winRate(stats.crewWins, stats.crewGames)}`, emoji: '🔍' },
          { label: 'Best lying streak', value: stats.bestImposterStreak, emoji: '🔥' },
        ].map((s) => (
          <div key={s.label} className="panel flex flex-col items-center gap-1 p-3 text-center">
            <Emoji char={s.emoji} size={32} />
            <span className="font-display text-2xl font-bold">{s.value}</span>
            <span className="label">{s.label}</span>
          </div>
        ))}
      </section>

      <p className="text-center font-display text-xl font-semibold">
        {count}/{ACHIEVEMENTS.length} unlocked <span className="text-sm font-normal text-ink-soft">(saved on this device)</span>
      </p>

      {groups.map((group) => (
        <section key={group}>
          <h2 className="label mb-2">{group}</h2>
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {ACHIEVEMENTS.filter((a) => a.group === group).map((a, i) => {
              const u = unlocked[a.id];
              const progress = a.progress?.(stats);
              const nextTier = a.tiers ? a.tiers.find((t) => (progress ?? 0) < t) : undefined;
              return (
                <motion.li
                  key={a.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.03 }}
                  className={`flex items-center gap-3 rounded-2xl border-[3px] p-3 ${u ? `border-ink shadow-chunky-sm ${a.tiers ? TIER_BG[u.tier] : 'bg-paper'}` : 'border-ink/20 bg-paper/50'}`}
                >
                  <Emoji char={a.emoji} size={44} className={u ? '' : 'opacity-30 grayscale'} />
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-lg font-bold leading-tight">
                      {a.name} {u && a.tiers && <span className="chip ml-1 !px-2 !py-0 !text-xs">{TIER_NAMES[u.tier]}</span>}
                    </p>
                    <p className="text-sm text-ink-soft">
                      {a.description}
                      {a.tiers && nextTier !== undefined && ` ${progress ?? 0}/${nextTier}`}
                    </p>
                  </div>
                  {u && <Emoji char="✅" size={22} />}
                </motion.li>
              );
            })}
          </ul>
        </section>
      ))}
    </main>
  );
}
