import type { Commands } from '../domain/pose';
import { NOTHING, type Held, type Source } from './source';

/** A main button let go this soon was a tap, and one press waits this long for his hands, ms. */
const TAP = 200, WAITS = 1200;

/** Joins every device into one set of commands, so they can all be used at any time. */
export class Controls {
  /** What was held at the last read, for showing on screen. */
  held: Held = NOTHING;
  /** Where it pointed last while the button of the hook or the gun is held. */
  private aim: Held['aim'] = null;
  /** The gun button was pressed with nothing in his hands: until it is let go it means his fists. */
  private fist = false; /** Fired by the trigger already: letting go of the gun button fires no more. */ private shot = false; /** The same as `fist` for his feet. */ private foot = false;
  private jumped = false; private triggered = false;
  /** Since when his guard is up by the main button, ms, or null. */
  private block: number | null = null;
  /** A blow asked for with a gun in his hand: it comes when that is away, unless it takes too long. */
  private wants: { leg: boolean; until: number } | null = null;
  constructor(private sources: Source[]) {}

  /** `bare`: he has no weapon out, so the keys for shooting and for the next gun punch and kick. `combat`: somebody is after him, close by, and the main button is his guard. */
  read(bare = false, combat = false, now = performance.now()): Commands {
    const was = this.held;
    this.held = this.sources.map(s => s.read()).reduce((a, b) => {
      const both = { ...a }; for (const k of Object.keys(a) as (keyof Held)[]) if (typeof b[k] === 'boolean') (both as any)[k] = a[k] || b[k];
      return { ...both, move: Math.abs(b.move) > Math.abs(a.move) ? b.move : a.move, run: Math.max(a.run, b.run), sprint: Math.max(a.sprint, b.sprint), hop: a.hop || b.hop, aim: a.aim ?? b.aim };
    }, NOTHING);
    const h = this.held, fresh = (k: keyof Held) => !!h[k] && !was[k], { gun, pull, aims, nade } = h;
    // A stick springs back before the button is let go, so the last direction counts.
    const points = h.hook || gun || pull || aims || nade || h.hurl, pointed = was.hook || was.gun || was.pull || was.aims || was.nade || was.hurl, aim = points ? h.aim ?? this.aim : pointed ? this.aim : null; this.aim = points ? aim : null;
    // The guns: one button to aim and one to fire, or a single one that aims and fires when it is let go.
    if (fresh('gun')) this.fist = bare && !aims && !pull; else if (!gun && !was.gun) this.fist = false;
    const { fist } = this, trigger = !nade && (pull || aims && gun && !fist), fires = trigger && !this.triggered; this.triggered = trigger;
    if (trigger) this.shot = true; else if (!gun && !pull && !was.gun && !was.pull) this.shot = false;
    // Fists and feet.
    let strike = fresh('punch') || fist && fresh('gun'), kick = fresh('kick') || bare && fresh('swap'), unarm = false;
    if (!bare && (strike || kick)) { this.wants = { leg: kick, until: now + WAITS }; unarm = true; strike = kick = false; }
    else if (this.wants && (bare || now > this.wants.until)) { if (now <= this.wants.until) { if (this.wants.leg) kick = true; else strike = true; } this.wants = null; }
    this.foot = h.kick || h.swap && (kick || this.foot);
    // Jump, or guard and parry. With the stick up it is a jump in a fight as well.
    if (fresh('main')) this.block = combat && !h.up ? now : null;
    const tapped = this.block !== null && !h.main && now - this.block < TAP; if (!h.main) this.block = null;
    const blocks = this.block !== null, leaps = h.jump || h.main && !blocks, jump = leaps && !this.jumped || !!h.hop && !was.hop; this.jumped = leaps;
    return {
      move: h.move, run: h.run, sprint: h.sprint, crouch: h.crouch, crawl: false, up: h.up, jump, charge: leaps || !!h.hop, flip: fresh('flip') || bare && fresh('side'), over: false, forth: fresh('forth'), back: fresh('back'),
      strike, kick, punching: h.punch || fist && gun, kicking: this.foot, shove: false, unarm, burst: fresh('burst') || strike && (h.parry || blocks) /* both together */, parry: fresh('parry') || tapped, guard: bare && (h.parry || blocks),
      hook: was.hook && !h.hook, aiming: h.hook, aim, shoot: fires || !fist && !this.shot && was.gun && !gun && !nade, pointing: !nade && (pull || aims || gun && !fist), pulling: aims || pull || this.shot ? trigger : null,
      nade: was.nade && !nade, tossing: nade, hurling: h.hurl, swap: !bare && (fresh('swap') || fresh('side')), stow: fresh('stow'), blade: fresh('blade'),
    };
  }
}

/** The left shoulder button dashes to the left and the right one to the right: which of them is forward depends on the way he faces. */
export function byFacing<T extends Pick<Commands, 'forth' | 'back'>>(c: T, facing: number): T { return facing < 0 ? { ...c, forth: c.back, back: c.forth } : c; }
