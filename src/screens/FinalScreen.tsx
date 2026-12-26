import type { RoomView } from '@shared/engine/view';
import { motion } from 'motion/react';
import { Emoji } from '@/components/Emoji';
import { Podium } from '@/components/Podium';
import { Button } from '@/components/ui';
import { sessionAwards } from '@/lib/awards';
import { act } from '@/lib/room-store';

export function FinalScreen({ view }: { view: RoomView }) {
  const rows = view.players.filter((p) => !p.spectator || p.score > 0).map((p) => ({ player: p, score: p.score }));
  return (
    <main className="safe-top mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-5 px-4 pb-40 pt-6 sm:px-6">
      <header className="text-center">
        <p className="label">Final results</p>
        <h2 className="font-display text-5xl font-bold">Hall of Fame</h2>
      </header>
      <Podium rows={rows} />
      <Awards view={view} />
      <footer className="safe-bottom fixed inset-x-0 bottom-0 z-20 border-t-[3px] border-ink bg-paper/95 px-4 pt-3 backdrop-blur">
        <div className="mx-auto flex max-w-3xl flex-col gap-2">
          {view.me.isHost ? (
            <div className="grid grid-cols-2 gap-2">
              <Button size="lg" onClick={() => act({ type: 'toLobby' })}>
                Keep scores
              </Button>
              <Button size="lg" tone="tomato" onClick={() => act({ type: 'newSession' })}>
                New session
              </Button>
            </div>
          ) : (
            <p className="flex h-14 items-center justify-center gap-2 font-display text-lg font-semibold">
              <Emoji char="⌛" size={26} /> Waiting for the host…
            </p>
          )}
        </div>
      </footer>
    </main>
  );
}

export function Awards({ view, big }: { view: Pick<RoomView, 'players'>; big?: boolean }) {
  const awards = sessionAwards(view.players);
  const byId = new Map(view.players.map((p) => [p.id, p]));
  if (!awards.length) return null;
  return (
    <section className={`grid gap-3 ${big ? 'grid-cols-3' : 'sm:grid-cols-2'}`} aria-label="Awards">
      {awards.map((a, i) => (
        <motion.div
          key={a.id}
          initial={{ scale: 0.6, opacity: 0, rotate: i % 2 ? 4 : -4 }}
          animate={{ scale: 1, opacity: 1, rotate: 0 }}
          transition={{ delay: 2.4 + i * 0.25, type: 'spring', stiffness: 300, damping: 16 }}
          className={`panel flex items-center gap-3 ${big ? 'p-5' : 'p-3'}`}
        >
          <Emoji char={a.emoji} size={big ? 80 : 48} animated />
          <div className="min-w-0">
            <p className={`font-display font-bold ${big ? 'text-3xl' : 'text-lg'}`}>{a.title}</p>
            <p className={`truncate font-semibold ${big ? 'text-2xl' : ''}`}>
              {a.winners.map((id) => `${byId.get(id)?.emoji ?? ''} ${byId.get(id)?.name ?? ''}`).join(', ')}
            </p>
            <p className={`text-ink-soft ${big ? 'text-xl' : 'text-sm'}`}>{a.value}</p>
          </div>
        </motion.div>
      ))}
    </section>
  );
}
