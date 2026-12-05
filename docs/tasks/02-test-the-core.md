# Task 02: Test the core

Read `docs/tasks/README.md` and `GLOSSARY.md` first. Task 01 must be merged.

## Goal

Unit tests (vitest) for the two pieces of pure logic the whole arcade stands on. This task adds test files only.

## Files

Create `src/calibration.test.ts` and `src/tracking.test.ts`. Do not edit any other file. If a function cannot be imported without a browser (it touches `document` or `window` at module load), stop and report it; do not restructure the module yourself.

## Tests to write

`solveHomography` (from `src/calibration.ts`):

1. Maps each of four source points to its target point, within 1e-9. Use a non-trivial quadrilateral, e.g. source `[[0.21,0.18],[0.83,0.22],[0.9,0.87],[0.12,0.8]]`, target `[[0.1,0.1],[0.9,0.1],[0.9,0.9],[0.1,0.9]]`.
2. Maps the centre of a square to the centre of the target square (identity-like case).
3. Returns `null` for degenerate input: all four source points on one line.

`associate` (from `src/tracking.ts`):

1. Four tracks, four detections each moved by 0.02: every detection gets its own original track.
2. The same four, given in a different order: still matched to the correct tracks.
3. A detection further than `maxDist` from every track returns `null`.
4. Two detections near one track: the track is given to only one of them, the other gets `null`.
5. No tracks: every entry is `null`.

## Done when

```bash
npm test        # all tests pass; paste the summary line
npm run build   # still succeeds
git diff --stat HEAD~1   # shows only the two test files
```
