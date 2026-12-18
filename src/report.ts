import { S, $, save, video } from './settings';
import { stats, selfFacing, FOOT_FAST } from './tracking';
import { recordClip, clipSupported } from './clip';

// The Sentry SDK is fetched only when a Rustrak address is set; until then every helper does nothing.
// Pictures leave only as a Clip, after a button press and a confirm.
type Sdk = typeof import('@sentry/browser');
let Sentry: Sdk | null = null;
let cameraRan = false, sentThisStart = false, autoSent = 0;

export const tag = (key: string, value: string) => Sentry?.setTag(key, value);
export const failure = (err: unknown, where: string) => { Sentry?.captureException(err, { tags: { where } }); };
// Metrics (counters, gauges) for the Rustrak Metrics page; flat string attributes only.
export const metric = {
  count: (name: string, attributes: Record<string, string> = {}, value = 1) => Sentry?.metrics.count(name, value, { attributes }),
  gauge: (name: string, value: number, unit?: string) => Sentry?.metrics.gauge(name, value, { unit }),
  distribution: (name: string, value: number, unit?: string) => Sentry?.metrics.distribution(name, value, { unit }),
};
export const timed = <T>(name: string, fn: () => T): T => Sentry ? Sentry.startSpan({ name, op: 'function' }, fn) : fn();

const pct = (n: number, d: number) => d ? Math.round(100 * n / d) : null;
const quantile = (q: number) => { const a = [...stats.detectMs].sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.floor(q * a.length))] : null; };
export function summary() {
  return {
    minutes: stats.startedAt ? +((performance.now() - stats.startedAt) / 60000).toFixed(1) : 0,
    bodyFoundPct: pct(stats.poseFramesFound, stats.poseFrames),
    footFoundPct: pct(stats.footFrames, stats.poseFrames),
    handFoundPct: pct(stats.handFramesFound, stats.handFrames),
    detectMedianMs: quantile(0.5), detectP95Ms: quantile(0.95),
    handStrikes: stats.strikes.hand, footStrikes: stats.strikes.foot, // flat: event context reads best as plain values
    footEnergyMax: +stats.footEnergyMax.toFixed(1), footFastEvents: stats.footFastEvents,
    bodyRunsPerSec: stats.startedAt ? +(stats.poseFrames / ((performance.now() - stats.startedAt) / 1000)).toFixed(1) : null,
    handModel: stats.handDelegate, bodyModel: stats.poseDelegate,
    // bodies by best ankle visibility: low (< 0.2), dropped (0.2-0.5), counted as a foot (>= 0.5)
    ankleVisLowPct: pct(stats.ankleVis[0], stats.ankleVis[0] + stats.ankleVis[1] + stats.ankleVis[2]),
    ankleVisMidPct: pct(stats.ankleVis[1], stats.ankleVis[0] + stats.ankleVis[1] + stats.ankleVis[2]),
    motionContacts: stats.motionContacts, motionIgnoredPct: pct(stats.motionIgnored, stats.motionCells),
  };
}

// Every 30 s while the camera runs: the session numbers as gauges, so the Metrics page shows them over time.
export function sendGauges() {
  const m = summary();
  for (const k of ['bodyFoundPct', 'footFoundPct', 'handFoundPct', 'ankleVisLowPct', 'ankleVisMidPct', 'motionIgnoredPct'] as const) if (m[k] !== null) metric.gauge(k, m[k]!, 'percent');
  if (m.detectMedianMs !== null) metric.gauge('detectMedianMs', m.detectMedianMs, 'millisecond');
  if (m.bodyRunsPerSec !== null) metric.gauge('bodyRunsPerSec', m.bodyRunsPerSec);
}

// Same numbers as the session report, shown in the panel: works with no Rustrak address.
const n = (v: number | null, unit = '') => v === null ? '-' : v + unit;
setInterval(() => {
  if (document.body.classList.contains('clean') || !stats.startedAt) return;
  const m = summary();
  $('stats').textContent = [
    `Running ${m.minutes} min. Models: hand ${m.handModel}, body ${m.bodyModel}`,
    `Found: body ${n(m.bodyFoundPct, ' %')}, feet ${n(m.footFoundPct, ' %')}, hands ${n(m.handFoundPct, ' %')}`,
    `Detect: median ${n(m.detectMedianMs === null ? null : Math.round(m.detectMedianMs), ' ms')}, 95th ${n(m.detectP95Ms === null ? null : Math.round(m.detectP95Ms), ' ms')}, body ${n(m.bodyRunsPerSec, '/s')}`,
    `Strikes: hand ${m.handStrikes}, foot ${m.footStrikes}`,
    `Fastest foot ${m.footEnergyMax} (a Strike needs ${FOOT_FAST}), fast foot moves ${m.footFastEvents}`,
    `Ankles: unseen ${n(m.ankleVisLowPct, ' %')}, unsure ${n(m.ankleVisMidPct, ' %')}. Floor motion: ${m.motionContacts} touches, ${n(m.motionIgnoredPct, ' %')} skipped as the Game's own picture`,
    // the body model finds people by head and shoulders: a low camera that sees only legs finds few feet
    ...(m.minutes >= 1 && (m.footFoundPct ?? 0) < 20 ? ['Feet are hard to see: place the camera higher, so it sees the children from head to feet.'] : []),
  ].join('\n');
}, 1000);

