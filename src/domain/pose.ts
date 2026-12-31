import type { Facing, Vec } from './math';

/** Parts of the body that can be asked to go somewhere. 0 = near side, 1 = far side. */
export type Handle = 'head' | 'chest' | 'pelvis' | 'hand0' | 'hand1' | 'foot0' | 'foot1';
export type Targets = Partial<Record<Handle, Vec>>;

/** Everything needed to draw the character, or to make physics follow it. Pairs are [near, far]. */
export interface Pose {
  facing: Facing;
  pelvis: Vec; tilt: number; spine: Vec[]; head: Vec; headAngle: number;
  hips: Vec[]; knees: Vec[]; ankles: Vec[]; soles: number[];
  shoulders: Vec[]; elbows: Vec[]; hands: Vec[];
  com: Vec; support: [number, number] | null;
  /** Set once something has come off. */
  torn?: Torn;
}
export interface Commands {
  /** -1 (left) to 1 (right), as a share of walking speed. */
  move: number;
  /** 0 = walk, 1 = full run, or anything between. */
  run: number;
  /** 0 = run, 1 = flat out. Goes beyond `run`. */
  sprint: number;
  crouch: boolean;
  /** Down on hands and knees, or flat under something low, while it is set. */
  crawl: boolean;
  /** True for one tick per press. */
  jump: boolean;
  /** True for one tick per press: a flip on open ground. */
  flip: boolean;
  /** A real backflip, also in a fight, where `flip` is a dodge. */
  over: boolean;
  /** Dash the way it faces, and away from it. Twice in a row goes further, or turns into a handspring. */
  forth: boolean;
  back: boolean;
  /** True for one tick: throw the grappling hook. */
  hook: boolean;
  /** Its button is held: he is choosing where to throw it. `aim` = which way he points, y upwards; null leaves the choice to him. */
  aiming: boolean; aim: Vec | null;
  /** True for one tick: fire. `pointing`: its button is held and he takes aim, the way `aim` says. */
  shoot: boolean; /** True for one tick: the gun away, he wants to use his fists. */ unarm: boolean; pointing: boolean; /** Whether the trigger is held while he aims; null: aiming and the trigger are one button. */ pulling: boolean | null;
  /** True for one tick: put this firearm away and take the next one. */
  swap: boolean;
  /** True for one tick: the next blade into his hands, and after the last one nothing. */
  blade: boolean;
  /** Put the firearm away, or take it out again. */
  stow: boolean;
  /** Bare hands: true for one tick, a punch or a kick; and held, his arms before his face. */
  strike: boolean; kick: boolean; shove: boolean; guard: boolean;
  /** The button of a punch or a kick is still held: he gathers strength for a big one. */
  punching: boolean; kicking: boolean;
  /** True for one tick: knock his blow aside with the arm. */
  parry: boolean;
  /** True for one tick: everything he has built up, in one move. */
  burst: boolean;
  /** True for one tick: throw the hand grenade. `tossing`: its button is held, he has it ready and `aim` says where to: a way and how hard, up to 1 long, or a place, further away than that, from his shoulders. */
  nade: boolean; tossing: boolean;
  /** Held: he draws back whatever blade he has and gathers strength; let go, he throws it, the way `aim` says or at whoever is near. */
  hurling: boolean;
  /** Up a rope, while held. */
  up: boolean;
  /** Jump button still held: the jump keeps charging and leaves when this turns false. */
  charge: boolean;
}
export const IDLE: Commands = { move: 0, run: 0, sprint: 0, crouch: false, crawl: false, jump: false, charge: false, flip: false, over: false, forth: false, back: false, hook: false, aiming: false, aim: null, shoot: false, unarm: false, pointing: false, pulling: null, swap: false, stow: false, blade: false, strike: false, kick: false, shove: false, guard: false, punching: false, kicking: false, parry: false, burst: false, nade: false, tossing: false, hurling: false, up: false };

/** A body in pieces, by the numbers of its parts. */
export interface Torn {
  /** Parts no longer joined to the hips: 0 = still on, otherwise the way the body faced when it lost them. */
  loose: readonly number[];
  /** Far end of every part: the next one may not be there any more. */
  ends: readonly Vec[];
  /** Broken joints: the part that came off, and where on the body and on the part. */
  breaks: { part: number; body: Vec; piece: Vec }[];
}
