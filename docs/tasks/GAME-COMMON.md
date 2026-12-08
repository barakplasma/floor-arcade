# Common rules for every new Game (tasks 15 to 23)

Read `docs/tasks/README.md`, `GLOSSARY.md`, `src/game.ts`, `src/games/bubble-pop-it.ts` and `src/games/floor-piano.ts` first. These rules apply to every Game brief. A Game brief only says what is different.

## Setup

- Work on `feat/<id>-impl`, created from `origin/main` (fetch first). Tasks 14 (registry, Launcher grid, per-Game smoke files) is merged before you start. If `src/games/index.ts` does not exist in your checkout, stop and report.
- Adding a Game means adding files only: `src/games/<id>.ts` (export a `Game` named in camelCase), `src/assets/<id>.webp` (icon), `scripts/games/<id>.mjs` (smoke check, default export `async function check(ctx)`, see the existing ones in `scripts/games/`). Do not edit `src/main.ts`, `src/launcher.ts` or `scripts/smoke.mjs`. Edit `src/audio.ts` only to ADD helpers (never change existing ones). Edit `src/settings.ts` and `index.html` only if the brief asks for a setting. Add one line to `README.md` under the games list and a `GLOSSARY.md` entry only if the brief introduces a term. Other parallel agents add their own lines in the same files: keep your edits small and at the end of lists so merges are easy.
- No new dependencies.

## Design rules (the product's non-negotiables)

- No failure states, no game over, no lives, no timers a child can lose. Things that "go wrong" are playful (a boing, a giggle), never punishing.
- No reading needed: no text on the Floor. A cue may be spoken with `say()` from `src/audio.ts` and shown as a big picture.
- Giant targets: interactive things at least `0.12 * view.UNIT` across (`0.2` for things meant for the youngest). All sizes are fractions of `view.UNIT`, positions of `view.W` and `view.H`.
- Inputs are Contacts (hand, foot, mouse; see `src/tracking.ts` `Contact`). Touch/entry plays; `contact.strike` is a bonus, never required (stomp detection is unreliable on real hardware). A Contact appears and disappears often, so never depend on a Contact persisting between frames; track by `contact.id` where you need velocity and expire stale ids.
- Colours must work as projected light on a light grey tile floor: bright, saturated, bold outlines, never dark artwork on dark (see the "Light floors" paragraph in `README.md` and `docs/tasks/12-bright-floor.md`). A dark background is fine (it projects as no light).
- Sound: synthesised with the helpers in `src/audio.ts` (`bloop`, `note`, `drum`, `say`), scaled by `S.volume`; never load audio files. At most 8 sounds in one frame.
- Performance: 60 FPS target, but the Floor can be slow (headless runs are about 5 fps); drive animations with `dt` capped at 0.1 s unless real time matters. Cap particle counts (about 60) and entity counts. No allocations in hot loops that matter.
- `start()` resets everything, `stop()` releases everything (timers, audio nodes, objects). The Game must survive a view resize (`view.W` or `view.H` changes): re-layout.
- Expose a tiny state object for tests as `window.__<camelCaseId>` (for example `window.__toddlerSoccer = { goals: 0 }`), set each frame.

## Icon

`src/assets/<id>.webp`, 512 by 512, drawn on a canvas with a throwaway Playwright script, converted with PIL (do not commit the script, do not use an image service). A bright, simple, bold picture that matches the other icons (dark background, saturated shapes, readable at 200 px).

## Tests

- Pure logic (layout, physics step, spawn rules, state machines) goes in `src/<id>-logic.ts` (no DOM) with vitest tests in `src/<id>-logic.test.ts`. Test edges.
- Smoke check `scripts/games/<id>.mjs`: launch the Game (`await launch('<id>')`), assert `active() === '<id>'`, drive it with the mouse (a mouse is a Contact), assert the brief's observable state in `window.__<camelCaseId>` changed, assert the canvas is not one flat colour (`whole()`), and return. Keep your whole check under about 20 s of wall time (no long real-time waits); no console errors; no outside requests.

## Done when

`npm test`, `npm run build`, `node scripts/smoke.mjs` all pass. Use a free `PORT` (the number is in your own brief) and kill your own `vite preview` afterwards (a leftover one blocks later runs). Commit on your branch, do not push, do not touch `main`, trailers as in recent commits: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01PrXYQJ6H87CUxjqswdFoTk`. Report the commit hash, branch, worktree path, what you verified, what you saw in screenshots (take some with `tilePreview` on, see `docs/tasks/12-bright-floor.md`), and anything skipped or uncertain.
