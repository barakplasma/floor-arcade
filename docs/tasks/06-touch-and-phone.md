# Task 06: Touch and phone

Read `docs/tasks/README.md` and `GLOSSARY.md` first. Tasks 03 and 04 must be merged.

## Goal

Let one phone run the whole arcade: it sits on the tripod beside the projector, its rear camera watches the Floor, and it feeds the projector over a cable. A phone has no keyboard, so everything that is keys-only today needs a touch control. The laptop path must keep working unchanged.

## Files

Edit `index.html`, `src/main.ts`, `src/tracking.ts`, `scripts/smoke.mjs`. No new files.

## Changes

1. **Panel toggle button.** A small ⚙ button fixed in the top-right corner, about 44 CSS px, 35 % opacity, always visible, including when the panel is hidden. Tapping it does what the `H` key does. Children cannot trigger it from the Floor: it reacts to real touch or click only, never to Contacts.
2. **Panel buttons.** Add two buttons to the panel's key-hint area: "Fullscreen" (same as `F`) and "Back to Launcher" (same as `Esc` while a Game runs). The existing Calibrate button already covers `C`.
3. **Keep the screen awake.** After "Start camera" succeeds, request `navigator.wakeLock.request('screen')`. Request it again on `visibilitychange` when the page becomes visible. Ignore failure silently if the API is missing.
4. **Rear camera by default.** When no camera has been chosen yet (`S.cameraId` is empty), add `facingMode: { ideal: 'environment' }` to the video constraints. A chosen camera still wins.
5. **Panel fits a phone.** `#panel` gets `max-width: calc(100vw - 28px)`. The calibrating layout (`body.calibrating #panel`) gets the same limit. The preview canvas must stay tappable for the four Calibration clicks.
6. **Touch is the mouse simulator.** Confirm, and fix if needed, that touching the canvas produces a `mouse` Contact and a Strike exactly as a mouse click does, and that the page does not scroll or zoom while touched (`touch-action: none` on the canvas).

## Smoke check

Add a second pass to `scripts/smoke.mjs` using Playwright's built-in "Pixel 7" device (touch enabled, mobile viewport):

1. Tap ⚙: panel hidden. Tap again: panel visible.
2. Launch the Aquarium (dispatch pointer events on the tile for 2.5 s), tap "Back to Launcher", assert `window.__activeGame === null`.
3. Assert the panel's right edge is within the viewport width.

The desktop pass must still run and pass.

## Not in this task

Installable app or service worker, orientation locking, any change to tracking logic or Games.

## Done when

```bash
npm run build
npm test
node scripts/smoke.mjs   # both passes exit 0
```

Report honestly: a real Pixel driving a real projector cannot be tested here.
