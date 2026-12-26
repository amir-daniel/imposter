import { MotionConfig } from 'motion/react';
import { lazy, Suspense } from 'react';
import { Toaster } from 'sonner';
import { Route, Switch } from 'wouter';
import { Emoji } from './components/Emoji';
import { Home } from './screens/Home';
import { PlayerRoom } from './screens/PlayerRoom';

// Secondary screens load on demand to keep the first load small on phones.
const PassAndPlay = lazy(() => import('./screens/local/PassAndPlay').then((m) => ({ default: m.PassAndPlay })));
const TvStart = lazy(() => import('./screens/tv/TvRoom').then((m) => ({ default: m.TvStart })));
const TvRoom = lazy(() => import('./screens/tv/TvRoom').then((m) => ({ default: m.TvRoom })));
const Trophies = lazy(() => import('./screens/Trophies').then((m) => ({ default: m.Trophies })));
const HowToPlay = lazy(() => import('./screens/HowToPlay').then((m) => ({ default: m.HowToPlay })));
const Credits = lazy(() => import('./screens/Credits').then((m) => ({ default: m.Credits })));
const Preview = import.meta.env.DEV ? lazy(() => import('./screens/Preview').then((m) => ({ default: m.Preview }))) : null;

function Loading() {
  return (
    <main className="flex min-h-dvh items-center justify-center">
      <Emoji char="🃏" size={72} className="animate-float" />
    </main>
  );
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <Suspense fallback={<Loading />}>
        <Switch>
          {Preview && <Route path="/__preview/:scene">{(p) => <Preview scene={p.scene} />}</Route>}
          <Route path="/" component={Home} />
          <Route path="/r/:code">{(p) => <PlayerRoom code={p.code.toUpperCase()} />}</Route>
          <Route path="/tv">
            <TvStart />
          </Route>
          <Route path="/tv/:code">{(p) => <TvRoom code={p.code.toUpperCase()} />}</Route>
          <Route path="/local">
            <PassAndPlay />
          </Route>
          <Route path="/trophies">
            <Trophies />
          </Route>
          <Route path="/how">
            <HowToPlay />
          </Route>
          <Route path="/credits">
            <Credits />
          </Route>
          <Route>
            <Home />
          </Route>
        </Switch>
      </Suspense>
      <Toaster
        position="top-center"
        offset={16}
        toastOptions={{
          classNames: {
            toast: '!rounded-2xl !border-[3px] !border-ink !bg-paper !text-ink !shadow-chunky !font-body',
            title: '!font-display !text-base !font-semibold',
            description: '!text-ink-soft',
          },
        }}
      />
    </MotionConfig>
  );
}
