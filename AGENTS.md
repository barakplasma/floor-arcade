# AGENTS.md: handoff for any AI model or human picking this up

Read this first. It holds the project's state, rules, workflow, traps and what is still unverified. Companion files: `README.md` (user-facing), `GLOSSARY.md` (domain terms, use them exactly), `docs/tasks/README.md` and `docs/tasks/NN-*.md` (self-contained briefs, one per feature), `docs/tasks/GAME-COMMON.md` (rules every new Game follows).

## What this is

FloorArcade (Ages 0-5): a browser, local-first arcade of floor-projection mini-games. A projector shows a Game on a light grey tile floor, a camera watches small hands and feet (MediaPipe hand + pose in the browser), children touch or stomp. Repo `barakplasma/floor-arcade`, fork of tummy-time-aquarium. Live: `https://barakplasma.github.io/floor-arcade/`, deployed from `main` by `.github/workflows/ci.yml` only after build + unit tests + E2E succeed.

Owner preferences: likes clarifying questions, prefers Go > Rust > Python > TypeScript, no ASCII art (Mermaid diagrams are welcome), open-source and self-hosted software. Real setup: Chromebook Plus + external webcam, a projector, light grey tile floor, two young children. Privacy: data may go to the owner's own error tracker (see Reporting); nothing to third-party servers.

## Non-negotiable product rules

