// Emoji art for the Floor. A projector only ADDS light, so every emoji sits on a bright, bold-outlined disc.
const TAU = 6.2832;

// Emoji centred at (x, y); `size` is the glyph height in px (a fraction of view.UNIT at the call site).
export function drawEmoji(c: CanvasRenderingContext2D, ch: string, x: number, y: number, size: number) {
  c.save();
  c.font = `${Math.max(4, size)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.shadowBlur = 0; c.fillStyle = '#fff';
  c.fillText(ch, x, y);
  c.restore();
}

// Coloured disc with a white outline and an emoji on top. `r` is the disc radius.
export function emojiDisc(c: CanvasRenderingContext2D, ch: string, x: number, y: number, r: number, fill: string, glow = 0) {
  c.save();
  if (glow > 0) { c.shadowColor = fill; c.shadowBlur = glow; }
  c.fillStyle = fill; c.strokeStyle = '#fff'; c.lineWidth = Math.max(2, r * 0.1);
  c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.shadowBlur = 0; c.stroke();
  c.restore();
  drawEmoji(c, ch, x, y + r * 0.05, r * 1.25);
}
