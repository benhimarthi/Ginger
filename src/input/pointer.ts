import { NOTHING, type Held, type Source } from './source';

/** While the button of the hook or the gun is held, a mouse or a finger on the scene picks the target. */
export class Pointer implements Source {
  private at: { x: number; y: number } | null = null;
  /** Where the mouse was last, and when: it may already be on the target when the button goes down. */
  private last = { x: 0, y: 0, t: -Infinity }; private was = false;
  /** `from` turns a place on the screen into the way from the character to it; `choosing`: is that button held? */
  constructor(scene: HTMLElement, private choosing: () => boolean, private from: (x: number, y: number) => Held['aim']) {
    addEventListener('pointermove', e => { if (e.pointerType === 'mouse') this.last = { x: e.clientX, y: e.clientY, t: e.timeStamp }; if (choosing() && (e.pointerType === 'mouse' || e.target === scene)) this.set(e); });
    scene.addEventListener('pointerdown', e => { if (choosing()) this.set(e); });
  }
  private set(e: PointerEvent) { this.at = { x: e.clientX, y: e.clientY }; }
  read(): Held { const now = this.choosing(); if (!now) this.at = null; else if (!this.was && !this.at && performance.now() - this.last.t < 1500) this.at = this.last; this.was = now; return this.at ? { ...NOTHING, aim: this.from(this.at.x, this.at.y) } : NOTHING; }
}
