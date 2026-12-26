import type { RoomView } from '@shared/engine/view';
import { motion } from 'motion/react';
import { Avatar } from '@/components/Avatar';
import { Emoji } from '@/components/Emoji';
import { RoleCard } from '@/components/RoleCard';
import { Button } from '@/components/ui';
import { act } from '@/lib/room-store';

export function RevealPhase({ view }: { view: RoomView }) {
  const g = view.game;
  if (!g) return null;
  const meReady = !!view.me.id && g.revealReady.includes(view.me.id);
  const players = g.order.map((id) => view.players.find((p) => p.id === id)).filter((p) => !!p);

  return (
    <section className="flex flex-1 flex-col items-center gap-5 pt-4 text-center">
      <motion.h2 initial={{ y: -10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="font-display text-3xl font-bold">
        {view.card ? 'Your secret card' : 'Players are checking their cards'}
      </motion.h2>
      {view.card ? (
        <>
          <RoleCard card={view.card} players={view.players} />
          <p className="max-w-xs text-ink-soft">
            {g.undercover
              ? 'Everyone has a word… but one of you might have a different one.'
              : g.chaos
                ? 'There might be more than one imposter. Or none. Who knows?'
                : 'Hold the card, memorise it, then tap the button.'}
          </p>
          <Button tone={meReady ? 'leaf' : 'tomato'} size="xl" disabled={meReady} onClick={() => act({ type: 'revealReady' })}>
            {meReady ? '✓ Ready' : 'Got it!'}
          </Button>
        </>
      ) : (
        <Emoji char="🃏" size={96} className="animate-float" />
      )}
      <div className="panel w-full p-4">
        <p className="label mb-3">
          Ready {g.revealReady.length}/{g.order.length}
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          {players.map((p) => (
            <Avatar
              key={p.id}
              player={p}
              size={44}
              dimmed={!g.revealReady.includes(p.id)}
              badge={g.revealReady.includes(p.id) ? <Emoji char="✅" size={20} /> : undefined}
            />
          ))}
        </div>
      </div>
      {view.me.isHost && (
        <Button size="sm" onClick={() => act({ type: 'forceStart' })}>
          Start without waiting
        </Button>
      )}
    </section>
  );
}
