import type { Command } from '@shared/engine/engine';
import { NONE_VOTE, type RoomState } from '@shared/engine/types';
import { buildView, cardFor, type PublicPlayer, type RoomView } from '@shared/engine/view';
import { AVATARS } from '@shared/protocol';
import { MAX_PLAYERS, MIN_PLAYERS, maxImpostersFor } from '@shared/settings';
import { ArrowDown, ArrowLeft, ArrowUp, Settings2, Trash2, UserPlus } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useLocation } from 'wouter';
import { Avatar } from '@/components/Avatar';
import { ClueBoard } from '@/components/ClueBoard';
import { Emoji } from '@/components/Emoji';
import { GameRecap } from '@/components/GameRecap';
import { Podium } from '@/components/Podium';
import { RoleCard } from '@/components/RoleCard';
import { resultRows } from '@/components/results';
import { SettingsSheet } from '@/components/SettingsSheet';
import { Countdown, TimerRing } from '@/components/Timer';
import { TurnStrip } from '@/components/TurnStrip';
import { Button, IconButton, Sheet } from '@/components/ui';
import { VoteRevealShow } from '@/components/VoteRevealShow';
import { announce, useAchievements } from '@/lib/achievements';
import { useServerNow } from '@/lib/clock';
import { haptic, useWakeLock } from '@/lib/device';
import { useLocal } from '@/lib/local-store';
import { useProfile } from '@/lib/profile';
import { useGameSounds } from '@/lib/use-game-sounds';
import { Awards } from '../FinalScreen';

export function PassAndPlay() {
  const { ready, state, load } = useLocal();
  useEffect(() => {
    void load();
  }, [load]);
  const now = useServerNow(500);
  const view = useMemo(() => (state ? buildView(state, { id: null, kind: 'tv' }, now) : null), [state, now]);
  useWakeLock(state?.phase === 'game');
  useGameSounds(view, { tv: true });
  useLocalAchievements(state);

  if (!ready || !state || !view) {
    return (
      <main className="flex min-h-dvh items-center justify-center">
        <Emoji char="🃏" size={80} className="animate-float" />
      </main>
    );
  }
  return (
    <main className="safe-top safe-bottom mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-4 px-4 sm:px-6">
      {state.phase === 'lobby' && <LocalSetup state={state} view={view} />}
      {state.phase === 'game' && <LocalGame state={state} view={view} />}
      {state.phase === 'results' && <LocalResults key={state.result?.gameId} view={view} />}
      {state.phase === 'final' && <LocalFinal view={view} />}
    </main>
  );
}

const run = (actor: string, cmd: Command) => {
  const res = useLocal.getState().apply(actor, cmd);
  if (!res.ok) toast.error(res.error);
  return res.ok;
};

