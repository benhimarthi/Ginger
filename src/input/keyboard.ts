import type { Held, Source } from './source';

type Key = 'left' | 'right' | 'run' | 'sprint' | 'crouch' | 'jump' | 'flip' | 'forth' | 'back';
const KEYS: Record<string, Key> = {
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyS: 'crouch', ArrowDown: 'crouch',
  ShiftLeft: 'run', ShiftRight: 'run', KeyE: 'sprint', Space: 'jump', KeyW: 'jump', ArrowUp: 'jump', KeyF: 'flip', KeyQ: 'back', KeyR: 'forth',
};

export class Keyboard implements Source {
  private down = new Set<string>();
  /** Pressed since the last read, so a tap shorter than a frame still counts. */
  private tapped = new Set<Key>();

  constructor() {
    addEventListener('keydown', e => {
      const k = KEYS[e.code], t = e.target as HTMLElement;
      if (!k || e.ctrlKey || e.metaKey || e.altKey) return;
      if (t.tagName === 'INPUT' && (e.code.startsWith('Arrow') || e.code === 'Space')) return;
      if ((t.tagName === 'BUTTON' || t.tagName === 'SUMMARY') && e.code === 'Space') return;
      e.preventDefault();
      if (!e.repeat) this.tapped.add(k);
      this.down.add(e.code);
    });
    addEventListener('keyup', e => this.down.delete(e.code));
    addEventListener('blur', () => this.down.clear());
  }
  read(): Held {
    const on = (k: Key) => [...this.down].some(c => KEYS[c] === k), hit = (k: Key) => on(k) || this.tapped.has(k), jump = hit('jump'), flip = hit('flip'), forth = hit('forth'), back = hit('back');
    this.tapped.clear();
    return { move: +on('right') - +on('left'), run: +on('run'), sprint: +on('sprint'), crouch: on('crouch'), jump, flip, forth, back };
  }
}
