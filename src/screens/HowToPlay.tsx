import { ArrowLeft } from 'lucide-react';
import { useLocation } from 'wouter';
import { Emoji } from '@/components/Emoji';
import { Button, IconButton } from '@/components/ui';

const STEPS = [
  {
    emoji: '🃏',
    title: 'Get your card',
    body: 'Everyone secretly sees the same word, except the imposter, who only knows they are the imposter (maybe with a category or hint).',
  },
  {
    emoji: '🗣️',
    title: 'Give clues',
    body: 'Take turns giving one clue about the word, typed or out loud. Prove you know it… without making it easy for the imposter.',
  },
  { emoji: '🚨', title: 'Call it', body: 'After the rounds (or earlier, if enough players want), discuss who sounded off.' },
  { emoji: '🗳️', title: 'Vote', body: 'Everyone votes in secret. The most-voted player is out, and their card is revealed.' },
  { emoji: '🎯', title: 'Last chance', body: 'A caught imposter can still steal the win by guessing the secret word.' },
  { emoji: '🏆', title: 'Score', body: 'Points add up across games. Climb the podium and unlock achievements.' },
];

const MODES = [
  { emoji: '🎭', title: 'Undercover', body: "The imposter gets a similar word and doesn't know they're the imposter." },
  { emoji: '🌪️', title: 'Chaos', body: 'A secret, random number of imposters. Maybe even none.' },
  { emoji: '📺', title: 'TV mode', body: 'Put the game on a big screen for the whole room. It never shows the secret.' },
  { emoji: '📱', title: 'Pass & play', body: 'Only one phone? Pass it around. Works offline.' },
];

export function HowToPlay() {
  const [, navigate] = useLocation();
  return (
    <main className="safe-top safe-bottom mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-5 px-4 sm:px-6">
      <header className="flex items-center gap-3 pt-1">
        <IconButton label="Back" onClick={() => navigate('/')}>
          <ArrowLeft size={20} strokeWidth={3} />
        </IconButton>
        <h1 className="font-display text-4xl font-bold">How to play</h1>
      </header>
      <ol className="flex flex-col gap-3">
        {STEPS.map((s, i) => (
          <li key={s.title} className="panel flex items-start gap-4 p-4">
            <Emoji char={s.emoji} size={44} />
            <div>
              <h2 className="font-display text-xl font-bold">
                {i + 1}. {s.title}
              </h2>
              <p className="text-ink-soft">{s.body}</p>
            </div>
          </li>
        ))}
      </ol>
      <h2 className="label">Twists</h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {MODES.map((m) => (
          <li key={m.title} className="panel flex items-start gap-3 p-4">
            <Emoji char={m.emoji} size={36} />
            <div>
              <h3 className="font-display text-lg font-bold">{m.title}</h3>
              <p className="text-sm text-ink-soft">{m.body}</p>
            </div>
          </li>
        ))}
      </ul>
      <div className="flex justify-center gap-3 pb-4">
        <Button tone="tomato" size="lg" onClick={() => navigate('/')}>
          Let's play
        </Button>
        <Button size="lg" onClick={() => navigate('/credits')}>
          Credits
        </Button>
      </div>
    </main>
  );
}
