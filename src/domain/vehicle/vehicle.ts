/** Things to ride: a bicycle, a motorcycle and a car. What they are, and what their driver asks of them. How they roll, jump and fall is up to the physics. */
import { clamp, lerp, RAD, rotate, smooth, wrap, type Facing, type Vec } from '../math';

export type VehicleName = 'Bicycle' | 'Motorcycle' | 'Car';
/** All places are measured from half way between the axles, forwards and up, m. */
export interface Spec {
  name: VehicleName; two: boolean;
  /** Half the distance between the axles, and the radius of the wheels. */
  half: number; r: number;
  /** Without a driver, kg; one wheel; and how high its weight lies, empty and with him on it. */
  mass: number; wheel: number; low: number; high: number;
  /** Suspension: how often it would swing in a second, and how soon that dies down. */
  hz: number; damp: number;
  /** With the stick alone, with Run and with Sprint, m/s; how hard it pulls and brakes, m/s². */
  speeds: readonly [number, number, number]; pull: number; brakes: number; /** Backwards, m/s. */ reverse: number;
  /** How fast it leaves the ground when he hops with it, m/s. 0: Jump is the hand brake. */
  hop: number;
  /** What it bumps into things with, besides its wheels. */
  hull: readonly (readonly Vec[])[]; /** From the middle to the very front. */ reach: number;
  /** The driver: his hips, how far he leans, his hands, and his feet; and standing up, how much further forward and up. */
  seat: Vec; lean: number; grip: Vec; pegs: readonly [Vec, Vec]; stands: Vec; tuck: number;
  /** Only the bicycle: where the pedals turn, how long the cranks are, turns of them for one of the wheels. */
  crank?: { at: Vec; long: number; gear: number };
  /** It throws him off when it loses so much speed at once, m/s. */
  holds: number;
}
const v = (x: number, y: number): Vec => ({ x, y });
export const BICYCLE: Spec = { name: 'Bicycle', two: true, half: .52, r: .34, mass: 14, wheel: 2, low: .25, high: .62, hz: 7, damp: .6, speeds: [5, 8, 11.5], pull: 3.6, brakes: 7, reverse: 0, hop: 3.3,
  hull: [[v(-.4, .02), v(.38, .02), v(.4, .5), v(-.3, .5)]], reach: .86, seat: v(-.27, .66), lean: 36 * RAD, grip: v(.36, .62), pegs: [v(0, 0), v(0, 0)], stands: v(.2, .1), tuck: 14 * RAD, crank: { at: v(-.08, -.05), long: .165, gear: .42 }, holds: 4.2 };
export const MOTORCYCLE: Spec = { name: 'Motorcycle', two: true, half: .71, r: .31, mass: 105, wheel: 9, low: .18, high: .42, hz: 2.9, damp: .42, speeds: [13, 20, 28], pull: 8.5, brakes: 11, reverse: 0, hop: 2.7,
  hull: [[v(-.45, -.07), v(.35, -.07), v(.42, .55), v(-.75, .52)]], reach: 1.02, seat: v(-.22, .66), lean: 22 * RAD, grip: v(.36, .74), pegs: [v(-.08, .02), v(-.08, .02)], stands: v(.13, .17), tuck: 26 * RAD, holds: 5.5 };
export const CAR: Spec = { name: 'Car', two: false, half: 1.16, r: .37, mass: 700, wheel: 26, low: .1, high: .14, hz: 2.3, damp: .45, speeds: [13, 20, 27], pull: 7.5, brakes: 11, reverse: 6, hop: 0,
  hull: [[v(-1.5, -.06), v(1.5, -.06), v(1.55, .22), v(.75, .42), v(-1.45, .42)], [v(-.95, .42), v(.62, .42), v(.2, 1.28), v(-.62, 1.28)]], reach: 1.57, seat: v(-.3, .2), lean: -13 * RAD, grip: v(.13, .56), pegs: [v(.52, .13), v(.47, .13)], stands: v(0, 0), tuck: 8 * RAD, holds: 8 };
export const SPECS: Record<VehicleName, Spec> = { Bicycle: BICYCLE, Motorcycle: MOTORCYCLE, Car: CAR };

