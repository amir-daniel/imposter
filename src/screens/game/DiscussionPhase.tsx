import type { GameView, RoomView } from '@shared/engine/view';
import { Avatar } from '@/components/Avatar';
import { ClueBoard } from '@/components/ClueBoard';
import { Emoji } from '@/components/Emoji';
import { Countdown } from '@/components/Timer';
import { Button } from '@/components/ui';
import { act } from '@/lib/room-store';

export function DiscussionPhase({ view }: { view: RoomView }) {
  const g = view.game as GameView;
  const d = g.discussion;
  if (!d) return null;
  const me = view.me.id;
  const ready = !!me && d.ready.includes(me);
  const canAct = !!me && !view.me.ghost && !view.me.spectator;
  const byId = new Map(view.players.map((p) => [p.id, p]));

  return (
    <>
      <header className="flex flex-col items-center gap-1 pt-2 text-center">
        <Emoji char="🗣️" size={56} animated />
        <h2 className="font-display text-3xl font-bold">Discuss!</h2>
        <p className="max-w-sm text-ink-soft">Who gave a weird clue? Accuse, defend, bluff. Then vote.</p>
        {d.endsAt && (
          <span className="chip mt-1 text-xl">
            <Emoji char="⏳" size={22} /> <Countdown endsAt={d.endsAt} />
          </span>
        )}
      </header>

      <section className="panel p-4">
        <ClueBoard clues={g.clues} players={view.players} spoken={view.settings.clueMode === 'spoken'} />
      </section>

      <section className="panel flex flex-col items-center gap-3 p-4">
        <Button tone={ready ? 'leaf' : 'tomato'} size="xl" block disabled={!canAct} onClick={() => act({ type: 'toggleReady' })} aria-pressed={ready}>
          <Emoji char="🗳️" size={30} /> {ready ? "I'm ready (tap to undo)" : 'Ready to vote'}
        </Button>
        <p className="label">
          {d.ready.length}/{d.needed} ready: voting starts when everyone is
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          {g.order
            .filter((id) => !g.ghosts.includes(id) && !g.left.includes(id))
            .map((id) => {
              const p = byId.get(id);
              return p ? (
                <Avatar
                  key={id}
                  player={p}
                  size={40}
                  dimmed={!d.ready.includes(id)}
                  badge={d.ready.includes(id) ? <Emoji char="✅" size={18} /> : undefined}
                />
              ) : null;
            })}
        </div>
        {view.me.isHost && (
          <Button size="sm" onClick={() => act({ type: 'forceVote' })}>
            Start the vote now
          </Button>
        )}
      </section>
    </>
  );
}
