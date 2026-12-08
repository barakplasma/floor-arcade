# Task 11: Session clips (opt-in video for debugging)

Read `docs/tasks/README.md` and `GLOSSARY.md` first (the "Rules for every task" apply). Task 08 (`src/report.ts`) is merged and is the base for this.

## Goal

The owner wants to see what the camera sees while they play, to debug tracking (feet, small hands, occlusion by children). Numbers alone are not enough. Add an **opt-in Clip**: a short video of the camera picture with everything the trackers detected drawn on it, sent to the owner's own Rustrak as an attachment.

This changes one rule from task 08. Camera pictures still never leave the device automatically and never leave at all unless a Rustrak address is set. A Clip is sent only when an adult presses the button and confirms.

## Files

Edit `src/report.ts`, `src/tracking.ts`, `src/settings.ts`, `index.html`, `scripts/smoke.mjs`, `README.md`, `GLOSSARY.md` (add the term **Clip**). Add `src/clip.ts` for the recorder.

## Behaviour

- Panel, in the "Reporting" section: a select `#clipSeconds` (5, 10, 20 s, default 10, stored as `S.clipSeconds`) and a button `#clipBtn` "Record a clip". Both disabled, with the status text "Needs a Rustrak address and a running camera", until `S.reportDsn` is set and the camera runs.
- Press: `confirm('This sends a video with the camera picture to your Rustrak server. Send it?')`. Cancel does nothing. OK starts a 3 s countdown (status text only, adults need time to step back and the panel may be hidden, so also draw a small red dot top-left on the stage while recording), then records `S.clipSeconds` seconds. The status text shows "Recording 7 s left". `#clipBtn` becomes "Stop and send" while recording.
- Source: an offscreen canvas composed every animation frame, never the visible canvas: the full camera frame (no crop, no mirroring, original orientation) with, drawn on it, hand dots for every hand seen, body and ankle dots, Contact rings, Strike flashes. Reuse the drawing code of `drawTestView` in `src/tracking.ts` (refactor it so the dot and ring drawing takes a target canvas and a transform; do not duplicate it). Burn in a one-line banner at the bottom: time since recording start, release (first 7 characters), active Game id or `launcher`, frame rate, `bodyFoundPct` and `footFoundPct` over the last 5 s, and for each foot Contact its ankle visibility value. The Floor Contacts also appear as rings so we see what the Game was given.
- Record with `canvas.captureStream(15)` and `MediaRecorder`: prefer `video/webm;codecs=vp9`, then `vp8`, `videoBitsPerSecond` 800000. If `MediaRecorder` or `captureStream` is missing, show "Clips are not supported on this browser". Stop early if the data passes 4 MB. No audio track.
- Send: `Sentry.withScope`, `scope.addAttachment({ filename: 'clip-<ISO time>.webm', contentType: 'video/webm', data: Uint8Array })`, `scope.setContext('summary', summary())`, `Sentry.captureMessage('Session clip', 'info')`, then `Sentry.flush(5000)`. Status text: "Clip sent (N MB)" or the error. If the attachment could be too big for the server, say so in the status text rather than failing silently; do not split or compress further.
- Tag the Sentry scope with `clip: true`. `log('clip', { seconds, bytes })` on send.
- Never record or send without a button press and a confirm. No automatic clips, no clip on error, no setting that skips the confirm.
- Recording must not drop the Game below its frame rate: draw the composite at most 15 times a second.

## Smoke (`scripts/smoke.mjs`)

After the camera test: set `reportDsn` to `http://abc@localhost:<PORT>/1` (use the settings field and fire its `change` event), route `**/api/1/envelope/**` on that context to capture the request body and answer 200 `{}`, set `#clipSeconds` to 5, handle the `confirm` dialog by accepting it, press `#clipBtn`, fast-forward the fake clock past the countdown and the 5 s (the MediaRecorder runs in real time, so also `waitForTimeout` as needed, up to 15 s), and assert the captured envelope contains the text `clip-` and `video/webm` and its size is over 1 kB. Also assert that with the dialog dismissed nothing is sent. External requests stay `[]`. If the fake clock makes the recorder timers hang, record the 5 s with real timers instead and say so in your report.

## README and GLOSSARY

README: a short "Clips" paragraph under Reporting: what is sent (the camera picture with markers, only on a button press and a confirm, only to the address you set, nothing otherwise). GLOSSARY: **Clip**: a short opt-in video of the camera picture with the tracker markers drawn on it, sent to the owner's Rustrak. Avoid "recording" and "replay" for it.

## Not in this task

No Session Replay or Sentry canvas recording, no automatic clips, no audio, no uploads anywhere except the owner's Rustrak, no new dependencies, no changes to what the existing reports send, no changes to tracking behaviour.

## Done when

`npm test`, `npm run build`, `node scripts/smoke.mjs` pass. Work on branch `feat/session-clips` (create it from `origin/main` if your worktree starts elsewhere and copy this brief in). Commit, do not push, trailers as in recent commits. Report the commit hash, what you verified, and the size of a 10 s clip from the fake camera.
