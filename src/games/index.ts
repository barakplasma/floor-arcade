import type { Game } from '../game';

// Every Game in this folder registers itself: any export with the Game shape is picked up.
const isGame = (v: any): v is Game =>
  !!v && ['id', 'title', 'icon'].every(k => typeof v[k] === 'string') && ['start', 'stop', 'frame'].every(k => typeof v[k] === 'function');
const mods = import.meta.glob('./*.ts', { eager: true }) as Record<string, Record<string, unknown>>;
export const games: Game[] = Object.entries(mods)
  .filter(([path]) => path !== './index.ts')
  .flatMap(([, m]) => Object.values(m).filter(isGame))
  .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
