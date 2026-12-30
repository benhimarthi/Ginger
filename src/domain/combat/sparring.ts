/** Somebody who fights back. What he does next comes out of a decision tree; doing it takes a while, then he decides again. */
import type { Body } from '../body/body';
import { IDLE, type Commands } from '../pose';
import { decide, type Tree } from './decisions';
import { BLADES } from './blades';
import { keysOf } from './combos';

/** What he knows when he decides: m, seconds until the other one's blow lands or null, and how he is himself. */
interface Sees { far: number; /** The same for the other one, with what he has in his hands. */ near: number; coming: number | null; down: boolean; health: number; tired: number; quick: boolean; /** Seconds the other one has been on top of him. */ crowded: number; /** The other one hides behind his arms. */ guarded: boolean; /** He has to get his breath back, or his head clear, before he can strike. */ winded: boolean; /** All his energy together. */ brims: boolean; /** In the middle of the other one's combination, and whether he has a quick step back to get out of it. */ caught: boolean; away: boolean; /** The other one's hook is about to catch him, and he sees it. */ hooked: boolean; /** His own is ready. */ hook: boolean; /** The other one gathers strength for a big blow. */ gathers: boolean; /** He has a blade he could throw, and room for it. */ throws: boolean }
/** Something to do for `secs`: the buttons he holds, with `move` + = towards the other one, and what he presses, when. */
interface Act { name: string; secs: number; /** One of the combinations of whatever he has in his hands, from the first move to the last. */ whole?: boolean; holds?: Partial<Commands>; /** Draws back the blade he has, and throws it once there is so much strength in it, 0 to 1. */ hurls?: number; /** Keeps that button down until then: a big one. */ gathers?: { what: 'punching' | 'kicking'; until: number }; presses?: readonly { at: number; what: 'strike' | 'kick' | 'shove' | 'flip' | 'throw' | 'jump' | 'back' | 'parry' | 'hook' | 'burst'; low?: boolean; /** Pressing on towards him. */ into?: boolean; up?: boolean }[] }

