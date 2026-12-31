import { Flick, upward } from './flick';
import { crouches, NOTHING, reachesUp, pace, type Held, type Source } from './source';

type Button = 'aims' | 'pull' | 'crouch' | 'main' | 'punch' | 'kick' | 'side' | 'forth' | 'back' | 'hook' | 'burst' | 'gun' | 'stow' | 'blade' | 'nade' | 'hurl';

/** The finger this many times as far out as the stick itself goes: he sprints. */
const BEYOND = 2.1;
/** Dragged this far from its button the grenade is thrown as hard as he can, px. */
const FULL = 110;

/** A controller drawn on the page: works with fingers or the mouse, and shows what any other device is doing. */
export class ScreenPad implements Source {
  private x = 0; private y = 0; private finger = -1; private beyond = false;
  /** Followed touch by touch, not picture by picture: a slow phone would miss half of a quick one. */
  private flick = new Flick(); private flicked: -1 | 0 | 1 = 0; private rise = new Flick(); private risen = false;
  get touched() { return this.finger >= 0; }
  /** The way the stick has been pushed twice in a row since the last time somebody asked, or 0. */
  twice() { const w = this.flicked; this.flicked = 0; return w; }
  /** The same for up. */
  twiceUp() { const w = this.risen; this.risen = false; return w; }
  private down = new Map<Button, boolean>();
  private tapped = new Set<Button>(); private aim: Held['aim'] = null;

  constructor(private base: HTMLElement, private knob: HTMLElement, private buttons: Record<Button, HTMLElement>) {
    base.addEventListener('pointerdown', e => { if (this.finger >= 0) return; this.finger = e.pointerId; base.setPointerCapture(e.pointerId); this.tilt(e); });
    base.addEventListener('pointermove', e => { if (e.pointerId === this.finger) this.tilt(e); });
    for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) base.addEventListener(end, e => {
      if (e.pointerId === this.finger) { this.finger = -1; this.x = this.y = 0; this.flick.read(0, e.timeStamp / 1000); this.rise.read(0, e.timeStamp / 1000); }
    });
    for (const k of Object.keys(buttons) as Button[]) {
      const b = buttons[k], set = (on: boolean) => { this.down.set(k, on); if (on) this.tapped.add(k); };
      b.addEventListener('pointerdown', e => { b.setPointerCapture(e.pointerId); set(true); });
      for (const end of ['pointerup', 'pointercancel', 'lostpointercapture', 'keyup', 'blur']) b.addEventListener(end, () => set(false));
      b.addEventListener('keydown', e => { if (!e.repeat && (e.code === 'Space' || e.code === 'Enter')) set(true); });
      b.addEventListener('contextmenu', e => e.preventDefault());
    }
    // Dragged away from its button, the finger shows where the hook or the shot should go.
    for (const h of [buttons.hook, buttons.gun, buttons.aims, buttons.pull, buttons.nade, buttons.hurl]) { let from: { x: number; y: number } | null = null;
    h.addEventListener('pointerdown', e => { from = { x: e.clientX, y: e.clientY }; if (!(h === buttons.pull && this.down.get('aims'))) this.aim = null; });
    h.addEventListener('pointermove', e => { if (!from) return; const x = e.clientX - from.x, y = from.y - e.clientY; const far = Math.hypot(x, y); if (h === buttons.hurl && far < 40) return; /* a thumb that only slips a little leaves it to him */ else if (far > 14) { const k = h === buttons.nade ? 1 / Math.max(FULL, Math.hypot(x, y)) : 1; this.aim = { x: x * k, y: y * k }; } });
    for (const end of ['pointerup', 'pointercancel', 'lostpointercapture']) h.addEventListener(end, () => { from = null; }); }
    addEventListener('blur', () => { this.down.clear(); this.x = this.y = 0; this.finger = -1; });
  }
  private tilt(e: PointerEvent) {
    const r = this.base.getBoundingClientRect(), k = r.width * .36;
    const x = (e.clientX - r.left - r.width / 2) / k, y = (e.clientY - r.top - r.height / 2) / k, far = Math.hypot(x, y), d = Math.max(1, far); this.beyond = far > BEYOND && Math.abs(x) > Math.abs(y);
    this.x = x / d; this.y = y / d; this.flicked = this.flick.read(this.x, e.timeStamp / 1000) || this.flicked; this.risen = this.rise.read(upward(this.x, -this.y), e.timeStamp / 1000) > 0 || this.risen;
  }
  read(): Held {
    const hit = (k: Button) => !!this.down.get(k) || this.tapped.has(k), of = <K extends Button>(...keys: K[]) => Object.fromEntries(keys.map(k => [k, hit(k)])) as Record<K, boolean>;
    const all = of('aims', 'pull', 'main', 'punch', 'kick', 'side', 'forth', 'back', 'hook', 'burst', 'gun', 'stow', 'blade', 'nade', 'hurl'), duck = hit('crouch'), s = this.finger < 0 ? NOTHING : pace(this.x);
    this.tapped.clear();
    return { ...NOTHING, ...all, move: s.move, run: s.run, sprint: +(this.beyond && this.finger >= 0 && !all.aims), crouch: duck || crouches(this.x, this.y), duck, up: this.finger >= 0 && reachesUp(this.x, this.y), aim: all.hook || all.gun || all.aims || all.pull || all.nade || all.hurl ? this.aim : null };
  }
  /** Mirror the final input, whichever device it came from. `bare`: he has no weapon out. */
  show(h: Held, bare: boolean) {
    const x = this.finger >= 0 ? this.x : Math.sign(h.move) * (Math.abs(h.move) * .65 + Math.max(h.run, h.sprint) * .35), y = this.finger >= 0 ? this.y : h.move ? 0 : h.crouch ? .8 : h.up ? -.8 : 0;
    this.knob.style.transform = `translate(${x * 60}%, ${y * 60}%)`;
    this.base.classList.toggle('fast', !!h.sprint && !!h.move);
    const on: Partial<Record<Button, boolean>> = { pull: h.pull || h.gun && !bare, punch: h.punch || h.gun && bare, kick: h.kick || h.swap && bare, side: h.side || h.flip || h.swap && !bare, main: h.main || h.jump || !!h.hop || h.parry };
    for (const k of Object.keys(this.buttons) as Button[]) this.buttons[k].classList.toggle('on', on[k] ?? !!h[k]);
  }
}
