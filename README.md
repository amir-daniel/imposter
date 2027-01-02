# Imposter 🤫

A party game of bluffing. Everyone gets the secret word, except the imposter. Give clues, argue, vote, and climb the podium.

- **Online rooms:** everyone plays on their own phone, in the same room. Join with a 4-letter code, a link, or a QR code.
- **📺 TV mode:** a landscape big-screen view for the room. It never shows secrets.
- **📱 Pass & play:** one phone passed around. It works offline.
- **Clues:** typed or spoken out loud. Settings include a minimum turn time, a turn limit, rounds, early votes (live counter or call-a-vote), Classic or Undercover, chaos mode, multiple imposters with elimination, and the imposter's last-chance guess.
- **Extras:** cumulative scores, an animated podium, session awards, 27 achievements (stored on each device), sounds, haptics and emoji reactions.

## Stack

| Part        | Tech                                                                                                                                                                                                 |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Game rules  | `shared/`: a pure TypeScript engine (no network code), the Zod protocol and the word packs                                                                                                           |
| Room server | `worker/`: a Cloudflare Worker with Hono for HTTP and [PartyServer](https://github.com/cloudflare/partykit/tree/main/packages/partyserver), one Durable Object per room. State lives in memory only. |
| App         | `src/`: React 19, Vite, Tailwind 4, Motion, Radix, Zustand and partysocket                                                                                                                           |
| Tests       | Vitest for the engine and room server; Playwright for multi-player games on iPhone, Pixel, iPad, desktop Chromium and WebKit, and a 1080p TV, plus screenshot comparisons                            |

Rooms are server-authoritative: each connection only ever receives its own view, so the secret word and roles can't be read from devtools.

## Develop

```bash
pnpm install          # pnpm downloads Node 24 for this project (see devEngines in package.json)
pnpm dev              # app + Worker together on http://localhost:5173 (Cloudflare Vite plugin)
```

To play from other devices on your Wi-Fi, open the "Network" URL that Vite prints.

Behind a TLS-inspecting corporate proxy, Node downloads (e.g. `playwright install`) need `NODE_OPTIONS=--use-system-ca`.

## Test

```bash
pnpm typecheck
pnpm lint
pnpm test                       # engine + room-server unit tests
pnpm words:check                # validates all word packs
pnpm test:e2e                   # full Playwright matrix (starts the dev server if needed)
pnpm test:e2e --grep-invert @visual   # skip screenshot comparisons (CI does this)
pnpm test:e2e --update-snapshots      # refresh screenshot baselines
E2E_BASE_URL=https://imposter-bluff.vercel.app pnpm test:e2e e2e/online.spec.ts   # play real games against production
```

`/__preview/<scene>` (dev only) renders game screens with fixed data for the visual tests.

## Words

`shared/words/data/*.json` has 12 categories, each with at least 200 entries. Every entry has a `word`, a `hint` (a vague nudge for the imposter), a `decoy` (the similar word used in Undercover mode) and a `difficulty`. Words that not everyone knows also get a short plain-English line, shown when "Explain the secret word" is on: a `definition` of the word (for the crew) and a `decoyDefinition` of the decoy (for an Undercover imposter; it must never name the word). Common words like "Egg" have none. Run `pnpm words:check` after editing them.

## Deploy (free)

1. **Room server → Cloudflare Workers (free plan).** Run `pnpm deploy:worker` (it builds first). The first time, `pnpm exec cf auth login` opens a browser to sign in. It deploys to `https://imposter-rooms.<subdomain>.workers.dev`. That URL also serves the full app, so it works on its own as well.
2. **App → Vercel (Hobby).** Import the repo; `vercel.json` sets the build. The room server's address comes from `.env.production` (`VITE_ROOM_SERVER`). Update it if your workers.dev subdomain differs.
3. **CI.** `.github/workflows/ci.yml` runs the checks and functional e2e tests. `deploy-worker.yml` redeploys the room server on pushes to `main` once the repo has the secrets `CLOUDFLARE_API_TOKEN` (dashboard → My Profile → API Tokens → "Edit Cloudflare Workers" template) and `CLOUDFLARE_ACCOUNT_ID`. Without them it skips with a notice.

## Credits

See [CREDITS.md](./CREDITS.md): Fluent Emoji (MIT), Noto animated emoji (CC BY 4.0), Kenney sounds (CC0).
