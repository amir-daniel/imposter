import type { RoomView } from '@shared/engine/view';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { Emoji } from '@/components/Emoji';
import { GameRecap } from '@/components/GameRecap';
import { Podium } from '@/components/Podium';
import { resultRows } from '@/components/results';
import { Button, Segmented } from '@/components/ui';
import { gameHighlights } from '@/lib/awards';
import { act } from '@/lib/room-store';

export function ResultsScreen({ view }: { view: RoomView }) {
  const result = view.result;
  const [stage, setStage] = useState<'recap' | 'podium'>('recap');
  // Mounted once per game (keyed by gameId), so this only runs for a fresh result.
  useEffect(() => {
    const t = setTimeout(() => setStage('podium'), 7_000);
    return () => clearTimeout(t);
  }, []);
  if (!result) return null;
  const byId = new Map(view.players.map((p) => [p.id, p]));
  const highlights = gameHighlights(result);

  return (
    <main className="safe-top mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-5 px-4 pb-44 pt-4 sm:px-6">
      <Segmented<'recap' | 'podium'>
        label="Results view"
        value={stage}
        onChange={setStage}
        options={[
          { value: 'recap', label: '🕵️ Reveal' },
          { value: 'podium', label: '🏆 Scoreboard' },
        ]}
      />
      {stage === 'recap' ? (
        <GameRecap result={result} players={view.players} meId={view.me.id} />
      ) : (
        <>
          <Podium rows={resultRows(result, view.players)} />
          {highlights.length > 0 && (
            <section className="grid gap-3 sm:grid-cols-2">
              {highlights.map((h, i) => (
                <motion.div
                  key={h.id}
                  initial={{ y: 20, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ delay: 2.2 + i * 0.2 }}
                  className="panel flex items-center gap-3 p-3"
                >
                  <Emoji char={h.emoji} size={44} animated />
                  <div className="min-w-0">
                    <p className="font-display text-lg font-bold">{h.title}</p>
                    <p className="truncate text-sm text-ink-soft">
                      {h.winners.map((id) => `${byId.get(id)?.emoji ?? ''} ${byId.get(id)?.name ?? ''}`).join(', ')} · {h.blurb}
                    </p>
                  </div>
                </motion.div>
              ))}
            </section>
          )}
        </>
      )}

      <footer className="safe-bottom fixed inset-x-0 bottom-0 z-20 border-t-[3px] border-ink bg-paper/95 px-4 pt-3 backdrop-blur">
        <div className="mx-auto flex max-w-3xl flex-col gap-2">
          {view.me.isHost ? (
            <>
              <Button tone="tomato" size="xl" block onClick={() => act({ type: 'rematch' })}>
                <Emoji char="🔁" size={28} /> Play again
              </Button>
              <div className="grid grid-cols-2 gap-2">
                <Button size="md" onClick={() => act({ type: 'toLobby' })}>
                  Change settings
                </Button>
                <Button size="md" tone="mustard" onClick={() => act({ type: 'endSession' })}>
                  End session 🏆
                </Button>
              </div>
            </>
          ) : (
            <p className="flex h-16 items-center justify-center gap-2 font-display text-lg font-semibold">
              <Emoji char="⌛" size={26} /> Waiting for the host…
            </p>
          )}
        </div>
      </footer>
    </main>
  );
}
