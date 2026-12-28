import type { Vec } from '../../domain/math';
import type { Handle, Pose } from '../../domain/pose';
import { HANDLES } from '../../render/handles-view';
import type { Panel } from './panel';
import type { ViewWindow } from '../shared/view-window';

/** What the pointer can do to the character. */
export interface Actions {
  pose(): Pose;
  partAt(p: Vec, slack: number): number;
  centre(part: number): Vec;
  punch(part: number, direction: Vec): void;
  throwAt(p: Vec): void;
  release(h: Handle): void;
}

export function handleAt(p: Pose, h: Handle): Vec {
  const i = h.endsWith('1') ? 1 : 0;
  return h === 'head' ? p.head : h === 'pelvis' ? p.pelvis : h === 'chest' ? p.shoulders[0] : h.startsWith('hand') ? p.hands[i] : p.ankles[i];
}

/** Turns clicks and drags into punches, throws and pulls, depending on the chosen tool. */
export class PointerTools {
  hover: Handle | null = null;
  private pull: { h: Handle; dx: number; dy: number; sx: number; sy: number; id: number } | null = null;
  private punch: { part: number; from: Vec; to: Vec; id: number } | null = null;

  constructor(private canvas: HTMLCanvasElement, private view: ViewWindow, private panel: Panel, private act: Actions) {
    canvas.addEventListener('pointerdown', e => this.down(e));
    canvas.addEventListener('pointermove', e => this.move(e));
    canvas.addEventListener('pointerup', e => this.up(e, true));
    canvas.addEventListener('pointercancel', e => this.up(e, false));
  }

  /** The handle being dragged and where it should go. */
  get dragging(): { handle: Handle; to: Vec } | null {
    if (!this.pull) return null;
    const p = this.view.toWorld(this.pull.sx, this.pull.sy);
    return { handle: this.pull.h, to: { x: p.x + this.pull.dx, y: p.y + this.pull.dy } };
  }
  /** The punch being aimed, once it is long enough to have a direction. */
  get aiming() {
    const a = this.punch;
    return a && Math.hypot(a.to.x - a.from.x, a.to.y - a.from.y) > .06 ? a : null;
  }
  cancel() { this.pull = this.punch = null; }

  private down(e: PointerEvent) {
    if (this.pull || this.punch) return;
    const p = this.view.toWorld(e.clientX, e.clientY), touch = e.pointerType === 'touch';
    if (this.panel.tool === 'throw') { this.act.throwAt(p); return; }
    if (this.panel.tool === 'punch') {
      const part = this.act.partAt(p, touch ? .22 : .12);
      if (part < 0) return;
      this.punch = { part, from: p, to: p, id: e.pointerId };
    } else {
      const h = this.nearest(p, touch ? 34 : 16);
      if (!h) return;
      const q = handleAt(this.act.pose(), h);
      this.pull = { h, dx: q.x - p.x, dy: q.y - p.y, sx: e.clientX, sy: e.clientY, id: e.pointerId };
    }
    this.canvas.setPointerCapture(e.pointerId);
  }
  private move(e: PointerEvent) {
    const p = this.view.toWorld(e.clientX, e.clientY);
    if (this.punch?.id === e.pointerId) { this.punch.to = p; return; }
    if (this.pull?.id === e.pointerId) { this.pull.sx = e.clientX; this.pull.sy = e.clientY; }
    this.hover = this.panel.tool === 'drag' && !this.pull ? this.nearest(p, 16) : null;
    this.canvas.style.cursor = this.panel.tool !== 'drag' ? 'crosshair' : this.pull ? 'grabbing' : this.hover ? 'grab' : 'default';
  }
  private up(e: PointerEvent, done: boolean) {
    if (this.punch?.id === e.pointerId) {
      const { part, from, to } = this.punch;
      let dx = to.x - from.x, dy = to.y - from.y;
      // A plain click pushes away from the side you clicked on.
      if (!this.aiming) { dx = this.act.centre(part).x >= from.x ? 1 : -1; dy = 0; }
      const d = Math.hypot(dx, dy);
      this.punch = null;
      if (done) this.act.punch(part, { x: dx / d, y: dy / d });
    } else if (this.pull?.id === e.pointerId) {
      const { h } = this.pull;
      this.pull = null;
      if (!this.panel.keep) this.act.release(h);
    }
  }
  private nearest(p: Vec, px: number): Handle | null {
    let best: Handle | null = null, d = Math.max(.09, this.view.metres(px));
    for (const h of HANDLES) { const q = handleAt(this.act.pose(), h), e = Math.hypot(p.x - q.x, p.y - q.y); if (e < d) { d = e; best = h; } }
    return best;
  }
}
