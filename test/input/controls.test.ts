import { expect, it } from 'vitest';
import { byFacing, Controls } from '../../src/input/controls';
import { buttonNames, readPad } from '../../src/input/gamepad';
import { NOTHING, pace, type Held } from '../../src/input/source';

const pad = (x = 0, y = 0, ...pressed: number[]) => readPad({ id: '', axes: [x, y], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: +pressed.includes(i) })) });

it('ignores a stick that does not rest exactly in the middle', () => { expect(pad(.12, -.1)).toEqual(NOTHING); });
it('goes faster the further the stick is pushed, without steps back', () => {
  let last = 0;
  for (let t = .2; t <= 1; t += .01) { const p = pace(t), v = p.move * 1.35 + p.run * 2.25; expect(v).toBeGreaterThanOrEqual(last); last = v; }
  expect(pace(-1)).toEqual({ move: -1, run: 1 }); expect(pace(.3).run).toBe(0);
});
it('reads the buttons and the D-pad', () => {
  expect(pad(0, 0, 14)).toEqual({ ...NOTHING, blade: true }); expect(pad(0, 0, 15)).toEqual({ ...NOTHING, nade: true }); expect(pad(0, 0, 12)).toEqual({ ...NOTHING, hurl: true }); expect(pad(1, 0, 10)).toMatchObject({ move: 1, run: 1, sprint: 1 }); expect(pad(0, 0, 6)).toMatchObject({ aims: true, pull: false, run: 0 }); expect(pad(0, 0, 7)).toMatchObject({ aims: false, pull: true, sprint: 0 }); expect(pad(0, 0, 11).side).toBe(true);
  expect(pad(0, 0, 0).main).toBe(true); expect(pad(0, 0, 13)).toMatchObject({ crouch: true, duck: true }); expect(pad(0, 0, 3)).toMatchObject({ punch: true, kick: false }); expect(pad(0, 0, 1)).toMatchObject({ kick: true, crouch: false }); expect(pad(.1, .9).crouch).toBe(true); expect(pad(1, .3).crouch).toBe(false);
});
it('names the buttons as printed on the controller', () => {
  expect(buttonNames('DualSense Wireless Controller (Vendor: 054c)').main).toBe('Cross'); expect(buttonNames('Xbox Wireless Controller (Vendor: 045e)').main).toBe('A');
});
it('one press is one jump, and devices mix', () => {
  let a: Held = NOTHING; const c = new Controls([{ read: () => a }, { read: () => ({ ...NOTHING, move: -.4 }) }]);
  a = { ...NOTHING, move: 1, jump: true };
  expect(c.read()).toMatchObject({ move: 1, jump: true, charge: true }); expect(c.read().jump).toBe(false);
  a = { ...NOTHING, flip: true }; expect(c.read().flip).toBe(true); expect(c.read().flip).toBe(false);
  a = { ...NOTHING, parry: true }; expect(c.read().parry).toBe(true); expect(c.read().parry).toBe(false); a = NOTHING; c.read();
  a = { ...NOTHING, forth: true }; expect(c.read().forth).toBe(true); expect(c.read().forth).toBe(false); a = pad(0, 0, 4); expect(c.read()).toMatchObject({ back: true, forth: false }); expect(pad(0, 0, 5).forth).toBe(true);
  a = NOTHING; expect(c.read()).toMatchObject({ move: -.4, charge: false });
});
it('the button of the hook aims while it is held and throws when it is let go, where it pointed last', () => {
  let a: Held = NOTHING; const c = new Controls([{ read: () => a }]); expect(c.read()).toMatchObject({ hook: false, aiming: false, aim: null });
  a = { ...NOTHING, hook: true }; expect(c.read()).toMatchObject({ hook: false, aiming: true, aim: null }); a = { ...a, aim: { x: 1, y: 2 } }; expect(c.read()).toMatchObject({ hook: false, aiming: true, aim: { x: 1, y: 2 } });
  a = { ...NOTHING, hook: true }; expect(c.read().aim).toEqual({ x: 1, y: 2 }); a = NOTHING; expect(c.read()).toMatchObject({ hook: true, aiming: false, aim: { x: 1, y: 2 } }); expect(c.read()).toMatchObject({ hook: false, aim: null });
});
it('the right stick points, y upwards', () => { const p = readPad({ id: '', axes: [0, 0, .6, -.8], buttons: [] }); expect(p.aim).toEqual({ x: .6, y: .8 }); expect(p.move).toBe(0); });
it('with bare hands the gun button punches at once and gathers while held, the next one kicks the same way, and the one for the parry guards while held', () => {
  let a: Held = NOTHING; const c = new Controls([{ read: () => a }]); a = { ...NOTHING, gun: true }; expect(c.read(true)).toMatchObject({ strike: true, punching: true, kicking: false, guard: false, shoot: false, pointing: false }); expect(c.read(true)).toMatchObject({ strike: false, punching: true }); a = NOTHING; expect(c.read(true)).toMatchObject({ punching: false, shoot: false });
  a = { ...NOTHING, parry: true }; expect(c.read(true)).toMatchObject({ parry: true, guard: true }); expect(c.read(true)).toMatchObject({ parry: false, guard: true }); expect(c.read()).toMatchObject({ guard: false }); a = NOTHING; c.read();
  a = { ...NOTHING, swap: true }; expect(c.read(true)).toMatchObject({ kick: true, kicking: true, swap: false }); expect(c.read(true)).toMatchObject({ kick: false, kicking: true }); a = NOTHING; c.read(); a = { ...NOTHING, swap: true }; expect(c.read()).toMatchObject({ kick: false, kicking: false, swap: true });
  a = NOTHING; c.read(true); a = { ...NOTHING, gun: true }; c.read(true); expect(c.read(false)).toMatchObject({ pointing: false }); a = NOTHING; expect(c.read(false).shoot).toBe(false); // drawn while it was held: no shot
});
it('LT aims without firing, RT fires at once and keeps the trigger pulled, also with nothing in his hands', () => {
  let a: Held = NOTHING; const c = new Controls([{ read: () => a }]), aims = { ...NOTHING, aims: true, aim: { x: 1, y: 1 } };
  a = aims; expect(c.read(true)).toMatchObject({ pointing: true, pulling: false, shoot: false, strike: false }); a = { ...aims, pull: true }; expect(c.read()).toMatchObject({ pointing: true, pulling: true, shoot: true, aim: { x: 1, y: 1 } }); expect(c.read()).toMatchObject({ pointing: true, pulling: true, shoot: false });
  a = aims; expect(c.read()).toMatchObject({ pointing: true, pulling: false, shoot: false }); a = NOTHING; expect(c.read()).toMatchObject({ pointing: false, shoot: false });
  a = { ...NOTHING, pull: true }; expect(c.read()).toMatchObject({ shoot: true, pulling: true }); a = NOTHING; expect(c.read().shoot).toBe(false); c.read(); a = { ...NOTHING, pull: true }; expect(c.read(true)).toMatchObject({ strike: false, punching: false, shoot: true }); a = NOTHING; expect(c.read(true).shoot).toBe(false); c.read();
  a = { ...NOTHING, gun: true }; expect(c.read()).toMatchObject({ pointing: true, pulling: null, shoot: false }); a = NOTHING; expect(c.read().shoot, 'the one button that does both').toBe(true); c.read();
  a = { ...aims, gun: true }; expect(c.read().shoot).toBe(true); a = aims; expect(c.read().shoot).toBe(false);
});
it('Y punches and B kicks; with a gun in his hand it is put away first, and then the blow comes', () => {
  let a: Held = NOTHING; const c = new Controls([{ read: () => a }]);
  a = pad(0, 0, 3); expect(c.read(true, true, 0)).toMatchObject({ strike: true, punching: true, kick: false, unarm: false }); expect(c.read(true, true, 10)).toMatchObject({ strike: false, punching: true }); a = pad(0, 0, 1); expect(c.read(true, true, 20)).toMatchObject({ kick: true, kicking: true, punching: false, crouch: false }); a = NOTHING; c.read(true, true, 30);
  a = pad(0, 0, 3); expect(c.read(false, false, 100)).toMatchObject({ strike: false, unarm: true, shoot: false }); a = NOTHING; expect(c.read(false, false, 200)).toMatchObject({ strike: false, unarm: false }); expect(c.read(true, false, 400)).toMatchObject({ strike: true, kick: false }); expect(c.read(true, false, 410).strike).toBe(false);
  a = pad(0, 0, 1); c.read(false, false, 1000); a = NOTHING; c.read(false, false, 3000); expect(c.read(true, false, 3010).kick, 'too late').toBe(false);
});
it('A jumps; in a fight a quick tap is a parry, held it is a block, and with the stick up it still jumps', () => {
  let a: Held = NOTHING; const c = new Controls([{ read: () => a }]), A = pad(0, 0, 0), none = { jump: false, charge: false };
  a = A; expect(c.read(true, false, 0)).toMatchObject({ jump: true, charge: true, guard: false, parry: false }); expect(c.read(true, true, 50), 'the fight starts while it is held').toMatchObject({ jump: false, charge: true, guard: false }); a = NOTHING; expect(c.read(true, true, 90).parry).toBe(false);
  a = A; expect(c.read(true, true, 1000)).toMatchObject({ ...none, guard: true, parry: false }); a = NOTHING; expect(c.read(true, true, 1100)).toMatchObject({ ...none, guard: false, parry: true }); expect(c.read(true, true, 1110).parry).toBe(false);
  a = A; c.read(true, true, 2000); expect(c.read(true, true, 2600)).toMatchObject({ ...none, guard: true, parry: false }); expect(c.read(true, false, 2700), 'it is over: no jump from holding on').toMatchObject({ ...none, guard: true }); a = NOTHING; expect(c.read(true, true, 2800)).toMatchObject({ guard: false, parry: false });
  a = pad(0, -.9, 0); expect(c.read(true, true, 4000)).toMatchObject({ jump: true, guard: false }); a = NOTHING; c.read(true, true, 4050);
  a = A; c.read(true, true, 5000); a = pad(0, 0, 0, 3); expect(c.read(true, true, 5100)).toMatchObject({ burst: true, strike: true }); 
});
it('RS is the flip with free hands and the next gun with one in them', () => { let a: Held = NOTHING; const c = new Controls([{ read: () => a }]); a = pad(0, 0, 11); expect(c.read(true)).toMatchObject({ flip: true, swap: false }); a = NOTHING; c.read(true); a = pad(0, 0, 11); expect(c.read(false)).toMatchObject({ flip: false, swap: true }); });
it('LB dashes to the left and RB to the right, forward or back by the way he faces', () => { const press = (i: number, facing: number) => { const { forth, back } = byFacing(new Controls([{ read: () => pad(0, 0, i) }]).read(true), facing); return forth === back ? '' : forth ? 'forward' : 'back'; }; expect([press(4, 1), press(5, 1), press(4, -1), press(5, -1)]).toEqual(['back', 'forward', 'forward', 'back']); });
