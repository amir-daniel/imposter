import type { GameView, RoomView } from '@shared/engine/view';
import { isRoomCode } from '@shared/rng';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useLocation } from 'wouter';
import { Avatar } from '@/components/Avatar';
import { ClueBoard } from '@/components/ClueBoard';
import { Emoji } from '@/components/Emoji';
import { GameRecap } from '@/components/GameRecap';
import { Logo } from '@/components/Logo';
import { Podium } from '@/components/Podium';
import { QrCode } from '@/components/QrCode';
import { ReactionLayer } from '@/components/Reactions';
import { resultRows } from '@/components/results';
import { Countdown, TimerRing } from '@/components/Timer';
import { TurnStrip } from '@/components/TurnStrip';
import { Button } from '@/components/ui';
import { VoteRevealShow } from '@/components/VoteRevealShow';
import { createRoom } from '@/lib/api';
import { ClockOffset } from '@/lib/clock';
import { roomLink } from '@/lib/config';
import { useWakeLock } from '@/lib/device';
import { useRoom } from '@/lib/room-store';
import { useGameSounds } from '@/lib/use-game-sounds';
import { Awards } from '../FinalScreen';

export function TvStart() {
  const [, navigate] = useLocation();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <main className="safe-top safe-bottom mx-auto flex min-h-dvh max-w-xl flex-col items-center justify-center gap-6 px-6 text-center">
      <Logo size="lg" />
      <div className="panel flex w-full flex-col gap-4 p-6">
        <h2 className="font-display text-3xl font-bold">
          <Emoji char="📺" size={36} /> Big-screen mode
        </h2>
        <p className="text-ink-soft">This screen shows the game for the whole room. It never shows the secret word. Players join on their phones.</p>
        <Button
          tone="tomato"
          size="xl"
          block
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              navigate(`/tv/${await createRoom()}`);
            } catch (e) {
              toast.error((e as Error).message);
              setBusy(false);
            }
          }}
        >
          Start a new room
        </Button>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (isRoomCode(code)) navigate(`/tv/${code}`);
          }}
        >
          <input
            aria-label="Existing room code"
            value={code}
            onChange={(e) =>
              setCode(
                e.target.value
                  .toUpperCase()
                  .replace(/[^A-Z]/g, '')
                  .slice(0, 4),
              )
            }
            placeholder="CODE"
            className="h-14 w-0 flex-1 rounded-2xl border-[3px] border-ink bg-paper text-center font-display text-3xl font-bold tracking-[0.3em] shadow-chunky-sm outline-none"
          />
          <Button type="submit" size="lg" tone="mustard" disabled={!isRoomCode(code)}>
            Show room
          </Button>
        </form>
      </div>
    </main>
  );
}

export function TvRoom({ code }: { code: string }) {
  const [, navigate] = useLocation();
  const { status, view, offset, connect, disconnect } = useRoom();
  useEffect(() => {
    connect(code, 'tv');
  }, [code, connect]);
  useEffect(() => () => disconnect(), [disconnect]);
  useWakeLock(true);
  useGameSounds(view, { tv: true });

  if (status === 'not-found') {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 text-center">
        <Emoji char="🔍" size={120} />
        <h2 className="font-display text-5xl font-bold">Room {code} not found</h2>
        <Button size="lg" tone="tomato" onClick={() => navigate('/tv')}>
          Start a new room
        </Button>
      </main>
    );
  }
  if (!view) {
    return (
      <main className="flex min-h-dvh items-center justify-center">
        <Emoji char="🃏" size={140} className="animate-float" />
      </main>
    );
  }
  return (
    <ClockOffset.Provider value={offset}>
      <div className="min-h-dvh w-full overflow-hidden p-6 lg:p-10">
        {view.phase === 'lobby' && <TvLobby view={view} />}
        {view.phase === 'game' && view.game && <TvGame view={view} game={view.game} />}
        {view.phase === 'results' && view.result && <TvResults key={view.result.gameId} view={view} />}
        {view.phase === 'final' && (
          <div className="mx-auto flex max-w-[1500px] flex-col gap-8">
            <h2 className="text-center font-display text-7xl font-bold">Hall of Fame</h2>
            <Podium big rows={view.players.filter((p) => !p.spectator || p.score > 0).map((p) => ({ player: p, score: p.score }))} />
            <Awards view={view} big />
          </div>
        )}
        {status === 'reconnecting' && <span className="chip fixed right-4 top-4 bg-mustard">Reconnecting…</span>}
      </div>
      <ReactionLayer players={view.players} big />
    </ClockOffset.Provider>
  );
}

