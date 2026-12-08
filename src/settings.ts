export type Calib = { cam: [number, number][]; proj: [number, number][] };

export const DEFAULTS = {
  fishCount: 9, fishSize: 1, reach: 0.45, speed: 1, slapThresh: 9,
  bgGlow: 0.55, handGlow: true, showDots: false, volume: 0.5, mirror: true, testView: false, testHud: true, floorBrightness: 1.5, tilePreview: false,
  calib: null as Calib | null, // cam: 4 normalized camera points, proj: 4 normalized Floor points
  cameraId: '',
  playerCapacity: 2,
  clipSeconds: 10,
  pianoFollow: false,
  floorMotion: false, // opt-in: moving blobs inside the Calibration area become extra Contacts
  aquariumTheme: 'koi',
  reportDsn: '', // Rustrak address (a Sentry DSN), set on the device only
};
export type Settings = typeof DEFAULTS;

export const S: Settings = { ...DEFAULTS };
// Read the old key too, so an existing Calibration survives the rename
try {
  const raw = localStorage.getItem('floorArcade') ?? localStorage.getItem('tummyAquarium');
  Object.assign(S, JSON.parse(raw || '{}'));
} catch {}
export const save = () => { try { localStorage.setItem('floorArcade', JSON.stringify(S)); } catch {} };

// Shared DOM handles and Floor size, used by every module
export const $ = (id: string) => document.getElementById(id)!;
export const stage = $('stage') as HTMLCanvasElement;
export const ctx = stage.getContext('2d')!;
export const preview = $('preview') as HTMLCanvasElement;
export const pctx = preview.getContext('2d')!;
export const video = $('video') as HTMLVideoElement;
export const view = { W: 0, H: 0, DPR: 1, UNIT: 1 }; // UNIT = min(W,H), used to size everything

export function setStatus(msg: string, warn = false) { const s = $('status'); s.textContent = msg; s.classList.toggle('warn', warn); }

for (const key of ['fishCount', 'fishSize', 'reach', 'speed', 'slapThresh', 'bgGlow', 'volume'] as const) {
  const el = $(key) as HTMLInputElement; el.value = String(S[key]);
  el.addEventListener('input', () => { S[key] = parseFloat(el.value); save(); });
}
for (const key of ['handGlow', 'showDots', 'mirror', 'testView', 'testHud', 'pianoFollow', 'tilePreview', 'floorMotion'] as const) {
  const el = $(key) as HTMLInputElement; el.checked = S[key];
  el.addEventListener('change', () => { S[key] = el.checked; save(); });
}
{
  const el = $('playerCapacity') as HTMLSelectElement; el.value = String(S.playerCapacity);
  el.addEventListener('change', () => { S.playerCapacity = parseInt(el.value, 10); save(); });
}

{
  const el = $('aquariumTheme') as HTMLSelectElement; el.value = S.aquariumTheme;
  el.addEventListener('change', () => { S.aquariumTheme = el.value; save(); });
}

{
  const el = $('clipSeconds') as HTMLSelectElement; el.value = String(S.clipSeconds);
  el.addEventListener('change', () => { S.clipSeconds = parseInt(el.value, 10); save(); });
}

// The Test view off button shows only while Test view is on (it stays reachable when the panel is hidden)
// Bright floor: the filter is off in Test view so the camera picture is not distorted; the preview class is ignored there by CSS
const syncTestView = () => {
  document.body.classList.toggle('testview', S.testView);
  const b = S.floorBrightness;
  stage.style.filter = S.testView ? '' : `brightness(${b}) saturate(${1 + (b - 1) * 0.8})`;
};
{
  const el = $('floorBrightness') as HTMLSelectElement; el.value = String(S.floorBrightness);
  el.addEventListener('change', () => { S.floorBrightness = parseFloat(el.value); save(); syncTestView(); });
}
const syncTile = () => document.body.classList.toggle('tilepreview', S.tilePreview);
syncTile(); $('tilePreview').addEventListener('change', syncTile);
syncTestView(); $('testView').addEventListener('change', syncTestView);
$('tvOff').addEventListener('click', () => { S.testView = false; ($('testView') as HTMLInputElement).checked = false; save(); syncTestView(); });
