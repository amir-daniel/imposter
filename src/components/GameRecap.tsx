import type { GameResult } from '@shared/engine/types';
import type { PublicPlayer } from '@shared/engine/view';
import { motion } from 'motion/react';
import { Avatar } from './Avatar';
import { Emoji } from './Emoji';
import { OUTCOME_TEXT } from './results';

export function GameRecap({ result, players, big, meId }: { result: GameResult; players: PublicPlayer[]; big?: boolean; meId?: string | null }) {
  const o = OUTCOME_TEXT[result.outcome];
  const byId = new Map(players.map((p) => [p.id, p]));
  const imposters = result.imposters.map((id) => byId.get(id)).filter((p): p is PublicPlayer => !!p);
  const mine = meId ? result.summaries[meId] : undefined;
  const crewWon = result.winner === 'crew';

  return (
    <div className="flex w-full flex-col items-center gap-5 text-center">
      <motion.div
        initial={{ scale: 0.3, rotate: -12 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 260, damping: 12 }}
      >
        <Emoji char={o.emoji} size={big ? 160 : 96} animated />
      </motion.div>
      <div>
        <h2
          className={`font-display font-bold leading-none ${crewWon ? 'text-teal' : result.winner === 'nobody' ? 'text-ink' : 'text-tomato'} ${big ? 'text-8xl' : 'text-5xl'}`}
          style={{ WebkitTextStroke: big ? '3px var(--color-ink)' : '2px var(--color-ink)', paintOrder: 'stroke fill' }}
        >
          {o.title}
        </h2>
        <p className={`mt-2 font-semibold text-ink-soft ${big ? 'text-3xl' : 'text-lg'}`}>{o.body}</p>
        {mine && (
          <p
            className={`mt-2 inline-block rounded-full border-2 border-ink px-3 py-0.5 font-display font-bold ${mine.won ? 'bg-leaf-soft' : 'bg-blush'}`}
          >
            {mine.won ? 'You won!' : 'You lost this one'} · you were {mine.role === 'imposter' ? 'the imposter' : 'crew'}
          </p>
        )}
      </div>

      <motion.div
        initial={{ rotateX: 90, opacity: 0 }}
        animate={{ rotateX: 0, opacity: 1 }}
        transition={{ delay: 0.5, type: 'spring', stiffness: 200, damping: 16 }}
        className={`panel flex flex-col items-center gap-1 bg-paper ${big ? 'px-16 py-8' : 'px-8 py-5'}`}
      >
        <span className="label">The secret word was</span>
        <span className={`font-display font-bold ${big ? 'text-7xl' : 'text-4xl'}`}>{result.word}</span>
        {result.definition && <span className={`max-w-md font-medium text-ink-soft ${big ? 'text-3xl' : 'text-base'}`}>{result.definition}</span>}
        <span className="chip mt-1">{result.categoryName}</span>
        {result.undercover && (
          <span className={`mt-2 ${big ? 'text-2xl' : ''}`}>
            The imposter had <b className="font-display">{result.decoy}</b>
          </span>
        )}
        {result.guess && (
          <span className={`mt-2 text-ink-soft ${big ? 'text-2xl' : ''}`}>
            Last-chance guess: <b>{result.guess.guess ?? 'nothing'}</b> {result.guess.correct ? '✅' : '❌'}
          </span>
        )}
      </motion.div>

      <div className="flex flex-col items-center gap-2">
        <span className="label">{imposters.length === 1 ? 'The imposter' : imposters.length ? 'The imposters' : 'Imposters'}</span>
        {imposters.length ? (
          <div className="flex flex-wrap justify-center gap-4">
            {imposters.map((p, i) => (
              <motion.div key={p.id} initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.9 + i * 0.2 }}>
                <Avatar player={p} size={big ? 120 : 72} showName animated badge={<Emoji char="😈" size={big ? 44 : 28} />} />
              </motion.div>
            ))}
          </div>
        ) : (
          <span className="font-display text-xl font-bold">None! 🙅</span>
        )}
      </div>
    </div>
  );
}