No failure states, no game over, no lives, no text on the Floor (cues via `say()` + big pictures), giant targets (>= 0.12 UNIT, 0.2 for the youngest), soft visuals, 60 FPS target, zero external requests at runtime (E2E asserts it; MediaPipe's usage logger to `odml.pa.googleapis.com` is blocked by a `window.fetch` wrapper in `src/tracking.ts`), works offline (models bundled), hands-free Launcher (Dwell), keys H/F/C, mouse = Contact simulator. Colours must work as projected light on light tile: a projector only ADDS light, so dark artwork vanishes; use bright, saturated, bold-outlined shapes (dark backgrounds are fine, they project as no light).

## Architecture (src/)

- `main.ts`: boot, camera, Game list (after task 14: `src/games/index.ts` auto-collects with `import.meta.glob`).
- `game.ts`: `Game { id, title, icon, start(), stop(), frame(c, dt, t, contacts) }`.
- `tracking.ts`: MediaPipe HandLandmarker + PoseLandmarker (lite, GPU delegate), builds `Contact = { id, kind: 'hand'|'foot'|'mouse', x, y, r, strike }`, Foot Strike logic, `drawContactGlow`, fetch guard.
- `floor-rule.ts`: feet always count (ankle visibility >= 0.5); a hand with a detected body counts only at/below knee height; a hand with no body always counts.
- `dwell.ts` (hold-to-activate), `launcher.ts` (tile grid, Home tile), `calibration.ts` (4-point homography), `settings.ts` (persisted `S`), `audio.ts` (`bloop`, `note`, `drum`, `say`; all synthesised), `pure.ts` (pure helpers with tests), `booth.ts` (Take state machine), `clip.ts` + `report.ts` (opt-in reporting and video clips), `games/*.ts`.
- Sizes are fractions of `view.UNIT`; positions of `view.W` / `view.H`.
- Test hooks on `window`: `__activeGame`, `__booth`, `__boothSeen`, `__takeSize`, `__pianoGlow`, and each Game's `__<camelCaseId>` state object.

## Tracking facts (from real sessions)

- Feet and stomp barely worked; hands worked better (adult hands more than children's). Body found only 25-40 % of frames, foot ~10 %, on a Chromebook with GPU models: a tracking problem, not lag. Crawling toddlers are not seen as bodies by the upright pose model; feet are small; the projector is often occluded by the children's bodies; projection was washed out on the light tile (partly fixed by Bright floor).
- Floor motion (opt-in Setting `floorMotion`, default off, `src/motion.ts`): ~15 Hz frame difference of an 80x45 greyscale camera picture inside the Calibration area, up to 4 blobs become Contacts of kind `motion` (ids from 1000000, never `strike`); a frame where >40 % of the area changes is ignored. Unit-tested on synthetic frames only; NOT verified with a real camera or children (thresholds 24 grey levels, min blob 6 cells are guesses; it also reacts to shadows and the projector's own light).
- Therefore: feet/Strike are a bonus, never required. Prefer many large spread-out targets. Never depend on a Contact persisting between frames (track by `contact.id`, expire stale ids).
- Ideas approved in principle, not built: numbers-only tracking trace + Lab mode (scripted trials with ground truth); try pose full model / lower ankle visibility / more frequent pose; brighter Launcher icons with light backgrounds.

## Workflow

1. Write a self-contained brief `docs/tasks/NN-name.md` (ask the owner clarifying questions first when product decisions are open).
2. A Sonnet subagent implements it in an isolated worktree on a branch, commits, never pushes.
3. The orchestrator reviews the diff, runs `npm test`, `npm run build`, `PORT=<unique> node scripts/smoke.mjs`, then pushes, opens a DRAFT PR, waits for CI (build + E2E + CodeQL), marks ready, squash-merges, then verifies the live Pages site with Playwright (expected tiles, no outside requests).
4. One PR per feature. Never skip or weaken a test to get green.
5. Commit trailers as in recent commits. No model ids in code or PR text.

## Verification commands and traps

- `npm test` (vitest), `npm run build` (tsc strict + vite), `node scripts/smoke.mjs` (Playwright E2E: `vite preview` on `PORT`, Chromium fake camera, `page.clock`, records/aborts external requests).
- Playwright is installed globally and loaded via `createRequire` + `npm root -g`.
- A leftover `vite preview` holds a per-project lock; later runs fail with "preview server did not start". Kill it (`pkill -f "vite preview"`) and use a unique `PORT` per agent.
- CI runner is slow (~590 ms per frame): keep E2E sections short, avoid polling races, assert recorded state history (as in Photo Booth) instead of sampling transient states.
- Merge conflicts have happened in `src/settings.ts`, `GLOSSARY.md`, `scripts/smoke.mjs`: keep both sides; add lines at the end of lists.
- GitHub from the agent sandbox: only `gh api` REST works (no GraphQL, no `gh pr`). Ready: `gh api repos/<owner>/<repo>/pulls/N/ccr/ready_for_review -X POST`. Merge: `gh api -X PUT repos/<owner>/<repo>/pulls/N/merge -f merge_method=squash`.

## Reporting

Optional, opt-in, to a self-hosted Sentry-compatible tracker (Rustrak) configured by a DSN in Settings (never committed). `@sentry/browser` is imported dynamically only when a DSN is set. Clips are opt-in MediaRecorder video (camera + tracker markers, vp9/vp8, <= 4 MB) attached to an event.

## State of the work

Merged on `main`: Aquarium, Bubble Pop-It (#6), Floor Piano (#7), Session clips (#8), Bright floor (#9), Photo Booth (#10), E2E-race fix (#11), MediaPipe logging block (#4), CI E2E (#5).
In flight: task 14 (Game registry, Launcher grid, per-Game smoke files). Briefs 15-23 written: Toddler Soccer, Laser Sweep, Whack-a-Frog, Lava Islands, Bug Stomp, Magic Paint and Leaf Swirl, Colour Spots (never call it Twister, trademark), Sorter, Aquarium themes/lily pads/chests. Run them in waves of about 3 agents after task 14 merges.

## Unverified (be honest about this)

Real audio (headless cannot judge sound), real projector, real camera and children, foot Strike reliability, Photo Booth MediaRecorder fallback, non-Chromium browsers, whether the tracker stored a clip-sized attachment, the new Games' feel with real children. Photo Booth Takes live in memory only; a future local-device save is wanted, never a third-party server.

## Future

Local-device save for Photo Booth; tracking trace + Lab mode; brighter Launcher icons; optional source-map upload secrets (`SENTRY_URL`, `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT`).
