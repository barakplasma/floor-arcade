# Task 03: Feet and the floor rule

Read `docs/tasks/README.md` and `GLOSSARY.md` first. Task 01 must be merged.

## Goal

Add body tracking so feet become Contacts, and stop hands held above the Floor from counting. One camera cannot measure height, so "on the Floor" is decided by a rule of thumb, kept in one pure function so it can be tested and later tuned.

## Files

- Create `src/floor-rule.ts` and `src/floor-rule.test.ts`.
- Edit `src/tracking.ts`, `src/settings.ts`, `src/games/aquarium.ts`.
- Edit `index.html`: one new panel control only (see "Player capacity").

## The floor rule (`src/floor-rule.ts`)

All coordinates are normalized camera coordinates (0–1, y grows downward), exactly as MediaPipe returns them.

```ts
type Pt = { x: number; y: number; visibility?: number };
export type FloorDetection = { kind: 'hand' | 'foot'; cx: number; cy: number };

export function floorDetections(
  palms: { cx: number; cy: number }[],   // palm centres from the hand landmarker
  poses: Pt[][],                          // 33 landmarks per body from the pose landmarker
): FloorDetection[];
```

Rules:

1. **Feet.** For each body, each ankle (landmarks 27 and 28) with `visibility >= 0.5` is a `foot` detection.
2. **Whose hand.** A palm belongs to a body when it is within `0.08` of that body's wrist (landmarks 15 and 16); take the nearest.
3. **Hand with a body.** It is a `hand` detection only when the palm's `cy` is at or below the higher of that body's two knees (landmarks 25 and 26), i.e. `cy >= Math.min(knee25.y, knee26.y)`. Otherwise it is dropped.
4. **Hand with no body.** Always a `hand` detection. A baby on its tummy often gives no usable body.

Put `0.08` and `0.5` in named constants at the top of the file with a comment saying they are to be tuned on a real floor.

Tests: one for each rule, plus "standing child with arms hanging gives two feet and no hands" and "no bodies, two palms gives two hands".

## Tracking (`src/tracking.ts`)

1. Load a `PoseLandmarker` beside the hand landmarker, from `./models/pose_landmarker_lite.task`, `runningMode: 'VIDEO'`, GPU delegate with CPU fallback, same pattern as the hand landmarker.
2. **Alternate models.** On each new video frame run only one model: hand, pose, hand, pose. Keep the latest result of each and pass both to `floorDetections`.
3. Tracks carry a `kind`. Run `associate` separately for hand detections against hand tracks and foot detections against foot tracks.
4. A foot Contact's radius is `UNIT * 0.05`. Its position is the ankle passed through `camToScreen`, smoothed the same way as hands.
5. **Foot Strike** (a footstep landing). Measure the ankle's speed in shin-lengths per second (shin = knee to ankle of the same leg, in video pixels), over the same 120 ms history window hands use. A Strike fires when the speed was above `FOOT_FAST` within the last 200 ms and is now below `FOOT_SLOW`, with a 400 ms cooldown. Start with `FOOT_FAST = 3`, `FOOT_SLOW = 1`, as named constants marked for tuning.
6. Hand Strike logic is unchanged.
7. The preview canvas also draws ankle dots for visible feet.

## Player capacity

- `src/settings.ts`: new setting `playerCapacity`, default `2`.
- `index.html`: in the camera section add `<label>Children <select id="playerCapacity"><option>1</option><option>2</option></select></label>`.
- The hand landmarker uses `numHands = 2 * playerCapacity`, the pose landmarker `numPoses = playerCapacity`. Changing the control calls `setOptions` on both landmarkers.

## Aquarium (`src/games/aquarium.ts`)

A Strike from a `foot` Contact makes a small splash: one ripple at size 0.5, 8 bubbles, scare radius half the normal one, and the splash sound at half volume. Hand and mouse Strikes are unchanged.

## Not in this task

Launcher, Home tile, per-child identity, any attempt to estimate real height.

## Done when

```bash
npm test                # floor-rule tests pass
npm run build
node scripts/smoke.mjs  # exits 0 (mouse path unaffected)
```

Also report honestly: you cannot test real feet here. Say which parts ran only under unit tests.
