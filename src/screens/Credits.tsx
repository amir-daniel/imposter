import { ArrowLeft } from 'lucide-react';
import { useLocation } from 'wouter';
import { IconButton } from '@/components/ui';

const LINK = 'font-semibold text-teal underline underline-offset-2';

export function Credits() {
  const [, navigate] = useLocation();
  return (
    <main className="safe-top safe-bottom mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-4 px-4 sm:px-6">
      <header className="flex items-center gap-3 pt-1">
        <IconButton label="Back" onClick={() => navigate('/how')}>
          <ArrowLeft size={20} strokeWidth={3} />
        </IconButton>
        <h1 className="font-display text-4xl font-bold">Credits</h1>
      </header>
      <section className="panel flex flex-col gap-3 p-5">
        <p>
          3D emoji:{' '}
          <a className={LINK} href="https://github.com/microsoft/fluentui-emoji" target="_blank" rel="noreferrer">
            Fluent Emoji
          </a>{' '}
          by Microsoft, MIT License. Resized and re-encoded.
        </p>
        <p>
          Animated emoji:{' '}
          <a className={LINK} href="https://googlefonts.github.io/noto-emoji-animation/" target="_blank" rel="noreferrer">
            Noto Emoji Animation
          </a>{' '}
          by Google, licensed under{' '}
          <a className={LINK} href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
            CC BY 4.0
          </a>
          . Resized and re-encoded.
        </p>
        <p>
          Sound effects by{' '}
          <a className={LINK} href="https://kenney.nl" target="_blank" rel="noreferrer">
            Kenney
          </a>{' '}
          (CC0).
        </p>
        <p>
          Fonts:{' '}
          <a className={LINK} href="https://fonts.google.com/specimen/Fredoka" target="_blank" rel="noreferrer">
            Fredoka
          </a>{' '}
          and{' '}
          <a className={LINK} href="https://fonts.google.com/specimen/Rubik" target="_blank" rel="noreferrer">
            Rubik
          </a>{' '}
          (SIL Open Font License).
        </p>
      </section>
    </main>
  );
}
