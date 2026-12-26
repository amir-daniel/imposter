import type { PublicPlayer, RoomView } from '@shared/engine/view';
import { MIN_PLAYERS } from '@shared/settings';
import { CATEGORY_META } from '@shared/words/bank';
import { ArrowLeft, QrCode as QrIcon, Settings2, Share2, Shuffle } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { toast } from 'sonner';
import { useLocation } from 'wouter';
import { Avatar } from '@/components/Avatar';
import { Emoji } from '@/components/Emoji';
import { ProfileForm } from '@/components/ProfileForm';
import { QrCode } from '@/components/QrCode';
import { SettingsSheet } from '@/components/SettingsSheet';
import { Button, IconButton, Sheet } from '@/components/ui';
import { rankPlayers } from '@/lib/awards';
import { roomLink } from '@/lib/config';
import { act, useRoom } from '@/lib/room-store';

export function Lobby({ view }: { view: RoomView }) {
  const [, navigate] = useLocation();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [selected, setSelected] = useState<PublicPlayer | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const isHost = view.me.isHost;
  const active = view.players.filter((p) => !p.departed);
  const connected = active.filter((p) => p.connected);
  const host = view.players.find((p) => p.id === view.hostId);
  const link = roomLink(view.code);
  const hasScores = view.players.some((p) => p.score > 0);

  const share = async () => {
    const text = `Join my Imposter game! Code ${view.code}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Imposter', text, url: link });
        return;
      } catch {
        // Cancelled; fall through to copy.
      }
    }
    await navigator.clipboard?.writeText(link);
    toast.success('Link copied!');
  };

  return (
    <main className="safe-top mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-4 px-4 pb-36 sm:px-6">
      <header className="flex items-center justify-between gap-2 pt-1">
        <IconButton
          label="Leave room"
          onClick={() => {
            useRoom.getState().leave();
            navigate('/');
          }}
        >
          <ArrowLeft size={20} strokeWidth={3} />
        </IconButton>
        <button type="button" onClick={() => setQrOpen(true)} className="flex flex-col items-center" aria-label={`Room code ${view.code}, show QR`}>
          <span className="label">Room code</span>
          <span className="font-display text-4xl font-bold tracking-[0.2em] text-tomato" style={{ WebkitTextStroke: '1.5px var(--color-ink)' }}>
            {view.code}
          </span>
        </button>
        <div className="flex gap-2">
          <IconButton label="Show QR code" onClick={() => setQrOpen(true)}>
            <QrIcon size={20} strokeWidth={2.5} />
          </IconButton>
          <IconButton label="Share invite link" tone="mustard" onClick={share}>
            <Share2 size={20} strokeWidth={2.5} />
          </IconButton>
        </div>
      </header>

      <section className="panel p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold">
            Players <span className="text-ink-soft">{active.length}/12</span>
          </h2>
          <div className="flex items-center gap-2">
            {view.tvCount > 0 && (
              <span className="chip bg-sky-soft">
                <Emoji char="📺" size={18} /> TV on
              </span>
            )}
            {isHost && active.length > 1 && (
              <IconButton label="Shuffle seats" onClick={() => act({ type: 'shuffleSeats' })}>
                <Shuffle size={18} strokeWidth={2.5} />
              </IconButton>
            )}
          </div>
        </div>
        <ul className="grid grid-cols-3 gap-x-2 gap-y-4 sm:grid-cols-4 md:grid-cols-6">
          <AnimatePresence>
            {active.map((p) => (
              <motion.li
                key={p.id}
                layout
                initial={{ scale: 0, rotate: -20 }}
                animate={{ scale: 1, rotate: 0 }}
                exit={{ scale: 0, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 400, damping: 18 }}
                className="flex justify-center"
              >
                <button
                  type="button"
                  className="flex flex-col items-center"
                  onClick={() => (p.id === view.me.id || isHost ? setSelected(p) : undefined)}
                  aria-label={p.id === view.me.id ? `${p.name} (you)` : p.name}
                >
                  <Avatar player={p} size={64} crown={p.id === view.hostId} showName />
                  {p.id === view.me.id && <span className="text-xs font-bold text-teal">you</span>}
                  {!p.connected && <span className="text-xs font-semibold text-ink-soft">away…</span>}
                </button>
              </motion.li>
            ))}
          </AnimatePresence>
          {active.length < MIN_PLAYERS &&
            Array.from({ length: MIN_PLAYERS - active.length }, (_, i) => (
              <li key={`empty-${i}`} className="flex flex-col items-center gap-1.5 opacity-50">
                <span className="flex h-16 w-16 items-center justify-center rounded-full border-[3px] border-dashed border-ink/50 font-display text-2xl">
                  ?
                </span>
                <span className="text-sm">waiting…</span>
              </li>
            ))}
        </ul>
      </section>

      <SettingsSummary view={view} onOpen={() => setSettingsOpen(true)} />

      {hasScores && (
        <section className="panel p-4">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-display text-2xl font-bold">Scores</h2>
            {isHost && (
              <Button size="sm" onClick={() => setConfirmReset(true)}>
                Reset
              </Button>
            )}
          </div>
          <ol className="flex flex-col gap-1.5">
            {rankPlayers(view.players).map((p) => (
              <li key={p.id} className={`flex items-center gap-3 rounded-xl px-2 py-1 ${p.departed ? 'opacity-45' : ''}`}>
                <span className="w-6 text-center font-display font-bold text-ink-soft">{p.place}</span>
                <Emoji char={p.emoji} size={26} />
                <span className="flex-1 truncate font-semibold">{p.name}</span>
                <span className="font-display text-xl font-bold tabular-nums">{p.score}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <footer className="safe-bottom fixed inset-x-0 bottom-0 z-20 border-t-[3px] border-ink bg-paper/95 px-4 pt-3 backdrop-blur">
        <div className="mx-auto flex max-w-3xl flex-col gap-2">
          {isHost ? (
            <>
              <Button tone="tomato" size="xl" block disabled={connected.length < MIN_PLAYERS} onClick={() => act({ type: 'startGame' })}>
                <Emoji char="🃏" size={30} /> Start game
              </Button>
              {connected.length < MIN_PLAYERS && (
                <p className="text-center text-sm font-semibold text-ink-soft">
                  Need {MIN_PLAYERS - connected.length} more {MIN_PLAYERS - connected.length === 1 ? 'player' : 'players'}: share code{' '}
                  <b>{view.code}</b>
                </p>
              )}
            </>
          ) : (
            <div className="flex h-16 items-center justify-center gap-3 font-display text-lg font-semibold">
              <Emoji char="⌛" size={28} className="animate-wiggle" />
              Waiting for {host ? `${host.emoji} ${host.name}` : 'the host'} to start…
            </div>
          )}
        </div>
      </footer>

      <SettingsSheet
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        settings={view.settings}
        editable={isHost}
        maxImposters={view.maxImposters}
        onChange={(patch) => act({ type: 'updateSettings', patch })}
      />

      <Sheet open={qrOpen} onOpenChange={setQrOpen} title="Invite friends">
        <div className="flex flex-col items-center gap-4 pb-4 text-center">
          <QrCode text={link} size={240} />
          <p className="text-ink-soft">Scan with a phone camera, or go to</p>
          <p className="break-all font-display text-lg font-bold">{link.replace(/^https?:\/\//, '')}</p>
          <Button tone="mustard" size="lg" onClick={share}>
            <Share2 size={20} /> Share link
          </Button>
        </div>
      </Sheet>

      <Sheet
        open={!!selected}
        onOpenChange={(o) => !o && setSelected(null)}
        title={selected?.id === view.me.id ? 'Your profile' : (selected?.name ?? '')}
      >
        {selected?.id === view.me.id ? (
          <ProfileForm
            taken={{
              names: view.players.filter((p) => p.id !== view.me.id).map((p) => p.name),
              emojis: view.players.filter((p) => p.id !== view.me.id).map((p) => p.emoji),
            }}
            submitLabel="Save"
            onDone={(p) => {
              void act({ type: 'updateProfile', name: p.name, emoji: p.emoji });
              setSelected(null);
            }}
          />
        ) : (
          selected && (
            <div className="flex flex-col items-center gap-4 pb-4">
              <Avatar player={selected} size={96} />
              <Button
                tone="tomato"
                size="lg"
                block
                onClick={() => {
                  void act({ type: 'kick', playerId: selected.id });
                  setSelected(null);
                }}
              >
                Remove {selected.name} from the room
              </Button>
            </div>
          )
        )}
      </Sheet>

      <Sheet open={confirmReset} onOpenChange={setConfirmReset} title="Reset scores?">
        <p className="mb-4 text-ink-soft">Everyone goes back to zero. This can't be undone.</p>
        <div className="flex gap-3 pb-2">
          <Button size="lg" block onClick={() => setConfirmReset(false)}>
            Keep scores
          </Button>
          <Button
            tone="tomato"
            size="lg"
            block
            onClick={() => {
              void act({ type: 'resetScores' });
              setConfirmReset(false);
            }}
          >
            Reset
          </Button>
        </div>
      </Sheet>
    </main>
  );
}

function SettingsSummary({ view, onOpen }: { view: RoomView; onOpen(): void }) {
  const s = view.settings;
  const cats = s.categories.filter((c) => c in CATEGORY_META);
  const chips: { emoji: string; text: string }[] = [
    { emoji: s.clueMode === 'typed' ? '⌨️' : '🎤', text: s.clueMode === 'typed' ? 'Typed clues' : 'Spoken clues' },
    { emoji: '🔁', text: `${s.rounds} round${s.rounds === 1 ? '' : 's'}` },
    {
      emoji: s.chaos ? '🌪️' : '🤫',
      text: s.chaos
        ? 'Chaos imposters'
        : `${Math.min(s.imposterCount, view.maxImposters)} imposter${Math.min(s.imposterCount, view.maxImposters) === 1 ? '' : 's'}`,
    },
    { emoji: s.gameMode === 'undercover' ? '🎭' : '🃏', text: s.gameMode === 'undercover' ? 'Undercover' : 'Classic' },
    { emoji: '⏰', text: s.turnLimitSec ? `${s.turnLimitSec}s turns` : 'No turn limit' },
    { emoji: '🚨', text: s.earlyVote === 'off' ? 'Vote at the end' : s.earlyVote === 'counter' ? 'Live vote counter' : 'Call a vote' },
    { emoji: '🧩', text: cats.length === 12 ? 'All categories' : `${cats.length} categories${s.categories.includes('custom') ? ' + custom' : ''}` },
  ];
  return (
    <section className="panel p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-display text-2xl font-bold">
          Settings <span className="chip ml-1 align-middle !text-xs capitalize">{s.preset}</span>
        </h2>
        <Button size="sm" tone={view.me.isHost ? 'mustard' : 'paper'} onClick={onOpen}>
          <Settings2 size={18} strokeWidth={2.5} /> {view.me.isHost ? 'Edit' : 'View'}
        </Button>
      </div>
      <ul className="flex flex-wrap gap-2">
        {chips.map((c) => (
          <li key={c.text} className="chip !shadow-none">
            <Emoji char={c.emoji} size={18} /> {c.text}
          </li>
        ))}
      </ul>
    </section>
  );
}
