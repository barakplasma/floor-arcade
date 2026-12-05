// Decides which hands and feet count as on the Floor. No DOM access, so unit tests run under Node.
// All coordinates are normalized camera coordinates (0-1, y grows downward), as MediaPipe returns them.

// Both numbers are guesses: tune them on a real floor.
export const PALM_TO_WRIST_MAX = 0.08; // a palm belongs to a body when this close to its wrist
export const ANKLE_MIN_VISIBILITY = 0.5;

type Pt = { x: number; y: number; visibility?: number };
export type FloorDetection = { kind: 'hand' | 'foot'; cx: number; cy: number };

const WRISTS = [15, 16], KNEES = [25, 26], ANKLES = [27, 28];

export function floorDetections(
  palms: { cx: number; cy: number }[],   // palm centres from the hand landmarker
  poses: Pt[][],                          // 33 landmarks per body from the pose landmarker
): FloorDetection[] {
  const out: FloorDetection[] = [];
  for (const body of poses) for (const i of ANKLES) {
    const a = body[i];
    if (a && (a.visibility ?? 0) >= ANKLE_MIN_VISIBILITY) out.push({ kind: 'foot', cx: a.x, cy: a.y });
  }
  for (const p of palms) {
    let owner: Pt[] | null = null, bd = PALM_TO_WRIST_MAX;
    for (const body of poses) for (const i of WRISTS) {
      const w = body[i];
      const d = w ? Math.hypot(w.x - p.cx, w.y - p.cy) : Infinity;
      if (d < bd) { bd = d; owner = body; }
    }
    // Hand with no body: always counts. With a body: only at or below its higher knee.
    if (!owner || p.cy >= Math.min(owner[KNEES[0]].y, owner[KNEES[1]].y)) out.push({ kind: 'hand', cx: p.cx, cy: p.cy });
  }
  return out;
}