export function cameraStarted() { cameraRan = true; sentThisStart = false; }

export function sendReport() {
  const s = Sentry;
  if (!s) return;
  const sum = summary();
  s.withScope(scope => {
    scope.setContext('summary', sum);
    scope.addAttachment({
      filename: 'session-report.json', contentType: 'application/json',
      data: JSON.stringify({
        summary: sum, stats,
        screen: [screen.width, screen.height], dpr: devicePixelRatio, camera: [video.videoWidth, video.videoHeight],
        selfFacing: selfFacing(), testView: S.testView, playerCapacity: S.playerCapacity, userAgent: navigator.userAgent,
      }),
    });
    s.captureMessage('Session report', 'info');
  });
}

export function note() {
  const message = prompt('What happened?')?.trim();
  if (message) Sentry?.captureFeedback({ message });
}

const el = $('reportDsn') as HTMLInputElement;
el.value = S.reportDsn;
el.addEventListener('change', () => { S.reportDsn = el.value.trim(); save(); if (!Sentry) init(); });
$('reportBtn').addEventListener('click', sendReport);
$('noteBtn').addEventListener('click', note);

// ---------- Clip: opt-in video of the camera picture with tracker markers, sent to the owner's Rustrak ----------
const clipBtn = $('clipBtn') as HTMLButtonElement, clipSel = $('clipSeconds') as HTMLSelectElement, clipStatus = $('clipStatus');
let clipBusy = false, stopClip: (() => void) | null = null;
const clipReady = () => !!(S.reportDsn && Sentry && stats.startedAt && video.srcObject);
setInterval(() => {
  if (clipBusy) return;
  const ok = clipReady();
  clipBtn.disabled = clipSel.disabled = !ok;
  if (!clipSupported()) clipStatus.textContent = 'Clips are not supported on this browser';
  else if (!ok) clipStatus.textContent = 'Needs a Rustrak address and a running camera';
  else if (clipStatus.textContent?.startsWith('Needs')) clipStatus.textContent = '';
}, 500);

clipBtn.addEventListener('click', async () => {
  if (stopClip) { stopClip(); return; } // "Stop and send"
  const s = Sentry;
  if (clipBusy || !s || !clipSupported() || !clipReady()) return;
  if (!confirm('This sends a video with the camera picture to your Rustrak server. Send it?')) return;
  clipBusy = true; clipSel.disabled = true;
  try {
    for (let left = 3; left > 0; left--) { clipStatus.textContent = `Starting in ${left} s`; await new Promise(r => setTimeout(r, 1000)); }
    const seconds = S.clipSeconds;
    const rec = recordClip(seconds, left => { clipStatus.textContent = `Recording ${left} s left`; });
    stopClip = rec.stop; clipBtn.textContent = 'Stop and send'; $('recDot').hidden = false;
    clipStatus.textContent = `Recording ${seconds} s left`;
    const blob = await rec.done;
    stopClip = null; clipBtn.textContent = 'Record a clip'; $('recDot').hidden = true;
    clipStatus.textContent = 'Sending…';
    const data = new Uint8Array(await blob.arrayBuffer());
    s.withScope(scope => {
      scope.setTag('clip', true);
      scope.setContext('summary', summary());
      scope.addAttachment({ filename: `clip-${new Date().toISOString()}.webm`, contentType: 'video/webm', data });
      s.captureMessage('Session clip', 'info');
    });
    const ok = await s.flush(5000);
    const mb = (data.length / 1e6).toFixed(1);
    metric.distribution('clip.seconds', seconds, 'second'); metric.distribution('clip.bytes', data.length, 'byte');
    clipStatus.textContent = !ok ? `Clip not confirmed by the server (${mb} MB)`
      : data.length > 2e6 ? `Clip sent (${mb} MB). Your Rustrak server may refuse an attachment this big.` : `Clip sent (${mb} MB)`;
  } catch (err) {
    clipStatus.textContent = 'Clip failed: ' + ((err as Error).message || err);
  } finally {
    stopClip = null; clipBusy = false; clipBtn.textContent = 'Record a clip'; $('recDot').hidden = true;
  }
});

function init() {
  if (!S.reportDsn) return;
  import('@sentry/browser').then(sdk => {
    try {
      sdk.init({
        dsn: S.reportDsn, release: __RELEASE__, dataCollection: { userInfo: false, cookies: false }, // v11 replaced sendDefaultPii
        tracesSampleRate: 1,
        integrations: [sdk.browserTracingIntegration({ enableLongTask: false, enableLongAnimationFrame: false })], // long-frame spans off: tracking makes every frame long, which floods the server
      });
      Sentry = sdk;
      $('reportStatus').textContent = 'Reporting on';
    } catch { $('reportStatus').textContent = 'Reporting address not valid'; }
  }).catch(() => { $('reportStatus').textContent = 'Reporting could not load'; });
}
init();
if (S.reportDsn) {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && cameraRan && !sentThisStart && autoSent < 3) { sentThisStart = true; autoSent++; sendReport(); }
  });
}
