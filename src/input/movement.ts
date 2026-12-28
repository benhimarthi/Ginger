import type { Commands } from '../domain/pose';

type Key = 'left' | 'right' | 'run' | 'crouch' | 'jump';
const KEYS: Record<string, Key> = {
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyS: 'crouch', ArrowDown: 'crouch',
  ShiftLeft: 'run', ShiftRight: 'run', Space: 'jump', KeyW: 'jump', ArrowUp: 'jump',
};
interface Buttons { left: HTMLElement; right: HTMLElement; run: HTMLElement; crouch: HTMLElement; jump: HTMLElement }

/** Keyboard and on-screen buttons, turned into commands for the character. */
export class Movement {
  private down = new Set<Key>();
  private hold = { run: false, crouch: false };
  private jump = false;

  constructor(b: Buttons) {
    addEventListener('keydown', e => {
      const k = KEYS[e.code], t = e.target as HTMLElement;
      if (!k || e.ctrlKey || e.metaKey || e.altKey) return;
      if (t.tagName === 'INPUT' && (e.code.startsWith('Arrow') || e.code === 'Space')) return;
      if (t.tagName === 'BUTTON' && e.code === 'Space') return;
      e.preventDefault();
      if (k === 'jump' && !e.repeat) this.jump = true;
      this.down.add(k);
    });
    addEventListener('keyup', e => { const k = KEYS[e.code]; if (k) this.down.delete(k); });
    addEventListener('blur', () => this.down.clear());
    this.holdButton(b.left, 'left'); this.holdButton(b.right, 'right');
    for (const k of ['run', 'crouch'] as const) b[k].addEventListener('click', () => {
      this.hold[k] = !this.hold[k];
      b[k].setAttribute('aria-pressed', String(this.hold[k]));
    });
    b.jump.addEventListener('click', () => { this.jump = true; });
  }

  /** What the player wants now. A jump is reported once. */
  read(): Commands {
    const { down, hold, jump } = this;
    this.jump = false;
    return {
      move: (down.has('right') ? 1 : 0) - (down.has('left') ? 1 : 0),
      run: down.has('run') !== hold.run, crouch: down.has('crouch') !== hold.crouch, jump,
    };
  }

  private holdButton(b: HTMLElement, k: Key) {
    const on = () => { this.down.add(k); b.classList.add('on'); }, off = () => { this.down.delete(k); b.classList.remove('on'); };
    b.addEventListener('pointerdown', e => { b.setPointerCapture(e.pointerId); on(); });
    for (const end of ['pointerup', 'pointercancel', 'lostpointercapture', 'keyup', 'blur']) b.addEventListener(end, off);
    b.addEventListener('contextmenu', e => e.preventDefault());
    b.addEventListener('keydown', e => { if (e.code === 'Space' || e.code === 'Enter') on(); });
  }
}
