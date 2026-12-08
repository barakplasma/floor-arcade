import type { Game } from '../game';
import type { Contact } from '../tracking';
import { drawContactGlow, selfFacing } from '../tracking';
import { view, video } from '../settings';
import { note, drum } from '../audio';
import { coverFit } from '../pure';
import { boothStep, newBooth, RECORD, type Booth } from '../booth';
import icon from '../assets/photo-booth.webp';

const COUNT_FREQS: Record<number, number> = { 3: 392, 2: 523.25, 1: 659.25 };
const FREEZE_CLIP = 1.5; // 2 loops of 1.5 s: the 3 s freeze when MediaRecorder is not available
const MAX_SPARKLES = 40;

// The Take stays here, in memory only.
// later: save to the local device here, never to a third-party server
export let lastTake: Blob | null = null;
export function takeBlob() { return lastTake; }

type Sparkle = { x: number; y: number; vx: number; vy: number; age: number; life: number; hue: number };
let sm: Booth = newBooth();
let recorder: MediaRecorder | null = null, chunks: Blob[] = [];
let playVideo: HTMLVideoElement | null = null, url = '';
let snapshot: HTMLCanvasElement | null = null; // last live picture for the freeze
let lastT = 0, clipLen = 0, flash = Infinity, lastCount = 0, sparkles: Sparkle[] = [];

function revoke() { if (url) URL.revokeObjectURL(url); url = ''; }
function dropPlayback() { if (playVideo) { playVideo.pause(); playVideo.removeAttribute('src'); playVideo.load(); playVideo.remove(); playVideo = null; } snapshot = null; }
function stopRecorder() {
  if (recorder) { recorder.onstop = null; try { if (recorder.state !== 'inactive') recorder.stop(); } catch {} recorder = null; }
  chunks = [];
}

function startRecording() {
  try {
    const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8'].find(m => MediaRecorder.isTypeSupported(m));
    const rec = new MediaRecorder(video.srcObject as MediaStream, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: 2_500_000 });
    chunks = [];
    rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    rec.onstop = () => {
      lastTake = new Blob(chunks, { type: rec.mimeType || 'video/webm' });
      chunks = []; recorder = null;
      revoke(); url = URL.createObjectURL(lastTake);
      playVideo = document.createElement('video');
      playVideo.muted = true; playVideo.playsInline = true; playVideo.loop = true; playVideo.src = url;
      playVideo.play().catch(() => {});
      clipLen = RECORD; // webm from MediaRecorder reports no duration, so use the recording time
    };
    rec.start(); recorder = rec;
  } catch {
    stopRecorder();
    clipLen = FREEZE_CLIP; // never a failure state: freeze the live picture for 3 s instead
  }
}

function pic(c: CanvasRenderingContext2D, src: CanvasImageSource, vw: number, vh: number, fx: number, fy: number, fw: number, fh: number) {
  const f = coverFit(vw, vh, fw, fh);
  c.save();
  c.beginPath(); c.roundRect(fx, fy, fw, fh, view.UNIT * 0.04); c.clip();
  if (selfFacing()) { c.translate(fx + fw, fy); c.scale(-1, 1); } else c.translate(fx, fy);
  c.drawImage(src, f.x, f.y, f.w, f.h);
  c.restore();
}

