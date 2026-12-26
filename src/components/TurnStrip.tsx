import type { GameView, PublicPlayer } from '@shared/engine/view';
import { Check } from 'lucide-react';
import { Avatar } from './Avatar';
import { TimerRing } from './Timer';

/** The row of players in turn order with the current speaker highlighted. */
export function TurnStrip({ game, players, size = 48 }: { game: GameView; players: PublicPlayer[]; size?: number }) {
  const byId = new Map(players.map((p) => [p.id, p]));
  const spokeThisRound = new Set(game.clues.filter((c) => c.cycle === game.cycle && c.round === game.round).map((c) => c.playerId));
  const current = game.turn?.playerId;
  return (
    <ol className="no-scrollbar flex gap-3 overflow-x-auto px-1 pb-2 pt-3" aria-label="Turn order">
      {game.order.map((id) => {
        const p = byId.get(id);
        if (!p) return null;
        const ghost = game.ghosts.includes(id);
        const left = game.left.includes(id);
        const isCurrent = id === current;
        return (
          <li key={id} className="relative shrink-0" aria-current={isCurrent ? 'step' : undefined}>
            <Avatar
              player={p}
              size={size}
              active={isCurrent}
              ghost={ghost}
              dimmed={left}
              showName
              badge={
                spokeThisRound.has(id) && !isCurrent ? (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-ink bg-leaf text-paper">
                    <Check size={14} strokeWidth={4} />
                  </span>
                ) : isCurrent && game.turn?.endsAt ? (
                  <TimerRing endsAt={game.turn.endsAt} startedAt={game.turn.startedAt} size={28} pausedAt={game.pausedAt} tone="tomato" />
                ) : undefined
              }
            />
          </li>
        );
      })}
    </ol>
  );
}
