/** What one device is holding right now. */
export interface Held {
  /** -1 (left) to 1 (right). 1 is a full walk. */
  move: number;
  /** 0 = walk, 1 = full run. */
  run: number;
  /** 0 = no, 1 = flat out: faster than a run. */
  sprint: number;
  crouch: boolean;
  /** Crouch by its button or key, not by pulling the stick down. */
  duck: boolean;
  jump: boolean;
  /** Pushing up, to climb a rope. */
  up: boolean;
  /** A key for up that jumps as well. */
  hop?: boolean;
  flip: boolean;
  /** Dash the way it faces, and away from it. */
  forth: boolean;
  back: boolean;
  /** The grappling hook: held to choose a target, let go to throw. `aim` = which way it points, y upwards, or null. */
  hook: boolean;
  /** The firearm: held to take aim, let go to fire. */
  gun: boolean; swap: boolean; stow: boolean; /** The next blade. */ blade: boolean;
  /** Take aim, for as long as it is held; the trigger then fires at once. With nothing in his hands the trigger strikes. */
  aims: boolean; pull: boolean;
  /** His fists and his feet, whatever he holds: a gun is put away for it. */
  punch: boolean; kick: boolean;
  /** The lowest of the four: a jump, and in a fight his guard, or a parry when it is only tapped. */ main: boolean;
  /** A flip or a dodge with free hands, the next gun with one in them. */ side: boolean;
  /** Knock a blow aside. */
  parry: boolean;
  /** The super move. */
  burst: boolean;
  /** The hand grenade: held to aim it, let go to throw. */
  nade: boolean; /** The blade in his hand, the same way. */ hurl: boolean; aim: { x: number; y: number } | null;
}
export interface Source { read(): Held }

export const NOTHING: Held = { move: 0, run: 0, sprint: 0, crouch: false, duck: false, jump: false, up: false, flip: false, forth: false, back: false, hook: false, parry: false, burst: false, gun: false, aims: false, pull: false, punch: false, kick: false, main: false, side: false, swap: false, stow: false, blade: false, nade: false, hurl: false, aim: null };

const DEAD = .18, WALK = .65;
/** Stick tilt to pace: a light push strolls, two thirds is a full walk, all the way is a run. */
export function pace(tilt: number): Pick<Held, 'move' | 'run'> {
  const t = Math.min(1, (Math.abs(tilt) - DEAD) / (.95 - DEAD)); // worn sticks never quite reach 1
  if (t <= 0) return { move: 0, run: 0 };
  return { move: Math.sign(tilt) * Math.min(1, .35 + .65 * t / WALK), run: Math.max(0, (t - WALK) / (1 - WALK)) };
}
/** Pulling the stick clearly down crouches. y is + downwards. */
export const crouches = (x: number, y: number) => y > .6 && y > Math.abs(x) * .8;
export const reachesUp = (x: number, y: number) => crouches(x, -y);
