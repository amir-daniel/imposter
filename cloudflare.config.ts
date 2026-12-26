import { bindings, defineConfig, exports } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'imposter-rooms',
    compatibilityDate: '2026-12-01',
    compatibilityFlags: ['nodejs_compat'],
    entrypoint: 'worker/index.ts',
    observability: {
      enabled: true,
    },
    assets: {
      notFoundHandling: 'single-page-application',
      runWorkerFirst: ['/api/*', '/parties/*'],
    },
    env: {
      Room: bindings.durableObject({
        /**
         * cf migrate: `Room` binds to `Room`, which this Worker exports. Use `exports.Room` from `cloudflare:workers` (or `ctx.exports.Room`) instead: it's typed, and in a Preview it stays inside the Preview. Then remove `Room` from `worker.env`.
         * @see https://developers.cloudflare.com/workers/runtime-apis/context/#exports
         */
        worker: 'imposter-rooms',
        exportName: 'Room',
      }),
    },
    exports: {
      Room: exports.durableObject({
        storage: 'sqlite',
      }),
    },
  },
});