const combo = (name: string, ...what: ('strike' | 'kick' | 'low' | 'hook' | 'knee' | 'throw' | 'flip')[]): Act => ({ name, secs: what.length * .3 + .25, presses: what.map((q, i) => ({ at: i * .3, up: q === 'flip', what: q === 'low' || q === 'knee' || q === 'flip' ? 'kick' : q === 'hook' ? 'strike' : q, low: q === 'low', into: q === 'hook' || q === 'knee' })) });
const act = (a: Act): Tree<Sees, Act> => ({ does: a }), big = (name: string, what: 'strike' | 'kick'): Tree<Sees, Act> => act({ name, secs: 2.6, gathers: { what: what === 'kick' ? 'kicking' : 'punching', until: 1.3 }, presses: [{ at: 0, what }] }), ask = (name: string, asks: (c: Sees) => boolean, yes: Tree<Sees, Act>, no: Tree<Sees, Act>): Tree<Sees, Act> => ({ name, asks, yes, no });
const BIG_KICK = big('a charged kick', 'kick'), BIG_PUNCH = big('a charged punch', 'strike'), ARMS_UP: Act = { name: 'cover up', secs: .45, holds: { guard: true } }, COVER = act(ARMS_UP), WHOLE = act({ name: 'a whole combination', secs: 5, whole: true }), RETREAT = act({ name: 'step back', secs: .5, holds: { move: -.7 } }), WAIT = act({ name: 'wait', secs: .3 }), PARRY = act({ name: 'knock it aside and answer', secs: 1.3, presses: [{ at: .04, what: 'parry' }, { at: .4, what: 'strike' }, { at: .7, what: 'strike' }, { at: 1, what: 'kick' }] }), TAKE = act({ name: 'take it', secs: 3 }), DODGE = act({ name: 'dodge', secs: .4, presses: [{ at: 0, what: 'flip' }] }), UNDER = act({ name: 'duck under it and answer', secs: 1.2, presses: [{ at: 0, what: 'flip', into: true }, { at: .62, what: 'strike' }, { at: .85, what: 'strike' }] });
export const MIND: Tree<Sees, Act> = ask('is the other one down?', c => c.down,
  ask('am I too close?', c => c.far < 1.5, RETREAT, WAIT),
  ask('am I caught in a combination?', c => c.caught, ask('can I get away?', c => c.away, { picks: [[1, act({ name: 'get away', secs: .5, presses: [{ at: 0, what: 'back' }] })], [1, TAKE]] }, TAKE),
  ask('is a hook about to catch me, and do I see it?', c => c.hooked, { picks: [[2, act({ name: 'turn it round', secs: 1.9, presses: [{ at: 0, what: 'parry' }, { at: .85, what: 'strike' }, { at: 1.15, what: 'strike' }, { at: 1.45, what: 'kick' }] })], [1, DODGE]] },
  ask('is a blow coming, and do I see it in time?', c => c.coming !== null && c.near < 1.3 && c.quick, { picks: [[3, COVER], [1, RETREAT], [3, DODGE], [1, UNDER], [1, PARRY]] },
    ask('have I all my energy together?', c => c.brims && c.far < 2.4 && !c.winded, { picks: [[2, act({ name: 'super move', secs: 2.8, presses: [{ at: 0, what: 'burst' }] })], [3, COVER]] },
    ask('does he gather strength for a big one?', c => c.gathers && c.far < 2.4, ask('can I stop him?', c => c.far < 1.2, { picks: [[3, act(combo('hit him before he is ready', 'strike', 'strike'))], [1, act(combo('kick him before he is ready', 'kick'))], [2, RETREAT], [1, COVER]] }, { picks: [[2, act({ name: 'get to him', secs: .15, holds: { move: 1 } })], [2, RETREAT], [1, WAIT]] }),
    ask('is he too close for too long?', c => c.crowded > .5, { picks: [[3, act({ name: 'push him off', secs: .5, presses: [{ at: 0, what: 'shove' }] })], [1, RETREAT]] },
    ask('could I hook him?', c => c.hook && c.far > 2.4 && c.far < 5.5, { picks: [[3, act({ name: 'walk up', secs: .2, holds: { move: 1 } })], [1, act({ name: 'hook him and strike', secs: 2, presses: [{ at: 0, what: 'hook' }, { at: 1, what: 'strike' }, { at: 1.3, what: 'strike' }, { at: 1.6, what: 'kick' }] })]] },
    ask('have I something to throw, and the room for it?', c => c.throws, { picks: [[14, act({ name: 'walk up', secs: .2, holds: { move: 1 } })], [1, act({ name: 'throw it at him', secs: 2.6, hurls: .8 })], [1, act({ name: 'throw it at him soon', secs: 2.6, hurls: .55 })]] },
    ask('is he far away?', c => c.far > 2.5, { picks: [[12, act({ name: 'walk up', secs: .2, holds: { move: 1 } })], [1, act({ name: 'flying kick', secs: 1, holds: { move: 1 }, presses: [{ at: 0, what: 'jump' }, { at: .34, what: 'kick' }] })]] },
      ask('is he out of reach?', c => c.far > 1.15, { picks: [[80, act({ name: 'come closer behind the guard', secs: .12, holds: { move: .8, guard: true } })], [1, BIG_KICK], [1, BIG_PUNCH]] },
        ask('am I out of breath?', c => c.winded, { picks: [[3, COVER], [2, RETREAT]] }, ask('does he hide behind his arms?', c => c.guarded, { picks: [[1, act(combo('throw him', 'throw'))], [2, act(combo('through his guard', 'strike', 'strike', 'kick'))], [2, act({ name: 'knee', secs: 1.4, holds: { move: 1 }, presses: [{ at: .22, what: 'kick', into: true }, { at: .6, what: 'kick' }, { at: 1.05, what: 'kick' }] })], [2, act(combo('low kick', 'low'))], [2, act(combo('kick', 'kick'))], [1, act(combo('kick and leap', 'kick', 'kick'))], [2, WAIT]] },
        ask('am I tired?', c => c.tired > 1, { picks: [[2, RETREAT], [2, COVER], [1, WAIT]] },
          ask('am I badly hurt?', c => c.health < 35, { picks: [[3, COVER], [2, RETREAT], [2, act(combo('one and away', 'strike'))], [1, act(combo('kick him off', 'kick'))]] },
            { picks: [[2, act(combo('jab', 'strike'))], [3, act(combo('one two', 'strike', 'strike'))], [9, WHOLE], [2, act(combo('one two three', 'strike', 'strike', 'strike'))], [2, act(combo('kick', 'kick'))], [2, act(combo('jab and low kick', 'strike', 'low'))], [1, act(combo('hook and uppercut', 'hook', 'strike'))], [1, act(combo('kick and leap', 'kick', 'kick'))], [3, act({ name: 'three kicks', secs: 2.2, presses: [{ at: 0, what: 'kick' }, { at: .35, what: 'kick' }, { at: 1, what: 'kick' }] })], [1, act(combo('flip kick', 'flip'))], [2, act(combo('one two and high', 'strike', 'strike', 'kick'))], [1, act(combo('sweep', 'low'))], [1, act(combo('low and very high', 'low', 'kick'))], [2, act(combo('jab and knee', 'strike', 'knee'))], [1, act(combo('throw him', 'throw'))], [2, WAIT]] })))))))))))))));
/** How often he dashes from one combination into the next, when he has the energy for it. */
const CHAINS = .6;
/** He goes for whoever is this near, m. */
const SEES = 7;

