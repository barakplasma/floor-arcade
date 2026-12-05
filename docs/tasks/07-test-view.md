# Task 07: Test view

Read `docs/tasks/README.md` and `GLOSSARY.md` first (the "Rules for every task" apply).

## Goal

The owner usually has a phone but no projector. **Test view** shows the camera picture on the device's own screen with the Game drawn over it and markers for everything the trackers detect, so one adult can prop the phone up, stomp and wave, and see what the arcade makes of it.

## Files

Edit `src/settings.ts`, `src/pure.ts`, `src/pure.test.ts`, `src/calibration.ts`, `src/tracking.ts`, `src/main.ts`, `index.html`, `scripts/smoke.mjs`, `README.md`.

## Setting

- `testView: false` in `DEFAULTS`. Checkbox `<input type="checkbox" id="testView">` labelled "Test view (no projector)" directly under the Children select in `index.html`, bound in the same loop as `mirror`.

## Mapping (`src/pure.ts`, `src/calibration.ts`)

- New pure function `coverFit(vw, vh, W, H): { x, y, w, h }`: the rectangle (CSS pixels, may start off-screen) where a `vw × vh` picture must be drawn to fill `W × H` without distortion, centred, cropped on the long side. Unit tests: same aspect gives `0,0,W,H`; a wide picture on a tall screen has `h === H`, `w > W`, negative `x`, centred; the reverse case.
- `camToScreen(cx, cy)`: when `S.testView`, ignore the Calibration and return the point inside the `coverFit(video.videoWidth, video.videoHeight, W, H)` rectangle. Mirror horizontally only when the camera faces the user (see below). When `video.videoWidth` is 0, fall through to the existing behaviour.

## Tracking (`src/tracking.ts`)

- After `getUserMedia`, store `stream.getVideoTracks()[0].getSettings().facingMode` and export `selfFacing(): boolean` = facing mode is `'user'`, or it is unknown and `S.mirror` is on (laptop webcams report nothing). `camToScreen` and `drawTestView` both use it.
- Record which delegate each model actually loaded on (`'GPU' | 'CPU' | 'none'`).
- Export a plain `stats` object, reset at every camera start:

  ```ts
  export const stats = {
    startedAt: 0,            // performance.now() at camera start
    handFrames: 0, handFramesFound: 0,   // hand model runs, and runs that found at least one hand
    poseFrames: 0, poseFramesFound: 0,   // same for the body model
    footFrames: 0,           // body model runs that yielded at least one foot Contact
    strikes: { hand: 0, foot: 0 },
    detectMs: [] as number[],            // last 300 detectForVideo durations
    handDelegate: 'none', poseDelegate: 'none',
  };
  ```

  Update it in `detect`, `onHands`, `onPoses` and where `strike = true` is set. Keep `detectMs` capped at 300 entries.
- Export `drawTestView(c, contacts, now)`:
  1. the video at 50 % alpha in the `coverFit` rectangle, mirrored when `selfFacing()`;
  2. every body's landmarks as small white dots and every hand's as green dots, through `camToScreen`;
  3. a ring per Contact: green hand, blue foot, grey mouse;
  4. where a Strike fired, an expanding ring that fades over 300 ms, with the word "Strike";
  5. a text block top-left, at least 14 px, white on a 50 % black box: screen frames per second, median detect time, "body: yes/no", hands and feet counted now, Strike totals, delegates.

## Platform (`src/main.ts`)

- After the Game or Launcher frame and before the fade, call `drawTestView(ctx, contacts, now)` when `S.testView` and `video.readyState >= 2`.
- Nothing else changes: the Launcher and Home tile keep working through Contacts.

## Smoke check

In the desktop fake-camera pass, after "Tracking" appears: tick `#testView`, wait 1 s, assert no page errors and that the canvas is not one flat colour, then untick it.

## README

New short section "Try it with only a phone": open the hosted page on the phone, Start camera, tick Test view. Prop the phone so the camera sees your whole body and step back. Say plainly: the body tracker finds feet by first finding a whole person, so a phone pointed straight down at feet alone is expected to find nothing; hands are found from any angle. Untested on a real phone.

## Not in this task

Error reporting, any change to Strike thresholds or the floor rule, a separate feet detector, new dependencies.

## Done when

```bash
npm test
npm run build
node scripts/smoke.mjs   # exits 0, external-request list empty
```
