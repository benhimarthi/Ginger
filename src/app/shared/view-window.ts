import { clamp, type Vec } from '../../domain/math';
import type { Ground } from '../../domain/terrain';
import type { Shapes } from '../../render/shapes';

/** At least so much of the world is to be seen, m; and on a big screen no metre is larger than so many pixels. */
const LEAST = { high: 4.6, wide: 3.4, sharp: 118 };
/** The part of the world on screen: follows the character and converts pointer positions. */
export class ViewWindow {
  private x: number; private y = 0; private w = 4; private h = 3; private zoom = 1;
  constructor(private canvas: HTMLCanvasElement, private shapes: Shapes, private ground: Ground, x: number, /** Pixels at the bottom that something else lies over: the ground goes above them. */ private covered: () => number = () => 0) {
    this.x = x;
    new ResizeObserver(() => this.fit()).observe(canvas);
    this.fit();
    this.y = this.h / 2 - this.under;
  }
  private fit() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.shapes.engine.resize();
    const free = Math.max(h * .4, h - this.covered()); this.h = Math.max(LEAST.high, LEAST.wide * free / w, free / LEAST.sharp) * h / free; this.w = this.h * w / h;
  }
  /** Go there at once. */
  show(x: number) { this.x = x; this.y = this.ground(x) + this.height / 2 - this.under; }
  /** Metres shown below the ground he stands on. */
  private get under() { return .45 + this.metres(Math.min(this.covered(), this.canvas.clientHeight * .6)); }
  /** The middle of what is on screen, and how far it goes to either side. */
  get middle() { return this.x; }
  get level() { return this.y; }
  get half() { return this.width / 2; }
  private get width() { return this.w * this.zoom; }
  private get height() { return this.h * this.zoom; }
  /** While something is dragged the view waits, so it does not run away from the pointer. */
  /** `lift` is how far the character is off the ground, `wide` how much more of the world to show. */
  /** A moment's jolt, off the place it looks at. */
  jolt = { x: 0, y: 0 };
  follow(at: number, dragging: boolean, dt: number, lift = 0, ahead = 0, wide = 0, /** Exactly so large instead. */ size: number | null = null) {
    const x = at + ahead, level = Math.abs(this.ground(x) - this.ground(at)) > 1 ? this.ground(at) : this.ground(x); // not up a wall in front
    const k = 1 - Math.exp(-dt * 4), dx = x - this.x, slack = dragging ? this.width * .32 : 0;
    if (Math.abs(dx) > slack) this.x += (dx - Math.sign(dx) * slack) * k;
    // Step back near a mountain so its shape can be seen.
    const near = [-4, -3, -2, -1, 0, 1, 2, 3, 4].map(d => this.ground(x + d)), relief = Math.max(...near) - Math.min(...near);
    this.zoom += ((size ?? 1 + .6 * Math.min(1, Math.max(0, relief - .7) / 2.5) + wide) - this.zoom) * k * (size === null ? .35 : .7);
    const g = level + (lift < -.5 ? lift + .5 : Math.max(0, lift - .35)), off = g - Math.min(.15, g * .2) + this.height / 2 - this.under - (this.zoom - 1) * .9 - this.y;
    this.y += off * (1 - Math.exp(-dt * (2.4 + 6 * Math.abs(off))));
    this.shapes.look(this.x + this.jolt.x, this.y + this.jolt.y, this.width, this.height);
  }
  /** All that is seen. */
  get seen() { return { x: this.x, y: this.y, w: this.width, h: this.height }; }
  /** How much usually is to be seen above the ground, m. */
  get tall() { return this.h * (1 - Math.min(this.covered() / this.canvas.clientHeight, .6)) - .45; }
  /** How wide it usually is, m. */
  get usual() { return this.w; }
  /** How much wider than usual it has to be for so many metres. */
  fits(metres: number) { return clamp(metres / this.w - 1, 0, 3); }
  toWorld(clientX: number, clientY: number): Vec {
    const r = this.canvas.getBoundingClientRect();
    return { x: this.x + ((clientX - r.left) / r.width - .5) * this.width, y: this.y - ((clientY - r.top) / r.height - .5) * this.height };
  }
  /** Screen pixels to metres. */
  metres(px: number) { return px * this.height / this.canvas.clientHeight; }
}
