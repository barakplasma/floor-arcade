# Task 12: Bright floor

Read `docs/tasks/README.md` and `GLOSSARY.md` first (the "Rules for every task" apply).

## Goal

In the owner's real setup (Magcubic HY320 projector, light grey matte tile floor, a lit kitchen) the projected picture is washed out: the Aquarium's blue water adds almost no light to a light floor, and the Contact glow is barely visible, so the children get little visual feedback. A projector can only ADD light. Content must be bright and saturated, with strong edges, to show on light tile. Make that the default and let the owner preview what it will look like on a light floor on a normal monitor.

## Files

Edit `index.html`, `src/settings.ts`, `src/main.ts`, `src/tracking.ts` (`drawContactGlow` only), `src/games/aquarium.ts`, `src/games/bubble-pop-it.ts`, `src/games/floor-piano.ts` (small colour changes only), `scripts/smoke.mjs`, `README.md`, `GLOSSARY.md`.

## Settings (panel, near Children and Test view)

- `floorBrightness`: select `<select id="floorBrightness">` with `Normal` (1), `Bright` (1.5, default), `Extra bright` (2). Applied as a CSS filter on `#stage` only: `filter: brightness(b) saturate(1 + (b - 1) * 0.8)`. A CSS filter is composited on the GPU and costs no frame time. Do not apply it while `S.testView` is on, so the Test view camera picture is not distorted (toggle in `syncTestView`).
- `tilePreview`: checkbox `<input type="checkbox" id="tilePreview">` labelled "Preview on a light floor". It shows what the projection looks like on a light grey tile: `body.tilepreview` gives `body` the background `#b9b9b4` and `#stage` `mix-blend-mode: screen` (a projector adds light, "screen" is the matching blend). Off by default. Ignored in Test view.

## Contact glow (`drawContactGlow` in `src/tracking.ts`)

Today a faint warm gradient. Make Contacts visible on a light floor: keep the soft gradient but add a bright white inner disc (alpha about 0.9, radius about 0.35 of the glow radius) and a saturated ring (line width about `0.012 * UNIT`) in a colour that depends on `kind` (hand cyan, foot yellow, mouse white). Still gated by `S.handGlow`. No other behaviour changes.

## Games: palette only

Keep every Game's behaviour. For each, change colours so the picture works as added light on a light floor:
- Aquarium: the water background is currently mid-blue and dark. Raise its luminance (lighter, more cyan or teal water, soft caustic highlights); fish stay saturated. Keep `bgGlow` working.
- Bubble Pop-It: bubbles are already bright; add a bold lighter rim (line width about 0.02 of the radius times 3, alpha 0.9) and a higher fill alpha at the edge so they read from far away.
- Floor Piano: keys and pads are already bright; make the unlit key alpha 0.6 (was 0.35) and add a 0.01 `UNIT` white outline to pads.
- Launcher: tile colours already bright, leave it.

## Verification the agent must do

- With a throwaway Playwright script (not committed), take screenshots of the Launcher and each Game with `tilePreview` on and `floorBrightness` at `Normal` and at `Bright`, and compute the mean luminance of the stage pixels. State the numbers in your report. Look at the screenshots yourself: the Aquarium should read clearly on the grey background in `Bright`.
- Smoke (`scripts/smoke.mjs`): set `#floorBrightness` to `Extra bright` and assert `getComputedStyle(stage).filter` contains `brightness(2)`; set `#tilePreview` and assert `getComputedStyle(document.body).backgroundColor` is the light grey; turn Test view on and assert the filter is `none`. Everything else in the smoke stays as is and still passes.

## README and GLOSSARY

README: a short "Light floors" paragraph (why content must be bright on tile, the two settings, and that darkening the room helps more than any setting). GLOSSARY: **Bright floor**: the brightness boost and light-floor preview settings; avoid "night mode".

## Not in this task

No tracking changes, no new Games, no changes to Game behaviour or timing, no new dependencies, no per-Game settings.

## Done when

`npm test`, `npm run build`, `node scripts/smoke.mjs` (use a free `PORT`, and kill your own `vite preview` afterwards) pass. Work on branch `feat/bright-floor-impl` created from `feat/bright-floor` (this brief is its tip commit). Commit, do not push, trailers as in recent commits. Report the commit hash, the luminance numbers and what you saw in the screenshots.
