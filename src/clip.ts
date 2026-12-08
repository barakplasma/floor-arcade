import { video } from './settings';
import { stats, drawClipMarkers } from './tracking';

// A Clip: the raw camera picture with tracker markers, recorded from an offscreen canvas (never the visible Floor).
export const MAX_BYTES = 4e6;
export const clipSupported = () => typeof MediaRecorder !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype;

const FPS = 15;
export function recordClip(seconds: number, onLeft: (s: number) => void): { done: Promise<Blob>; stop: () => void } {
  const cv = document.createElement('canvas');
  cv.width = video.videoWidth; cv.height = video.videoHeight;
  const c = cv.getContext('2d')!;
  const stream = cv.captureStream(FPS);
  const mimeType = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8'].find(m => MediaRecorder.isTypeSupported(m));
  const rec = new MediaRecorder(stream, { ...(mimeType && { mimeType }), videoBitsPerSecond: 800000 });
  const chunks: Blob[] = []; let bytes = 0;
  rec.ondataavailable = e => { chunks.push(e.data); bytes += e.data.size; if (bytes > MAX_BYTES) stop(); };
  const done = new Promise<Blob>(res => { rec.onstop = () => res(new Blob(chunks, { type: 'video/webm' })); });

  const t0 = performance.now();
  const hist: { t: number; pf: number; pff: number; ff: number }[] = []; // counters, to show the last 5 s only
  const rafs: number[] = [];
  let raf = 0, lastDraw = 0;
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop);
    rafs.push(now); while (now - rafs[0] > 1000) rafs.shift();
    if (now - lastDraw < 1000 / FPS - 2) return; // at most 15 composites a second: the Game keeps its frame rate
    lastDraw = now;
    c.drawImage(video, 0, 0, cv.width, cv.height);
    const vis = drawClipMarkers(c, now);
    hist.push({ t: now, pf: stats.poseFrames, pff: stats.poseFramesFound, ff: stats.footFrames });
    while (now - hist[0].t > 5000) hist.shift();
    const a = hist[0], b = hist[hist.length - 1], d = b.pf - a.pf;
    const p = (n: number) => d > 0 ? Math.round(100 * n / d) + '%' : '-';
    const text = [
      ((now - t0) / 1000).toFixed(1) + ' s', __RELEASE__.slice(0, 7), (window as any).__activeGame ?? 'launcher',
      rafs.length + ' fps', 'body ' + p(b.pff - a.pff), 'foot ' + p(b.ff - a.ff), 'ankle ' + (vis.join('/') || '-'),
    ].join('  ');
    const fs = Math.round(cv.height / 28);
    c.font = `${fs}px system-ui`; c.textBaseline = 'middle';
    c.fillStyle = 'rgba(0,0,0,0.65)'; c.fillRect(0, cv.height - fs * 1.6, cv.width, fs * 1.6);
    c.fillStyle = '#fff'; c.fillText(text, fs * 0.5, cv.height - fs * 0.8);
  };
  raf = requestAnimationFrame(loop);
  rec.start(1000);

  const tick = setInterval(() => onLeft(Math.max(0, Math.ceil(seconds - (performance.now() - t0) / 1000))), 250);
  const end = setTimeout(stop, seconds * 1000);
  function stop() {
    clearTimeout(end); clearInterval(tick); cancelAnimationFrame(raf);
    if (rec.state !== 'inactive') rec.stop();
    stream.getTracks().forEach(t => t.stop());
  }
  return { done, stop };
}
