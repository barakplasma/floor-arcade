# Task 08: Rustrak report

Read `docs/tasks/README.md` and `GLOSSARY.md` first. Task 07 must be merged. This task is the one exception to "no new npm dependencies": it adds `@sentry/browser` and `@sentry/vite-plugin`, nothing else.

## Goal

When the owner tries the arcade on a phone, errors and tracking numbers go to their own Rustrak server (self-hosted, speaks the Sentry protocol). Reporting is off unless a server address (a Sentry DSN) has been pasted into the panel on that device. No address may appear in the repo or the built site.

**Never send camera pictures, canvas pictures or anything that could show a person.** Numbers and text only. Do not add Session Replay, canvas recording or profiling.

## Files

- Create `src/report.ts`.
- Edit `package.json`, `package-lock.json`, `vite.config.ts`, `.github/workflows/ci.yml`, `src/settings.ts`, `src/tracking.ts`, `src/main.ts`, `src/calibration.ts`, `src/vite-env.d.ts`, `index.html`, `README.md`.

## `src/report.ts`

- `S.reportDsn` (new setting, default `''`). If it is empty, do nothing at all: the SDK must not be imported. If set, `const Sentry = await import('@sentry/browser')` (a dynamic import, so the SDK is a separate chunk that is only fetched when needed) and call `Sentry.init` with:
  - `dsn`, `release: __RELEASE__`, `sendDefaultPii: false`, `tracesSampleRate: 1`;
  - integrations: the defaults plus `browserTracingIntegration()` (and `browserSessionIntegration()` if the installed version does not already include it by default).
  - Check the option and function names against the installed package's types, not memory. Recent versions capture logs whenever `Sentry.logger.*` is called; older ones need `enableLogs: true`.
  - Wrap `init` in try/catch: a bad address must not break the arcade. Show "Reporting on" or "Reporting address not valid" under the field.
- Exported helpers, all no-ops until the SDK has loaded:
  - `log(message, attrs?)` → `Sentry.logger.info`
  - `tag(key, value)` → `Sentry.setTag`
  - `failure(err, where)` → `Sentry.captureException` with a `where` tag
  - `timed<T>(name, fn: () => T): T` → `Sentry.startSpan({ name, op: 'function' }, fn)`, or just `fn()` when off
  - `sendReport()` → one `captureMessage('Session report', 'info')` inside `withScope`, with the summary as a context and the full `stats` object (from `src/tracking.ts`) plus screen size, device pixel ratio, camera resolution, `selfFacing()`, `S.testView`, `S.playerCapacity` and `navigator.userAgent` attached as `session-report.json` via `scope.addAttachment`. Summaries to compute: minutes running, share of body-model runs that found a body, share that found a foot, share of hand runs that found a hand, median and 95th-percentile detect time, Strike totals.
  - `note()` → `prompt('What happened?')`, then `Sentry.captureFeedback({ message })` if not empty. Do not use `feedbackIntegration` (its form is more than is needed).
- Send the session report automatically on `visibilitychange` to hidden, at most once per camera start and only if the camera ran. At most 3 automatic reports per page load.

## Where to call the helpers

- `tracking.ts`: `timed('load trackers', …)` around model loading and `timed('start camera', …)` around `getUserMedia` (async functions are fine with `startSpan`); `failure(err, 'startCamera')` in the existing catch; `log` when a model falls back to CPU or the body tracker is unavailable; `tag` for both delegates and for `facing`; once per second (not every frame) wrap one `detectForVideo` call in `timed('detect hand' | 'detect pose', …)`; every 30 s `log('tracking', {…the summary numbers…})`.
- `main.ts`: `log('game launched', { id })`, `log('back to launcher')`, `tag('game', id or 'launcher')`.
- `calibration.ts`: `log('calibrated')`.

## Panel (`index.html`, `src/settings.ts`)

At the bottom of the panel, a heading "Reporting" with: a text input `#reportDsn` (placeholder "Rustrak address (optional)", `autocomplete="off"`, saved on `change`, hint "Saved on this device only. Reload to apply."), a status line, and two secondary buttons "Send report now" (`#reportBtn`) and "Note what happened" (`#noteBtn`). The keydown handler in `main.ts` must ignore keys typed into an `INPUT`, as it already does for `SELECT`.

## Release and source maps

- `vite.config.ts`: `define: { __RELEASE__: JSON.stringify(process.env.GITHUB_SHA ?? 'dev') }`; declare `__RELEASE__` in `src/vite-env.d.ts`.
- `build.sourcemap: 'hidden'` and `sentryVitePlugin` **only when** `process.env.SENTRY_AUTH_TOKEN` is set, with `url: process.env.SENTRY_URL`, `org: process.env.SENTRY_ORG`, `project: process.env.SENTRY_PROJECT`, `release: { name: process.env.GITHUB_SHA }`, `telemetry: false`, and `sourcemaps.filesToDeleteAfterUpload` covering `dist/**/*.map` so maps are never published. Without the token the build must behave exactly as before.
- `ci.yml`: pass those four values to the `npm run build` step from `secrets.*` (they are empty on forks and until the owner sets them). Add `fetch-depth: 0` only if the plugin needs it; otherwise leave checkout alone.

## README

Short section "Reporting (optional)": what is sent (errors, timings, tracking numbers, notes you type), what is never sent (pictures), that it is off until an address is pasted on the device, and the four repository secrets needed for readable stack traces.

## Not in this task

Any address or key in the repo, Session Replay, profiling, a consent banner, changes to tracking behaviour.

## Done when

```bash
npm test
npm run build            # with no SENTRY_* variables set; no .map files in dist
ls dist/assets           # the Sentry SDK is its own chunk, not inside the main one
node scripts/smoke.mjs   # exits 0, external-request list empty (no address set, so nothing is sent)
grep -rn "ingest\|@.*\.xyz\|sentry_key" src index.html   # prints nothing
```