function LocalSetup({ state, view }: { state: RoomState; view: RoomView }) {
  const [, navigate] = useLocation();
  const local = useLocal();
  const profile = useProfile();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const taken = new Set(state.players.map((p) => p.emoji));
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState<string>(AVATARS.find((a) => !taken.has(a)) ?? AVATARS[0]);

  useEffect(() => {
    if (state.players.length === 0 && profile.name && profile.emoji) local.addPlayer(profile.name, profile.emoji);
  }, [state.players.length, profile.name, profile.emoji, local]);

  const add = () => {
    const res = local.addPlayer(name, emoji);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setName('');
    const used = new Set([...state.players.map((p) => p.emoji), emoji]);
    setEmoji(AVATARS.find((a) => !used.has(a)) ?? AVATARS[0]);
    setAdding(false);
  };

  return (
    <>
      <header className="flex items-center justify-between pt-1">
        <IconButton label="Back home" onClick={() => navigate('/')}>
          <ArrowLeft size={20} strokeWidth={3} />
        </IconButton>
        <h1 className="font-display text-3xl font-bold">Pass &amp; play</h1>
        <IconButton label="Settings" tone="mustard" onClick={() => setSettingsOpen(true)}>
          <Settings2 size={20} strokeWidth={2.5} />
        </IconButton>
      </header>
      <p className="text-center text-ink-soft">One phone, passed around the table. Add players in seating order: clues go around the circle.</p>

      <section className="panel flex flex-col gap-2 p-4">
        <h2 className="font-display text-2xl font-bold">
          Players{' '}
          <span className="text-ink-soft">
            {state.players.length}/{MAX_PLAYERS}
          </span>
        </h2>
        <AnimatePresence initial={false}>
          {state.players.map((p, i) => (
            <motion.div
              key={p.id}
              layout
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              className="flex items-center gap-3 rounded-2xl border-[3px] border-ink bg-paper px-3 py-2 shadow-chunky-sm"
            >
              <span className="w-5 text-center font-display font-bold text-ink-soft">{i + 1}</span>
              <Emoji char={p.emoji} size={34} />
              <span className="flex-1 truncate font-display text-lg font-semibold">{p.name}</span>
              {p.score > 0 && <span className="chip !shadow-none">{p.score} pts</span>}
              <button
                type="button"
                className="p-1.5 disabled:opacity-30"
                aria-label={`Move ${p.name} up`}
                disabled={i === 0}
                onClick={() => local.movePlayer(p.id, -1)}
              >
                <ArrowUp size={18} strokeWidth={3} />
              </button>
              <button
                type="button"
                className="p-1.5 disabled:opacity-30"
                aria-label={`Move ${p.name} down`}
                disabled={i === state.players.length - 1}
                onClick={() => local.movePlayer(p.id, 1)}
              >
                <ArrowDown size={18} strokeWidth={3} />
              </button>
              <button type="button" className="p-1.5 text-tomato" aria-label={`Remove ${p.name}`} onClick={() => local.removePlayer(p.id)}>
                <Trash2 size={18} strokeWidth={2.5} />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
        {state.players.length < MAX_PLAYERS && (
          <Button size="lg" tone="teal" onClick={() => setAdding(true)}>
            <UserPlus size={20} strokeWidth={2.5} /> Add player
          </Button>
        )}
      </section>

      <div className="mt-auto flex flex-col gap-2 pb-2">
        <Button tone="tomato" size="xl" block disabled={state.players.length < MIN_PLAYERS} onClick={() => run('', { type: 'startGame' })}>
          <Emoji char="🃏" size={30} /> Start game
        </Button>
        {state.players.length < MIN_PLAYERS && <p className="text-center text-sm font-semibold text-ink-soft">Add at least {MIN_PLAYERS} players.</p>}
        {view.players.some((p) => p.score > 0) && (
          <Button size="sm" onClick={() => run('', { type: 'resetScores' })}>
            Reset scores
          </Button>
        )}
      </div>

      <Sheet open={adding} onOpenChange={setAdding} title="Add a player">
        <form
          className="flex flex-col gap-4 pb-2"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <input
            value={name}
            onChange={(e) => setName(e.target.value.slice(0, 16))}
            placeholder="Name"
            aria-label="Player name"
            // biome-ignore lint/a11y/noAutofocus: the sheet exists only to type a name.
            autoFocus
            className="h-14 rounded-2xl border-[3px] border-ink bg-paper px-4 font-display text-xl font-semibold shadow-chunky-sm outline-none"
          />
          <div className="grid grid-cols-6 gap-2 sm:grid-cols-8">
            {AVATARS.map((a) => (
              <button
                key={a}
                type="button"
                disabled={taken.has(a)}
                aria-pressed={a === emoji}
                onClick={() => setEmoji(a)}
                className={`flex aspect-square items-center justify-center rounded-2xl border-[3px] ${a === emoji ? 'border-ink bg-mustard shadow-chunky-sm' : 'border-transparent'} ${taken.has(a) ? 'opacity-25 grayscale' : ''}`}
              >
                <Emoji char={a} size={32} />
              </button>
            ))}
          </div>
          <Button type="submit" tone="tomato" size="lg" block disabled={!name.trim()}>
            Add {name.trim() || 'player'}
          </Button>
        </form>
      </Sheet>

      <SettingsSheet
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        settings={state.settings}
        editable
        local
        maxImposters={maxImpostersFor(Math.max(3, state.players.length))}
        onChange={(patch) => local.updateSettings(patch)}
      />
    </>
  );
}

/** "Pass the phone to X" gate before anything private is shown. */
function PassGate({ player, action, onReady }: { player: PublicPlayer; action: string; onReady(): void }) {
  return (
    <motion.section
      key={player.id}
      initial={{ x: 60, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      className="flex flex-1 flex-col items-center justify-center gap-5 text-center"
    >
      <p className="label">Pass the phone to</p>
      <Avatar player={player} size={140} animated />
      <h2 className="font-display text-5xl font-bold">{player.name}</h2>
      <p className="text-ink-soft">{action}</p>
      <Button
        tone="tomato"
        size="xl"
        onClick={() => {
          haptic('select', true);
          onReady();
        }}
      >
        I'm {player.name}
      </Button>
    </motion.section>
  );
}

function LocalGame({ state, view }: { state: RoomState; view: RoomView }) {
  const g = view.game;
  const game = state.game;
  const [holder, setHolder] = useState<string | null>(null);
  const [revealing, setRevealing] = useState(false);
  const [quitOpen, setQuitOpen] = useState(false);
  if (!g || !game) return null;
  const byId = new Map(view.players.map((p) => [p.id, p]));
  const alive = g.order.filter((id) => !g.ghosts.includes(id) && !g.left.includes(id));

  const quitRow = (
    <div className="flex items-center justify-between pt-1">
      <Button size="sm" onClick={() => setQuitOpen(true)}>
        ✕ Quit
      </Button>
      <Sheet open={quitOpen} onOpenChange={setQuitOpen} title="Quit this game?">
        <p className="mb-4 text-ink-soft">The current game ends without points. Players and scores stay.</p>
        <Button
          tone="tomato"
          size="lg"
          block
          onClick={() => {
            run('', { type: 'abortGame' });
            setQuitOpen(false);
          }}
        >
          Quit game
        </Button>
      </Sheet>
    </div>
  );

  if (g.phase === 'reveal') {
    const next = g.order.find((id) => !g.revealReady.includes(id));
    const p = next ? byId.get(next) : undefined;
    if (!p) return null;
    if (holder !== p.id) {
      return (
        <>
          {quitRow}
          <PassGate player={p} action="Look at your secret card, then pass it on." onReady={() => setHolder(p.id)} />
        </>
      );
    }
    return (
      <section className="flex flex-1 flex-col items-center justify-center gap-5 text-center">
        <h2 className="font-display text-3xl font-bold">{p.name}'s card</h2>
        <RoleCard card={cardFor(state, game, p.id)} players={view.players} onFirstReveal={() => setRevealing(true)} />
        <Button
          tone={revealing ? 'ink' : 'paper'}
          size="xl"
          disabled={!revealing}
          onClick={() => {
            setRevealing(false);
            setHolder(null);
            run(p.id, { type: 'revealReady' });
          }}
        >
          Got it, hide it
        </Button>
      </section>
    );
  }

  if (g.phase === 'turns' && g.turn) {
    const current = byId.get(g.turn.playerId);
    return (
      <>
        {quitRow}
        <p className="label text-center">{g.cycle > 0 ? `Extra round after vote ${g.cycle}` : `Round ${g.round} of ${g.roundsThisCycle}`}</p>
        <TurnStrip game={g} players={view.players} />
        {current && (
          <section className="panel flex flex-col items-center gap-3 bg-mustard-soft p-5 text-center">
            <Avatar player={current} size={110} active animated />
            <h2 className="font-display text-4xl font-bold">{current.name}</h2>
            <p className="font-display text-2xl font-semibold">{g.turn.submitted ? 'Nice! Next player…' : 'Say your clue out loud!'}</p>
            {g.turn.endsAt && <TimerRing endsAt={g.turn.endsAt} startedAt={g.turn.startedAt} size={84} tone="tomato" />}
            <Button tone="tomato" size="xl" block disabled={g.turn.submitted} onClick={() => run(current.id, { type: 'doneSpeaking' })}>
              Done ✓
            </Button>
          </section>
        )}
        {g.earlyVote.available && (
          <Button size="lg" block onClick={() => run(g.turn?.playerId ?? alive[0] ?? '', { type: 'toggleWantVote' })}>
            <Emoji char="🚨" size={26} /> Vote now!
          </Button>
        )}
        <section className="panel p-4">
          <ClueBoard clues={g.clues} players={view.players} spoken emptyText="Clues are said out loud. Listen closely!" />
        </section>
      </>
    );
  }

  if (g.phase === 'discussion' && g.discussion) {
    return (
      <section className="flex flex-1 flex-col items-center justify-center gap-5 text-center">
        <Emoji char="🗣️" size={110} animated />
        <h2 className="font-display text-5xl font-bold">Discuss!</h2>
        <p className="max-w-sm text-lg text-ink-soft">Who sounded off? Argue it out, then vote.</p>
        {g.discussion.endsAt && <Countdown endsAt={g.discussion.endsAt} className="text-6xl" />}
        <Button tone="tomato" size="xl" onClick={() => run('', { type: 'forceVote' })}>
          <Emoji char="🗳️" size={28} /> Start voting
        </Button>
      </section>
    );
  }

  if (g.phase === 'voting' && g.vote) {
    const vote = g.vote;
    if (state.settings.passVote === 'open') {
      return (
        <section className="flex flex-col gap-4 pt-2 text-center">
          <h2 className="font-display text-3xl font-bold">{vote.runoff ? 'Runoff! Who now?' : 'On three, everyone point!'}</h2>
          <p className="text-ink-soft">Tap the player the group picked.</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {vote.candidates.map((id) => {
              const p = byId.get(id);
              return p ? (
                <Button key={id} size="lg" className="!h-auto flex-col py-3" onClick={() => run('', { type: 'openVote', target: id })}>
                  <Avatar player={p} size={64} />
                  {p.name}
                </Button>
              ) : null;
            })}
            {vote.includeNone && (
              <Button size="lg" tone="teal" className="!h-auto flex-col py-3" onClick={() => run('', { type: 'openVote', target: NONE_VOTE })}>
                <Emoji char="🙅" size={56} /> No imposter
              </Button>
            )}
          </div>
        </section>
      );
    }
    const voter = alive.find((id) => !vote.locked.includes(id));
    const p = voter ? byId.get(voter) : undefined;
    if (!p) return null;
    if (holder !== p.id) return <PassGate player={p} action="Cast your secret vote." onReady={() => setHolder(p.id)} />;
    return <SecretBallot key={p.id} voter={p} view={view} onDone={() => setHolder(null)} />;
  }

  if (g.phase === 'voteReveal' && g.reveal) {
    return (
      <section className="flex flex-1 flex-col justify-center py-6">
        <VoteRevealShow
          record={g.reveal.record}
          startedAt={g.reveal.startedAt}
          players={view.players}
          ejectedRole={g.reveal.ejectedRole}
          willContinue={g.reveal.next === 'continue'}
        />
        <Button size="sm" className="mt-6 self-center" onClick={() => run('', { type: 'continue' })}>
          Skip ›
        </Button>
      </section>
    );
  }

  if (g.phase === 'lastChance' && g.lastChance) {
    const lc = g.lastChance;
    const imp = byId.get(lc.imposterId);
    if (!imp) return null;
    if (lc.result !== null) {
      return (
        <section className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
          <Emoji char={lc.result ? '🎯' : '💨'} size={110} animated />
          <h2 className="font-display text-4xl font-bold">{lc.result ? 'Nailed it! Imposters steal the win!' : 'Wrong! The crew wins!'}</h2>
          <Button tone="ink" size="lg" onClick={() => run('', { type: 'continue' })}>
            Continue ›
          </Button>
        </section>
      );
    }
    if (lc.mode === 'choice' && lc.options) {
      if (holder !== imp.id)
        return <PassGate player={imp} action="Caught! Guess the secret word to steal the win." onReady={() => setHolder(imp.id)} />;
      return (
        <section className="flex flex-col gap-4 pt-4 text-center">
          <h2 className="font-display text-3xl font-bold">What was the secret word?</h2>
          <Countdown endsAt={lc.endsAt} className="text-3xl" />
          <div className="grid grid-cols-2 gap-3">
            {lc.options.map((o) => (
              <Button key={o} size="lg" className="!h-auto min-h-14 py-2" onClick={() => run(imp.id, { type: 'submitGuess', guess: o })}>
                {o}
              </Button>
            ))}
          </div>
        </section>
      );
    }
    return (
      <section className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        <Avatar player={imp} size={120} animated />
        <h2 className="font-display text-4xl font-bold">{imp.name}, say your guess out loud!</h2>
        <Countdown endsAt={lc.endsAt} className="text-4xl" />
        <p className="text-ink-soft">Was it the secret word?</p>
        <div className="grid w-full grid-cols-2 gap-3">
          <Button size="xl" onClick={() => run('', { type: 'judgeGuess', correct: false })}>
            ❌ Wrong
          </Button>
          <Button size="xl" tone="leaf" onClick={() => run('', { type: 'judgeGuess', correct: true })}>
            ✅ Right
          </Button>
        </div>
      </section>
    );
  }

  return null;
}

function SecretBallot({ voter, view, onDone }: { voter: PublicPlayer; view: RoomView; onDone(): void }) {
  const v = view.game?.vote;
  const [choice, setChoice] = useState<string | null>(null);
  if (!v) return null;
  const byId = new Map(view.players.map((p) => [p.id, p]));
  return (
    <section className="flex flex-col gap-4 pt-2 text-center">
      <h2 className="font-display text-3xl font-bold">{voter.name}, who is the imposter?</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {v.candidates
          .filter((id) => id !== voter.id)
          .map((id) => {
            const p = byId.get(id);
            return p ? (
              <Button key={id} size="lg" tone={choice === id ? 'tomato' : 'paper'} className="!h-auto flex-col py-3" onClick={() => setChoice(id)}>
                <Avatar player={p} size={60} />
                {p.name}
              </Button>
            ) : null;
          })}
        {v.includeNone && (
          <Button size="lg" tone={choice === NONE_VOTE ? 'teal' : 'paper'} className="!h-auto flex-col py-3" onClick={() => setChoice(NONE_VOTE)}>
            <Emoji char="🙅" size={52} /> No imposter
          </Button>
        )}
      </div>
      <Button
        tone="ink"
        size="xl"
        disabled={!choice}
        onClick={() => {
          if (!choice) return;
          if (run(voter.id, { type: 'castVote', target: choice }) && run(voter.id, { type: 'lockVote' })) onDone();
        }}
      >
        Lock in &amp; hide
      </Button>
    </section>
  );
}

function LocalResults({ view }: { view: RoomView }) {
  const result = view.result;
  const [stage, setStage] = useState<'recap' | 'podium'>('recap');
  if (!result) return null;
  return (
    <section className="flex flex-col gap-5 pb-4 pt-4">
      {stage === 'recap' ? <GameRecap result={result} players={view.players} /> : <Podium rows={resultRows(result, view.players)} />}
      <div className="flex flex-col gap-2">
        {stage === 'recap' ? (
          <Button tone="mustard" size="lg" block onClick={() => setStage('podium')}>
            <Emoji char="🏆" size={24} /> See the podium
          </Button>
        ) : (
          <Button tone="tomato" size="xl" block onClick={() => run('', { type: 'rematch' })}>
            <Emoji char="🔁" size={28} /> Play again
          </Button>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Button onClick={() => run('', { type: 'toLobby' })}>Players &amp; settings</Button>
          <Button tone="mustard" onClick={() => run('', { type: 'endSession' })}>
            End session 🏆
          </Button>
        </div>
      </div>
    </section>
  );
}

function LocalFinal({ view }: { view: RoomView }) {
  return (
    <section className="flex flex-col gap-5 pb-4 pt-6">
      <h2 className="text-center font-display text-5xl font-bold">Hall of Fame</h2>
      <Podium rows={view.players.map((p) => ({ player: p, score: p.score }))} />
      <Awards view={view} />
      <div className="grid grid-cols-2 gap-2">
        <Button size="lg" onClick={() => run('', { type: 'toLobby' })}>
          Keep scores
        </Button>
        <Button size="lg" tone="tomato" onClick={() => run('', { type: 'newSession' })}>
          New session
        </Button>
      </div>
    </section>
  );
}

/** In pass-and-play the device owner's achievements count when their profile name is in the game. */
function useLocalAchievements(state: RoomState | null) {
  const profile = useProfile();
  const record = useAchievements((s) => s.record);
  useEffect(() => {
    const result = state?.result;
    if (state?.phase !== 'results' || !result) return;
    const me = state.players.find((p) => p.name.trim().toLowerCase() === profile.name.trim().toLowerCase());
    const summary = me ? result.summaries[me.id] : undefined;
    if (!summary) return;
    announce(record(`local:${result.gameId}:${result.endedAt}`, summary, { finishedAt: new Date(result.endedAt) }));
  }, [state, profile.name, record]);
}
