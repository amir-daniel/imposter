import type { GameView, RoomView } from '@shared/engine/view';
import { motion } from 'motion/react';
import { useState } from 'react';
import { Avatar } from '@/components/Avatar';
import { Emoji } from '@/components/Emoji';
import { Countdown } from '@/components/Timer';
import { Button } from '@/components/ui';
import { act } from '@/lib/room-store';

export function LastChancePhase({ view }: { view: RoomView }) {
  const g = view.game as GameView;
  const lc = g.lastChance;
  const [guess, setGuess] = useState('');
  if (!lc) return null;
  const imposter = view.players.find((p) => p.id === lc.imposterId);
  const isMe = view.me.id === lc.imposterId;
  const spoken = view.settings.clueMode === 'spoken';
  const isCrewJudge = !!view.me.id && !isMe && g.order.includes(view.me.id) && !!lc.judging;
  const myJudgement =
    view.me.id && lc.judging ? (lc.judging.yes.includes(view.me.id) ? true : lc.judging.no.includes(view.me.id) ? false : null) : null;
  const decided = lc.result !== null;

  return (
    <section className="flex flex-1 flex-col items-center gap-4 pt-4 text-center">
      {imposter && <Avatar player={imposter} size={96} animated />}
      <h2 className="font-display text-3xl font-bold leading-tight">
        {isMe ? 'Caught! One last chance…' : `${imposter?.name ?? 'The imposter'} gets one last chance!`}
      </h2>
      <p className="max-w-sm text-ink-soft">
        {isMe ? 'Guess the secret word to steal the win.' : 'If they guess the secret word, the imposters steal the win.'}
      </p>
      {!decided && (
        <span className="chip text-lg">
          <Emoji char="⏳" size={20} /> <Countdown endsAt={lc.endsAt} />
        </span>
      )}

      {lc.mode === 'choice' && lc.options && (
        <div className="grid w-full grid-cols-2 gap-3">
          {lc.options.map((o) => {
            const chosen = lc.guess === o;
            return (
              <motion.div key={o} animate={chosen ? { scale: [1, 1.08, 1] } : {}}>
                <Button
                  block
                  size="lg"
                  tone={chosen ? (lc.result ? 'leaf' : lc.result === false ? 'tomato' : 'mustard') : 'paper'}
                  disabled={!isMe || decided || lc.guess !== null}
                  className="!h-auto min-h-14 py-2 leading-tight"
                  onClick={() => act({ type: 'submitGuess', guess: o })}
                >
                  {o}
                </Button>
              </motion.div>
            );
          })}
        </div>
      )}

      {lc.mode === 'free' && !spoken && isMe && lc.guess === null && (
        <form
          className="flex w-full gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (guess.trim()) void act({ type: 'submitGuess', guess });
          }}
        >
          <input
            value={guess}
            onChange={(e) => setGuess(e.target.value.slice(0, 40))}
            aria-label="Your guess"
            placeholder="The secret word is…"
            // biome-ignore lint/a11y/noAutofocus: only the caught imposter sees this field, and they have seconds to type.
            autoFocus
            className="h-14 min-w-0 flex-1 rounded-2xl border-[3px] border-ink bg-paper px-4 font-display text-xl font-semibold shadow-chunky-sm outline-none"
          />
          <Button type="submit" tone="tomato" size="lg" disabled={!guess.trim()}>
            Guess
          </Button>
        </form>
      )}

      {lc.mode === 'free' && spoken && !decided && (
        <div className="panel flex w-full flex-col items-center gap-3 p-4">
          {isMe ? (
            <>
              <Emoji char="🎤" size={56} animated />
              <p className="font-display text-2xl font-bold">Say your guess out loud!</p>
              <p className="text-ink-soft">The crew will judge it.</p>
            </>
          ) : isCrewJudge ? (
            <>
              <p className="font-display text-xl font-bold">Was the guess right?</p>
              <div className="grid w-full grid-cols-2 gap-3">
                <Button size="lg" tone={myJudgement === false ? 'tomato' : 'paper'} onClick={() => act({ type: 'judgeGuess', correct: false })}>
                  ❌ Wrong
                </Button>
                <Button size="lg" tone={myJudgement === true ? 'leaf' : 'paper'} onClick={() => act({ type: 'judgeGuess', correct: true })}>
                  ✅ Right
                </Button>
              </div>
              <p className="label">{lc.judging ? lc.judging.yes.length + lc.judging.no.length : 0} judged</p>
            </>
          ) : (
            <p className="font-semibold">The crew is judging the guess…</p>
          )}
        </div>
      )}

      {lc.guess !== null && lc.mode === 'free' && (
        <p className="chip text-xl">
          Guess: <b>“{lc.guess}”</b>
        </p>
      )}

      {decided && (
        <motion.div
          initial={{ scale: 0.5, rotate: -8, opacity: 0 }}
          animate={{ scale: 1, rotate: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 300, damping: 14 }}
          className={`panel flex w-full flex-col items-center gap-2 p-5 ${lc.result ? 'bg-tomato text-paper' : 'bg-leaf-soft'}`}
        >
          <Emoji char={lc.result ? '🎯' : '💨'} size={64} animated />
          <p className="font-display text-3xl font-bold">{lc.result ? 'Nailed it! Imposters steal the win!' : 'Wrong! The crew wins!'}</p>
        </motion.div>
      )}

      {decided && view.me.isHost && (
        <div className="flex flex-wrap justify-center gap-2">
          {lc.mode === 'free' && (
            <Button size="sm" onClick={() => act({ type: 'overrideGuess', correct: !lc.result })}>
              Actually, it was {lc.result ? 'wrong' : 'right'}
            </Button>
          )}
          <Button size="sm" tone="ink" onClick={() => act({ type: 'continue' })}>
            Continue ›
          </Button>
        </div>
      )}
    </section>
  );
}
