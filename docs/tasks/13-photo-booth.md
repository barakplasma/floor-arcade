# Task 13: Photo Booth

Read `docs/tasks/README.md` and `GLOSSARY.md` first (the "Rules for every task" apply). Follow `src/games/floor-piano.ts` for the Game contract and style.

## Goal

Fourth Game, owner's idea: "recording the screen and giving instant playback, like a photo booth, so the kids can take a picture of themselves". The camera records a short **Take** of the children, and it plays back on the Floor straight away. Nothing is saved yet. In the future it will save to the device that runs the arcade (computer, phone), never to any third-party server, so keep the recorded data in one place that a later save step can use.

Owner's decisions: the trigger is a giant floor button with a countdown; a Take is a short video replayed on the Floor.

## Files

Create `src/games/photo-booth.ts`, `src/booth.ts` (pure state machine, no DOM), `src/assets/photo-booth.webp`. Edit `src/main.ts` (add to `games`), `scripts/smoke.mjs`, `README.md`, `GLOSSARY.md` (term **Take**: a short video of the camera picture recorded by Photo Booth; avoid "recording" for the Game itself), `src/pure.test.ts` or a new `src/booth.test.ts`.

## Behaviour

- Needs a running camera (`video.srcObject` set, `video.videoWidth > 0`). Without one the Game shows the button dimmed and does nothing; no text.
- **Idle**: a live picture of the camera, mirrored when `selfFacing()` (see `src/tracking.ts`), drawn with `coverFit` (`src/pure.ts`) into a large rounded frame centred on the Floor (about 70 % of the width, 16:9), so the children see themselves. A giant glowing camera button (a circle of about `0.3 * view.UNIT`, with a simple camera glyph drawn in canvas) sits at the bottom centre of the frame area, pulsing softly. Bright colours with a bold outline (the Floor is light tile; see the "Light floors" section of the README).
- **Trigger**: any Contact (hand, foot, mouse) overlapping the button for 1 s fills a progress ring (use `Dwell` from `src/dwell.ts`) and starts the Take. Leaving resets it, no penalty.
- **Countdown**: 3, 2, 1 as huge numbers in the centre (one second each), with a rising note per number (use `note()` from `src/audio.ts`), then a shutter sound (a short noise burst, use `drum(2, ...)` or `bloop`) and a white flash.
- **Recording**: 5 seconds. Record `video.srcObject` directly with `MediaRecorder` (prefer `video/webm;codecs=vp9`, then `vp8`, then the default), no audio, `videoBitsPerSecond` 2_500_000. A red dot and a depleting ring show it is recording; the live picture stays on.
- **Playback**: immediately when the recording stops, play the Take on the Floor in the same frame: an offscreen `<video>` made from the Blob URL (`muted`, `playsInline`, `loop`), drawn each frame like the live picture, mirrored the same way, with soft sparkle particles around the frame and the text-free "play" feel (a slow pulsing border). It loops 2 times, then the Game returns to Idle. A Contact on the button during playback starts a new Take after playback ends is NOT needed; keep it simple: the button is hidden during countdown, recording and playback.
- Keep the last Take as `export let lastTake: Blob | null` in `src/games/photo-booth.ts` and `export function takeBlob()`. Revoke the previous Blob URL when a new Take is made and in `stop()`. Do not save, download or send the Take anywhere. Add the comment `// later: save to the local device here, never to a third-party server`.
- `stop()` stops any recorder, pauses and removes the playback video, revokes URLs. `start()` resets to Idle.
- Never a failure state: if `MediaRecorder` is unsupported or throws, quietly skip to a 3 s "freeze" showing the last live picture, then Idle.
- Expose `window.__booth = state` (a string: `idle`, `counting`, `recording`, `playing`) each frame for the smoke test.

## Pure logic (`src/booth.ts`, with tests)

`boothStep(state, dt, onButton)`: a small state machine, `idle → (button held 1 s) → counting (3 s) → recording (5 s) → playing (loops × clip length) → idle`, returning the next state and the data to draw (`count`: 3/2/1 or 0, `progress` 0..1). Tests: idle stays idle without the button; the button released early resets; full path with a fixed `dt` hits each state in order and ends in idle; recording lasts 5 s; `playing` ends only after the told number of loops. The Game feeds the real clip duration in when playback starts.

## Icon

`src/assets/photo-booth.webp`, 512 by 512, a bright framed photo (rounded square) with two smiley faces and a camera glyph, rainbow border, on a dark background; matches the others. Drawn on a canvas with a throwaway Playwright script, converted with PIL; do not commit the script.

## Smoke (`scripts/smoke.mjs`)

Use the `launch(i)` helper for tile index 3 and update any code that assumes three tiles. First start the camera (the smoke already does this for Test view; reuse the same wait), then launch the Game and check `__activeGame === 'photo-booth'`. Move the mouse onto the button and hold it for 1.5 s (the mouse is a Contact), then assert `__booth` goes through `counting`, `recording` and `playing` and ends at `idle`, polling `window.__booth` (the MediaRecorder runs in real time, so allow up to about 25 s; use real waits, not the fake clock, for this section if the fake clock stalls it). Assert the canvas is not a single flat colour during playback and `lastTake` has size over 1 kB (expose it as `window.__takeSize` for the test). No console errors; external requests stay `[]`. Check four Launcher tiles fit at 1280x720 and at 390x844.

## Not in this task

No saving, downloading, sharing or sending the Take anywhere (not even to Rustrak). No audio recording. No filters or stickers. No camera or tracking changes. No new dependencies.

## Done when

`npm test`, `npm run build`, `node scripts/smoke.mjs` pass (use a free `PORT`, and kill your own `vite preview` afterwards). Work on branch `feat/photo-booth-impl` created from `feat/photo-booth` (this brief is its tip commit). Commit, do not push, trailers as in recent commits. Report the commit hash, the size of a 5 s Take from the fake camera, what you verified and anything skipped.