function frame(c: CanvasRenderingContext2D, dt: number, t: number, contacts: Contact[]) {
  const { W, H, UNIT } = view, r = 0.15 * UNIT;
  const cam = !!video.srcObject && video.videoWidth > 0;
  const fh = Math.min(0.7 * W * 9 / 16, H - 0.42 * UNIT), fw = fh * 16 / 9;
  const fx = (W - fw) / 2, fy = (H - (fh + 0.03 * UNIT + 2 * r)) / 2;
  const bx = W / 2, by = fy + fh + 0.03 * UNIT + r;
  c.fillStyle = '#05060b'; c.fillRect(0, 0, W, H);
  drawContactGlow(c, contacts);

  const onButton = cam && contacts.some(k => Math.hypot(k.x - bx, k.y - by) <= r + k.r * 0.5);
  const prev = sm.phase;
  const real = lastT ? Math.min(1, t - lastT) : dt; lastT = t; // the recorder runs in real time, so a slow frame must not stretch the Take's timers
  const step = boothStep(sm, real, onButton, clipLen);
  sm = step.state;
  (window as any).__booth = sm.phase;
  if (sm.phase !== prev) ((window as any).__boothSeen ??= []).push(sm.phase); // every phase change, so a test cannot miss a short one
  (window as any).__takeSize = lastTake ? lastTake.size : 0;
  if (sm.phase !== prev) {
    if (sm.phase === 'recording') { flash = 0; drum(2, 0.9); startRecording(); }
    else if (sm.phase === 'playing') {
      if (recorder === null && !playVideo) { // freeze: keep the last live picture
        snapshot = document.createElement('canvas'); snapshot.width = video.videoWidth; snapshot.height = video.videoHeight;
        snapshot.getContext('2d')!.drawImage(video, 0, 0);
      }
    } else if (sm.phase === 'idle') { dropPlayback(); clipLen = 0; }
  }
  if (sm.phase === 'recording' && sm.t >= RECORD && recorder && recorder.state === 'recording') recorder.stop();
  if (step.count && step.count !== lastCount) note(COUNT_FREQS[step.count], 0.6, 0.5);
  lastCount = step.count;
  flash += dt;

  // the picture: live, or the Take on playback
  const hue = (t * 60) % 360;
  c.save(); c.shadowColor = `hsl(${hue},100%,60%)`; c.shadowBlur = UNIT * 0.04;
  c.fillStyle = '#111'; c.beginPath(); c.roundRect(fx, fy, fw, fh, UNIT * 0.04); c.fill(); c.restore();
  if (sm.phase === 'playing' && playVideo && playVideo.readyState >= 2) pic(c, playVideo, playVideo.videoWidth, playVideo.videoHeight, fx, fy, fw, fh);
  else if (sm.phase === 'playing' && snapshot) pic(c, snapshot, snapshot.width, snapshot.height, fx, fy, fw, fh);
  else if (cam && video.readyState >= 2) pic(c, video, video.videoWidth, video.videoHeight, fx, fy, fw, fh);
  const playing = sm.phase === 'playing';
  c.save(); c.strokeStyle = `hsl(${hue},100%,${playing ? 55 + 15 * Math.sin(t * 2) : 60}%)`; c.lineWidth = UNIT * (playing ? 0.012 + 0.006 * Math.sin(t * 2) : 0.012);
  c.beginPath(); c.roundRect(fx, fy, fw, fh, UNIT * 0.04); c.stroke(); c.restore();

  if (playing) {
    if (sparkles.length < MAX_SPARKLES && Math.random() < 0.5) {
      const a = Math.random() * 6.2832, e = Math.random() * 0.1 * UNIT;
      sparkles.push({ x: W / 2 + Math.cos(a) * (fw / 2 + e), y: fy + fh / 2 + Math.sin(a) * (fh / 2 + e), vx: (Math.random() - 0.5) * 0.05 * UNIT, vy: -0.05 * UNIT, age: 0, life: 1 + Math.random(), hue: Math.random() * 360 });
    }
  } else if (sparkles.length && sm.phase === 'idle') sparkles = [];
  sparkles = sparkles.filter(s => (s.age += dt) < s.life);
  for (const s of sparkles) {
    s.x += s.vx * dt; s.y += s.vy * dt;
    c.save(); c.globalAlpha = 1 - s.age / s.life; c.fillStyle = `hsl(${s.hue},100%,70%)`; c.shadowColor = c.fillStyle; c.shadowBlur = UNIT * 0.02;
    c.beginPath(); c.arc(s.x, s.y, UNIT * 0.008, 0, 6.2832); c.fill(); c.restore();
  }

  if (sm.phase === 'idle') {
    const pulse = 1 + 0.04 * Math.sin(t * 3);
    c.save(); c.globalAlpha = cam ? 1 : 0.3;
    c.shadowColor = '#ff2d55'; c.shadowBlur = UNIT * 0.05; c.fillStyle = '#ff2d55';
    c.beginPath(); c.arc(bx, by, r * pulse, 0, 6.2832); c.fill();
    c.shadowBlur = 0; c.strokeStyle = '#fff'; c.lineWidth = UNIT * 0.012; c.stroke();
    // camera glyph: body, top bump, lens
    const g = r * 0.5;
    c.fillStyle = '#fff'; c.beginPath(); c.roundRect(bx - g, by - g * 0.6, 2 * g, 1.4 * g, g * 0.2); c.fill();
    c.beginPath(); c.roundRect(bx - g * 0.4, by - g * 0.95, g * 0.8, g * 0.4, g * 0.1); c.fill();
    c.fillStyle = '#ff2d55'; c.beginPath(); c.arc(bx, by + g * 0.1, g * 0.4, 0, 6.2832); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(bx, by + g * 0.1, g * 0.2, 0, 6.2832); c.fill();
    if (step.progress > 0) {
      c.strokeStyle = '#ffd23f'; c.lineWidth = UNIT * 0.02; c.lineCap = 'round';
      c.beginPath(); c.arc(bx, by, r * 1.15, -1.5708, -1.5708 + step.progress * 6.2832); c.stroke();
    }
    c.restore();
  } else if (sm.phase === 'counting' && step.count) {
    const k = 1 - (sm.t % 1);
    c.save(); c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `bold ${UNIT * (0.5 + 0.1 * k)}px sans-serif`;
    c.lineWidth = UNIT * 0.03; c.lineJoin = 'round'; c.strokeStyle = '#ff2d55'; c.fillStyle = '#fff';
    c.strokeText(String(step.count), W / 2, H / 2); c.fillText(String(step.count), W / 2, H / 2); c.restore();
  } else if (sm.phase === 'recording') {
    const dx = fx + 0.06 * UNIT, dy = fy + 0.06 * UNIT;
    c.save(); c.fillStyle = '#ff1a1a'; c.globalAlpha = 0.6 + 0.4 * Math.sin(t * 6);
    c.beginPath(); c.arc(dx, dy, UNIT * 0.025, 0, 6.2832); c.fill(); c.globalAlpha = 1;
    c.strokeStyle = '#ff1a1a'; c.lineWidth = UNIT * 0.01; c.lineCap = 'round';
    c.beginPath(); c.arc(dx, dy, UNIT * 0.04, -1.5708, -1.5708 + (1 - step.progress) * 6.2832); c.stroke(); c.restore();
  }

  if (flash < 0.4) { c.save(); c.globalAlpha = 1 - flash / 0.4; c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); c.restore(); }
}

function reset() { lastT = 0; stopRecorder(); dropPlayback(); sm = newBooth(); clipLen = 0; flash = Infinity; lastCount = 0; sparkles = []; }

export const photoBooth: Game = {
  id: 'photo-booth',
  title: 'Photo Booth',
  icon,
  start() { reset(); (window as any).__booth = 'idle'; (window as any).__boothSeen = ['idle']; },
  stop() { reset(); revoke(); (window as any).__booth = null; },
  frame,
};
