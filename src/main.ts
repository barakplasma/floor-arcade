import { stage, ctx, view, setStatus } from './settings';
import { calibrating, startCalibration, endCalibration, drawCalibrationTargets } from './calibration';
import { contactsNow, detect, drawPreview } from './tracking';
import type { Game } from './game';
import { aquarium, spreadFish } from './games/aquarium';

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

const games: Game[] = [aquarium];
let active: Game = games[0];
active.start();

// ---------- Main loop ----------
let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  detect(now);
  const contacts = contactsNow(now); // read every frame so a Strike lasts exactly one frame

  if (calibrating) { drawCalibrationTargets(); drawPreview(now); requestAnimationFrame(frame); return; }

  active.frame(ctx, dt, now / 1000, contacts);

  drawPreview(now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------- Keys ----------
window.addEventListener('keydown', e => {
  if ((e.target as HTMLElement).tagName === 'SELECT') return;
  const k = e.key.toLowerCase();
  if (k === 'h') document.body.classList.toggle('clean');
  else if (k === 'f') { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); }
  else if (k === 'c') calibrating ? endCalibration() : startCalibration();
  else if (k === 'escape' && calibrating) { endCalibration(); setStatus('Calibration cancelled.'); }
});
