import type { PublicPlayer, SecretCard } from '@shared/engine/view';
import { useState } from 'react';
import { haptic } from '@/lib/device';
import { play } from '@/lib/sound';
import { Emoji } from './Emoji';
import { FlipCard } from './FlipCard';

interface RoleCardProps {
  card: SecretCard;
  players: PublicPlayer[];
  onFirstReveal?(): void;
  compact?: boolean;
  /** Show the face without holding (used by the visual-test gallery). */
  open?: boolean;
}

/**
 * Press-and-hold to peek. Both roles use the same card colour, layout and text size so a
 * neighbour glancing over can't tell who the imposter is.
 */
export function RoleCard({ card, players, onFirstReveal, compact, open }: RoleCardProps) {
  const [held, setHeld] = useState(false);
  const [seen, setSeen] = useState(false);
  const start = () => {
    if (!held) {
      play('card-flip');
      haptic('select', true);
    }
    setHeld(true);
    if (!seen) {
      setSeen(true);
      onFirstReveal?.();
    }
  };
  const stop = () => setHeld(false);
  const teammates = card.teammates.map((id) => players.find((p) => p.id === id)).filter((p): p is PublicPlayer => !!p);
  const height = compact ? 260 : 340;

  const back = (
    <div className="relative flex h-full flex-col items-center justify-center gap-3 overflow-hidden rounded-[1.6rem] border-[3px] border-ink bg-tomato text-paper shadow-chunky-lg">
      <div
        className="absolute inset-3 rounded-[1.1rem] border-2 border-paper/60"
        style={{ backgroundImage: 'repeating-linear-gradient(45deg, rgba(255,250,240,0.13) 0 10px, transparent 10px 20px)' }}
      />
      <Emoji char="🤫" size={compact ? 64 : 84} className="relative animate-float" />
      <span className="relative font-display text-2xl font-bold">Hold to peek</span>
      <span className="relative text-sm font-semibold opacity-90">Keep it secret!</span>
    </div>
  );

  const face = (
    <div className="flex h-full flex-col items-center justify-center gap-2 rounded-[1.6rem] border-[3px] border-ink bg-paper px-4 text-center shadow-chunky-lg">
      <span className="label">{card.kind === 'imposter' ? 'You are the' : 'Secret word'}</span>
      <span data-testid="card-word" className="break-words font-display text-[2.1rem] font-bold leading-tight">
        {card.kind === 'imposter' ? 'Imposter' : card.word}
      </span>
      {card.definition && (
        <span data-testid="card-definition" className="text-sm font-medium leading-snug text-ink-soft">
          {card.definition}
        </span>
      )}
      {card.category && (
        <span className="chip mt-1">
          <span className="text-ink-soft">Category</span> {card.category}
        </span>
      )}
      {card.hint && (
        <span className="chip">
          <span className="text-ink-soft">Hint</span> {card.hint}
        </span>
      )}
      {card.kind === 'imposter' && !card.category && !card.hint && <span className="text-sm text-ink-soft">No hints. Blend in!</span>}
      {teammates.length > 0 && (
        <div className="mt-2 flex flex-col items-center gap-1">
          <span className="label">Your partners</span>
          <div className="flex flex-wrap justify-center gap-1">
            {teammates.map((t) => (
              <span key={t.id} className="chip !px-2 !py-0.5">
                <Emoji char={t.emoji} size={18} /> {t.name}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex w-full flex-col items-center gap-3">
      <button
        type="button"
        aria-label="Hold to see your card"
        onPointerDown={(e) => {
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // Synthetic or already-released pointers can't be captured; holding still works.
          }
          start();
        }}
        onPointerUp={stop}
        onPointerCancel={stop}
        onPointerLeave={stop}
        onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && start()}
        onKeyUp={stop}
        onContextMenu={(e) => e.preventDefault()}
        className="w-[250px] max-w-full select-none [-webkit-touch-callout:none]"
        style={{ height }}
      >
        <FlipCard flipped={open || held} front={back} back={face} className="h-full w-full" />
      </button>
    </div>
  );
}
