import { $, S, save, setStatus, view, ctx, preview, video } from './settings';
import { solveHomography, coverFit } from './pure';
import { selfFacing } from './tracking';
import { metric } from './report';

export { solveHomography };
let Hmat: number[] | null = null;
function rebuildHomography() {
  Hmat = S.calib ? solveHomography(S.calib.cam, S.calib.proj) : null;
  $('calHint').textContent = Hmat
    ? 'Calibrated ✓ Fish follow hands on the floor.'
    : 'Not calibrated: the whole camera picture maps to the whole screen.';
}
rebuildHomography();

// normalized camera coords -> Floor px
export function camToScreen(cx: number, cy: number): [number, number] {
  const { W, H } = view;
  if (S.testView && video.videoWidth) { // Calibration ignored: map into the picture as drawn by drawTestView
    const f = coverFit(video.videoWidth, video.videoHeight, W, H);
    return [f.x + (selfFacing() ? 1 - cx : cx) * f.w, f.y + cy * f.h];
  }
  if (Hmat) {
    const h = Hmat, d = h[6] * cx + h[7] * cy + h[8];
    return [((h[0] * cx + h[1] * cy + h[2]) / d) * W, ((h[3] * cx + h[4] * cy + h[5]) / d) * H];
  }
  return [(S.mirror ? 1 - cx : cx) * W, cy * H];
}

// ---------- Calibration ----------
const CAL_INSET = 0.1;
const CAL_PROJ: [number, number][] = [[CAL_INSET, CAL_INSET], [1 - CAL_INSET, CAL_INSET], [1 - CAL_INSET, 1 - CAL_INSET], [CAL_INSET, 1 - CAL_INSET]];
export const CAL_COLORS = ['#ff4d4d', '#ffd23f', '#3fd0ff', '#7dff6a'];
export let calibrating = false;
export let calClicks: [number, number][] = [];

export function startCalibration() {
  if (!video.srcObject) { setStatus('Start the camera first, then calibrate.', true); return; }
  calibrating = true; calClicks = [];
  document.body.classList.add('calibrating'); document.body.classList.remove('clean');
  setStatus('In the camera preview, click the centre of dot 1 (red).');
}
export function endCalibration() { calibrating = false; document.body.classList.remove('calibrating'); }

preview.addEventListener('click', e => {
  if (!calibrating) return;
  const r = preview.getBoundingClientRect();
  calClicks.push([(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]);
  const names = ['1 (red)', '2 (yellow)', '3 (blue)', '4 (green)'];
  if (calClicks.length < 4) { setStatus(`Now click the centre of dot ${names[calClicks.length]}.`); return; }
  const cal = { cam: calClicks, proj: CAL_PROJ };
  if (!solveHomography(cal.cam, cal.proj)) { setStatus('Those points didn\'t work. Try again (C).', true); endCalibration(); return; }
  S.calib = cal; save(); rebuildHomography(); endCalibration();
  metric.count('calibrated');
  setStatus('Calibrated! Wave your hand over the water to check.');
});
$('calBtn').addEventListener('click', () => calibrating ? endCalibration() : startCalibration());
$('clearCalBtn').addEventListener('click', () => { S.calib = null; save(); rebuildHomography(); setStatus('Calibration cleared.'); });

export function drawCalibrationTargets() {
  const { W, H, UNIT } = view;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.beginPath();
  CAL_PROJ.forEach(([x, y], i) => i ? ctx.lineTo(x * W, y * H) : ctx.moveTo(x * W, y * H)); ctx.closePath(); ctx.stroke();
  CAL_PROJ.forEach(([x, y], i) => {
    const done = i < calClicks.length, r = UNIT * 0.035;
    ctx.fillStyle = CAL_COLORS[i]; ctx.globalAlpha = done ? 0.35 : 1;
    ctx.beginPath(); ctx.arc(x * W, y * H, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#000'; ctx.font = `bold ${Math.round(r)}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(i + 1), x * W, y * H); ctx.globalAlpha = 1;
  });
  ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
}
