import type { Game } from '../game';
import type { Contact } from '../tracking';
import { drawContactGlow, selfFacing } from '../tracking';
import { view, video } from '../settings';
import { emojiDisc } from '../emoji';
import { Ring, containFit, DELAY_S, CAPTURE_HZ, type Showing } from '../booth';
import icon from '../assets/photo-booth.webp';

// Permanent instant replay: the camera picture, mirrored, DELAY_S seconds late.
// Frames live in memory only (small bitmaps in a ring) and are closed when evicted; nothing is recorded, saved or sent.
const CW = 480, CH = 270;
type Frame = ImageBitmap | HTMLCanvasElement;
let ring = new Ring<Frame>(), cap: HTMLCanvasElement | null = null, lastCap = 0, pending = false, gen = 0;
const free = (fs: Frame[]) => fs.forEach(f => 'close' in f && f.close());
const now = () => performance.now() / 1000;

function capture(t: number) {
  if (!video.srcObject || video.readyState < 2 || video.videoWidth === 0 || pending || t - lastCap < 1 / CAPTURE_HZ) return;
  lastCap = t;
  cap ??= Object.assign(document.createElement('canvas'), { width: CW, height: CH });
  const g = cap.getContext('2d')!, f = containFit(video.videoWidth, video.videoHeight, CW, CH);
  g.clearRect(0, 0, CW, CH); g.drawImage(video, f.x, f.y, f.w, f.h);
  if (typeof createImageBitmap !== 'function') { // fallback: copy to a canvas
    const k = document.createElement('canvas'); k.width = CW; k.height = CH; k.getContext('2d')!.drawImage(cap, 0, 0);
    free(ring.push(t, k)); return;
  }
  pending = true; const my = gen;
  createImageBitmap(cap).then(b => { pending = false; if (my !== gen) b.close(); else free(ring.push(now(), b)); }, () => { pending = false; });
}

function frame(c: CanvasRenderingContext2D, dt: number, t: number, contacts: Contact[]) {
  const { W, H, UNIT } = view, tt = now();
  capture(tt);
  free(ring.trim(tt));
  const cam = !!video.srcObject && video.videoWidth > 0 && video.readyState >= 2;
  const img = ring.delayed(tt);
  const showing: Showing = img ? 'delayed' : 'warmup';
  (window as any).__photoBooth = { buffered: ring.buffered(tt), delay: DELAY_S, showing };

  c.fillStyle = '#05060b'; c.fillRect(0, 0, W, H);
  drawContactGlow(c, contacts);
  // keep clear of the Home tile (bottom-left, 0.28 UNIT from the bottom)
  const ar = containFit(16, 9, W - 0.1 * UNIT, H - 0.3 * UNIT - 0.04 * UNIT), x = ar.x + 0.05 * UNIT, y = ar.y + 0.04 * UNIT, w = ar.w, h = ar.h;
  const hue = (t * 60) % 360, rad = UNIT * 0.04;
  c.save();
  c.beginPath(); c.roundRect(x, y, w, h, rad); c.fillStyle = '#111'; c.fill(); c.clip();
  if (img) {
    if (selfFacing()) { c.translate(x + w, y); c.scale(-1, 1); } else c.translate(x, y);
    c.drawImage(img, 0, 0, w, h);
  } else if (cam) { // warm-up: the live picture, mirrored
    const f = containFit(video.videoWidth, video.videoHeight, w, h);
    if (selfFacing()) { c.translate(x + w, y); c.scale(-1, 1); } else c.translate(x, y);
    c.drawImage(video, f.x, f.y, f.w, f.h);
  }
  c.restore();
  if (!img && !cam) emojiDisc(c, '🪞', x + w / 2, y + h / 2, Math.min(w, h) * 0.3, '#ff9f1c', UNIT * 0.04);
  const pulse = img ? 0 : 0.5 + 0.5 * Math.sin(t * 3);
  c.save(); c.strokeStyle = `hsl(${hue},100%,${img ? 60 : 55 + 15 * pulse}%)`; c.lineWidth = UNIT * (0.014 + 0.012 * pulse);
  c.shadowColor = c.strokeStyle; c.shadowBlur = UNIT * 0.04;
  c.beginPath(); c.roundRect(x, y, w, h, rad); c.stroke(); c.restore();
  emojiDisc(c, '🪞', x + w - 0.04 * UNIT, y + 0.04 * UNIT, UNIT * 0.07, '#ff2d55', UNIT * 0.02);
}

function reset() { gen++; pending = false; free(ring.clear()); cap = null; lastCap = 0; }

export const photoBooth: Game = {
  id: 'photo-booth',
  title: 'Photo Booth',
  icon,
  start() { reset(); (window as any).__photoBooth = { buffered: 0, delay: DELAY_S, showing: 'warmup' }; },
  stop() { reset(); (window as any).__photoBooth = null; },
  frame,
};
