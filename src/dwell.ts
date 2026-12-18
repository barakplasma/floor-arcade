// Pure logic, no DOM: tests run under Node.
export class Dwell {
  progress = 0; // 0..1, for drawing the ring
  armed: boolean; // read by the smoke test through window.__homeDwell
  private away = 0; // seconds the target has been empty
  constructor(private seconds: number, private mustArrive = false) { this.armed = !mustArrive; }

  // Returns true on the frame it triggers.
  update(dt: number, inside: boolean): boolean {
    if (!inside) {
      // mustArrive needs a full second of empty target: a one-frame tracking dropout must not arm it
      this.away += dt;
      if (!this.mustArrive || this.away >= 1) this.armed = true;
      this.progress = Math.max(0, this.progress - dt / this.seconds);
      return false;
    }
    this.away = 0;
    if (!this.armed) return false;
    this.progress = Math.min(1, this.progress + dt / this.seconds);
    if (this.progress < 1) return false;
    this.progress = 0;
    this.armed = !this.mustArrive;
    return true;
  }
}
