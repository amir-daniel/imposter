import type { GameView, PublicPlayer, RoomView } from '@shared/engine/view';
import { CLUE_MAX_CHARS } from '@shared/text';
import { Send } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { Avatar } from '@/components/Avatar';
import { ClueBoard } from '@/components/ClueBoard';
import { Emoji } from '@/components/Emoji';
import { TimerRing } from '@/components/Timer';
import { TurnStrip } from '@/components/TurnStrip';
import { Button } from '@/components/ui';
import { secondsLeft, useServerNow } from '@/lib/clock';
import { haptic } from '@/lib/device';
import { act, useRoom } from '@/lib/room-store';
import { play } from '@/lib/sound';

export function TurnsPhase({ view }: { view: RoomView }) {
  const g = view.game as GameView;
  const turn = g.turn;
  const current = view.players.find((p) => p.id === turn?.playerId);
  const myTurn = !!turn && turn.playerId === view.me.id;
  const spoken = view.settings.clueMode === 'spoken';

  return (
    <>
      <header className="flex items-center justify-between pt-1">
        <div>
          <p className="label">{g.cycle > 0 ? `Extra round after vote ${g.cycle}` : `Round ${g.round} of ${g.roundsThisCycle}`}</p>
          <h2 className="font-display text-2xl font-bold">{myTurn ? 'Your turn!' : current ? `${current.name}'s turn` : 'Next up…'}</h2>
        </div>
        {g.imposterCount !== null ? (
          <span className="chip">
            <Emoji char="🤫" size={18} /> {g.imposterCount} imposter{g.imposterCount === 1 ? '' : 's'}
          </span>
        ) : (
          <span className="chip">
            <Emoji char="🌪️" size={18} /> ? imposters
          </span>
        )}
      </header>

      <TurnStrip game={g} players={view.players} />

      <AnimatePresence mode="wait">
        <motion.section
          key={turn ? `${turn.playerId}-${turn.startedAt}` : 'none'}
          initial={{ y: 16, opacity: 0, rotate: -1 }}
          animate={{ y: 0, opacity: 1, rotate: 0 }}
          exit={{ y: -16, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 300, damping: 26 }}
          className={`panel p-4 ${myTurn ? 'bg-mustard-soft' : ''}`}
        >
          {turn &&
            current &&
            (myTurn && !view.me.ghost ? <MyTurn view={view} spoken={spoken} /> : <TheirTurn game={g} player={current} spoken={spoken} />)}
        </motion.section>
      </AnimatePresence>

      <EarlyVote view={view} />

      <section className="panel p-4">
        <h3 className="label mb-2">Clues so far</h3>
        <ClueBoard clues={g.clues} players={view.players} spoken={spoken} emptyText={spoken ? 'Listen closely to each clue!' : 'No clues yet.'} />
      </section>

      {g.earlyVote.petition && <PetitionOverlay view={view} />}
    </>
  );
}

