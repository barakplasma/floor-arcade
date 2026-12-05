# Task 01: Migrate to Vite + TypeScript

Read `docs/tasks/README.md` and `GLOSSARY.md` first.

## Goal

Cut the single-file app in `index.html` into TypeScript modules built by Vite. Behaviour stays the same: same visuals, same sounds, same panel, same keys. This is a move, not a rewrite: copy the existing logic and add types.

Already in place: `package.json` (Vite, TypeScript, vitest, `@mediapipe/tasks-vision`) and `scripts/fetch-assets.mjs`, which fills `public/mediapipe/` (wasm runtime) and `public/models/` (`hand_landmarker.task`, `pose_landmarker_lite.task`).

## Files

Line numbers refer to `index.html` as it is before this task.

| Create | Content | From lines |
|---|---|---|
| `tsconfig.json` | `strict: true`, `noEmit`, `target` and `module` `ESNext`, `moduleResolution: bundler`, `lib: [ESNext, DOM]`, include `src` | new |
| `vite.config.ts` | `base: './'` so `dist/` works from any path | new |
| `src/settings.ts` | `S`, `DEFAULTS`, `save`, slider and checkbox binding | 104–128 |
| `src/calibration.ts` | `solveHomography`, `camToScreen`, Calibration clicks, `drawCalibrationTargets` | 144–211, 744–756 |
| `src/audio.ts` | `audio`, `bloop` | 213–231 |
| `src/tracking.ts` | camera start and list, hand landmarker, tracks, mouse simulator, preview drawing | 596–742 |
| `src/game.ts` | the `Game` interface from the README | new |
| `src/games/aquarium.ts` | fish, water, caustics, shadows, motes, bubbles, ripples, splash and nibble sounds; exports one `Game` object | 232–594, 766–818 |
| `src/main.ts` | canvas sizing, frame loop, keys | 130–142, 758–833 |
| `scripts/smoke.mjs` | browser check, see below | new |
| `.github/workflows/ci.yml` | exact content below | new |

Edit `index.html`: keep lines 1–100 (markup and CSS), change the title and heading to "FloorArcade", and replace the inline script with `<script type="module" src="/src/main.ts"></script>`. Wrap the "Fish" and "Slap detection" panel sections in `<div id="game-aquarium">`.

## Required changes while moving

1. **Local MediaPipe.** Import `FilesetResolver` and `HandLandmarker` from `@mediapipe/tasks-vision`. Use `FilesetResolver.forVisionTasks('./mediapipe')` and `modelAssetPath: './models/hand_landmarker.task'`. No `https://` URL may remain anywhere in `src/` or `index.html`.
2. **Contact.** `handsNow` becomes `contactsNow` returning `Contact[]` (type in the README). Camera hands have `kind: 'hand'`, the mouse has `kind: 'mouse'`. Give each track a numeric `id` when it is created.
3. **Strike.** Tracking no longer calls `splash` directly. Where line 644 fires a slap, set `strike = true` on that Contact for one frame. A mouse `pointerdown` does the same for the mouse Contact. The Aquarium's `frame` calls its own `splash(x, y)` for every Contact with `strike` set.
4. **Association as a pure function.** Extract the greedy nearest-match loop (lines 618–623) into an exported function with no DOM or global access:
   `associate<T extends { cx: number; cy: number }>(tracks: T[], dets: { cx: number; cy: number }[], maxDist: number): (T | null)[]` — one entry per detection, `null` meaning "start a new track", no track used twice.
5. **Game seam.** `main.ts` holds `const games: Game[] = [aquarium]` and `let active: Game = games[0]`, calls `active.start()` once and `active.frame(...)` every frame. Calibration drawing stays in the platform, as now.
6. **Settings key.** Store under `floorArcade`. On first load, if `floorArcade` is absent, read `tummyAquarium` so an existing Calibration survives.
7. **Contact glow is platform code.** Move the "light under hand" drawing (lines 770–776, without the bubble line 777, which stays in the Aquarium) into an exported `drawContactGlow(c, contacts)` in `src/tracking.ts`, still gated by `S.handGlow`. The Aquarium calls it right after drawing the water. The glow is not decoration only: it lights the skin so the camera can see it on a dark floor, so every view must draw it.
8. **Fix in passing:** `updateTracks` declares `vw`/`vh` twice (lines 614 and 634). Keep one.

## `scripts/smoke.mjs`

A Node script using the globally installed `playwright` (do not add it to `package.json`). It must:

1. Start `npx vite preview --port 4173` and wait for it.
2. Open the page in headless Chromium at 1280×720, collecting console errors and page errors.
3. Wait 1 s, read the canvas pixels, and assert the canvas is not a single flat colour.
4. Move the mouse across the canvas, click the centre, wait 300 ms, and assert the pixels near the centre changed from before the click.
5. Exit 0 only if every assertion passed and no errors were collected. Always stop the preview server.

## `.github/workflows/ci.yml`

Create it with exactly this content. The action versions were checked on 2026-12-05; `.github/dependabot.yml` (already in the repo) keeps them current, so do not change them. `package.json`'s `test` script must become `vitest run --passWithNoTests`, because this task adds no unit tests.

```yaml
name: CI
on:
  push:
    branches: [main]
  pull_request:
permissions:
  contents: read
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: lts/*
          cache: npm
      - run: npm ci
      - run: npm run build
      - run: npm test
      - if: github.ref == 'refs/heads/main'
        uses: actions/upload-pages-artifact@v5
        with:
          path: dist
  deploy:
    if: github.ref == 'refs/heads/main'
    needs: build
    runs-on: ubuntu-latest
    permissions:
      pages: write
      id-token: write
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - id: deployment
        uses: actions/deploy-pages@v5
```

## Not in this task

Body tracking, feet, Launcher, Home tile, unit tests, README changes, voice prompts.

## Done when

```bash
npm run build          # tsc and vite build both succeed
node scripts/smoke.mjs # exits 0
grep -rn "https://" src index.html   # prints nothing
```
