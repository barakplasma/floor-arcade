# Task 10: Floor Piano & Drum Pad

Read `docs/tasks/README.md` and `GLOSSARY.md` first (the "Rules for every task" apply). Follow `src/games/bubble-pop-it.ts` for the Game contract and style.

## Goal

Third Game. PRD: "Full-width rainbow piano keys and shape drum pads. Stepping or slapping plays rich polyphonic notes and ripples; includes an optional 'Follow the Glowing Key' melody mode." Owner's decisions: all three parts in this task; a touch plays a soft note, a Strike plays louder with a bigger ripple.

## Files

Create `src/games/floor-piano.ts`, `src/assets/floor-piano.webp`. Edit `src/main.ts` (add to `games`), `src/audio.ts`, `src/settings.ts`, `index.html`, `src/pure.ts`, `src/pure.test.ts`, `scripts/smoke.mjs`, `README.md`.

## Layout (fractions of `view`, no text on screen, dark background, soft glow)

- A full-width band of 8 rainbow keys (C major, C4 to C5: 261.63, 293.66, 329.63, 349.23, 392, 440, 493.88, 523.25 Hz) filling the top two thirds, small gaps, rounded corners.
- A row of 4 drum pads in the bottom third: circle, square, triangle, star, bright primary colours, each at least `0.2 * UNIT` across.

## Keys

- A Contact that is inside a key now and was not inside it on the previous frame plays that key: soft note, or louder with a bigger ripple when `contact.strike` is true. Track previous-frame membership per Contact id and key. A Contact staying on a key does not retrigger; it must leave and re-enter.
- Polyphonic: several keys and Contacts at once, cap 8 notes per frame. The key lights up and fades over 0.4 s.
- Add `note(freq, dur, vol)` to `src/audio.ts`: sine plus a quiet octave-up partial, 20 ms attack, exponential decay, scaled by `S.volume`. Leave `bloop` untouched.

## Drum pads

- Contact entry plays a synthesised drum, Strike louder: pad 1 kick (sine 150 to 40 Hz drop), pad 2 snare (filtered noise burst plus short tone), pad 3 hat (high-passed short noise), pad 4 clap (two quick noise bursts). Noise comes from one cached AudioBuffer in `src/audio.ts`. Same entry rule and the same cap as keys.

## Ripples

A ring expanding from the Contact point, fading over 0.7 s, in the key or pad colour; Strike ripples are about 1.6 times bigger. Cap 24 live ripples.

## Follow the Glowing Key (optional)

- Setting `pianoFollow: false` in `DEFAULTS`, checkbox `<input type="checkbox" id="pianoFollow">` labelled "Piano: follow the glowing key", bound in the same loop as the other checkboxes.
- When on, one key glows with a slow pulse. Playing it advances through a fixed 16-note melody (Twinkle Twinkle Little Star, first 16 notes) and the next key glows. Wrong keys still play normally; nothing is ever wrong, no sound of failure. At the end all keys flash once, then the melody restarts. When off, no glowing prompt. `start()` resets the step.

## Pure logic with tests (`src/pure.ts`, `src/pure.test.ts`)

`keyIndexAt(x, y, W, bandH, n)` (index or -1), `padIndexAt(x, y, pads)` (index or -1, pads as an array of centre and half-size), `nextMelodyStep(step, played, melody)` (advance only when `played` equals `melody[step]`, wrap at the end). Test edges: outside the band, first and last key, a wrong key, the wrap.

## Icon

`src/assets/floor-piano.webp`, 512 by 512, rainbow keys over a dark background with a few drum-pad shapes, matching the look of `bubble-pop-it.webp`. Draw it on a canvas with a throwaway Playwright script and convert with PIL. Do not commit the script or use an image service.

## Smoke (`scripts/smoke.mjs`)

Use the existing `launch(i)` helper for tile index 2 and update any code that assumes two tiles. Assert `active() === 'floor-piano'`; click each of the 8 keys and one pad and assert the pixels near each changed; tick `#pianoFollow`, click the glowing key position (read it from `window.__pianoGlow`, which the Game sets to the glowing key index or -1), assert it advanced; no console errors; external requests stay `[]`. Return to the Launcher with Esc. Check that three Launcher tiles fit and do not overlap at 1280x720 and at a portrait phone size (390x844).

## README

Update the games sentence to list three Games.

## Not in this task

No camera changes, no new dependencies, no other games, no Launcher redesign beyond making three tiles fit.

## Done when

`npm test`, `npm run build` and `node scripts/smoke.mjs` pass. Work on branch `game/floor-piano` (already created from `origin/main`; if your worktree starts elsewhere, create it from `origin/main` and copy this brief in). Commit, do not push, trailers as in recent commits. Report the commit hash, what you verified and anything you skipped.
