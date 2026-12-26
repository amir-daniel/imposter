import { isRoomCode } from '@shared/rng';
import { BookOpen, Music, Music2, Trophy, Tv, Users, Volume2, VolumeX } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { toast } from 'sonner';
import { useLocation } from 'wouter';
import { Emoji } from '@/components/Emoji';
import { Logo } from '@/components/Logo';
import { ProfileForm } from '@/components/ProfileForm';
import { Button, IconButton, Sheet } from '@/components/ui';
import { createRoom } from '@/lib/api';
import { usePrefs } from '@/lib/prefs';
import { hasProfile, useProfile } from '@/lib/profile';
import { play } from '@/lib/sound';

export function Home() {
  const [, navigate] = useLocation();
  const profile = useProfile();
  const prefs = usePrefs();
  const [code, setCode] = useState('');
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(false);
  const [after, setAfter] = useState<null | (() => void)>(null);

  const needProfile = (then: () => void) => {
    if (hasProfile(profile)) then();
    else {
      setAfter(() => then);
      setEditing(true);
    }
  };

  const create = () =>
    needProfile(async () => {
      setCreating(true);
      try {
        const c = await createRoom();
        play('whoosh');
        navigate(`/r/${c}`);
      } catch (e) {
        toast.error((e as Error).message);
      } finally {
        setCreating(false);
      }
    });

  const join = () => {
    const c = code.trim().toUpperCase();
    if (!isRoomCode(c)) {
      toast.error('Room codes are 4 letters.');
      return;
    }
    needProfile(() => navigate(`/r/${c}`));
  };

  return (
    <main className="safe-top safe-bottom mx-auto flex min-h-dvh w-full max-w-md flex-col gap-6 px-5 sm:max-w-lg">
      <header className="flex items-center justify-between pt-2">
        <button type="button" onClick={() => setEditing(true)} className="chip !py-1.5 text-base" aria-label="Edit your name and emoji">
          {hasProfile(profile) ? (
            <>
              <Emoji char={profile.emoji} size={24} /> {profile.name}
            </>
          ) : (
            <>
              <Emoji char="👋" size={22} /> Set your name
            </>
          )}
        </button>
        <div className="flex gap-2">
          <IconButton
            label={prefs.music ? 'Turn music off' : 'Turn music on'}
            tone={prefs.music ? 'mustard' : 'paper'}
            quiet
            onClick={() => prefs.set({ music: !prefs.music, ...(prefs.music ? {} : { sound: true }) })}
          >
            {prefs.music ? <Music size={20} strokeWidth={2.5} /> : <Music2 size={20} strokeWidth={2.5} className="opacity-50" />}
          </IconButton>
          <IconButton label={prefs.sound ? 'Mute sounds' : 'Unmute sounds'} quiet onClick={() => prefs.set({ sound: !prefs.sound })}>
            {prefs.sound ? <Volume2 size={20} strokeWidth={2.5} /> : <VolumeX size={20} strokeWidth={2.5} />}
          </IconButton>
        </div>
      </header>

      <section className="flex flex-col items-center gap-3 pt-4 text-center">
        <Logo size="lg" />
        <p className="max-w-xs text-lg font-medium text-ink-soft">
          Everyone gets the secret word. <span className="font-semibold text-ink">Except one.</span> Can you spot the liar?
        </p>
      </section>

      <motion.section
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.15 }}
        className="panel flex flex-col gap-4 p-5"
      >
        <Button tone="tomato" size="xl" block onClick={create} disabled={creating}>
          <Emoji char="🎉" size={30} /> {creating ? 'Creating…' : 'Create a room'}
        </Button>
        <div className="flex items-center gap-3 text-ink-soft">
          <span className="h-[3px] flex-1 rounded bg-ink/15" />
          <span className="label">or join friends</span>
          <span className="h-[3px] flex-1 rounded bg-ink/15" />
        </div>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            join();
          }}
        >
          <input
            aria-label="Room code"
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
            autoCapitalize="characters"
            autoComplete="off"
            inputMode="text"
            enterKeyHint="go"
            className="h-14 w-0 flex-1 rounded-2xl border-[3px] border-ink bg-paper text-center font-display text-3xl font-bold uppercase tracking-[0.3em] shadow-chunky-sm outline-none placeholder:text-ink-soft/35 focus:bg-mustard-soft/40"
          />
          <Button type="submit" tone="mustard" size="lg" disabled={code.length !== 4}>
            Join
          </Button>
        </form>
      </motion.section>

      <motion.section initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.25 }} className="grid grid-cols-2 gap-3">
        <Button tone="teal" size="lg" className="!h-auto flex-col !py-4" onClick={() => navigate('/local')}>
          <Users size={26} strokeWidth={2.5} />
          <span>Pass &amp; play</span>
          <span className="text-xs font-medium opacity-85">One phone, no internet</span>
        </Button>
        <Button tone="sky" size="lg" className="!h-auto flex-col !py-4" onClick={() => navigate('/tv')}>
          <Tv size={26} strokeWidth={2.5} />
          <span>Show on TV</span>
          <span className="text-xs font-medium opacity-85">Big screen for the room</span>
        </Button>
      </motion.section>

      <nav className="mt-auto flex justify-center gap-3 pb-2">
        <Button size="sm" onClick={() => navigate('/trophies')}>
          <Trophy size={18} strokeWidth={2.5} /> Trophies
        </Button>
        <Button size="sm" onClick={() => navigate('/how')}>
          <BookOpen size={18} strokeWidth={2.5} /> How to play
        </Button>
      </nav>

      <Sheet open={editing} onOpenChange={setEditing} title="Who are you?">
        <ProfileForm
          onDone={() => {
            setEditing(false);
            after?.();
            setAfter(null);
          }}
        />
      </Sheet>
    </main>
  );
}