export class Sparring {
  /** He takes the same blade as the other one. */ matches = true;
  now: Act = { name: 'wait', secs: 0 }; private t = 0; private pressed = 0; /** What is left of a whole combination, and that the last one of it has begun. */ private plan: string[] = []; private begun = false; private waited = 0; private tired = 0; private crowded = 0; private seen = false; private held = false; private quick = false; private near = false; private seed: number;
  constructor(/** How often he sees a blow coming, 0 to 1. */ private wits = .5, seed = 71) { this.seed = seed; }
  private any = () => { this.seed = this.seed * 16807 % 2147483647; return this.seed / 2147483647; };
  cares(b: Body) { return !!b.rival && Math.abs(b.rival.x - b.x) < SEES; }
  step(dt: number, b: Body, coming: number | null, health: number) {
    const { rival: r, input } = b; Object.assign(input, IDLE); if (!r) return;
    if (this.matches && (r.tool ?? null) !== (b.blade?.name ?? null) && !b.fists.busy) b.take(BLADES.find(q => q.name === r.tool) ?? null); // a fair fight: whatever the other one has
    const own = b.fists.tool?.reach ?? 0, his = r.reach ?? 0, far = Math.max(.3, Math.abs(r.x - b.x) - own) /* with something long he does as if the other one were nearer */, way = Math.sign(r.x - b.x) || 1; this.t += dt; this.crowded = Math.abs(r.x - b.x) < .9 && !r.down ? this.crowded + dt : 0; this.tired = Math.max(0, this.tired - .45 * dt);
    const fresh = coming !== null && !this.seen; this.seen = coming !== null; if (fresh) this.quick = this.any() < this.wits; // one chance for every blow
    const near = b.incoming !== null && b.incoming < .13, sees = near && !this.near && this.any() < this.wits; this.near = near;
    const { caught } = b.fists, turns = caught !== this.held; this.held = caught; // caught, or out of it: he thinks again at once
    if (turns || sees && !b.fists.busy || this.t >= this.now.secs || fresh && this.quick && !b.fists.busy) { this.now = decide(MIND, { far, near: Math.abs(r.x - b.x) - his, coming, down: r.down, health, tired: this.tired, quick: this.quick, crowded: this.crowded, guarded: r.guarded, winded: b.fists.winded > .3 || b.fists.dizzy > .1, caught, away: !b.waits.back, hooked: sees, hook: !b.waits.hook, brims: b.fists.spirit.full, gathers: !!r.gathers, throws: !!b.fists.tool && Math.abs(r.x - b.x) > 2.6 && Math.abs(r.x - b.x) < 6 }, this.any); if (turns && !caught && this.any() < .7) this.now = ARMS_UP; /* out of it: arms up first */ this.t = this.pressed = 0; this.begun = true; const { combos } = b.fists.style; this.plan = this.now.whole ? keysOf(combos[Math.floor(this.any() * combos.length)]) : []; }
    if (this.now.hurls) { if (b.hurl.load >= this.now.hurls || b.hurl.thrown || this.t > 2.2) this.pressed = 1; input.hurling = !this.pressed; if (this.pressed && !b.hurl.busy) this.t = this.now.secs; }
    if (this.now.whole) this.goesOn(dt, b, far, r.guarded);
    const { holds, presses } = this.now; input.guard = far + own < 2.6 + his && this.pressed >= (presses?.length ?? 0) && !this.now.whole; // his hands stay up unless he hits
    const { gathers: g } = this.now; b.fists.announces = g ? g.until - this.t : null; if (g && this.t < g.until) { input[g.what] = true; input.guard = false; }
    if (holds) Object.assign(input, holds, { move: (holds.move ?? 0) * way }); if (!input.move && b.facing !== way && !b.fists.busy) input.move = way * .3;
    const p = presses?.[this.pressed]; if (p && this.t >= p.at) { if (p.what === 'throw') input.strike = input.kick = true; else if (p.what !== 'flip' || b.grounded) /* in the air it would be a flip as soon as he is down */ input[p.what] = true; if (p.into) input.move = way * .5; if (p.up) input.up = true; this.pressed++; this.tired += .4; } const next = presses?.[this.pressed]; input.crouch = !!(p?.low || next?.low && next.at - this.t < .15);
  }
  /** The next move of it as soon as the last one is on its way home. Out of reach, or against a guard that holds, he often gives it up. */
  private goesOn(dt: number, b: Body, far: number, guarded: boolean) {
    const { fists, input } = b, { doing } = fists, stop = () => { this.plan = []; this.t = this.now.secs; }; this.waited = fists.busy || this.begun ? 0 : this.waited + dt; if (this.waited > (fists.linked > 0 ? 1 : .4)) stop(); /* nothing came of it */ else if (!this.plan.length) { if (!fists.busy && this.begun) stop(); }
    else if (this.pressed && fists.chain.length < this.pressed && this.begun || far > 1.6 || doing === 'hurt') stop();
    else if (this.begun && (!this.pressed || doing === 'recover')) {
      if (this.pressed > 2 && guarded && this.any() < .35) { stop(); return; } if (this.plan.length === 1 && fists.links && !guarded && this.any() < CHAINS) { const { combos } = fists.style; input.forth = true; this.plan = keysOf(combos[Math.floor(this.any() * combos.length)]); this.pressed = 0; this.t = 0; return; } const key = this.plan.shift()!; input[key.endsWith('P') ? 'strike' : 'kick'] = true; if (key[0] === 'v') input.crouch = true; if (key[0] === '>') input.move = b.facing * .5; this.pressed++; this.begun = false; this.tired += .15; return;
    }
    if (doing === 'wind') this.begun = true;
  }
}
