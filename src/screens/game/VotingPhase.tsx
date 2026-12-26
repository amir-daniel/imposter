import { NONE_VOTE } from '@shared/engine/types';
import type { GameView, RoomView } from '@shared/engine/view';
import { Lock } from 'lucide-react';
import { motion } from 'motion/react';
import { Avatar } from '@/components/Avatar';
import { Emoji } from '@/components/Emoji';
import { TimerRing } from '@/components/Timer';
import { Button } from '@/components/ui';
import { haptic } from '@/lib/device';
import { act } from '@/lib/room-store';
import { play } from '@/lib/sound';

export function VotingPhase({ view }: { view: RoomView }) {
  const g = view.game as GameView;
  const v = g.vote;
  if (!v) return null;
  const me = view.me.id;
  const canVote = !!me && !view.me.ghost && !view.me.spectator && g.order.includes(me);
  const locked = !!me && v.locked.includes(me);
  const byId = new Map(view.players.map((p) => [p.id, p]));
  const voters = g.order.filter((id) => !g.ghosts.includes(id) && !g.left.includes(id));
  const lastClue = (id: string) => [...g.clues].reverse().find((c) => c.playerId === id && c.kind === 'typed')?.text;

  const choose = (target: string) => {
    if (!canVote || locked) return;
    play('click');
    haptic('select', true);
    void act({ type: 'castVote', target });
  };

  return (
    <>
      <header className="flex items-center justify-between gap-3 pt-2">
        <div>
          <p className="label">{v.runoff ? 'Tie! Runoff vote' : 'Secret vote'}</p>
          <h2 className="font-display text-3xl font-bold">{canVote ? 'Who is the imposter?' : 'Everyone is voting…'}</h2>
        </div>
        <TimerRing endsAt={v.endsAt} startedAt={v.endsAt - view.settings.voteSec * 1000} size={60} tone="tomato" />
      </header>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {v.candidates.map((id) => {
          const p = byId.get(id);
          if (!p) return null;
          const self = id === me;
          const selected = v.myVote === id;
          return (
            <motion.button
              key={id}
              type="button"
              data-testid={`vote-${p.name}`}
              disabled={!canVote || self || locked}
              whileTap={{ scale: 0.95 }}
              onClick={() => choose(id)}
              aria-pressed={selected}
              className={`relative flex flex-col items-center gap-1.5 rounded-3xl border-[3px] border-ink p-3 transition-all ${
                selected ? 'bg-tomato text-paper shadow-chunky-lg -translate-y-1' : 'bg-paper shadow-chunky'
              } ${self ? 'opacity-40' : ''}`}
            >
              <Avatar player={p} size={64} />
              <span className="w-full truncate font-display text-lg font-bold">{p.name}</span>
              {lastClue(id) && <span className={`text-sm font-semibold ${selected ? 'text-paper/85' : 'text-ink-soft'}`}>“{lastClue(id)}”</span>}
              {self && <span className="text-xs font-bold">that's you</span>}
              {selected && (
                <span className="absolute -right-2 -top-2 rotate-12">
                  <Emoji char="👉" size={34} />
                </span>
              )}
            </motion.button>
          );
        })}
        {v.includeNone && (
          <motion.button
            type="button"
            disabled={!canVote || locked}
            whileTap={{ scale: 0.95 }}
            onClick={() => choose(NONE_VOTE)}
            aria-pressed={v.myVote === NONE_VOTE}
            className={`flex flex-col items-center justify-center gap-1.5 rounded-3xl border-[3px] border-dashed border-ink p-3 ${
              v.myVote === NONE_VOTE ? 'bg-teal text-paper shadow-chunky-lg' : 'bg-teal-soft shadow-chunky'
            }`}
          >
            <Emoji char="🙅" size={56} />
            <span className="font-display text-lg font-bold">No imposter!</span>
          </motion.button>
        )}
      </section>

      <section className="panel flex flex-col items-center gap-3 p-4">
        {canVote && (
          <Button
            tone={locked ? 'leaf' : 'ink'}
            size="xl"
            block
            disabled={locked || !v.myVote}
            onClick={async () => {
              if (await act({ type: 'lockVote' })) haptic('success', true);
            }}
          >
            <Lock size={22} strokeWidth={2.5} /> {locked ? 'Vote locked' : v.myVote ? 'Lock in my vote' : 'Tap a suspect'}
          </Button>
        )}
        <p className="label">
          {v.locked.length}/{voters.length} locked in
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          {voters.map((id) => {
            const p = byId.get(id);
            return p ? (
              <Avatar
                key={id}
                player={p}
                size={36}
                dimmed={!v.voted.includes(id)}
                badge={v.locked.includes(id) ? <Emoji char="🔒" size={16} /> : v.voted.includes(id) ? <Emoji char="✍️" size={16} /> : undefined}
              />
            ) : null;
          })}
        </div>
      </section>
    </>
  );
}
