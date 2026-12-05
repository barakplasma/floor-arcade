// Pure logic, no DOM: tests run under Node.
export class Dwell {
  progress = 0; // 0..1, for drawing the ring
  private armed: boolean;
  constructor(private seconds: number, private mustArrive = false) { this.armed = !mustArrive; }

  // Returns true on the frame it triggers.
  update(dt: number, inside: boolean): boolean {
    if (!inside) {
      this.armed = true;
      this.progress = Math.max(0, this.progress - dt / this.seconds);
      return false;
    }
    if (!this.armed) return false;
    this.progress = Math.min(1, this.progress + dt / this.seconds);
    if (this.progress < 1) return false;
    this.progress = 0;
    this.armed = !this.mustArrive;
    return true;
  }
}