function TvLobby({ view }: { view: RoomView }) {
  const active = view.players.filter((p) => !p.departed);
  const link = roomLink(view.code);
  const host = view.players.find((p) => p.id === view.hostId);
  return (
    <div className="mx-auto grid min-h-[calc(100dvh-5rem)] max-w-[1600px] grid-cols-1 items-center gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <section className="flex flex-col items-center gap-6 text-center">
        <Logo size="xl" />
        <QrCode text={link} size={320} />
        <div>
          <p className="text-2xl font-semibold text-ink-soft">Scan or go to</p>
          <p className="font-display text-3xl font-bold">{link.replace(/^https?:\/\//, '').replace(/\/r\/.*/, '')}</p>
          <p className="mt-3 text-2xl font-semibold text-ink-soft">and enter code</p>
          <p className="font-display text-8xl font-bold tracking-[0.25em] text-tomato" style={{ WebkitTextStroke: '3px var(--color-ink)' }}>
            {view.code}
          </p>
        </div>
      </section>
      <section className="panel flex min-h-[60vh] flex-col gap-6 p-8">
        <h2 className="font-display text-5xl font-bold">
          Players <span className="text-ink-soft">{active.length}/12</span>
        </h2>
        <div className="grid grid-cols-4 gap-6 xl:grid-cols-6">
          {active.map((p) => (
            <motion.div
              key={p.id}
              initial={{ scale: 0, rotate: -30 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: 'spring', stiffness: 300, damping: 14 }}
              className="flex justify-center"
            >
              <Avatar player={p} size={110} crown={p.id === view.hostId} showName animated />
            </motion.div>
          ))}
        </div>
        <p className="mt-auto text-center font-display text-3xl font-semibold text-ink-soft">
          {active.length < 3
            ? 'Waiting for at least 3 players…'
            : host
              ? `${host.emoji} ${host.name} starts the game from their phone`
              : 'Ready when you are!'}
        </p>
      </section>
    </div>
  );
}

function TvGame({ view, game: g }: { view: RoomView; game: GameView }) {
  const byId = new Map(view.players.map((p) => [p.id, p]));
  const spoken = view.settings.clueMode === 'spoken';
  const current = g.turn ? byId.get(g.turn.playerId) : undefined;

  if (g.phase === 'reveal') {
    return (
      <div className="flex min-h-[85dvh] flex-col items-center justify-center gap-10 text-center">
        <Emoji char="🤫" size={200} animated />
        <h2 className="font-display text-7xl font-bold">Check your secret cards!</h2>
        <div className="flex flex-wrap justify-center gap-6">
          {g.order.map((id) => {
            const p = byId.get(id);
            return p ? (
              <Avatar
                key={id}
                player={p}
                size={100}
                showName
                dimmed={!g.revealReady.includes(id)}
                badge={g.revealReady.includes(id) ? <Emoji char="✅" size={40} /> : undefined}
              />
            ) : null;
          })}
        </div>
      </div>
    );
  }

  if (g.phase === 'voteReveal' && g.reveal) {
    return (
      <div className="mx-auto flex min-h-[85dvh] max-w-[1500px] flex-col justify-center">
        <VoteRevealShow
          big
          record={g.reveal.record}
          startedAt={g.reveal.startedAt}
          players={view.players}
          ejectedRole={g.reveal.ejectedRole}
          willContinue={g.reveal.next === 'continue'}
        />
      </div>
    );
  }

  if (g.phase === 'lastChance' && g.lastChance) {
    const lc = g.lastChance;
    const imp = byId.get(lc.imposterId);
    return (
      <div className="mx-auto flex min-h-[85dvh] max-w-[1400px] flex-col items-center justify-center gap-8 text-center">
        {imp && <Avatar player={imp} size={180} animated />}
        <h2 className="font-display text-7xl font-bold">{imp?.name} gets one last chance!</h2>
        {lc.options && (
          <div className="grid grid-cols-4 gap-4">
            {lc.options.map((o) => (
              <span
                key={o}
                className={`panel px-6 py-4 font-display text-3xl font-bold ${lc.guess === o ? (lc.result ? 'bg-leaf text-paper' : lc.result === false ? 'bg-tomato text-paper' : 'bg-mustard') : ''}`}
              >
                {o}
              </span>
            ))}
          </div>
        )}
        {lc.mode === 'free' && (
          <p className="font-display text-4xl font-semibold">
            {lc.guess ? `Guess: “${lc.guess}”` : spoken ? 'Say your guess out loud!' : 'Typing a guess…'}
          </p>
        )}
        {lc.result === null ? (
          <span className="chip text-4xl">
            ⏳ <Countdown endsAt={lc.endsAt} />
          </span>
        ) : (
          <p className="font-display text-6xl font-bold">{lc.result ? '🎯 Nailed it!' : '💨 Wrong!'}</p>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto grid max-w-[1700px] grid-cols-1 gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <section className="flex flex-col gap-6">
        <div className="panel flex flex-col items-center gap-4 p-8 text-center">
          {g.phase === 'turns' && current && g.turn ? (
            <>
              <p className="label !text-xl">{g.cycle > 0 ? `Extra round after vote ${g.cycle}` : `Round ${g.round} of ${g.roundsThisCycle}`}</p>
              <Avatar player={current} size={180} active animated />
              <h2 className="font-display text-6xl font-bold">{current.name}</h2>
              <p className="font-display text-3xl font-semibold text-ink-soft">
                {g.turn.submitted ? '✅ Locked in!' : spoken ? '🎤 Giving a clue…' : g.typing.includes(current.id) ? '✍️ Typing…' : '🤔 Thinking…'}
              </p>
              {g.turn.endsAt && <TimerRing endsAt={g.turn.endsAt} startedAt={g.turn.startedAt} pausedAt={g.pausedAt} size={130} tone="tomato" />}
            </>
          ) : g.phase === 'discussion' && g.discussion ? (
            <>
              <Emoji char="🗣️" size={160} animated />
              <h2 className="font-display text-7xl font-bold">Discuss!</h2>
              {g.discussion.endsAt && <Countdown endsAt={g.discussion.endsAt} className="text-8xl" />}
              <p className="font-display text-3xl font-semibold">
                {g.discussion.ready.length}/{g.discussion.needed} ready to vote
              </p>
            </>
          ) : g.phase === 'voting' && g.vote ? (
            <>
              <Emoji char="🗳️" size={160} />
              <h2 className="font-display text-7xl font-bold">{g.vote.runoff ? 'Runoff vote!' : 'Vote now!'}</h2>
              <TimerRing endsAt={g.vote.endsAt} startedAt={g.vote.endsAt - view.settings.voteSec * 1000} size={150} tone="tomato" />
              <p className="font-display text-3xl font-semibold">{g.vote.locked.length} locked in</p>
            </>
          ) : null}
        </div>
        {g.phase === 'turns' && g.earlyVote.available && g.earlyVote.style === 'counter' && (
          <div className="panel flex items-center justify-center gap-4 p-5 font-display text-4xl font-bold">
            <Emoji char="🚨" size={56} /> {g.earlyVote.want.length}/{g.earlyVote.eligible} want to vote
            <span className="text-2xl font-semibold text-ink-soft">· {g.earlyVote.needed} needed</span>
          </div>
        )}
        {g.earlyVote.petition && (
          <motion.div initial={{ scale: 0.8 }} animate={{ scale: 1 }} className="panel flex flex-col items-center gap-3 bg-blush p-6 text-center">
            <Emoji char="🚨" size={90} animated />
            <p className="font-display text-5xl font-bold">
              {byId.get(g.earlyVote.petition.callerId)?.emoji} {byId.get(g.earlyVote.petition.callerId)?.name} called a vote!
            </p>
            <p className="font-display text-3xl">
              {g.earlyVote.petition.agree.length}/{g.earlyVote.eligible} agree · {g.earlyVote.needed} needed ·{' '}
              <Countdown endsAt={g.earlyVote.petition.endsAt} />
            </p>
          </motion.div>
        )}
        <div className="panel p-4">
          <TurnStrip game={g} players={view.players} size={80} />
        </div>
      </section>
      <section className="panel p-6">
        <h3 className="label mb-4 !text-xl">Clues</h3>
        <ClueBoard
          big
          clues={g.clues}
          players={view.players}
          spoken={spoken}
          emptyText={spoken ? 'Listen closely to every clue…' : 'Clues appear here.'}
        />
      </section>
    </div>
  );
}

function TvResults({ view }: { view: RoomView }) {
  const result = view.result;
  const [stage, setStage] = useState<'recap' | 'podium'>('recap');
  // Mounted once per game (keyed by gameId), so this only runs for a fresh result.
  useEffect(() => {
    const t = setTimeout(() => setStage('podium'), 9_000);
    return () => clearTimeout(t);
  }, []);
  if (!result) return null;
  return (
    <div className="mx-auto flex min-h-[85dvh] max-w-[1500px] flex-col justify-center gap-8">
      {stage === 'recap' ? (
        <GameRecap big result={result} players={view.players} />
      ) : (
        <>
          <h2 className="text-center font-display text-7xl font-bold">Scoreboard</h2>
          <Podium big rows={resultRows(result, view.players)} />
        </>
      )}
    </div>
  );
}
