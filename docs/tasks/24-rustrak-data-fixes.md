# 24: Fixes from the 2026-12-18 Rustrak data (floor motion, feet, metrics)

## What the data showed

Four Session reports and two clips from one morning on the Chromebook with a Logitech webcam placed low near the floor:

- Body found 28-49 % of body-model runs, feet 4-11 %, foot Strikes 2-28 against hand Strikes 37-144.
- The camera preview showed legs and feet but almost never a head or torso. The body model finds people by head and shoulders first, so a low camera finds few bodies and fewer feet.
- `footEnergyMax` read 60-82 shin-lengths/s every session: jitter, not stomps (the shin is seen end-on, so it looks very short).
- With Floor motion turned on, the owner's note said "too much detection": the camera watches the projected Floor, so the Game's own moving pictures, and the glow drawn under each Contact, count as motion (a feedback loop).
- Rustrak's Metrics page was empty: everything was sent as logs.

## Changes

1. Floor motion skips camera cells whose Floor point the Game itself just changed. The stage canvas is downscaled to the motion grid each step; `screenChange` (changed cells, grown by one) of the last 3 steps (~200 ms, the camera sees the projector late) feeds `liveMask`, which drops those camera cells through a camera-cell -> stage-cell map built from `camToScreen`. Only when calibrated and not in Test view.
2. Session report and panel: ankle visibility buckets (`ankleVisLowPct` < 0.2, `ankleVisMidPct` 0.2-0.5 = dropped by the 0.5 threshold), `motionContacts`, `motionIgnoredPct`. The panel adds a camera hint when feet are found in under 20 % after a minute.
3. Metrics instead of logs: counters `strike {kind}`, `motion.contact`, `game.launch {game}`, `calibrated`, `model.cpu_fallback {model}`, `model.unavailable`; distributions `clip.seconds`, `clip.bytes`; gauges every 30 s for the found percentages, ankle buckets, `motionIgnoredPct`, `detectMedianMs`, `bodyRunsPerSec`. The 30 s `tracking` log is gone (the gauges replace it).

## Not changed (needs new data first)

`ANKLE_MIN_VISIBILITY`, `FOOT_FAST` / `FOOT_SLOW`, and the shin-length scale for foot speed. The next session's ankle buckets say whether the 0.5 threshold or the camera view is the limit.
