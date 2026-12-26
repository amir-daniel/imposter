import type { RoomView } from '@shared/engine/view';
import { Eye } from 'lucide-react';
import { useState } from 'react';
import { Emoji } from '@/components/Emoji';
import { ReactionBar } from '@/components/Reactions';
import { RoleCard } from '@/components/RoleCard';
import { Button, Sheet } from '@/components/ui';
import { act } from '@/lib/room-store';
import { DiscussionPhase } from './DiscussionPhase';
import { LastChancePhase } from './LastChancePhase';
import { RevealPhase } from './RevealPhase';
import { TurnsPhase } from './TurnsPhase';
import { VoteRevealPhase } from './VoteRevealPhase';
import { VotingPhase } from './VotingPhase';

export function GameScreen({ view }: { view: RoomView }) {
  const g = view.game;
  const [peek, setPeek] = useState(false);
  const [abortOpen, setAbortOpen] = useState(false);
  if (!g) return null;
  const watching = view.me.spectator;
  const ghost = view.me.ghost;

  return (
    <main className="safe-top mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-3 px-4 pb-28 sm:px-6">
      {view.me.isHost && (
        <div className="flex justify-end">
          <button type="button" className="text-xs font-bold text-ink-soft underline-offset-2 hover:underline" onClick={() => setAbortOpen(true)}>
            End game
          </button>
          <Sheet open={abortOpen} onOpenChange={setAbortOpen} title="End this game?">
            <p className="mb-4 text-ink-soft">Everyone goes back to the lobby. Nobody scores points for this game.</p>
            <Button
              tone="tomato"
              size="lg"
              block
              onClick={() => {
                void act({ type: 'abortGame' });
                setAbortOpen(false);
              }}
            >
              End game
            </Button>
          </Sheet>
        </div>
      )}
      {(watching || ghost) && (
        <div className="mt-1 flex items-center justify-center gap-2 rounded-2xl border-[3px] border-ink bg-sky-soft px-3 py-2 text-center font-semibold">
          <Emoji char={ghost ? '👻' : '🍿'} size={24} />
          {ghost ? "You're a ghost now: watch and react!" : "You'll join the next game. Enjoy the show!"}
        </div>
      )}
      {g.phase === 'reveal' && <RevealPhase view={view} />}
      {g.phase === 'turns' && <TurnsPhase view={view} />}
      {g.phase === 'discussion' && <DiscussionPhase view={view} />}
      {g.phase === 'voting' && <VotingPhase view={view} />}
      {g.phase === 'voteReveal' && <VoteRevealPhase view={view} />}
      {g.phase === 'lastChance' && <LastChancePhase view={view} />}

      <div className="safe-bottom fixed inset-x-0 bottom-0 z-20 px-3 pt-2">
        <div className="mx-auto flex max-w-3xl items-center gap-2">
          {view.card && g.phase !== 'reveal' && (
            <Button size="md" tone="mustard" className="!h-[58px] shrink-0" onClick={() => setPeek(true)} aria-label="Peek at my card">
              <Eye size={20} strokeWidth={2.5} />
              <span className="hidden sm:inline">My card</span>
            </Button>
          )}
          <div className="min-w-0 flex-1">
            <ReactionBar compact onReact={(emoji) => act({ type: 'react', emoji })} />
          </div>
        </div>
      </div>

      {view.card && (
        <Sheet open={peek} onOpenChange={setPeek} title="Your card">
          <div className="pb-6">
            <RoleCard card={view.card} players={view.players} compact />
            <p className="mt-3 text-center text-sm text-ink-soft">Hold the card to peek. Check nobody's looking!</p>
          </div>
        </Sheet>
      )}
    </main>
  );
}
