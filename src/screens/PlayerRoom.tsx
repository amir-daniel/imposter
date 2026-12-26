import type { RoomView } from '@shared/engine/view';
import { useEffect, useRef } from 'react';
import { useLocation } from 'wouter';
import { Emoji } from '@/components/Emoji';
import { ProfileForm } from '@/components/ProfileForm';
import { ReactionLayer } from '@/components/Reactions';
import { Button } from '@/components/ui';
import { announce, useAchievements } from '@/lib/achievements';
import { ClockOffset } from '@/lib/clock';
import { useWakeLock } from '@/lib/device';
import { hasProfile, useProfile } from '@/lib/profile';
import { type ConnStatus, useRoom } from '@/lib/room-store';
import { useGameSounds } from '@/lib/use-game-sounds';
import { FinalScreen } from './FinalScreen';
import { GameScreen } from './game/GameScreen';
import { Lobby } from './Lobby';
import { ResultsScreen } from './ResultsScreen';

export function PlayerRoom({ code }: { code: string }) {
  const [, navigate] = useLocation();
  const profile = useProfile();
  const { status, view, needProfile, offset, connect, disconnect, hello } = useRoom();

  useEffect(() => {
    if (!hasProfile(profile)) return;
    connect(code, 'player');
  }, [code, connect, profile]);

  useEffect(() => () => disconnect(), [disconnect]);
  useWakeLock(view?.phase === 'game' || view?.phase === 'results');
  useGameSounds(view);
  useRecordAchievements(view);

  if (!hasProfile(profile) || needProfile) {
    return (
      <Shell>
        <div className="panel w-full p-5">
          <h2 className="mb-1 font-display text-3xl font-bold">Joining room {code}</h2>
          <p className="mb-4 text-ink-soft">Pick a name and an emoji so your friends know it's you.</p>
          <ProfileForm
            taken={needProfile ?? undefined}
            message={needProfile?.message}
            submitLabel="Join room"
            onDone={() => {
              if (useRoom.getState().code === code) hello();
              else connect(code, 'player');
            }}
          />
        </div>
      </Shell>
    );
  }

  const ended = endScreen(status);
  if (ended) {
    return (
      <Shell>
        <div className="panel flex w-full flex-col items-center gap-3 p-6 text-center">
          <Emoji char={ended.emoji} size={72} animated />
          <h2 className="font-display text-3xl font-bold">{ended.title}</h2>
          <p className="text-ink-soft">{ended.body}</p>
          <Button tone="tomato" size="lg" block onClick={() => navigate('/')}>
            Back home
          </Button>
          {status === 'replaced' && (
            <Button size="md" block onClick={() => connect(code, 'player')}>
              Play here instead
            </Button>
          )}
        </div>
      </Shell>
    );
  }

  if (!view) {
    return (
      <Shell>
        <div className="flex flex-col items-center gap-3">
          <Emoji char="🃏" size={72} className="animate-float" />
          <p className="font-display text-xl font-semibold">Shuffling the deck…</p>
        </div>
      </Shell>
    );
  }

  return (
    <ClockOffset.Provider value={offset}>
      {status === 'reconnecting' && (
        <div className="fixed inset-x-0 top-0 z-50 flex justify-center p-2" role="status">
          <span className="chip bg-mustard">Reconnecting…</span>
        </div>
      )}
      {view.phase === 'lobby' && <Lobby view={view} />}
      {view.phase === 'game' && <GameScreen view={view} />}
      {view.phase === 'results' && <ResultsScreen key={view.result?.gameId} view={view} />}
      {view.phase === 'final' && <FinalScreen view={view} />}
      <ReactionLayer players={view.players} />
    </ClockOffset.Provider>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="safe-top safe-bottom mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center gap-4 px-5">{children}</main>
  );
}

function endScreen(status: ConnStatus) {
  switch (status) {
    case 'not-found':
      return { emoji: '🔍', title: 'Room not found', body: 'Check the code. Rooms disappear when everyone leaves.' };
    case 'kicked':
      return { emoji: '🥾', title: 'You were removed', body: 'The host removed you from this room. You can rejoin after the next game.' };
    case 'banned':
      return { emoji: '⏳', title: 'Not yet', body: 'The host removed you. Try again after the next game.' };
    case 'full':
      return { emoji: '🙈', title: 'Room is full', body: 'Rooms hold up to 12 players.' };
    case 'replaced':
      return { emoji: '📱', title: 'Opened somewhere else', body: 'You joined this room from another tab or device.' };
    case 'left':
      return { emoji: '👋', title: 'You left the room', body: 'See you next time!' };
    default:
      return null;
  }
}

/** Saves achievements for the finished game (once per game, even after reconnects). */
function useRecordAchievements(view: RoomView | null) {
  const record = useAchievements((s) => s.record);
  const recordFinal = useAchievements((s) => s.recordFinal);
  const lastKey = useRef<string | null>(null);
  useEffect(() => {
    if (!view?.me.id) return;
    if (view.phase === 'results' && view.result) {
      const summary = view.result.summaries[view.me.id];
      const key = `${view.code}:${view.result.gameId}:${view.result.endedAt}`;
      if (!summary || lastKey.current === key) return;
      lastKey.current = key;
      announce(record(key, summary, { finishedAt: new Date(view.result.endedAt) }));
    }
    if (view.phase === 'final') {
      const ranked = [...view.players].filter((p) => !p.spectator || p.score > 0).sort((a, b) => b.score - a.score);
      const me = ranked.findIndex((p) => p.id === view.me.id);
      if (me < 0 || ranked.length < 3 || ranked.every((p) => p.score === 0)) return;
      const myScore = ranked[me]?.score ?? 0;
      const place = ranked.findIndex((p) => p.score === myScore) + 1;
      const last = myScore === ranked.at(-1)?.score && myScore < (ranked[0]?.score ?? 0);
      const key = `${view.code}:final:${view.gameNo}`;
      if (lastKey.current === key) return;
      lastKey.current = key;
      announce(recordFinal(key, place, last));
    }
  }, [view, record, recordFinal]);
}
