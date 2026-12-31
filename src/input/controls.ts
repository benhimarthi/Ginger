import type { Commands } from '../domain/pose';
import { NOTHING, type Held, type Source } from './source';

/** Joins every device into one set of commands, so they can all be used at any time. */
export class Controls {
  /** What was held at the last read, for showing on screen. */
  held: Held = NOTHING;
  /** Where it pointed last while the button of the hook or the gun is held. */
  private aim: Held['aim'] = null;
  /** The gun button was pressed with nothing in his hands: until it is let go it means his fists. */
  private fist = false; /** Fired by the trigger already: letting go of the gun button fires no more. */ private shot = false; /** The same for his feet. */ private foot = false;
  constructor(private sources: Source[]) {}

  /** `bare`: he has no weapon out, so the buttons for shooting and for the next gun punch and kick. */
  read(bare = false): Commands {
    const was = this.held;
    this.held = this.sources.map(s => s.read()).reduce((a, b) => ({
      move: Math.abs(b.move) > Math.abs(a.move) ? b.move : a.move,
      run: Math.max(a.run, b.run), sprint: Math.max(a.sprint, b.sprint), crouch: a.crouch || b.crouch, duck: a.duck || b.duck, jump: a.jump || b.jump, up: a.up || b.up, hop: a.hop || b.hop, flip: a.flip || b.flip, forth: a.forth || b.forth, back: a.back || b.back, hook: a.hook || b.hook, parry: a.parry || b.parry, burst: a.burst || b.burst, gun: a.gun || b.gun, aims: a.aims || b.aims, pull: a.pull || b.pull, swap: a.swap || b.swap, stow: a.stow || b.stow, blade: a.blade || b.blade, nade: a.nade || b.nade, hurl: a.hurl || b.hurl, aim: a.aim ?? b.aim,
    }), NOTHING);
    const { move, run, sprint, crouch, jump, up, hop, flip, forth, back, hook, parry, burst, aims, pull, swap, stow, blade, nade, hurl } = this.held, gun = this.held.gun || pull, had = was.gun || was.pull, now = hook || gun || aims || nade || hurl, aim = now ? this.held.aim ?? this.aim : was.hook || had || was.aims || was.nade || was.hurl ? this.aim : null; this.aim = now ? aim : null; // a stick springs back before the button is let go
    if (gun && !had) this.fist = bare && !aims; else if (!gun && !had) this.fist = false; const { fist } = this, drawn = pull || aims && gun, fires = !fist && !nade && drawn && !(was.pull || was.aims && was.gun); if (drawn) this.shot = true; else if (!gun && !had) this.shot = false; const kicks = bare && swap && !was.swap; this.foot = swap && (kicks || this.foot);
    return { burst: burst && !was.burst || fist && parry && gun && !had /* both together */, parry: parry && !was.parry, shove: false, strike: fist && gun && !had, guard: bare && parry, punching: fist && gun, kicking: this.foot, kick: kicks, move, run, sprint, crouch, crawl: false, jump: jump && !was.jump || !!hop && !was.hop, charge: jump || !!hop, up, flip: flip && !was.flip, over: false, forth: forth && !was.forth, back: back && !was.back, hook: was.hook && !hook, aiming: hook, aim, shoot: fires || !fist && !this.shot && had && !gun && !nade, pointing: !fist && (gun || aims) && !nade, pulling: aims || pull || this.shot ? drawn : null, nade: was.nade && !nade, tossing: nade, hurling: hurl, swap: !kicks && swap && !was.swap, stow: stow && !was.stow, blade: blade && !was.blade };
  }
}
