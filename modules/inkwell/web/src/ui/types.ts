import type { Session } from '../session.ts';
import type { Parsed } from '../custom.ts';
import type { Settings as Wire } from '../wire.ts';
import type { Shot } from './gallery.ts';


export interface View {
  s: Session;
  // Whether the connection is up, and a sentence when it is not.
  online: boolean;
  detail: string;
  entered: boolean;
  gallery: Shot[];
}

export interface Actions {
  enter(): void;
  start(): void;
  again(): void;
  config(p: Partial<Wire>): void;
  guess(text: string): boolean;
  pick(i: number): void;
  hint(): void;
  undo(): void;
  redo(): void;
  customWords(text: string): Parsed;
  clear(): void;
  how(): void;
  settings(): void;
  click(): void;
}
