import { S, $, save, video } from './settings';
import { stats, selfFacing } from './tracking';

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
  };
}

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
