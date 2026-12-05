import { S, $, save, video } from './settings';
import { stats, selfFacing, FOOT_FAST } from './tracking';

// The Sentry SDK is fetched only when a Rustrak address is set; until then every helper does nothing.
// Never send pictures: numbers and text only.
type Sdk = typeof import('@sentry/browser');
let Sentry: Sdk | null = null;
let cameraRan = false, sentThisStart = false, autoSent = 0;

export const log = (message: string, attrs?: Record<string, unknown>) => Sentry?.logger.info(message, attrs);
export const tag = (key: string, value: string) => Sentry?.setTag(key, value);
export const failure = (err: unknown, where: string) => { Sentry?.captureException(err, { tags: { where } }); };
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
    handStrikes: stats.strikes.hand, footStrikes: stats.strikes.foot, // flat: log attributes must be plain values
    footEnergyMax: +stats.footEnergyMax.toFixed(1), footFastEvents: stats.footFastEvents,
    bodyRunsPerSec: stats.startedAt ? +(stats.poseFrames / ((performance.now() - stats.startedAt) / 1000)).toFixed(1) : null,
    handModel: stats.handDelegate, bodyModel: stats.poseDelegate,
  };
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
el.addEventListener('change', () => { S.reportDsn = el.value.trim(); save(); });
$('reportBtn').addEventListener('click', sendReport);
$('noteBtn').addEventListener('click', note);

if (S.reportDsn) {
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
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && cameraRan && !sentThisStart && autoSent < 3) { sentThisStart = true; autoSent++; sendReport(); }
  });
}
