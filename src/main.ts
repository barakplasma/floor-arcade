import { $, S, stage, ctx, view, setStatus, video } from './settings';
import { say } from './audio';
import { Dwell } from './dwell';
import { frame as launcherFrame, ring, inRect } from './launcher';
import { calibrating, startCalibration, endCalibration, drawCalibrationTargets } from './calibration';
import { contactsNow, detect, drawPreview, drawTestView } from './tracking';
import { log, tag } from './report';
import type { Game } from './game';
import { aquarium, spreadFish } from './games/aquarium';
import { bubblePopIt } from './games/bubble-pop-it';
import { floorPiano } from './games/floor-piano';
import { photoBooth } from './games/photo-booth';

// ---------- Canvas sizing ----------
function resize() {
  view.DPR = Math.min(window.devicePixelRatio || 1, 2);
  const wasEmpty = view.UNIT < 2;
  view.W = window.innerWidth; view.H = window.innerHeight; view.UNIT = Math.min(view.W, view.H);
  if (wasEmpty && view.UNIT >= 2) spreadFish();
  stage.width = Math.round(view.W * view.DPR); stage.height = Math.round(view.H * view.DPR);
  ctx.setTransform(view.DPR, 0, 0, view.DPR, 0, 0);
}
window.addEventListener('resize', resize); resize();

const games: Game[] = [aquarium, bubblePopIt, floorPiano, photoBooth];
let active: Game | null = null; // null = Launcher
let homeDwell = new Dwell(3, true);
const publish = () => { (window as any).__activeGame = active ? active.id : null; $('game-aquarium').hidden = active !== aquarium; };
publish();

// Soft transition: fade to black, swap at the midpoint, fade back in.
const FADE = 0.3; // seconds each way, 0.6 s total
let pending: { to: Game | null } | null = null, fadeT = 0;
function switchTo(to: Game | null) { if (!pending) { pending = { to }; fadeT = 0; } }
function swap(to: Game | null) {
  active?.stop();
  active = to;
  if (to) { say(to.title); to.start(); homeDwell = new Dwell(3, true); }
  publish();
  if (to) log('game launched', { id: to.id }); else log('back to launcher');
  tag('game', to ? to.id : 'launcher');
}

// ---------- Main loop ----------
let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  detect(now);
  const contacts = contactsNow(now); // read every frame so a Strike lasts exactly one frame

  if (calibrating) { drawCalibrationTargets(); drawPreview(now); requestAnimationFrame(frame); return; }

  const busy = pending !== null;
  if (active) {
    active.frame(ctx, dt, now / 1000, contacts);
    const { UNIT, H } = view, side = 0.22 * UNIT, x = UNIT * 0.03, y = H - side - UNIT * 0.03;
    if (homeDwell.update(dt, inRect(contacts, x, y, side, side)) && !busy) switchTo(null);
    ctx.save(); ctx.globalAlpha = 0.6; ctx.font = `${side * 0.6}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('🏠', x + side / 2, y + side / 2); ctx.restore();
    ring(ctx, x, y, side, side, homeDwell.progress, '#fff');
  } else {
    const g = launcherFrame(ctx, dt, now / 1000, contacts, games);
    if (g && !busy) switchTo(g);
  }

  if (S.testView && video.readyState >= 2) drawTestView(ctx, contacts, now);

  if (pending) {
    fadeT += dt;
    if (fadeT >= FADE && active !== pending.to) swap(pending.to);
    if (fadeT >= 2 * FADE) pending = null;
    const a = pending ? 1 - Math.abs(fadeT - FADE) / FADE : 0;
    ctx.save(); ctx.globalAlpha = Math.min(1, Math.max(0, a)); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, view.W, view.H); ctx.restore();
  }

  drawPreview(now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------- Keys and touch buttons ----------
const togglePanel = () => document.body.classList.toggle('clean');
const toggleFullscreen = () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); };
const backToLauncher = () => { if (active) switchTo(null); };
$('gear').addEventListener('click', togglePanel);
$('closeBtn').addEventListener('click', togglePanel);
$('fsBtn').addEventListener('click', toggleFullscreen);
$('backBtn').addEventListener('click', backToLauncher);
window.addEventListener('keydown', e => {
  if ((e.target as HTMLElement).tagName === 'SELECT' || (e.target as HTMLElement).tagName === 'INPUT') return;
  const k = e.key.toLowerCase();
  if (k === 'h') togglePanel();
  else if (k === 'f') toggleFullscreen();
  else if (k === 'c') calibrating ? endCalibration() : startCalibration();
  else if (k === 'escape' && !calibrating) backToLauncher();
  else if (k === 'escape' && calibrating) { endCalibration(); setStatus('Calibration cancelled.'); }
});
