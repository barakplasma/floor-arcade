// Pure logic, no DOM: tests run under Node.
export const DELAY_S = 5, CAPTURE_HZ = 12;
export type Showing = 'live' | 'delayed' | 'warmup';
type Entry<T> = { t: number; item: T };

// Frames of the last few seconds, oldest first. `push` and `trim` return the evicted items so the caller can close them.
export class Ring<T> {
  private e: Entry<T>[] = [];
  constructor(private delay = DELAY_S, private cap = Math.ceil((DELAY_S + 1) * CAPTURE_HZ) + 2) {}
  get length() { return this.e.length; }
  push(t: number, item: T): T[] {
    this.e.push({ t, item });
    return this.trim(t);
  }
  // Drop frames older than the one shown now, and anything over the cap.
  trim(now: number): T[] {
    const out: T[] = [];
    while (this.e.length > 1 && (this.e[1].t <= now - this.delay || this.e.length > this.cap)) out.push(this.e.shift()!.item);
    return out;
  }
  buffered(now: number): number { return this.e.length ? now - this.e[0].t : 0; }
  // The newest frame that is at least `delay` old, or null while warming up.
  delayed(now: number): T | null {
    let r: T | null = null;
    for (const x of this.e) if (x.t <= now - this.delay) r = x.item; else break;
    return r;
  }
  clear(): T[] { const out = this.e.map(x => x.item); this.e = []; return out; }
}

// Largest rect of aspect vw:vh inside W x H, centred (contain, never crops).
export function containFit(vw: number, vh: number, W: number, H: number) {
  const s = Math.min(W / vw, H / vh), w = vw * s, h = vh * s;
  return { x: (W - w) / 2, y: (H - h) / 2, w, h };
}
