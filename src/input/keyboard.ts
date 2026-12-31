import { NOTHING, type Held, type Source } from './source';

type Key = 'left' | 'right' | 'run' | 'sprint' | 'crouch' | 'jump' | 'up' | 'flip' | 'forth' | 'back' | 'hook' | 'parry' | 'burst' | 'gun' | 'aims' | 'swap' | 'stow' | 'blade' | 'nade' | 'hurl';
const KEYS: Record<string, Key> = {
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyS: 'crouch', ArrowDown: 'crouch',
  ShiftLeft: 'run', ShiftRight: 'run', KeyE: 'sprint', Space: 'jump', KeyW: 'up', ArrowUp: 'up', KeyF: 'flip', KeyQ: 'back', KeyR: 'forth', KeyH: 'hook', KeyC: 'parry', KeyX: 'burst', KeyJ: 'gun', KeyI: 'aims', KeyK: 'swap', KeyL: 'stow', KeyG: 'nade', KeyV: 'blade', KeyT: 'hurl',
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
    const on = (k: Key) => [...this.down].some(c => KEYS[c] === k), hit = (k: Key) => on(k) || this.tapped.has(k), jump = hit('jump'), up = hit('up'), flip = hit('flip'), forth = hit('forth'), back = hit('back'), crouch = hit('crouch'), hook = hit('hook'), parry = hit('parry'), burst = hit('burst'), gun = hit('gun'), swap = hit('swap'), stow = hit('stow'), nade = hit('nade'), hurl = hit('hurl'), blade = hit('blade');
    this.tapped.clear();
    return { ...NOTHING, move: +on('right') - +on('left'), run: +on('run'), sprint: +on('sprint'), crouch, duck: crouch, jump, up, hop: up, flip, forth, back, hook, parry, burst, gun, aims: on('aims'), pull: false, swap, stow, blade, nade, hurl, aim: null };
  }
}
