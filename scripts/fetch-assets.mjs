// Puts the MediaPipe wasm runtime and models under public/ so the built app needs no network.
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';

cpSync('node_modules/@mediapipe/tasks-vision/wasm', 'public/mediapipe', { recursive: true });

const BASE = 'https://storage.googleapis.com/mediapipe-models/';
const MODELS = {
  'hand_landmarker.task': 'hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
  'pose_landmarker_lite.task': 'pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
};
mkdirSync('public/models', { recursive: true });
for (const [name, path] of Object.entries(MODELS)) {
  const out = `public/models/${name}`;
  if (existsSync(out)) continue;
  console.log(`Downloading ${name}…`);
  const res = await fetch(BASE + path);
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  writeFileSync(out, Buffer.from(await res.arrayBuffer()));
}
