export interface InputHooks {
  tap(x: number, y: number, kind: string): void;
  hover(x: number, y: number): void;
  leave(): void;
  key(code: string): void;
  gesture(): void;
  blocked(): boolean;
}

const TAP_MOVE = 12;
const TAP_MS = 700;

// Pointer, touch and keyboard folded into taps on the map and a few key commands.
export class Input {
  touch = false;
  private down: { id: number; x: number; y: number; at: number } | null = null;

  constructor(private readonly h: InputHooks, host: HTMLElement) {
    if ((typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) || (navigator.maxTouchPoints > 0 && globalThis.innerWidth < 700)) {
      this.touch = true;
      document.body.classList.add('touch');
    }
    host.addEventListener('pointerdown', (e) => {
      h.gesture();
      if (h.blocked()) return;
      this.down = { id: e.pointerId, x: e.clientX, y: e.clientY, at: performance.now() };
      if (e.pointerType === 'mouse') h.hover(e.clientX, e.clientY);
    });
    host.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse' && !h.blocked()) h.hover(e.clientX, e.clientY);
    });
    host.addEventListener('pointerleave', () => h.leave());
    host.addEventListener('pointerup', (e) => {
      const d = this.down;
      this.down = null;
      if (!d || d.id !== e.pointerId || h.blocked()) return;
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) <= TAP_MOVE && performance.now() - d.at <= TAP_MS) h.tap(e.clientX, e.clientY, e.pointerType);
    });
    host.addEventListener('pointercancel', () => { this.down = null; });
    globalThis.addEventListener('keydown', (e) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return;
      h.gesture();
      if (h.blocked() || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (t?.tagName === 'BUTTON' && (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter')) return;
      h.key(e.code);
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    });
  }
}
