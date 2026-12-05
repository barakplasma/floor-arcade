# Task 05: Offline proof and docs

Read `docs/tasks/README.md` and `GLOSSARY.md` first. Tasks 02, 03 and 04 must be merged.

## Goal

Prove the built arcade makes no network request outside its own origin, put the generated Aquarium tile image in, and rewrite the README for the new project.

## Files

- Edit `scripts/smoke.mjs`, `src/launcher.ts`, `src/games/aquarium.ts`, `src/game.ts`, `README.md`.
- `src/assets/aquarium.webp` is supplied by the orchestrator before this task starts (a soft-glow koi, square, 512 px, dark background). If it is missing, stop and report.

## Offline proof (`scripts/smoke.mjs`)

1. Launch Chromium with `--use-fake-device-for-media-stream` and `--use-fake-ui-for-media-stream`.
2. Before loading the page, route every request: record and abort any whose host is not `localhost`.
3. After the existing steps, click "Start camera" and wait until the status text contains "Tracking" (up to 60 s; the CPU fallback is slow in headless mode). Fail if it shows the failure message instead.
4. Assert the recorded list of external requests is empty, and print it if not.
5. **Frame time:** inside the running Aquarium, record `requestAnimationFrame` timestamps for 10 s and print the median and 95th-percentile frame time. Print only; do not fail on it (headless software rendering is not the target machine).

## Tile image

- `Game.icon` becomes an image URL. In `aquarium.ts`: `import icon from '../assets/aquarium.webp'`.
- `launcher.ts` loads each icon into an `HTMLImageElement` once and draws it clipped to the tile's rounded rectangle. Until it has loaded, draw the tile without an icon.
- Update the comment on `icon` in `src/game.ts`.

## README

Rewrite for FloorArcade, keeping the existing sections that still apply (What you need, Set up, Tips, Safety) and their wording where it is still true. Change:

- Title and intro: an arcade of floor games for ages 0–5; PR 1 contains the Aquarium, more games to come.
- Run it: `npm install`, `npm run dev`; for offline use `npm run build` then serve `dist/` with any static server. Internet is needed once, for `npm install` and the model download.
- Remove the line saying the hand tracker downloads from Google's CDN at runtime.
- New short section "Playing": stand or rest a hand on a tile for 2 s to start; the 🏠 corner for 3 s to go back; **Children** setting (1 or 2).
- New short section "Feet": the camera must see whole bodies, so mount it high and angled rather than straight down; hands held above the floor are ignored on purpose.
- In "What you need": the owner's own floor is light grey matte tile, projected on directly with no sheet; list a light hard floor first, the white blanket second. A dark foam play mat is reported to work too, as long as *Light under hand* stays on. Word the foam mat as reported, not tested.
- In "Tips": on tile, glare from the projector can bounce straight into the camera; if tracking drops in one bright patch, move the camera off the mirror angle.
- In "Safety": running and stomping games on a hard floor need bare feet or grip socks, never ordinary socks.
- In "Tips": a wide-angle external webcam mounted near the projector keeps all four Calibration corners and whole bodies in view.
- Link `GLOSSARY.md`.

## Not in this task

Any new game, service worker, deployment.

## Done when

```bash
npm run build
npm test
node scripts/smoke.mjs   # exits 0; paste the external-request list (empty) and frame-time line
```