/** Seconds to turn round on the spot. */
const TURNS = .34;
/** On his rear wheel: how steep a beginner and a master pull it up, rad, and from which angle on nobody can hold it. */
const REARS = [34 * RAD, 50 * RAD] as const, OVER = 82 * RAD;
/** How fast it turns over in the air when he throws his weight about, rad/s. */
const SPINS: Record<VehicleName, number> = { Bicycle: 5.6, Motorcycle: 5.2, Car: 2.4 };
/** Seconds off the ground from which on it counts as flying. */
const FLIES = .09;

/** What its driver wants of it in this moment. */
export interface Drive { /** The way the world runs, -1 to 1. */ move: number; run: number; sprint: number; /** Weight back, and forward. */ back: boolean; down: boolean; /** Pressed just now, and held. */ hop: boolean; brake: boolean; skill: number }

export class Vehicle {
  /** Between its axles; anticlockwise, rad; m/s; rad/s. */
  at: Vec; angle = 0; v: Vec = v(0, 0); w = 0;
  /** Its left and its right wheel: where, how far turned, touching the ground. */
  wheels = [0, 1].map(() => ({ at: v(0, 0), turn: 0, down: true }));
  /** Which way it points, and how far it has come round to it: 1 right, -1 left. */
  way: Facing; facing: number;
  driver: object | null = null;
  /** For the physics: how fast the wheels ought to turn it over the ground, m/s, + = right, with how much strength, m/s²; and rad/s² that turn the whole of it. */
  goal = 0; strength = 0; torque = 0; /** Only one wheel is braked: it slides. */ locked = false;
  /** Jumps up with this speed, once. */ hop = 0;
  /** The most speed it has lost all at once lately, m/s; and how hard it has just come down. */
  jolt: Vec = v(0, 0); landed = 0;
  /** Lying there on its roof: the physics sets it back on its wheels, for him to get on. */ rights = false;
  /** Seconds in the air, and since it last was. */
  air = 0; ground = 1;
  /** 0 to 1: how hard it is driven, for the sound; and whether it brakes. */
  gas = 0; braking = false; private rears = 0; /** Turned over by itself in this flight, rad: the flips he has done. */ turned = 0; flips = 0;
  /** The slope it stands on, rad, anticlockwise; or in the air, the one it is flying to. */
  slope = 0;
  readonly home: { x: number; way: Facing };
  constructor(readonly spec: Spec, x: number, way: Facing, ground: number) { this.home = { x, way }; this.way = this.facing = way; this.at = v(x, ground + spec.r); this.wheels.forEach((q, i) => { q.at = v(x + (i ? 1 : -1) * spec.half, ground + spec.r); }); }
  get flying() { return this.air > FLIES; }
  /** Over the ground, the way it points, m/s. */
  get speed() { return (this.v.x * Math.cos(this.angle) + this.v.y * Math.sin(this.angle)) * this.way; }
  get rearing() { return this.spec.two && !this.flying && this.wheels[this.way > 0 ? 0 : 1].down && !this.wheels[this.way > 0 ? 1 : 0].down && this.nose > .15; }
  /** How far its nose points up from the ground, rad. */
  get nose() { return wrap(this.angle - this.slope) * this.way; }
  /** On its roof, or on its side. */
  get upset() { return Math.cos(this.angle) < .35; }
  /** A place on it, in the world. */
  spot(p: Vec): Vec { const q = rotate(p.x * this.facing, p.y, this.angle); return v(this.at.x + q.x, this.at.y + q.y); }
  /** Does the way from a to b meet it, and how far along, 0 to 1? */
  met(a: Vec, b: Vec): number | null {
    const { half, r, two } = this.spec, c = Math.cos(this.angle), s = Math.sin(this.angle); if (Math.min(a.x, b.x) > this.at.x + 3 || Math.max(a.x, b.x) < this.at.x - 3) return null;
    for (let k = 0; k <= 16; k++) { const x = a.x + (b.x - a.x) * k / 16 - this.at.x, y = a.y + (b.y - a.y) * k / 16 - this.at.y, u = x * c + y * s, w = y * c - x * s; if (Math.abs(u) < half + r && w > -r && w < (two ? .6 : .45)) return k / 16; }
    return null;
  }
  /** The pedals of the bicycle: turned so far, rad, and where the near one and the far one are, measured from its middle. */
  crank = .4;
  pedal(i: number): Vec { const { at, long } = this.spec.crank!, a = this.crank + i * Math.PI; return v(at.x + Math.cos(a) * long, at.y - Math.sin(a) * long); }
  private turning = 0;
  get turns() { return this.turning > 0; }
  /** Round to the other side, on the spot. */
  turnRound() { if (this.turning <= 0) { this.turning = TURNS; this.way = this.way > 0 ? -1 : 1; } }
  /** Nobody drives it: it rolls until it stands. */
  idle(dt: number) { this.alone += dt; this.swing(dt); this.goal = 0; this.strength = this.spec.two ? .6 : 1.2; this.torque = 0; this.gas = Math.max(0, this.gas - dt * 3); this.braking = this.locked = false; this.hop = this.rears = 0; }
  private swing(dt: number) { this.turning = Math.max(0, this.turning - dt); const t = 1 - this.turning / TURNS; this.facing = this.turning ? -this.way * Math.cos(Math.PI * smooth(t)) : this.way; }
  /** Seconds since its driver left it. */
  alone = 9;
  drive(dt: number, d: Drive) {
    this.alone = 0;
    this.swing(dt); const { spec, way, speed } = this, s = d.move * way, on = !this.flying; this.hop = 0; this.locked = false; this.braking = false;
    const most = lerp(lerp(spec.speeds[0], spec.speeds[1], d.run), spec.speeds[2], d.sprint); let gas = 0;
    if (s > .05 && !this.turning) { this.goal = most * Math.min(1, s) * way; gas = clamp((most * Math.min(1, s) - speed) / 2.5, .12, 1); this.strength = speed > most * s ? 1.5 : spec.pull * lerp(1, .45, clamp(speed / spec.speeds[2], 0, 1)) * lerp(.75, 1, Math.max(d.run, d.sprint)); }
    else if (s < -.05 && speed > .7) { this.goal = 0; this.strength = spec.brakes * -s; this.braking = true; }
    else if (s < -.05 && spec.two) { if (on) this.turnRound(); this.goal = 0; this.strength = spec.brakes; }
    else if (s < -.05) { this.goal = spec.reverse * s * way; this.strength = spec.pull * .7; gas = .5; }
    else { this.goal = 0; this.strength = Math.abs(speed) < .6 ? spec.brakes * .6 : this.turning ? spec.brakes : .9; }
    if (d.brake && !spec.hop) { this.locked = this.braking = true; this.goal = 0; this.strength = spec.brakes * 1.3; gas = 0; }
    if (d.hop && spec.hop && on && !this.turning) this.hop = spec.hop * lerp(.85, 1.1, d.skill);
    this.gas += (gas - this.gas) * Math.min(1, dt * 9); this.balance(dt, d, s);
  }
  /** What he does with his weight. In the air it turns the whole of it over; on the ground it lifts the front wheel, or keeps it down. */
  private balance(dt: number, d: Drive, s: number) {
    const { spec, way, w, skill } = { ...this, skill: d.skill, spec: this.spec }; const nose = this.nose, spin = w * way; this.torque = 0;
    if (this.flying) {
      this.rears = 0; this.turned += spin * dt; const throws = d.back ? 1 : d.down ? -1 : s < -.3 ? -s : 0; // the stick pushed on is only the gas
      if (throws) this.torque = clamp((SPINS[spec.name] * lerp(.7, 1, skill) * throws - spin) * 9, -34, 34) * way;
      else { const to = lerp(.25, 1, skill); this.torque = clamp(-nose * 16 * to - spin * 6 * to, -30, 30) * way; } // he brings it down on both wheels, the better the more he has learnt
      return;
    }
    if (Math.abs(this.turned) > 4.6) this.flips++; this.turned = 0;
    if (!spec.two) return;
    const rear = this.wheels[way > 0 ? 0 : 1].down, front = this.wheels[way > 0 ? 1 : 0].down;
    if (d.back && this.speed > 1.5 && rear) { // up on the rear wheel: a beginner cannot hold it for long, it goes on up and over
      this.rears += dt; const up = lerp(...REARS, skill), slips = Math.max(0, this.rears - lerp(.9, 7, skill)) * .8;
      const to = Math.min(up + slips, 2);
      this.torque = nose > OVER ? 0 : clamp((to - nose) * 60 - spin * 13, -40, 40) * way; if (this.goal) this.strength *= clamp(1 - (nose + spin * .12 - to + .12) * 3, 0, 1); return; // near the balance he eases off the gas, or the engine pulls it over
    }
    this.rears = 0;
    if (!front && nose > .02 || !rear && nose < -.02) this.torque = clamp(-nose * 55 - spin * 9, -38, 38) * way; // back down on both
    else if (d.down) this.torque = -4 * way;
  }
}
