import type { GameView, RoomView } from '@shared/engine/view';
import { Button } from '@/components/ui';
import { VoteRevealShow } from '@/components/VoteRevealShow';
import { act } from '@/lib/room-store';

export function VoteRevealPhase({ view }: { view: RoomView }) {
  const g = view.game as GameView;
  const r = g.reveal;
  if (!r) return null;
  return (
    <section className="flex flex-1 flex-col justify-center gap-6 py-6">
      <VoteRevealShow
        record={r.record}
        startedAt={r.startedAt}
        players={view.players}
        ejectedRole={r.ejectedRole}
        willContinue={r.next === 'continue'}
      />
      {view.me.isHost && (
        <div className="flex justify-center">
          <Button size="sm" quiet onClick={() => act({ type: 'continue' })}>
            Skip ›
          </Button>
        </div>
      )}
    </section>
  );
}
