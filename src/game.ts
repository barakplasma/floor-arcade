import type { Contact } from './tracking';

export interface Game {
  id: string;
  title: string;
  icon: string;           // image URL for the Launcher tile
  start(): void;
  stop(): void;
  frame(c: CanvasRenderingContext2D, dt: number, t: number, contacts: Contact[]): void;
}
