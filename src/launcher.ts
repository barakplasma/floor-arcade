import { view } from './settings';
import { drawContactGlow, type Contact } from './tracking';
import { Dwell } from './dwell';
import type { Game } from './game';

const COLORS = ['#ff4fa3', '#22d3ee', '#ffd23f', '#7cff6b', '#b46bff', '#ff8a3d'];
const dwells = new Map<Game, Dwell>();
const icons = new Map<Game, HTMLImageElement>();

// Progress ring around a tile, sweeping clockwise.
export function ring(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, p: number, color: string) {
  if (p <= 0) return;
  c.save(); c.strokeStyle = color; c.lineWidth = Math.max(4, view.UNIT * 0.012); c.lineCap = 'round';
  const r = Math.hypot(w, h) / 2 + c.lineWidth;
  c.beginPath(); c.arc(x + w / 2, y + h / 2, r, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2); c.stroke(); c.restore();
}

export function inRect(contacts: Contact[], x: number, y: number, w: number, h: number) {
  return contacts.some(k => k.x >= x && k.x <= x + w && k.y >= y && k.y <= y + h);
}

// Returns the Game to launch on the frame its Dwell triggers.
export function frame(c: CanvasRenderingContext2D, dt: number, _t: number, contacts: Contact[], games: Game[]): Game | null {
  const { W, H, UNIT } = view;
  c.fillStyle = '#05060b'; c.fillRect(0, 0, W, H);
  const glow = c.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, UNIT * 0.8);
  glow.addColorStop(0, 'rgba(60,70,140,0.35)'); glow.addColorStop(1, 'rgba(60,70,140,0)');
  c.fillStyle = glow; c.fillRect(0, 0, W, H);
  drawContactGlow(c, contacts);

  const gap = 0.08 * UNIT, side = Math.min(0.35 * UNIT, (0.94 * W - (games.length - 1) * gap) / games.length); // shrink so the row fits a portrait Floor
  const x0 = (W - (games.length * side + (games.length - 1) * gap)) / 2, y = (H - side) / 2;
  let launch: Game | null = null;
  games.forEach((g, i) => {
    const x = x0 + i * (side + gap), color = COLORS[i % COLORS.length];
    let d = dwells.get(g); if (!d) dwells.set(g, d = new Dwell(2));
    if (d.update(dt, inRect(contacts, x, y, side, side))) launch = g;
    c.fillStyle = color; c.beginPath(); c.roundRect(x, y, side, side, side * 0.18); c.fill();
    let img = icons.get(g); if (!img) { img = new Image(); img.src = g.icon; icons.set(g, img); }
    if (img.complete && img.naturalWidth) {
      // inset, so the bright tile colour frames a dark picture and the tile still stands out on the Floor
      const m = side * 0.06;
      c.save(); c.beginPath(); c.roundRect(x + m, y + m, side - 2 * m, side - 2 * m, side * 0.14); c.clip();
      c.drawImage(img, x + m, y + m, side - 2 * m, side - 2 * m); c.restore();
    }
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `bold ${side * 0.1}px sans-serif`; c.fillStyle = '#fff'; c.fillText(g.title, x + side / 2, y + side * 0.86);
    ring(c, x, y, side, side, d.progress, '#fff');
  });
  return launch;
}