function MyTurn({ view, spoken }: { view: RoomView; spoken: boolean }) {
  const g = view.game as GameView;
  const turn = g.turn;
  const now = useServerNow(200);
  const [text, setText] = useState('');
  const lastDraft = useRef('');
  const inputRef = useRef<HTMLInputElement>(null);
  const left = secondsLeft(turn?.endsAt, g.pausedAt ?? now);
  const minLeft = secondsLeft(turn?.minEndsAt, g.pausedAt ?? now) ?? 0;
  const maxWords = view.settings.clueMaxWords;
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;

  useEffect(() => {
    if (!spoken) inputRef.current?.focus();
  }, [spoken]);

  // Keep the server's copy of the draft fresh so a timeout submits what you typed.
  useEffect(() => {
    if (spoken || turn?.submitted) return;
    const id = setTimeout(() => {
      if (text !== lastDraft.current) {
        lastDraft.current = text;
        void useRoom.getState().send({ type: 'draft', text });
      }
    }, 350);
    return () => clearTimeout(id);
  }, [text, spoken, turn?.submitted]);

  const lastTick = useRef<number | null>(null);
  useEffect(() => {
    if (left !== null && left <= 5 && left > 0 && lastTick.current !== left && !turn?.submitted) {
      lastTick.current = left;
      play('tick');
      if (left <= 3) haptic('tap');
    }
  }, [left, turn?.submitted]);

  if (!turn) return null;

  if (turn.submitted) {
    return (
      <div className="flex flex-col items-center gap-2 py-2 text-center">
        <Emoji char={spoken ? '🎤' : '🔒'} size={52} />
        <p className="font-display text-2xl font-bold">{spoken ? 'Nice one!' : 'Locked in!'}</p>
        {g.myPending && <p className="chip text-lg">“{g.myPending}”</p>}
        {minLeft > 0 && <p className="text-ink-soft">Revealing to everyone in {minLeft}s…</p>}
      </div>
    );
  }

  if (spoken) {
    return (
      <div className="flex flex-col items-center gap-3 py-2 text-center">
        <div className="flex items-center gap-3">
          <Emoji char="🎤" size={60} animated className="animate-wiggle" />
          {turn.endsAt && <TimerRing endsAt={turn.endsAt} startedAt={turn.startedAt} pausedAt={g.pausedAt} size={64} tone="tomato" />}
        </div>
        <p className="font-display text-2xl font-bold">Say your clue out loud!</p>
        <p className="text-ink-soft">One word that proves you know the secret… without giving it away.</p>
        <Button tone="tomato" size="xl" block onClick={() => act({ type: 'doneSpeaking' })}>
          I said it ✓
        </Button>
        {minLeft > 0 && <p className="text-sm text-ink-soft">The next player goes after at least {minLeft}s.</p>}
      </div>
    );
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!text.trim()) return;
        if (await act({ type: 'submitClue', text })) haptic('success', true);
        else haptic('warn', true);
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="font-semibold">Give a clue: {maxWords === 1 ? 'one word' : `up to ${maxWords} words`}</p>
        {turn.endsAt && <TimerRing endsAt={turn.endsAt} startedAt={turn.startedAt} pausedAt={g.pausedAt} size={56} tone="tomato" />}
      </div>
      <div className="flex gap-2">
        <input
          ref={inputRef}
          value={text}
          onChange={(e) => setText(e.target.value.slice(0, CLUE_MAX_CHARS))}
          maxLength={CLUE_MAX_CHARS}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="send"
          aria-label="Your clue"
          placeholder="Your clue…"
          className="h-14 min-w-0 flex-1 rounded-2xl border-[3px] border-ink bg-paper px-4 font-display text-2xl font-semibold shadow-chunky-sm outline-none placeholder:text-ink-soft/40 focus:bg-paper"
        />
        <Button type="submit" tone="tomato" size="lg" disabled={!text.trim() || words > maxWords} aria-label="Lock in clue">
          <Send size={22} strokeWidth={2.5} />
        </Button>
      </div>
      {words > maxWords && <p className="text-sm font-semibold text-tomato">{maxWords === 1 ? 'One word only!' : `Up to ${maxWords} words.`}</p>}
      {minLeft > 0 && <p className="text-sm text-ink-soft">Take your time: clues are revealed after {minLeft}s anyway.</p>}
    </form>
  );
}

function TheirTurn({ game: g, player, spoken }: { game: GameView; player: PublicPlayer; spoken: boolean }) {
  const turn = g.turn;
  if (!turn) return null;
  const typing = g.typing.includes(player.id);
  return (
    <div className="flex items-center gap-4">
      <Avatar player={player} size={72} active />
      <div className="min-w-0 flex-1">
        <p className="font-display text-2xl font-bold">{player.name}</p>
        <p className="text-lg font-semibold text-ink-soft">
          {turn.submitted ? (
            <span className="text-leaf">{spoken ? 'Done ✓' : 'Locked in ✓, revealing soon…'}</span>
          ) : spoken ? (
            '🎤 is giving a clue…'
          ) : typing ? (
            <span className="inline-flex items-center gap-1">
              ✍️ typing
              <motion.span animate={{ opacity: [0.2, 1, 0.2] }} transition={{ repeat: Number.POSITIVE_INFINITY, duration: 1.2 }}>
                …
              </motion.span>
            </span>
          ) : (
            '🤔 is thinking…'
          )}
        </p>
        {!player.connected && <p className="text-sm font-semibold text-tomato">Disconnected: skipping soon</p>}
      </div>
      {turn.endsAt && <TimerRing endsAt={turn.endsAt} startedAt={turn.startedAt} pausedAt={g.pausedAt} size={56} />}
    </div>
  );
}

