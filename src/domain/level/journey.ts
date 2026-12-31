/** How far he has come in a level: the last place he comes back to, how long it took, and how often he fell. */
import type { Vec } from '../math';
import type { Chapter, Void } from './route';

/** Dead for so long, s, before he is back. */
const RESTS = 2.4;
export interface Way { chapters: readonly Chapter[]; voids: readonly Void[]; goal: Vec }

export class Journey {
  part = 0; time = 0; falls = 0; done = false; /** The flag does not count yet. */ barred = false; private dead = 0;
  constructor(readonly way: Way) {}
  get chapter() { return this.way.chapters[this.part]; }
  /** Begin at this part. */
  begin(part = 0) { this.part = part; this.time = this.falls = this.dead = 0; this.done = false; }
  /** `at`: his hips. `back`: he has to go back to where this part begins; `on`: he has reached the next one; `won`: he is there. */
  step(dt: number, at: Vec, firm: boolean, dead: boolean): 'back' | 'on' | 'won' | null {
    if (!this.done) this.time += dt;
    this.dead = dead ? this.dead + dt : 0;
    if (this.dead > RESTS || this.way.voids.some(v => at.x > v.from - .6 && at.x < v.to + .6 && at.y < v.y)) { this.dead = 0; this.falls++; return 'back'; }
    if (!firm || dead) return null;
    const { chapters, goal } = this.way; let n = this.part; while (n < chapters.length - 1 && at.x >= chapters[n + 1].x && at.y > chapters[n + 1].y - 1) n++;
    if (!this.done && !this.barred && at.x >= goal.x && at.y > goal.y) { this.part = n; this.done = true; return 'won'; }
    if (n === this.part) return null; this.part = n; return 'on';
  }
}
/** 75.3 s as 1:15. */
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
