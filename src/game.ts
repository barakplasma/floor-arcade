import type { Contact } from './tracking';

export interface Game {
  id: string;
  title: string;
  icon: string;           // one emoji until task 05
  start(): void;
  stop(): void;
  frame(c: CanvasRenderingContext2D, dt: number, t: number, contacts: Contact[]): void;
}