function EarlyVote({ view }: { view: RoomView }) {
  const g = view.game as GameView;
  const ev = g.earlyVote;
  if (ev.style === 'off') return null;
  const me = view.me.id;
  const canAct = !!me && !view.me.ghost && !view.me.spectator;
  const byId = new Map(view.players.map((p) => [p.id, p]));

  if (!ev.available) {
    return (
      <p className="text-center text-sm font-semibold text-ink-soft">
        <Emoji char="🚨" size={18} /> Early voting opens after round 1
      </p>
    );
  }

  if (ev.style === 'counter') {
    const mine = !!me && ev.want.includes(me);
    return (
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center gap-3">
          <Button
            tone={mine ? 'tomato' : 'paper'}
            size="lg"
            className="flex-1"
            disabled={!canAct}
            onClick={() => act({ type: 'toggleWantVote' })}
            aria-pressed={mine}
          >
            <Emoji char="🚨" size={26} /> {mine ? "I'm ready to vote" : 'Vote now?'}
            <span className="rounded-full border-2 border-ink bg-paper px-2 text-base text-ink">
              {ev.want.length}/{ev.eligible}
            </span>
          </Button>
          <div className="flex -space-x-2">
            {ev.want.map((id) => {
              const p = byId.get(id);
              return p ? <Emoji key={id} char={p.emoji} size={30} className="rounded-full border-2 border-ink bg-paper" /> : null;
            })}
          </div>
        </div>
        <p className="text-center text-sm font-semibold text-ink-soft">
          {ev.needed <= 1
            ? 'One tap starts the vote'
            : ev.needed >= ev.eligible
              ? `Voting starts when all ${ev.eligible} tap`
              : `Voting starts at ${ev.needed} of ${ev.eligible}`}
        </p>
      </div>
    );
  }

  const used = !!me && ev.calledThisRound.includes(me);
  return (
    <Button tone="paper" size="lg" block disabled={!canAct || used || !!ev.petition} onClick={() => act({ type: 'callVote' })}>
      <Emoji char="🚨" size={26} /> {used ? 'You can call again next round' : 'Call a vote'}
    </Button>
  );
}

function PetitionOverlay({ view }: { view: RoomView }) {
  const g = view.game as GameView;
  const p = g.earlyVote.petition;
  const now = useServerNow(200);
  if (!p) return null;
  const caller = view.players.find((x) => x.id === p.callerId);
  const me = view.me.id;
  const isCaller = me === p.callerId;
  const voted = !!me && (p.agree.includes(me) || p.disagree.includes(me));
  const canVote = !!me && !view.me.ghost && !view.me.spectator && !isCaller;
  const left = secondsLeft(p.endsAt, now) ?? 0;
  const byId = new Map(view.players.map((x) => [x.id, x]));

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="fixed inset-0 z-40 flex items-end justify-center bg-ink/50 p-4 backdrop-blur-sm sm:items-center"
      role="alertdialog"
      aria-label="Vote call"
    >
      <motion.div
        initial={{ scale: 0.7, rotate: -4, y: 40 }}
        animate={{ scale: 1, rotate: 0, y: 0 }}
        transition={{ type: 'spring', stiffness: 300, damping: 18 }}
        className="panel flex w-full max-w-md flex-col items-center gap-3 bg-paper p-5 text-center"
      >
        <motion.div animate={{ rotate: [0, -15, 15, -15, 0] }} transition={{ repeat: Number.POSITIVE_INFINITY, duration: 1 }}>
          <Emoji char="🚨" size={72} animated />
        </motion.div>
        <h2 className="font-display text-3xl font-bold leading-tight">
          {isCaller ? 'You called a vote!' : `${caller?.emoji ?? ''} ${caller?.name ?? 'Someone'} wants to vote now!`}
        </h2>
        <p className="text-ink-soft">
          Needs {g.earlyVote.needed} of {g.earlyVote.eligible} · {left}s left · the turn timer is paused
        </p>
        <div className="flex min-h-10 flex-wrap justify-center gap-1">
          {p.agree.map((id) => {
            const x = byId.get(id);
            return x ? (
              <span key={id} className="chip bg-leaf-soft !px-2">
                <Emoji char={x.emoji} size={20} /> {x.name}
              </span>
            ) : null;
          })}
        </div>
        {canVote && !voted && (
          <div className="grid w-full grid-cols-2 gap-3">
            <Button tone="paper" size="lg" onClick={() => act({ type: 'respondPetition', agree: false })}>
              Keep playing
            </Button>
            <Button tone="tomato" size="lg" onClick={() => act({ type: 'respondPetition', agree: true })}>
              Agree!
            </Button>
          </div>
        )}
        {(voted || isCaller) && <p className="font-semibold">Waiting for the others…</p>}
      </motion.div>
    </motion.div>
  );
}
