/**
 * The "brain": decides the pose the character wants. Pure simulation, no physics engine, no drawing.
 *
 * Each tick:
 *   1. travel      how fast the body wants to go (commands, or being pulled by a handle)
 *   2. feet        planted feet stay locked; the gait or loss of balance starts steps
 *   3. planTrunk   pelvis and spine search for a pose that satisfies hands, balance and leg reach
 *   4. moveTrunk   springs chase that pose, which gives the body weight
 *   5. limbs       legs, arms and head are solved on top
 */
import type { Press } from '../combat/style';
import { Fists, type Rival } from './fists';
import { BLADES, type Blade, type Grip } from '../combat/blades';
import { FISTS } from '../combat/style';
import { LASER, SCOPE } from './attachments';
import { ARM, LEG, SIZE, STAND } from '../anatomy';
import { clamp, lerp, mix, RAD, smooth, Spring, wrap, type Facing, type Vec } from '../math';
import { IDLE, type Commands, type Handle, type Pose, type Targets } from '../pose';
import { railOf, type LadderSpec } from '../ladder';
import type { Rope } from '../rope';
import { RUN } from '../style/run';
import { SCURRY, SNEAK } from '../style/crouch';
import { SPRINT } from '../style/sprint';
import { blended, sample, stridePhase, type Style } from '../style/style';
import { WALK } from '../style/walk';
import { firmness, type Soft, Decks, atEnd, spanAt, edgeAhead, edgeAt, obstacleAhead, slopeOf, STAIR, wallAhead, type Ground, type LowGap, type Obstacle, type Panel, type Sill, type Slab, type Ring } from '../terrain';
import { arc, gapAhead, mark, strideTo, type Gap } from './leap';
import { airArm, airLean, fallTime, type Flight } from './air';
import { Plunge } from './plunge';
import { Crawl } from './crawl';
import { Hop } from './hop';
import { Feet } from './feet';
import type { Frame } from './frame';
import { Limbs } from './limbs';
import { DOWN, TumbleUnder } from './tumble-under';
import { WallRun } from './wallrun';
import { Dash, type Burst } from './dash';
import { Dismount, Flip, flipLanding, openFlip, Tumble } from './flip';
import { GetUp } from './getup';
import { Handspring, SPRING_ROOM } from './handspring';
import { clamber, CRAWL_ROOM, freehang, haulUp, lower, runUp, RUN_ROOM, swingUp } from './climbs';
import { climb, scale, stair, vault, vaultLanding, type Move } from './moves';
import { Roll, type Manner } from './roll';
import { Rungs } from './rungs';
import { Swing } from './swing';
import { drags, swoops, pulledTo, pullsTo, type Anchor, sees } from './aim';
import { Cling } from './cling';
import { Tow } from './tow';
import { Line, WEAR } from './line';
import { Glide } from './glide';
import { bend, blend, build, moved, shapeOf, type Shape } from './figure';
import { Creep, LIES } from './creep';
import { Grapple } from './grapple';
import { Zip } from './zip';
import { Ride } from '../vehicle/ride';
import type { Vehicle } from '../vehicle/vehicle';
import { Heavy, STANDS as BEHIND } from './heavy';
import { aimedAt, lob, Toss } from './toss';
import { Hurl, PULL, type Stance } from './hurl';
import { Gun, AK47, BARREL, CARBINE, PISTOL, RPG, SHOTGUN } from './gun';
import { Hang } from './hang';
import { Drift, type Drifter } from './drift';
import { airAt, type Air } from '../zone/thing';
import { Swim } from './swim';
import { Water, type Pool } from '../water';
import { bendSpine, leaned, centreOfMass, chestLean, shoulderOf, spinePoints, spread, type Trunk } from './trunk';

/** The spring that carries the walking hips, and how many seconds late it follows. */
const HIP_HZ = 5, HIP_LAG = .85 / (Math.PI * HIP_HZ);
/** How hard the hips may brake a descent, m/s². Lower starts sinking earlier. */
const SINK = 6;
/** The same in a run, where the body is nearly in free fall between steps. */
const FALL = 9;
/** Share of the full leg length used when a leg carries the walking body: nearly straight, never locked. */
const STRAIGHT = .996;

/** Share of the sprint's forward lean that shows in a full run. The arms and legs take all of the style. */
const RUN_LEAN = .42;
/** The hips in a run: how far they rise and fall about their middle, and how far that is below standing. Lowest over the bent leg, highest in the air. */
const BOUNCE = .065, BOUNCE_SPRINT = .03, RIDE = .045;
/** Part of a sprinting stride a foot spends on the ground: a little less than drawn, for real flight in between. */
const SPRINT_DUTY = .33;
/** Pull of gravity in a jump, m/s². */
const GRAVITY = 10.5;
/** Seconds the jump button must be held for a full charge, after a first moment that is just a tap. */
const CHARGE = .9, TAP = .12;
/** Share of the highest jump that a tap gives, and how much a full charge adds to the speed. */
const LEAST = .32, THRUST = .35;
/** Landing speeds, m/s: from HARD on the legs alone cannot absorb it; moving at least ROLLING, the body rolls out of it. */
const HARD = 4.4, ROLLING = 2;
/**
 * How much there is to take up on landing: speed downwards, and forwards with this share. From ROLL_OUT on it takes a roll;
 * less than that, after a leap over a gap, goes into the legs and a hand on the ground.
 */
const FORWARD = .7, ROLL_OUT = 6.15, HAND_DOWN = 4.9;
/** Jump control it takes to do a flip of any kind, and how much landing it takes on its feet after one off a rope, with none and with full control. */
const SKILLED = .4, STICK = [6.5, 9.5];
/** A dash each way and the push after a second press, in metres, seconds and 1/s. A second press counts for this long. */
/** So many quick steps back he has. Only when the last one is gone do they come back: first nothing happens for a while, then one after the other, each in so long, s. Using one meanwhile starts that wait again. */ export const STEPS_BACK = 4, STEPS_REST = 20, STEP_BACK = 5;
/** Seconds to get past somebody. */ const PASSES = .32;
const /** Into somebody he has caught in a combination, for the next one. */ THROUGH: Burst = { far: 1, gather: .05, fade: 11, time: .26 }, FORTH: Burst = { far: 2.4, gather: .14, fade: 10.5, time: .45 }, /** After somebody he has sent flying, however far that is. */ CHASE: Burst = { far: 9, gather: .09, fade: 5, time: .4 }, BACK: Burst = { far: 1.8, gather: .05, fade: 11, time: .32 };
const ON: Burst = { far: 3.6, gather: .06, fade: 7, time: .48 }, AWAY: Burst = { far: 1.6, gather: .04, fade: 11, time: .3 }, DOUBLE = .4;
/** Holding the button of the hook longer than this is aiming, s. */
/** From this mastery on he keeps his feet, however far the hook drags him. */
const SURE = .5;
/** With all the tension on the line: how many times faster it pulls, and the mastery that takes. And how long he waits before it pulls him anyway, s. */
/** What pulls on the hook, as a share of the hardest he can: his weight without any tension, and slinging him on in flight. */
const LIGHT = .3, SLINGS = .6;
const FIERCE = 2, NEEDS = .75, WAITS = 5;
/** So far a hook comes out before it gives way, m. */
const LOOSE = .09;
const CHOOSE = .16;
/** Somebody can be caught with the hook from this near to this far away, m; and in a fight he has to wait so long until he throws it again, s. */
const SNARES = { near: 1.05, far: 6.5, again: 8 };
/** Ready to throw the hook and go with it. */
const READY: Shape = { tilt: 13, rel: [7, 6, 5], head: -26, thigh: [57, -8], knee: [46, 24], foot: [0, 0], arm: [70, 62], elbow: [16, 26] };
/** Leaning back with all his weight on the line. */
/** How far the chest leans forward behind a gun, rad. */
const LEANS = 5 * RAD;
/** And how far his knees give there, as a share of a crouch. */
/** Shuffling in a fight: m/s, and with the run button. */
const STRAFE = [1.5, 2.3];
const SQUATS = .22, /** Lower still with his fists up. */ FIGHTS = .42;
/** Walking backwards behind it, and as fast as he can, m/s. */
const BACKS = [1.05, 1.9]; /** Within so many m of somebody he fights he keeps his eyes on him. */
const FACES = 3.6; /** After a quick step back for a moment much further, s, m: he can step back again and again without turning round. */ const EYES = { secs: 2.4, far: 13 };
/** The fastest he goes forward while he aims, m/s: a fast walk, and for a master a slow run; and the mastery from which on he begins to run. */
const AIMS = [2, 2.8], RUNS_AIMING = .8, BACKS_RUN = 2.5;
const BRACED: Shape = { tilt: -24, rel: [6, 7, 8], head: 6, thigh: [46, 34], knee: [30, 88], foot: [0, 0], arm: [84, 78], elbow: [12, 24] };
/** Speed of the slide at which the roll takes over, and which it starts with, m/s. */
const OUT = 5.2;
/** Flying into something upright faster than this is a crash: no pose can catch it. */
const CRASH = 2.4;
/** Highest obstacle that is climbed with the hands, and highest one that is taken at a run. */
const CLIMB_MAX = 1.5, VAULT_MAX = 1.25;
/** How high an edge the hands reach by jumping up to it, and by running up the wall. Anything above is a wall. */
/** Height it needs standing, crouched and rolled up. */
const TALL = 1.85, SNEAKS = 1.45, ROLLS = .75;
const bones = (p: Pose) => [p.pelvis, p.head, ...p.knees, ...p.ankles];
const JUMP_REACH = 2.4, RUN_REACH = 3.2;
/** With one arm: how much lower it reaches, how much more effort a climb is, and its pace on a ladder and on a steep slope. */
const SHORTER = .4, LABOUR = 1.45, ONE_HANDED = .5, ONE_HOLD = .65;
/** Widest obstacle that is taken at a run. */
const WIDEST = 1.6, LONGEST_VAULT = 2.9;
/** Running at an obstacle, seconds away from it: up to here a vault, up to here a backflip. */
const VAULT_TIME = .4, FLIP_TIME = .9;
/** How close the middle of the body gets to a wall, standing and flying. */
const ROOM = .46, REACH = .3;
/** Speed that full jump control adds to what can be caught on a wall, and from how far the legs reach for it. */
const MASTERY = 7, BRACE = .72;
/** Share of the ground's angle the body leans into a climb, and back on the way down: more when running, to hold back the extra speed. */
const LEAN_UP = 1.05, LEAN_DOWN = .85, LEAN_DOWN_RUN = 1.5;
/** The most a hill can add to the lean, approached gently. */
const MOST_UP = 38 * RAD, MOST_DOWN = 34 * RAD;
/** Speed lost per unit of slope: climbing is hard work, going down only needs some care. */
const TOIL = 1.5, CARE = .35;
/** On hands and feet he is this much quicker than walking up would be. */
const QUICK = 1.5;

/**
 * What a person can climb, as rise over run. Trained mountain runners lose their balance above 40 degrees without hands;
 * scrambling on hands and feet ends at about 60, beyond which it takes real rock climbing.
 */
const HOLD = Math.tan(40 * RAD), LIMIT = Math.tan(60 * RAD);
/** Hips above the ground with both legs folded, m. */
const FOLDED = .6;
/** Climbing, a run turns into a walk between these two slopes: running up steep ground costs more than walking. */
const HIKE = Math.tan(22 * RAD), HIKE_FULL = Math.tan(33 * RAD);
/** Is the ground here stairs (1) or smooth (0)? Between points 10 cm apart it rises evenly on a slope, and all at once at a step. */
function steps(ground: Ground, x: number) {
  const y = Array.from({ length: 9 }, (_, i) => ground(x + (i - 4) * .1)), mean = (y[8] - y[0]) / 8;
  let most = 0; for (let i = 0; i < 8; i++) most = Math.max(most, Math.abs(y[i + 1] - y[i] - mean));
  return clamp((most - .035) / .04, 0, 1);
}
/** From a walk (0) to a jog (1), by effort. */
const jogs = (drive: number, walk: number) => clamp((drive / walk - 1.05) / .25, 0, 1);
/** Crouched: share of the walking and of the running speed; hips lower still on one knee, m; and seconds a burst out of the crouch lasts. */
const CREEP = .6, CREEP_RUN = .72, KNEEL = .21, BURST = .5;
/** How far below the limit the hands and feet start to give way. */
const GIVE = .1;
/** Friction of sliding feet on too steep ground, and with the heels dug in where they can hold again. */
const SLIP = .35, HEELS = .9;
/** Hip height above the ground in a slide. */
const LOW = .74;

/** Running faster than this, a jump becomes a leap from one foot. */
const LEAP = 1.9;
/** Running along a wall: least speed, seconds the grip lasts for a beginner and a master, and the speed upwards of the kick off it. */
const RUNS_ALONG = 2.4, GRIP = [.8, 1.7], KICK = 4.7;
/** How much faster than on the ground it goes along the wall. */
const QUICKER = 1.3;
/** Length of arm that catches an edge, and the hips above it, on reaching the wall, for that to work: any lower is out of reach, any higher and the feet get there. */
/** Crouch on a rope for less than this lets go, for longer slides down. */
const QUICK_TAP = .2;
/** Speed on a ladder with none and with full mastery, m/s, and how much more with the run or sprint button. How near its rungs it has to be, and how long it takes pushing against them. */
const LADDER = [1.4, 2.3], HURRY = 1.4, NEAR = .85, PUSHING = .2;
/** From the hips to the top of the head. */
const OVERHEAD = .84;
const HOLDS = .6, LOWEST_HOLD = -1.22, HIGHEST_HOLD = .6;
/** Seconds before an edge at which jump means leaping over to the next platform, and the highest such a leap goes as a share of the highest jump. */
const GAP_TIME = .75, GAP_RISE = .67;

/** Charge from which a running jump goes feet first instead of hurdling; also when it stays up for FLOAT seconds, over a drop. */
const FEET = .12, FLOAT = .85;
/** Charge from which it goes headlong into a roll, if it also gets this high, m, and there is this much to take up on landing, m/s. */
/** From the front foot to the back one after a kick, and what he leaves between himself and the other one, m. */
/** A dash after somebody ends so far before him, m. */
const SHORT = .85, /** And one towards somebody on his feet goes on until it reaches him, from so far, m. */ REACHES = 3.8;
const STRIDE = .62, ROOM_LEFT = .9;
/** The super move takes him to him: up to so near, m, how fast at most and how soon, m/s and m/s². */
const RUSH = { /** Not from further away than this, m: it would only be lost. */ from: 3.5, /** Nearer or further than this the last kick is no backflip, m. */ near: .7, far: 1.12, to: 1.05, fast: 11, gains: 90 };
/** From what speed on he slides when a blow lands on his guard, m/s, and how fast the ground stops him, m/s². */
const SKIDS = 1.9, STOPS = 6;
/** How fast he goes forward as he kicks, m/s. */
const DRIVEN = 1.5;
const HEADLONG = .6, HIGH = .9, PLUNGE = 5.2;
/** Jumping down at least this far, m, the body stretches out; stepping off, a landing faster than this, m/s, takes a hand. */
const DEEP = .8, STEEP = 6;
/** Falling for longer than this, s, after stepping off an edge, the arms fly up. Back on the ground it moves on once this little is left to absorb. */
const FALLING = .72, FALL_TIME = .55, SETTLED = .55;

/** Water deeper than this it swims in, and shallower than this it stands up again. */
const AFLOAT = 1.35, STANDS = 1.2;

/** Force of a blast that one handspring uses up. */
const SPEND = .22;

/** The pose the trunk is heading for. */
interface Plan { bounce: number; trunk: Trunk; offset: Vec; baseY: number; footing: number; lean: number; crouch: number }

/** So far off he still throws at somebody, m; and dragged so near to somebody's direction, he means him, rad. */
const SEES = 22, SNAPS = 12 * RAD; /** How much of the way somebody goes meanwhile he allows for: not all, for they stop. */ const LEADS = .65;

export class Body {
  input: Commands = { ...IDLE };
  targets: Targets = {};
  /** 1 = normal. Higher is heavier: slower to start, slower to settle. */
  heavy = 1;
  walkSpeed = 1.45;
  runSpeed = 3.6;
  sprintSpeed = 6;
  /** Strength of the measured style, 0 = purely procedural. */
  style = 1;
  /** How quickly it starts, stops and turns. 1 = like a real person. */
  agility = 1;
  /** How far a fully charged jump lifts the hips above standing, m. */
  jumpHeight = 1.5;

  facing: Facing = 1;
  x = 0;
  vx = 0;
  grounded = true;
  /** Speed at which the body just flew into a wall, with its direction. 0 = it did not. */
  crash = 0;
  /** Where it just met a wall in flight, crashing or landing on it, and at what speed, with its direction. */
  struck: { at: Vec; v: number } | null = null;
  /** Limbs that have come off, or a part of them: near and far leg, near and far arm. */
  readonly missing = [false, false, false, false];
  /** The one leg it has left could not hold the landing: it falls. */
  buckled = false;
  /** Speed at which it just came down in the middle of a flip, on whatever was lowest. */
  spilled = 0;
  private limp: Hop | Crawl | null = null;
  /** Speed at which it just came down on the ground, m/s. 0 = it did not. */
  landed = 0;
  /** Mastery of movement, 0 to 1: the more, the faster it can fly at a wall and still land on it, and the bigger the blast it can ride out. */
  control = 0;
  /** 0 = in control, 1 = legs only just keeping up. Fades by itself. */
  stun = 0;
  pose!: Pose;

  /** Where each requested part is heading right now: chases the request at a human speed. */
  private reach: Targets = {};
  private footwork: Feet;
  private limbs = new Limbs();
  private time = 0;
  private height: Spring;
  private floor: Spring;
  private offX = new Spring();
  private tilt = new Spring();
  private rel = [new Spring(), new Spring(), new Spring()];
  private twist = new Spring();
  private gaze = new Spring();
  private crouch = new Spring(); private duck = new Spring(); private kneel = new Spring();
  /** Seconds left of a burst out of the crouch, how strong it is, and whether sprint was already held. */
  private burst = 0; private bursting = 0; private sprintHeld = false; private defied = false;
  private lean = new Spring();
  private grade = new Spring(); private uneven = new Spring();
  private climb = new Spring();
  private hand = [0, 1].map(() => ({ x: new Spring(), y: new Spring() }));
  /** What each hand holds on to in a climb, and how far it is through reaching for it (1 = holding). */
  private holds: { x: number; from: Vec; t: number }[] = [];
  private pull = 0;
  /** Seconds spent sliding, or -1. */
  private slideT = -1;
  /** Seconds of a slide spent on ground that would hold. */
  private firm = 0;
  private skid = new Spring();
  private scramble = new Spring();
  private jumpT = -1;
  /** Seconds since the button was let go and the body waits for a foot to push with. */
  private letGo = 0;
  private roll: Roll | null = null;
  /** Climbing over an edge. */
  private move: Move | null = null;
  private turn_: Flip | Dismount | Plunge | Handspring | Dash | GetUp | TumbleUnder | Tow | null = null;
  /** Force of a blast still in the body, 1 = a grenade right beside it. Each handspring away from it burns some off, until none is left. */
  carried = 0;
  private blastX = 0;
  /** Jump was pressed on the way to an obstacle: climb it on getting there. */
  private climbAsk = false;
  /** Crouch pressed while running asks for a roll; the wish is kept for a moment. */
  private rollAsk = 0;
  /** Seconds left in which a pressed flip still counts. */
  private flipAsk = 0; /** It has to be backwards, however fast he is. */ private backwards = false;
  /** Out of the slide it goes on into a roll. */
  private onward = false;
  /** The dash button pressed last, how long ago, and whether twice; `ask` is how long it still counts. */
  private tap = { way: 0, t: 9, twice: false, ask: 0 };
  /** Seconds until each dash can be used again, and how long that takes. */
  readonly waits = { back: 0, /** In a fight the hook too. */ hook: 0 };
  /** One button alone: each move as the distance asks for it. Otherwise as it is written down. */ adapts = false;
  /** Quick steps back he still has. */ stepsBack = STEPS_BACK; /** They are coming back, until he has them all; and how far the next one is, 0 to 1. */ private refills = false; stepNext = 0; /** Before that goes on, s. */ private resting = 0; private justBack = -9;
  private rollLoss = 0;
  private ducking = false;
  /** Landed on a wall: where it is, which way, and for how long. */
  private perch: { wall: number; way: Facing; t: number } | null = null;
  /** The leg that comes up first out of a roll, or -1. */
  private rising = -1;
  /** What is left of a landing hard enough to put a hand down, 0 to 1. */
  private slam = 0;
  /** The gap it is running up to, to leap over. */
  private gap: Gap | null = null;
  /** A hand put down on landing to take up speed: which one, and where. */
  private touch: { hand: number; x: number } | null = null;
  /** Where the hips were in the wave of the run, if they were in it. */
  private bounced: number | null = null;
  /** How far the body has folded down onto that hand, 0 to 1. */
  private folded = new Spring(0);
  /** Just landed from such a leap: the arms stay out for balance, fading. */
  private spread = 0;
  /** The far side of the gap it is flying over: something to hold on to if it falls short. */
  private ledge: Gap | null = null;
  /** How far each hand has turned from flying along with the body to that edge. */
  private aiming = [0, 0];
  /** Hanging on a rope. */
  private swing: Swing | null = null;
  /** On a ladder; the one it just left, until when; and how long it has been walking against one. */
  private rungs: Rungs | null = null;
  private offLadder = 0; private pushing = 0;
  /** The rope it just let go of, and how long until it can be caught again. */
  private left: { rope: Rope; t: number } | null = null;
  /** In the air, in a jump with poses of its own. */
  private get leaping() { return !this.grounded && !!this.flight.how && !this.holding; }
  /** What the arms do in a hard landing: one hand down, both, or held out in front. */
  private catch: 'hand' | 'hands' | 'arms' = 'hand';
  private flight: Flight = { since: 0, left: 1, lead: -1 };
  /** What is left of a landing to absorb, 0 to 1. */
  private absorb = 0;
  /** Down from a height, both feet stay where they landed until the legs have taken it up. */
  private settling = false;
  /** Seconds left in which a jump press still counts, so pressing just before landing works. */
  private jumpAsk = 0;
  private lastVx = 0;
  private behindT = 0;

  private decks: Decks; private ground: Ground;

  constructor(base: Ground, x = 0, private ropes: Rope[] = [], slabs: readonly Slab[] = [], private ladders: readonly LadderSpec[] = [], gaps: readonly LowGap[] = [], private panels: readonly Panel[] = [], private sills: readonly Sill[] = [], pools: readonly Pool[] = [], rings: readonly Ring[] = []) {
    this.hook = new Grapple(rings);
    this.waters = pools.map(p => new Water(p));
    this.decks = new Decks(base, slabs, gaps); const ground = this.ground = this.decks.ground;
    this.x = x;
    this.floor = new Spring(ground(x));
    this.height = new Spring(ground(x) + STAND);
    this.footwork = new Feet(ground, x);
    this.hand.forEach(h => { h.x.x = x; h.y.x = this.height.x + .45 - .55; });
    this.step(1 / 120);
  }

  get feet() { return this.footwork.list; }
  /** Metres the platform it stands on is above the ground. */
  get raised() { return this.decks.raised(this.x); }
  /** Losing grip on ground too steep to stand on. */
  get sliding() { return this.slideT >= 0; }
  /** How far the hips are above standing height. */
  get lift() { return this.grounded && !this.move && !this.turn_ && !this.rungs ? 0 : Math.max(0, this.height.x - this.ground(this.x) - STAND); }
  /** Holding on to a wall. */
  get perched() { return this.perch !== null; }
  /** Climbing onto something with hands and feet. */
  get climbing() { return this.move !== null || this.rungs !== null; }
  /** Going up or down a ladder. */
  get laddering() { return this.rungs !== null; }
  get flipping() { return this.turn_ !== null && !this.dashing && !this.gettingUp && !this.tumbling; }
  get gettingUp() { return this.turn_ instanceof GetUp; }
  get dashing() { return this.turn_ instanceof Dash || this.towed; }
  /** Dragged over the ground by the hook. */
  get towed() { return this.turn_ instanceof Tow; }
  /** Feet sliding over the ground, in a dash or down a slope: the one behind, which leaves the trail. */
  get dragging(): Vec | null {
    if (!this.dashing && !(this.sliding && this.grounded) && Math.abs(this.pushed) < .8) return null;
    const [a, b] = this.pose.ankles, back = (a.x - b.x) * this.vx < 0 ? a : b; return { x: back.x, y: back.y - SIZE.foot.height };
  }
  /** So fast that it leaves shadows behind. */
  get streaking() { return this.glide !== null && (this.glide.speed > 15 || this.glide.looping) || !!this.roll?.streaking || this.turn_ instanceof Handspring || ((this.turn_ instanceof Dash || this.turn_ instanceof Tow) && this.turn_.streaking); }
  /** In a handspring, or about to go into one. */
  get recovering() { return this.carried > 0 || this.turn_ instanceof Handspring; }
  /** Enough control for flips. */
  private get skilled() { return this.control >= SKILLED - 1e-6; }
  /** Holding on to a rope. */
  get hanging() { return this.swing !== null; }
  /** Hanging by the hands from an edge or a ledge. */
  get clinging() { return this.zip !== null || this.cling !== null || this.hang !== null; }
  private hang: Hang | null = null; /** Climbing down to hang there. */ private lowering = false; /** Seconds until it takes hold of an edge again. */ private offEdge = 0;
  // ---------- water ----------
  readonly waters: Water[];
  private swim: Swim | null = null; /** Seconds it has been pushing against the edge of the water, to get out. */ private outward = 0;
  get swimming() { return this.swim !== null; }
  /** Under water with the whole body. */
  get submerged() { return !!this.swim?.under; }
  /** Strokes of the arms so far. */
  get strokes() { return this.swim?.strokes ?? 0; }
  /** The water over x, if there is any. */
  waterAt(x: number) { return this.waters.find(w => w.over(x) && w.pool.y > this.ground(x)) ?? null; }
  /** How deep it stands in the water, m. */
  get wading() { const w = !this.swim && this.grounded ? this.waterAt(this.x) : null; return w ? clamp(w.pool.y - this.ground(this.x), 0, STAND) : 0; }
  /** What a fall ends on: the ground, or in deep water a little below its surface. */
  private sea(x: number) { const w = this.waterAt(x), g = this.ground(x); return w && w.pool.y - g > AFLOAT ? w.pool.y - STAND : g; }
  /** Deep enough here to swim, and in up to the waist? */
  private before: Vec = { x: 0, y: 0 };
  private getWet(dt: number) {
    const w = this.pose && this.waterAt(this.x), p = this.pose; if (!w || w.pool.y - this.ground(this.x) < AFLOAT || p.pelvis.y > w.top(this.x) - (p.head.y < p.pelvis.y ? -.05 : .3) || this.move && !this.lowering) return;
    this.float(p, this.turn_ || this.roll ? { x: (p.com.x - this.before.x) / dt, y: (p.com.y - this.before.y) / dt } : { x: this.vx, y: this.height.v });
  }
  // ---------- without weight ----------
  /** Where nothing has any weight, and what he tells the rigid bodies there. */
  airs: readonly Air[] = []; drifter: Drifter | null = null; private adrift: Drift | null = null;
  get drifting() { return this.adrift !== null; }
  /** His line, and what it would get. */
  get tether() { return this.adrift?.line ?? null; } get sighted() { return this.adrift?.sight ?? null; }
  /** Holding on to something out there. */
  get landed_() { return !!this.adrift?.stands; }
  private liftOff(dt: number) {
    if (!this.drifter || !this.airs.length || !this.pose || !airAt(this.airs, this.x)) return; const p = this.pose, turns = this.turn_ || this.roll, v = turns ? { x: (p.com.x - this.before.x) / dt, y: (p.com.y - this.before.y) / dt } : { x: this.vx, y: this.height.v };
    if (this.grounded) v.y = Math.max(v.y, .5); const l = Math.hypot(v.x, v.y); if (l > 8) { v.x *= 8 / l; v.y *= 8 / l; }
    this.cast(); this.hook.stow(); this.hookAsk = 0; this.fists.stop(); this.adrift = new Drift(p, v, this.facing, this.drifter);
  }
  private driftOn(on: Drift, dt: number) {
    const { input } = this, air = airAt(this.airs, this.drifter!.at.x), p = this.pose = on.step(dt, { x: clamp(input.move, -1, 1), y: input.up ? 1 : input.crouch ? -1 : 0, jump: input.jump, hook: input.hook, aims: input.aiming, aim: input.aim, punch: input.strike, kick: input.kick, arms: [!this.missing[2], !this.missing[3]], skill: this.control }, this.ground, air);
    input.jump = input.hook = input.strike = input.kick = input.flip = input.forth = input.back = false; this.jumpAsk = this.rollAsk = this.flipAsk = this.tap.ask = 0; this.stun = Math.max(0, this.stun - dt * 1.3);
    if (on.f !== this.facing) this.flip();
    this.x = p.pelvis.x; this.vx = this.lastVx = on.v.x; this.height.x = p.pelvis.y; this.height.v = on.v.y; this.offX.reset(); this.lean.reset(.05); this.grounded = false;
    this.hand.forEach((h, i) => { h.x.reset(p.hands[i].x); h.y.reset(p.hands[i].y); }); this.footwork.carry(p.ankles, p.soles); this.floor.reset(this.ground(this.x));
    if (air) return;
    // Over firm ground again: his weight is back.
    on.end(); this.adrift = null; if (this.height.x - this.ground(this.x) > STAND * 1.02) { this.fallFrom(p); return; }
    this.comeUp(p, this.footwork.foremost); this.crouch.reset(.5); this.absorb = .5; this.grounded = true; this.height.v = 0;
  }
  /** Knocked about out there, m/s. */
  toss_(x: number, y: number) { this.adrift?.shove(x, y); }
  /** Whatever it was doing, it swims now. */
  private float(p: Pose, v: Vec) { this.cast(); this.swim = new Swim(p, v, this.facing); this.outward = 0; }
  private cast() {
    this.letGoOfRope();
    this.move = this.turn_ = this.roll = this.perch = this.limp = this.creep = null; this.lowering = this.climbAsk = this.underAsk = this.settling = false; this.ledge = this.gap = this.footwork.mark = null; this.touch = null;
    this.jumpT = this.slideT = this.rising = -1; this.jumpAsk = this.rollAsk = this.flipAsk = this.tap.ask = this.absorb = this.slam = this.spread = this.carried = this.burst = 0; this.grounded = false; this.walled = false; this.reach = {};
    this.duck.reset(); this.kneel.reset(); this.skid.reset(); this.scramble.reset();
  }
  /** Left and right swim, crouch goes down, up comes up, jump is one hard kick. At the far wall it climbs out, at the beach it stands up. */
  private swimOn(on: Swim, dt: number) {
    const { input } = this, w = this.waterAt(this.x)!, legs = +!this.missing[0] + +!this.missing[1], edge = w ? wallAhead(this.ground, this.x, on.f, 2.2) : null;
    const low = !!edge && edge.top - w.pool.y < .45 && edge.top > w.pool.y && this.arms > 0, out = low && on.holding && legs === 2; // an edge low enough to hold on to
    let corner = 0; if (low) { let a = this.x + on.f * edge!.d, b = a + on.f * .05; for (let n = 0; n < 10; n++) { const m = (a + b) / 2; if (this.ground(m) > edge!.top - .1) b = m; else a = m; } corner = b; }
    this.outward = out && input.move * on.f > 0 ? this.outward + dt : 0; const up = input.up && !this.upHeld; this.upHeld = input.up;
    const climbs = out && (this.outward > .3 || input.jump || up);
    const p = this.pose = on.step(dt, { move: clamp(input.move, -1, 1), hurry: input.run, sprint: input.sprint, dive: input.crouch, rise: input.up, kick: input.jump && !climbs && !on.holding, edge: low ? { x: corner, y: edge!.top } : null, power: (.25 + .2 * this.arms + .175 * legs) * lerp(.9, 1.08, this.control), heavy: this.heavy }, this.ground, x => (w ? w.top(x) : this.ground(x)));
    input.jump = false; this.jumpAsk = this.rollAsk = this.flipAsk = this.tap.ask = 0; this.stun = Math.max(0, this.stun - dt * 1.3);
    if (on.f !== this.facing) this.flip();
    this.x = p.pelvis.x; this.vx = this.lastVx = on.v.x; this.height.x = p.pelvis.y; this.height.v = on.v.y; this.offX.reset();
    this.hand.forEach((h, i) => { h.x.reset(p.hands[i].x); h.y.reset(p.hands[i].y); });
    this.footwork.carry(p.ankles, p.soles); this.floor.reset(this.ground(this.x));
    if (climbs) {
      this.swim = null; this.comeUp(p, -1); this.crouch.reset(); this.absorb = 0; this.rising = -1; this.lean.reset(clamp(wrap(p.tilt), -.2, .6)); this.grounded = true; const v = { x: 0, y: this.height.v }; this.vx = this.height.v = 0;
      const { d, top } = edge!; this.pullUp({ d, edge: this.x + on.f * (d + .02), floor: this.ground(this.x), top, width: Infinity, beyond: top }, v); this.move!.rest = Infinity; return;
    }
    const deep = w ? w.pool.y - this.ground(this.x) : 0;
    if (w && (deep > STANDS || on.sunk > .3 && deep > .8 || on.flat > .5 && deep > 1)) return;
    this.swim = null; this.comeUp(p, this.footwork.foremost); this.crouch.reset(.5); this.absorb = .5; this.grounded = true; this.height.v = 0; this.vx *= .7; this.lastVx = this.vx;
  }
  /** Running along a wall. */
  get wallRunning() { return this.along !== null; }
  private along: WallRun | null = null; /** Once in every jump. */ private walled = false;
  /** Crouched on purpose, 0 to 1; down on a knee, 0 to 1. */
  get ducked() { return clamp(this.duck.x, 0, 1); }
  get kneeling() { return clamp(this.kneel.x, 0, 1); }
  /** Shooting out of a crouch into a run. */
  get breaking() { return this.burst > 0; }
  get rolling() { return this.roll !== null; }
  /** Rolling through a gap, or about to; and how many turns so far. */
  get tumbling() { return this.turn_ instanceof TumbleUnder || this.underAsk; }
  get turnsUnder() { return this.turn_ instanceof TumbleUnder ? this.turn_.count : 0; }
  /** Under something too low to stand up in, and too low even for a crouch? */
  under(low = false) { const g = this.decks.within(this.x, .4); return !!g && (!low || g.under - this.ground(this.x) < SNEAKS); }
  /** How far the jump is charged, 0 to 1. */
  get charge() { return this.jumpT < 0 ? 0 : clamp((this.jumpT - this.letGo - TAP) / CHARGE, 0, 1); }
  get moving() { return this.footwork.moving; }

  /** Where every draggable part is. */
  handles(): Record<Handle, Vec> {
    const p = this.pose;
    return { head: p.head, chest: shoulderOf(p.spine), pelvis: p.pelvis, hand0: p.hands[0], hand1: p.hands[1], foot0: p.ankles[0], foot1: p.ankles[1] };
  }

  /** Pointing a gun one way he walks the other way backwards. */
  get backing() { return this.backs; }
  /** In a fight he does not walk or run but shuffles, forwards and backwards, in his stance. */
  private strafes = false;
  private backs = false; private wants = 0;
  /** He points his gun, or has only just shot. */
  get takesAim() { return this.gun.drawn && (this.input.pointing || this.shootAsk > 0 || this.gun.since < .8 && this.gun.raised); }
  private steadies = new Spring();
  step(dt: number) {
    const { input } = this, { move } = input; if (this.spent) { if (input.charge || input.jump) input.charge = input.jump = false; else this.spent = false; } this.wants = move; if (input.over) { input.over = false; if (!this.fists.caught && !this.fists.busy && !this.tug) { this.flipAsk = .2; this.backwards = true; } } if (this.fists.caught) this.heldFast(); this.parryOn(); this.thrown = null; this.tend(dt); if (this.tug) { input.punching = input.kicking = input.strike = input.kick = input.shove = input.flip = input.forth = input.back = input.jump = false; input.move = 0; } if (this.taut || this.behind && !this.post) input.move = 0; if (this.hurl.busy) { input.run = input.sprint = 0; input.move *= .6; } const { run, sprint } = input, fights = this.squareUp(dt);
    this.strafes = this.grounded && this.upright && this.mayFight && !input.jump && !input.charge && !input.crouch && this.jumpT < 0 && !this.sliding && Math.abs(this.vx) < 3.4 && (this.fists.busy || this.squared || Math.abs(this.driven) > .1);
    this.backs = this.post ? this.steps : fights || input.move * this.facing < 0 && (this.shootAsk > 0 || this.gun.since < .8 && this.gun.raised) && !!this.mark && this.mark.x * this.facing > 0 && this.grounded && this.jumpT < 0 && !input.jump && !input.charge && !this.sliding && this.mayShoot;
    this.act(dt); this.hookOn(dt); this.gunOn(dt); this.tossOn(dt); this.hurlOn(dt); this.bladeOn(dt); if (this.lays) this.fists.wield.lay(this.lays, this.hurl.elbow); this.fistsOn(dt); this.pose = this.fists.wield.hold(this.pose, this.lays ? 1 : this.mayFight ? smooth(this.fists.up) : 0, [!this.missing[2], !this.missing[3]], x => this.ground(x)); this.drawIn(); this.ache.step(this.hunched ? 1 : 0, 3, 1, dt); if (this.ache.x > .01) this.pose = leaned(this.pose, .55 * this.ache.x, .25 * this.ache.x); if (!this.taut) input.move = move; input.run = run; input.sprint = sprint;
  }
  // ---------- blades ----------
  /** The one he fights with, or null: bare hands. */
  get blade() { return this.fists.wield.wants; }
  /** Those he has thrown: they are not his to draw until he has them back. */ readonly away = new Set<Blade>(); readonly hurl = new Hurl(); /** What everybody can see coming from him, 0 to 3. */ get alarm() { return this.fists.alarm || this.hurl.alarm; }
  /** One of them within reach, and that he takes it. */ within: Blade | null = null; takes = false; private hurls = false;
  take(b: Blade | null) { const { wield } = this.fists; if (b === wield.wants || b && this.away.has(b)) return; wield.wants = b; if (b && this.armed) { this.gun.holster(); this.again = this.later = false; this.next = null; this.shootAsk = 0; } }
  /** Hands and arms are busy with something it would be in the way of: until that is over he wears it. */
  private get holdsBlade() { return !this.handsFull && !this.gun.drawn && !this.armed && !this.toss.busy && !this.post && !this.roll && !this.perch && !this.move && !this.rungs && !(this.turn_ && !(this.turn_ instanceof Dash)); }
  private bladeOn(dt: number) {
    const { input, fists } = this, { wield } = fists; if (input.blade) { input.blade = false; const at = this.blade ? BLADES.indexOf(this.blade) : -1; this.take(BLADES.slice(at + 1).find(q => !this.away.has(q)) ?? null); } if (this.gun.drawn && this.gun.raised) wield.wants = null;
    wield.step(dt, this.holdsBlade); fists.adopt(wield.held?.style ?? FISTS);
  }
  /** Throws what he has in his hand. With nothing in it he takes the one within reach, or draws the next. */
  private hurlOn(dt: number) {
    const { input, hurl, fists } = this, { wield } = fists, fresh = input.hurling && !this.hurls; this.hurls = input.hurling; hurl.thrown = null; this.takes = false; this.aims = this.lays = null;
    if (fresh && !this.blade && !hurl.busy && this.handsFree && this.grounded) { if (this.within) this.takes = true; else this.take(BLADES.find(q => !this.away.has(q)) ?? null); }
    const free = this.mayHurl && fists.doing !== 'hurt' && fists.doing !== 'dodge' && fists.doing !== 'parry' && !fists.caught; if (!free) { if (hurl.gathers) hurl.cancel(); if (!(hurl.stage as string | null)) return; }
    if (!hurl.busy) { if (!input.hurling || this.takes || !wield.held || wield.out < 1 || fists.busy) return; hurl.start(wield.held, wield.grip); }
    const s = mix(this.pose.shoulders[0], this.pose.shoulders[1], .5), aim = input.aim ?? (input.hurling ? null : this.sent), l = aim ? Math.hypot(aim.x, aim.y) : 0; this.sent = aim ? { ...aim } : null;
    const mark = !aim ? this.pick(s) : this.foes.filter(q => Math.abs(q.x - s.x) < SEES && Math.abs(wrap(Math.atan2(q.y - s.y, q.x - s.x) - Math.atan2(aim.y, aim.x))) < SNAPS).sort((a, c) => Math.abs(a.x - s.x) - Math.abs(c.x - s.x))[0] ?? null, seen = this.seen;
    if (mark && seen && Math.abs(mark.x - seen.at.x) < .4) { const v = { x: (mark.x - seen.at.x) / dt, y: (mark.y - seen.at.y) / dt }, k = 1 - Math.exp(-dt / .12); this.seen = { at: { ...mark }, v: { x: lerp(seen.v.x, v.x, k), y: lerp(seen.v.y, v.y, k) } }; } else this.seen = mark && { at: { ...mark }, v: { x: 0, y: 0 } };
    const far = mark ? Math.abs(mark.x - s.x) : 0, time = mark ? far / Math.max(4, hurl.speed(this.control) * .95) : 0, to = mark && this.seen ? { x: mark.x + clamp(this.seen.v.x, -7, 7) * time * LEADS, y: mark.y - .1 /* the middle of him */ } : aim && l > 1.2 && l < 30 ? { x: s.x + aim.x, y: s.y + aim.y } : null, flies = to ? null : aim;
    const way = to ? to.x - s.x : flies ? flies.x : this.facing, turned = way * this.facing >= 0; if (!turned && hurl.gathers && this.grounded && Math.abs(this.vx) < 1.1) this.turnBack();
    this.stands = clamp(this.stands + (this.grounded && this.upright && Math.abs(this.vx) < .7 && !input.crouch ? dt / .14 : -dt / .14), 0, 1); const one = this.missing[2] ? 1 : 0; this.pose = this.poised(this.pose, hurl.stance, one);
    const c = mix(this.pose.shoulders[0], this.pose.shoulders[1], .5), g = hurl.grip(), hand = { x: c.x + this.facing * g[0], y: c.y + g[1] };
    this.aims = hurl.gathers ? { from: hurl.middle(hand, this.facing), vel: hurl.aims(hurl.middle(hand, this.facing), { to, way: flies, facing: this.facing, skill: this.control }), mark } : null;
    hurl.step(dt, { holds: input.hurling, turned, skill: this.control, facing: this.facing, hand, to, way: flies, any: () => this.any() });
    const { thrown } = hurl as Hurl; if (thrown) { this.away.add(thrown.blade); wield.lose(); fists.since = 0; } if (hurl.busy && !hurl.gone) this.lays = hurl.grip(); else this.lays = null;
    if (hurl.gone && hurl.busy) { const { k } = hurl.stance, g = hurl.grip(), q = this.pose, at = { x: c.x + this.facing * g[0], y: c.y + g[1] }, e = [...q.elbows], h = [...q.hands]; [e[one], h[one]] = bend(q.shoulders[one], mix(q.hands[one], at, k), SIZE.upper, SIZE.fore, -1, this.facing); this.pose = { ...q, elbows: e, hands: h }; }
  }
  /** Whom he throws it at when nobody says where: the one he fights, or the nearest, rather in front of him than behind. */
  private pick(s: Vec): Vec | null { const { rival: r, facing: f } = this, cost = (q: Vec) => Math.abs(q.x - s.x) + ((q.x - s.x) * f < 0 ? 6 : 0); return r && !r.down && r.hostile && Math.abs(r.x - this.x) < SEES ? r.chest : this.foes.filter(q => Math.abs(q.x - s.x) < SEES).sort((a, c) => cost(a) - cost(c))[0] ?? null; }
  /** Feet apart, weight behind and then over the front foot, the other arm out. On the move his legs go on walking. */
  private poised(p: Pose, o: Stance, one: 0 | 1): Pose {
    const f = p.facing, { k } = o, legs = k * smooth(this.stands), two = 1 - one; let q = moved(leaned(p, o.lean * k, -o.lean * .6 * k), f * o.hips.x * legs, o.hips.y * legs);
    for (const i of [0, 1]) { const ahead = i === two ? 0 : 1, x = p.pelvis.x + f * o.feet[ahead], y = this.ground(x), up = ahead ? o.heel * legs : 0, was = p.ankles[i], level = Math.abs(y - this.ground(this.x)) < .3, to = level ? mix(was, { x: x + f * .03 * up, y: y + SIZE.foot.height + .07 * up }, legs) : was; q.soles[i] = p.soles[i] * (1 - legs) - .6 * up; [q.knees[i], q.ankles[i]] = bend(q.hips[i], { x: to.x, y: to.y + o.lifts[ahead] * legs }, SIZE.thigh, SIZE.shin, 1, f); }
    q = { ...q, shoulders: q.shoulders.map((v, i) => ({ x: v.x + f * o.turn * (i === one ? 1 : -1) * k, y: v.y })) }; const sh = q.shoulders[two]; if (!this.missing[2 + two]) [q.elbows[two], q.hands[two]] = bend(sh, mix(q.hands[two], { x: sh.x + f * o.other.x, y: sh.y + o.other.y }, k), SIZE.upper, SIZE.fore, -1, f); return q;
  }
  private stands = 0; private seen: { at: Vec; v: Vec } | null = null;
  /** While he gathers: from where and how fast it would fly if he let go now, and whom he means. */ aims: { from: Vec; vel: Vec; mark: Vec | null } | null = null;
  private sent: Vec | null = null; private lays: Grip | null = null as Grip | null;
  private get mayHurl() { return this.handsFree && !this.gun.drawn && !this.armed && !this.next && !this.toss.busy && !this.post && !this.sliding && (this.arms > 1 || !this.missing[2]); }
  // ---------- bare hands ----------
  readonly fists = new Fists(); /** The one he would hit. */ rival: Rival | null = null;
  private get mayFight() { return !this.hurl.busy && this.handsFree && !this.gun.drawn && !this.armed && !this.next && !this.toss.busy && !this.post && !this.sliding; }
  /** Standing or walking about, so that somebody else can stand in his way. */
  get upright() { return !this.ride && this.grounded && !this.turn_ && !this.roll && !this.move && !this.rungs && !this.creep && !this.swim && !this.swing && !this.along && !this.cling && !this.hang && !this.zip && !this.glide && !this.perch && !this.limp && this.jumpT < 0; }
  /** Somebody stands there: he gets no further. */
  bump(dx: number, vx: number) { this.x += dx; this.vx = this.lastVx = vx; }
  /** A blow drives him back: he goes with it, on his feet, and it wears off. */
  private driven = 0;
  /** Pushed back on his guard, m/s: he does not step but slides, both feet on the ground, until that has stopped him. */
  private pushed = 0;
  get skidding() { return this.pushed !== 0; }
  /** A blow on his guard. A hard one makes him slide, the further the harder it was; for a light one he only steps back. */
  braceFor(v: number, guarded = true) { this.guarded = guarded; if (!this.upright || !this.grounded || Math.abs(v) < SKIDS) return false; this.rebounds = false; if (Math.abs(v) > Math.abs(this.pushed)) this.pushed = clamp(v, -5, 5); this.driven = 0; return true; }
  private guarded = true;
  /** In the middle of a series: each blow shakes him, but he stays where he is for the next. */
  pin() { this.pushed = this.driven = 0; this.vx = this.lastVx = 0; }
  /** Thrown back by a clash of kicks: he slides away over the ground, and it wears off. */
  repel(v: number) { if (!this.upright || !this.grounded) return; if (this.duck.x > .6) { this.drive(v * .6); return; } this.guarded = this.rebounds = false; this.pushed = v; this.driven = 0; }
  /** Dragged along by somebody, m/s: his shoes slide over the ground. 0 = let go. */
  hauled(v: number) { this.guarded = false; this.pushed = this.driven = 0; if (this.upright) { this.pushed = v; if (!v) { this.vx = this.lastVx = 0; } } }
  private skidBack(dt: number) {
    const { input } = this; if (!this.upright || !this.grounded || this.duck.x > .7 || Math.abs(this.pushed) <= STOPS * dt) { this.pushed = 0; this.rebounds = false; this.footwork.stopSliding(); return false; }
    input.move = input.run = input.sprint = 0; input.jump = input.charge = input.flip = false; this.vx = this.pushed; this.pushed -= Math.sign(this.pushed) * STOPS * dt; return true;
  }
  drive(v: number) { if (this.upright) this.driven = clamp(this.driven + v, -4, 4); }
  /** Face to face with somebody, and not on the run: to duck is only to duck. */
  private get spars() { const { fists, rival: r, input } = this; return fists.busy || this.backs || fists.engaged && !!r && !r.down && Math.abs(r.x - this.x) < 1.8 && Math.max(input.run, input.sprint) < .5; }
  /** Before he moves: the step into a blow, and backwards with his eyes on the other one. True: he backs away. */
  private squared = false;
  private onto: number | null = null;
  private parryOn() { const { input, fists, rival: r } = this; if (input.burst) { input.burst = false; if (this.mayFight && this.upright && this.arms > 1 && !this.tug && r && !r.down && Math.abs(r.x - this.x) < RUSH.from && fists.unleash()) { input.strike = input.kick = input.parry = false; this.saved = null; this.driven = 0; if (r && !fists.blow?.leg && (r.x - this.x) * this.facing < 0) this.turnBack(); } } if (input.parry && (this.fighting || (this.duels || this.incoming !== null) && this.mayFight && this.upright) && fists.parry(!r?.coming || r.coming.aim === 'head')) this.driven = 0; input.parry = false; }
  /** Every other time he bends under a punch instead of leaning back from it. */
  private ducks = false;
  /** Past the other one, to behind him, and how far that is. False: there is no room. */
  private passes: { t: number; far: number } | null = null;
  slipPast(x: number) { const f = this.facing, far = (x - this.x) * f + .8; if (!this.upright || far < .8 || far > 2.6 || this.clear(f, far) < far - .12) return false; this.passes = { t: 0, far }; this.fists.pass(); return true; }
  private squareUp(dt: number) {
    this.squared = false;
    const { input, fists, rival: r } = this, f = this.facing;
    if (input.flip && (this.fighting || this.incoming !== null && this.mayFight && this.upright)) { input.flip = false; const to = this.wants * f, way = to > .3 ? 'in' : to < -.3 ? 'back' : 'spot', on = r?.coming; this.ducks = !this.ducks; if (fists.dodge(way, on?.aim === 'shin' ? 'lift' : (on ? on.aim === 'head' && (on.leg || this.ducks) : this.ducks) ? 'duck' : 'sway') && way !== 'spot') this.drive(f * (way === 'in' ? 1.2 : -3)); }
    if (this.passes) { const on = this.passes; if (!fists.passing || !this.upright) this.passes = null; else { on.t += dt; input.move = input.run = input.sprint = 0; this.driven = 0; if (on.t >= PASSES) { this.passes = null; this.vx = this.lastVx = 0; fists.past(); if (r && (r.x - this.x) * f < 0) this.turnBack(); } else this.vx = f * on.far / PASSES; return false; } }
    if (this.pushed && this.skidBack(dt)) return this.vx * f < 0;
    if (Math.abs(this.driven) > .1 && this.upright) { input.move = input.run = input.sprint = 0; this.vx = this.driven; this.driven *= Math.exp(-6 * dt); return this.driven * f < 0; } this.driven = 0; if (!this.mayFight || !this.grounded) return false;
    const d = r ? (r.x - this.x) * f : 99, spec = fists.blow, near = d > 0 && d < Math.max(2.4, (spec?.cut ? spec.from : 0) + .9) && (r!.flies || Math.abs(r!.belly.y - this.height.x) < 1);
    // A kick ends in a step: the foot comes down ahead, and the body goes after it. How far depends on the room the other one leaves.
    if (!spec || fists.doing !== 'recover') this.onto = null;
    else if (spec.leg && spec.steps && this.onto === null) {
      const { side } = fists, feet = this.footwork, was = feet.at(side), other = feet.at(1 - side), room = near && !r!.down ? Math.max(0, d - ROOM_LEFT) : 9, to = Math.min(Math.max((other - this.x) * f + STRIDE, (was - this.x) * f + spec.steps), room + STRIDE / 2);
      this.onto = feet.comeDown(side, this.x + f * Math.max(to, (other - this.x) * f + .12), fists.time(3) * .85) - f * STRIDE / 2;
    }
    if (spec) {
      input.run = input.sprint = 0; const lands = fists.due, big = !!spec.charges || !!spec.series, far = spec.cut ? spec.from + (big ? 1.4 : .75) : big ? 2.3 : 1.6, hard = (big ? 90 : 30) * dt; if (fists.unleashed && fists.doing === 'charge') { input.move = 0; const gap = d > 0 && d < 6 && !r!.down ? d - RUSH.to : 0; fists.there = gap <= 0; if (fists.rushes) this.vx += clamp(f * Math.min(RUSH.fast, 2 + gap * 9) * +(gap > 0) - this.vx, -RUSH.gains * dt, RUSH.gains * dt); } else if (fists.gathers) input.move *= .4; else if (spec.leg || lands !== null && near) input.move = 0; // gathering he can still creep along
      if (lands !== null && near && d < far && !(spec.charges && fists.doing === 'wind')) { const v = clamp((((spec.series || fists.row > 1 && !spec.cut && !spec.leg /* bent back from the last one, that part of him is further away */ ? Math.max(r!.x * f, r![spec.aim].x * f) * f : r!.x) - this.pose.pelvis.x) * f - spec.from - (spec.leg ? 0 : this.ducked * .06)) / Math.max(.04, lands), 0, spec.charges ? 8.5 : spec.series ? 5 : spec.leg || spec.leaps ? 4.2 : 3.2); if (v) this.vx += clamp(f * v - this.vx, -hard, hard); } else if (this.onto !== null) { const v = near && d < ROOM_LEFT ? 0 : clamp((this.onto - this.x) * f / Math.max(.05, fists.time(3) - fists.t), 0, 3); this.vx += clamp(f * v - this.vx, -30 * dt, 30 * dt); } else if (spec.leg && !fists.gathers) { const on = spec.steps && fists.doing === 'strike' ? DRIVEN * f : 0; this.vx += clamp(on - this.vx, -14 * dt, 14 * dt); } // all of him goes into it
      if (!spec.leg && spec.steps && lands !== null && !(near && d < (spec.cut ? spec.from - .1 : ROOM_LEFT))) { const v = spec.steps / (fists.time(0) + fists.time(1)); if (this.vx * f < v) this.vx += f * Math.min(30 * dt, v - this.vx * f); } // and a punch takes him along
      const room = spec.cut && !spec.cut.haft && near && !r!.down && (lands !== null || fists.gathers) ? spec.from - .18 - d : 0; if (room > 0) { const v = -clamp(room * 9, 0, 2.2); if (this.vx * f > v) this.vx -= f * Math.min(26 * dt, this.vx * f - v); } // too close for something that long: he gives ground
    } else if (input.guard) { input.run = input.sprint = 0; input.move *= .7; }
    // As long as the other one lives and is near, he never shows him his back, however fast he goes.
    const fights = !!r && this.upright && (fists.engaged || r.hostile) && Math.abs(r.belly.y - this.height.x) < 1 && !input.jump && !input.charge;
    this.squared = fights && Math.abs(d) < this.sight;
    if (fights && d < -.25 && d > -this.sight && input.move * f >= 0 && !fists.busy) { if (this.vx * f > 3.5) { input.move = 0; return false; } this.turnBack(); return input.move * f > 0; }
    return fights && d > 0 && d < this.sight && input.move * f < 0;
  }
  /** He keeps walking into whoever stands there and fights: then he pushes him off. */
  private crowded = 0;
  private leansIn(dt: number) {
    const { rival: r, facing: f } = this, d = r ? (r.x - this.x) * f : 9; this.crowded = r && !r.down && r.hostile && d > 0 && d < 1 && this.wants * f > .4 && this.mayFight && !this.fists.busy ? this.crowded + dt : 0;
    if (this.crowded < .22) return false; this.crowded = 0; return true;
  }
  /** So far away he still keeps his eyes on somebody he fights, m. */
  get sight() { return this.justBack > 1 - EYES.secs ? EYES.far : FACES; }
  /** Somebody to fight is within reach: some buttons mean something else then. */
  get fighting() { const { rival: r, fists } = this; return this.mayFight && this.upright && !!r && !r.down && (r.hostile || fists.engaged) && Math.abs(r.x - this.x) < 2.4; }
  /** Somebody is after him and near: with nothing else to do, or stepping back, he covers himself without being told. */
  private get alert() { const { rival: r } = this; return !!r && !r.down && r.hostile && this.upright && this.grounded && Math.abs(r.x - this.x) < FACES && Math.abs(r.belly.y - this.height.x) < 1 || this.backs && !this.driven || this.incoming !== null && this.still && this.upright; }
  /** Nothing moves him: no stick, however he stands. */
  private get still() { return Math.abs(this.wants) < .05; }
  /** A hook bounces off him: his guard is up, and either he holds it on purpose or he stands still. Stepping forwards or back he is caught. */
  get unhookable() { return this.fists.guards && (this.input.guard || this.still); }
  /** Up went into a blow: until it is let go it is no jump any more. */
  private spent = false; private leapt = false; /** Off the ground with a blow, not to jump over somebody. */ hopping = false;
  /** His legs were taken from under him: deep down on them, and up again. */
  sag() { if (this.grounded) this.absorb = 1; }
  private fistsOn(dt: number) {
    if (this.turn_ instanceof Flip && this.fists.blow?.flips) { this.input.strike = this.input.kick = this.input.shove = false; this.fists.pace = 1; this.fists.step(dt); return; } // the flip has the body, the kick is in it
    const { input, fists, rival: r } = this, shoves = input.shove || this.leansIn(dt), both = input.strike && input.kick; let asks: Press | null = input.strike ? 'punch' : input.kick ? 'kick' : shoves && !fists.busy ? 'shove' : null; input.strike = input.kick = input.shove = false; const slides = this.skidding && Math.abs(this.pushed) > 1.2, waits = slides && this.rebounds; if (slides && !waits) asks = null; if (waits || this.turn_ instanceof Dash && this.turn_.way > 0 || this.after > 0) this.saved = asks ?? this.saved; if (!this.mayFight) { if (!this.turn_) this.saved = null; fists.rest(dt); return; } if (this.after > 0 || waits) asks = null; else { asks ??= this.saved; this.saved = null; }
    const d = r ? (r.x - this.x) * this.facing : 9; fists.gap = this.adapts && !this.missing[0] && !this.missing[1] ? r && !r.down && d > 0 && d < 3 ? d : 1 : null; fists.held.punch = input.punching; fists.held.kick = input.kicking; fists.roomy = !fists.series || this.grounded && this.arms > 1 && this.open(-this.facing, 1.9) && (!fists.unleashed || d > RUSH.near && d < RUSH.far && (r!.chest.x - this.x) * this.facing < d + .3 /* and not leant far back */); const covers = input.guard || this.skidding && this.guarded || this.alert && !shoves && this.wants * this.facing < .05; if ((asks || covers) && d < 0 && d > -1.8 && this.grounded && Math.abs(this.vx) < 1.6 && !fists.busy) this.turnBack();
    if (asks) fists.press(asks); if (both) fists.press('kick'); if (r?.hostile && Math.abs(d) < 2.2) fists.since = Math.min(fists.since, 2);
    this.pose = fists.pose(dt, this.pose, { skill: this.control, heavy: this.heavy, guard: covers, arms: [!this.missing[2], !this.missing[3]], lead: this.footwork.foremost as 0 | 1, into: d > 0 && d < 1.35 && this.wants * this.facing > .3, high: input.up && this.grounded && (asks !== 'kick' || this.open(-this.facing, 1.9)), low: this.duck.x > .5 || input.crouch, stands: this.grounded, rival: r, floor: x => this.ground(x) });
    if (fists.blow?.leaps && !this.leapt && fists.doing === (fists.blow.leg ? 'strike' : 'hold') && this.grounded && this.upright) { this.grounded = false; const leg = fists.blow.leg; if (!leg) this.vx = this.lastVx = this.facing * .9; this.height.v = leg ? 2.1 : 3.3; this.flight = { since: 0, left: leg ? .4 : .6, lead: -1 }; this.footwork.leaveGround(); this.leapt = this.hopping = true; } else if (this.grounded) this.hopping = false; if (!fists.busy) this.leapt = false; // off the ground with it
    if (fists.doing === 'wind' && input.up && (fists.blow?.flips || fists.blow?.leaps && !fists.blow.leg)) { this.spent = true; this.jumpT = -1; this.jumpAsk = 0; }
    if (fists.blow?.flips && this.turn_) fists.stop(); else if (fists.blow?.flips) { if (fists.doing !== 'wind') { fists.stop(); return; } const reach = this.skilled ? 1 : this.dare(), chained = fists.chain.length > 1 /* the kick before it has pushed him away */, way = { back: .9, run: fists.unleashed ? 0 : clamp(this.vx * this.facing, 0, 1.5), kick: true, quick: !!fists.blow.series, closer: d > 0 && d < (fists.blow.series || chained ? 2.2 : 1.8) ? fists.blow.series ? clamp(fists.unleashed ? d - .72 : Math.max(d, (r!.chest.x - this.x) * this.facing) - .83 /* so far that the heel comes up under his chin */ - ((this.pose.ankles[0].x + this.pose.ankles[1].x) / 2 - this.x) * this.facing /* he takes off from between his feet, and after a kick one of them is far behind */, fists.unleashed ? 0 : -.4, 1.5) : clamp(d - .66 + (chained ? .3 : 0), 0, .9) : 0 }, lead = this.footwork.foremost; this.turn_ = reach === 1 ? new Flip(this.pose, way, lead, GRAVITY, -1, this.ground) : new Tumble(this.pose, way, lead, GRAVITY, -1, this.solid, this.control, reach); this.absorb = 0; }
  }
  /** The firearms he carries, up to CARRIES of them, and the one he uses. */
  readonly guns = [new Gun(PISTOL, [LASER]), new Gun(CARBINE, [SCOPE]), new Gun(SHOTGUN), new Gun(AK47, [LASER]), new Gun(RPG)]; gun: Gun = this.guns[0]; private next: Gun | null = null;
  /** Bodies he could shoot at. */
  foes: readonly Vec[] = [];
  /** Where to point it, from the shoulders. */
  private mark: Vec | null = null; private shootAsk = 0;
  /** Bent over a wound in his trunk. */
  hunched = false; private ache = new Spring();
  /** Both hands are free for a weapon. */
  private get mayShoot() { return !this.toss.busy && this.handsFree; }
  private get handsFree() { return !this.ride && !this.adrift?.line && this.arms > 0 && this.hook.free && !this.input.aiming && !this.line.wanted && !this.taut && !this.swing && !this.cling && !this.along && !this.glide && !this.zip && !this.rungs && !this.creep && !this.hang && !this.roll && !this.perch && (!this.move || this.move.light) && !this.turn_ && !this.swim && !this.missing[0] && !this.missing[1] && this.stun < .6; }
  /** He wants to shoot at something behind him: he stops and turns round first. */
  private get behind() { return this.toss.busy && this.toss.vel.x * this.facing < 0 && this.grounded && this.handsFree || this.shootAsk > 0 && !!this.mark && this.mark.x * this.facing < -.2 && this.grounded && this.mayShoot; }
  private gunOn(dt: number) {
    if (this.input.stow) { const m = this.mountNear; if (m) { this.input.stow = false; this.grab(m); } else { const q = this.rideNear; if (q) { this.input.stow = false; this.getOn(q); } } } if (this.post) { this.manOn(this.post, dt); return; }
    const { input, gun, pose: p } = this, s = mix(p.shoulders[0], p.shoulders[1], .5), dash = this.turn_ instanceof Dash && gun.raised /* it stays in his hand, but he shoots only afterwards */, able = this.mayShoot || dash;
    if (!able && gun.raised) this.again = true; if (this.handsFull) this.again = false;
    if (dash && input.shoot) { this.later = true; input.shoot = false; }
    const points = input.pointing && !dash;
    if (points || input.shoot) {
      this.shootAsk = .45;
      // Without a direction he takes the nearest one before him, or behind him if there is nobody else.
      const near = this.foes.map(q => ({ x: q.x - s.x, y: q.y - s.y - BARREL })).filter(q => Math.hypot(q.x, q.y) < 25).sort((a, b) => Math.hypot(a.x, a.y) + (a.x * this.facing < 0 ? 9 : 0) - Math.hypot(b.x, b.y) - (b.x * this.facing < 0 ? 9 : 0))[0];
      this.mark = input.aim ?? near ?? { x: Math.sign(this.wants) || this.facing, y: 0 };
    } else this.shootAsk = Math.max(0, this.shootAsk - dt);
    if (input.swap) { input.swap = false; const { guns } = this; this.next = guns[(guns.indexOf(this.next ?? gun) + 1) % guns.length]; }
    if (this.next === gun) { this.next = null; gun.ready(); }
    if (this.next && !gun.drawn) { this.gun = this.next; this.next = null; if (able) this.gun.ready(); gun.fired = null; this.gunOn(dt); return; }
    if (input.unarm) { input.unarm = false; if (this.armed || this.next) { gun.holster(); this.again = this.later = false; this.next = null; this.shootAsk = 0; } }
    if (input.stow) { input.stow = false; if (this.armed || this.next) { gun.holster(); this.again = false; this.next = null; this.shootAsk = 0; this.later = false; } else if (able) gun.ready(); }
    if (this.again && able && !this.next) { this.again = false; gun.ready(); }
    const away = !!this.next; if (away && input.shoot) { this.later = true; input.shoot = false; } // as soon as he has the other one
    const wrong = this.behind; if (wrong && Math.abs(this.vx) < 1.1) this.turnBack(); else if (wrong && input.shoot) this.later = true;
    const fire = !away && !wrong && !dash && (input.shoot || this.later); if (!away && !wrong && !dash || !this.shootAsk && !dash) this.later = false; input.shoot = false;
    if (!gun.drawn && !(able && (points || fire || gun.raised))) { gun.fired = null; gun.clicked = false; gun.step(dt, p, { able: false, point: null, holds: false, fire: false, arms: [false, false], skill: 1, moves: 0, heavy: 1, any: () => .5 }); return; }
    // Hips and legs go on with what they do; only what is above them leans into the shot, and back with the kick.
    const k = smooth(gun.out) * (1 - smooth(gun.carried)), q = this.pose = leaned(this.pose, k * (LEANS - gun.points * .14 - 2.7 * gun.pushed), k * .22);
    gun.step(dt, q, { able, point: this.shootAsk && !wrong ? this.mark : null, holds: points || wrong, fire, arms: [!this.missing[2], !this.missing[3]], skill: this.control, moves: clamp(Math.abs(this.vx) / 5, 0, 1) + (this.grounded ? 0 : .5) - this.duck.x * .3, heavy: this.heavy, any: () => this.any(), away, pulls: points && (input.pulling ?? true) && !wrong && !away, ground: this.ground, speed: Math.abs(this.vx) });
  }
  // ---------- the hand grenade ----------
  readonly toss = new Toss();
  /** Where he would throw it, for the picture. */
  get arc() { const { toss, aims } = this; if (aims) { const q = { ...aims.from }, v = { ...aims.vel }, points: Vec[] = [], dt = 1 / 120, to = aims.mark, way = Math.sign(v.x) || 1; for (let i = 0; i < 260; i++) { v.y -= PULL * dt; q.x += v.x * dt; q.y += v.y * dt; if (to && Math.abs(q.y - to.y) < .7 && (to.x - q.x) * way < .05) return { points, end: { ...q } }; if (q.y < this.ground(q.x) || this.decks.inside(q)) return { points, end: { ...q } }; if (i % 5 === 4) points.push({ ...q }); } return { points, end: null }; }
    return toss.busy && toss.held && this.input.tossing ? toss.path(toss.from(this.pose, Math.sign(toss.vel.x) < 0 ? -1 : 1), q => q.y < this.ground(q.x) || this.decks.inside(q)) : null; }
  private tossOn(dt: number) {
    const { input, toss } = this; toss.refill(dt); if (!this.handsFree) { if (toss.busy && !toss.live) toss.cancel(this.pose); else if (toss.busy && this.handsFull) this.lost = toss.cancel(this.pose); input.nade = false; if (!toss.busy) { toss.thrown = null; return; } }
    if ((input.tossing || input.nade) && !toss.busy && this.handsFree) { toss.start(this.missing[2] ? 1 : 0); if (toss.busy) this.shootAsk = 0; }
    if (!toss.busy) { input.nade = false; toss.thrown = null; toss.clicked = false; return; }
    if (input.tossing || input.nade) {
      const most = toss.most(this.control), s = mix(this.pose.shoulders[0], this.pose.shoulders[1], .5), way = (x: number): Facing => (x < 0 ? -1 : 1), hand = (x: number) => { const q = toss.from(this.pose, way(x)); return { x: q.x - s.x, y: q.y - s.y }; }, { aim } = input;
      const near = this.foes.map(q => ({ x: q.x - s.x, y: q.y - .9 - s.y })).filter(q => Math.abs(q.x) < 26).sort((a, c) => Math.abs(a.x) + (a.x * this.facing < 0 ? 9 : 0) - Math.abs(c.x) - (c.x * this.facing < 0 ? 9 : 0))[0], to = aim ? null : near;
      if (aim) toss.vel = aimedAt(aim, most, hand(aim.x)); else if (to) { const h = hand(to.x); toss.vel = lob({ x: to.x - h.x, y: to.y - h.y }, most); } else if (!toss.live || input.tossing) toss.vel = { x: this.facing * most * .5, y: most * .45 };
    }
    const turned = toss.vel.x * this.facing >= 0; if (!turned && this.grounded && Math.abs(this.vx) < 1.1 && this.handsFree) this.turnBack();
    if (input.nade) toss.go = true; input.nade = false; if (this.gun.drawn) return; // first the gun goes away
    const p = this.pose = leaned(this.pose, toss.lean); toss.step(dt, p, { turned, both: this.arms > 1, skill: this.control, any: () => this.any() });
  }
  /** Its pin was out when he had to let go of it. */
  lost: Vec | null = null;
  // ---------- the heavy machine gun ----------
  /** Those that stand about, and the one he has his hands on. */
  mounts: readonly Heavy[] = []; post: Heavy | null = null;
  /** Backwards or forwards to his place behind it; seconds he has been trying to get there, and to get away. */
  private steps = false; private tries = 0; private leaves = 0; private down = false;
  /** One within reach, if his hands are free for it. */
  get mountNear() { return !this.post && this.arms > 1 && this.grounded && this.jumpT < 0 && this.mayShoot && !this.sliding ? this.mounts.find(m => !m.broken && !m.manned && !m.lift && Math.abs(m.at.x - this.x) < 1.25 && Math.abs(m.at.y - this.ground(this.x)) < .4) ?? null : null; }
  /** Takes hold of it, from the side he is on. */
  private grab(m: Heavy) { this.gun.holster(); this.again = this.later = false; this.next = null; this.post = m; m.manned = true; m.way = this.x <= m.at.x ? 1 : -1; this.tries = this.leaves = 0; this.down = false; this.owned = this.gun; }
  private owned: Gun | null = null;
  /** Lets go of it, whatever he does with it. */
  letGoOfGun() { const { post } = this; if (!post) return; post.leave(this.ground); this.post = null; if (this.owned) this.gun = this.owned; this.owned = null; this.steps = false; this.shootAsk = 0; this.gun.fired = null; }
  /** Before he moves: what he does with his feet while he has it. */
  private tend(dt: number) {
    const { input, post } = this; this.steps = false; if (!post) return;
    if (!this.mayShoot || this.arms < 2 || !this.grounded || this.jumpT >= 0 || this.sliding || input.jump || input.flip || input.forth || input.back) { this.letGoOfGun(); return; }
    input.crouch = false; input.sprint = 0;
    if (post.hauled) { input.run = 0; if (post.lift < 1 || this.down) input.move = 0; return; }
    this.leaves = input.move ? this.leaves + dt : 0; const d = post.stand - this.x, far = Math.abs(d); this.tries = far > .3 ? this.tries + dt : 0;
    if (this.leaves > .25 || this.tries > 4) { this.letGoOfGun(); return; }
    input.run = 0; input.move = far > .06 ? Math.sign(d) * clamp(far * 1.6, .3, 1) : 0; this.steps = d * this.facing < 0 && far < 1.1;
    if (far < .4 && this.facing !== post.way && Math.abs(this.vx) < 1.2) { this.turnBack(); this.steps = d * this.facing < 0; }
  }
  /** Behind it, or with it in his arms. */
  private manOn(m: Heavy, dt: number) {
    const { input } = this, s = mix(this.pose.shoulders[0], this.pose.shoulders[1], .5), skill = this.control;
    if (this.gun !== m) { if (this.gun.drawn) { this.gun.step(dt, this.pose, { able: false, point: null, holds: false, fire: false, arms: [false, false], skill: 1, moves: 0, heavy: 1, any: () => .5 }); this.gun.fired = null; return; } this.gun = m; }
    if (input.stow) { input.stow = false; if (m.hauled) this.down = true; else { this.letGoOfGun(); return; } }
    if (input.swap) { input.swap = false; if (m.hauled) this.down = true; else if (m.out >= 1) { m.hauled = true; this.down = false; } }
    const shoots = input.pointing || input.shoot;
    if (m.hauled) {
      if ((input.shoot || input.pointing && input.pulling === null) && m.lift >= 1) this.down = true; input.shoot = false;
      if (this.down && m.lift >= 1) { const x = this.x + this.facing * BEHIND; if (Math.abs(this.ground(x) - this.ground(this.x)) > .35 || this.decks.within(x, .4)) this.down = false; } // nowhere to put it
      const p = this.pose = leaned(this.pose, Math.sin(Math.PI * m.lift) * .4 - .1 * m.lift); if (m.haul(dt, p, this.down, skill, this.ground)) { m.hauled = this.down = false; } m.hold(p); return;
    }
    if (shoots) this.shootAsk = .3; else this.shootAsk = Math.max(0, this.shootAsk - dt); input.shoot = false;
    const { aim } = input, c = m.pivot, near = this.foes.filter(q => Math.abs(q.x - c.x) < 45).sort((a, b) => Math.abs(a.x - c.x) + ((a.x - c.x) * m.way < 0 ? 60 : 0) - Math.abs(b.x - c.x) - ((b.x - c.x) * m.way < 0 ? 60 : 0))[0];
    const to = !this.shootAsk ? null : aim ? Math.hypot(aim.x, aim.y) < 1.2 ? { x: c.x + aim.x * 9, y: c.y + aim.y * 9 } : { x: s.x + aim.x, y: s.y + aim.y + BARREL } : near ?? { x: c.x + m.way * 9, y: c.y };
    const p = this.pose = leaned(this.pose, smooth(m.out) * (.12 + m.points * .1 - 1.6 * m.pushedBack)); m.man(dt, p, { ready: Math.abs(m.stand - this.x) < .22 && this.facing === m.way, to, pulls: shoots && (input.pulling ?? true), skill, any: () => this.any() }); m.hold(p);
  }
  /** Asked for while he still turns round. */
  private later = false;
  /** He had it in his hand when a short move, such as a roll or a flip, took his hands: then he draws it again. */
  private again = false;
  /** He has a gun in his hand, or will have it back in a moment. */
  get armed() { return !this.post && this.gun.raised || this.again; }
  /** What keeps his hands for longer; after that it stays away. */
  private get handsFull() { return !this.hook.free || this.input.aiming || this.line.wanted || !!(this.ride || this.taut || this.swing || this.cling || this.along || this.glide || this.zip || this.rungs || this.creep || this.hang || this.swim) || !this.arms; }
  private act(dt: number) {
    this.footwork.braced = this.skidding; this.footwork.firm = !!this.fists.blow?.leg; this.footwork.shuffles = this.strafes; this.footwork.broad = lerp(1, 1.4, this.fists.up); this.footwork.wide = !!this.post && !this.post.hauled && !this.input.move && Math.abs(this.vx) < .5 || (this.gun.raised && this.gun.drawn && this.gun.carried < .5 || this.toss.busy && this.toss.held || this.fists.up > .3 && !this.fists.kicks) && !this.wants && !this.input.crouch && Math.abs(this.vx) < .5;
    this.crash = this.landed = 0; this.struck = null; this.buckled = this.tripped = false; this.spilled = this.slammed = 0; this.torn = this.slipped = null; this.skids = false;
    this.time += dt; this.decks.settle(this.height.x); this.squeeze();
    this.followTargets(dt);
    this.breakOut(dt); this.keepLow(); this.meetGap();
    this.rollAsk = this.input.crouch && !this.ducking && !this.spars ? .15 : Math.max(0, this.rollAsk - dt);
    this.ducking = this.input.crouch || this.defied;
    if (this.input.flip) this.backwards = false; this.flipAsk = this.input.flip ? .2 : Math.max(0, this.flipAsk - dt); this.input.flip = false;
    if (this.rollAsk && !this.roll && !this.perch && !this.turn_ && !this.move && this.mayDive()) this.dive(this.footwork.foremost, 1);
    if (this.ride) { this.rideOn(this.ride, dt); return; }
    if (this.adrift) { this.driftOn(this.adrift, dt); this.before = this.pose.com; return; } this.liftOff(dt); if (this.adrift) { this.driftOn(this.adrift, dt); this.before = this.pose.com; return; }
    if (!this.swim) this.getWet(dt); this.spread_(dt); if (this.pose) this.before = this.pose.com;
    if (this.swim || this.missing[0] || this.missing[1] || !this.arms) this.creep = null;
    if (this.swim) { this.swimOn(this.swim, dt); return; }
    if ((this.missing[0] || this.missing[1]) && !this.gettingUp) { this.goLimping(dt); return; }
    this.tapped(dt);
    if (this.left && (this.left.t -= dt) <= 0) this.left = null;
    if (this.creep || this.maySink()) { this.creepOn(this.creep ??= new Creep(this.pose, this.x, this.vx, this.ground, this.footwork.foremost), dt); return; }
    if (this.swing) { this.swingOn(this.swing, dt); return; }
    this.offEdge = Math.max(0, this.offEdge - dt);
    if (this.zip) { this.zipOn(this.zip, dt); return; }
    if (this.glide) { this.glideOn(this.glide, dt); return; }
    if (this.cling) { this.clingOn(this.cling, dt); return; }
    if (this.hang) { this.hangOn(this.hang, dt); return; }
    if (this.grounded) this.walled = false;
    if (this.along) { this.runAlong(this.along, dt); return; }
    if (!this.rungs) this.findLadder(dt);
    if (this.rungs) { this.ladderOn(this.rungs, dt); return; }
    this.upHeld = this.input.up; this.downT = 0;
    if (this.roll) { this.rollOn(this.roll, dt); return; }
    if (this.perch) { this.holdWall(this.perch, dt); return; }
    if (this.turn_) { this.flipOn(this.turn_, dt); return; }
    if (this.carried && !this.move && this.grounded) this.spring();
    if (this.turn_) { this.flipOn(this.turn_, dt); return; }
    if (this.after > 0) this.chase(dt); if (this.linkAsk > 0) this.link(); if (this.tap.ask) this.dash();
    if (this.flipAsk) this.somersault();
    if (!this.move && !this.turn_) this.overEdge();
    if (!this.move && !this.turn_) this.tackle();
    if (!this.move && !this.turn_) this.takeStair();
    if (this.move) { this.moveOn(this.move, dt); return; }
    if (this.turn_) { this.flipOn(this.turn_, dt); return; }
    const c = this.travel(dt);
    if (this.rising >= 0) { this.footwork.land(c, c.speed > 1 ? this.rising : -1); this.rising = -1; }
    if (this.jump(c)) { this.flipOn(this.turn_!, dt); return; }
    this.footwork.step(c, { x: this.x + this.offX.x, y: this.height.x }, this.reach, this.sliding || this.skidding);
    const plan = this.planTrunk(c);
    this.moveTrunk(c, plan);
    this.pose = this.solveLimbs(c, plan);
  }

  // ---------- outside influence ----------
  /** Knock the whole body: it has to run its feet back under itself. */
  shove(dv: number, stun: number) {
    this.swing?.shove(dv); this.glide?.push(0, dv); this.adrift?.shove(dv, 0);
    this.vx += dv; this.lastVx += dv;
    this.stun = Math.max(this.stun, clamp(stun, 0, 1));
  }
  /** Out of a crouch into a run: on letting go of crouch with run or sprint held, or on pressing sprint. Crouch then counts again once it is let go and pressed anew. */
  private breakOut(dt: number) {
    const { input } = this, fresh = input.sprint > .5 && !this.sprintHeld; this.sprintHeld = input.sprint > .5; this.burst = Math.max(0, this.burst - dt);
    if (!input.crouch) this.defied = false;
    const low = this.grounded && !this.sliding && !this.turn_ && !this.roll && !this.move && !this.rungs && !this.swing && this.duck.x > .6 && this.jumpT < 0 && this.scramble.x < .1;
    if (low && input.move && Math.abs(this.vx) < 2.2 && (fresh || !input.crouch && this.ducking && Math.max(input.run, input.sprint) > .5)) { this.burst = BURST; this.bursting = input.sprint > .5 ? 1 : .65; this.defied = input.crouch; }
    if (this.defied) { input.crouch = false; this.ducking = true; }
  }
  // ---------- gaps ----------
  /** How high it is decides which gaps are open to it. */
  private squeeze() {
    const low = this.turn_ instanceof TumbleUnder || this.crawling, crouched = this.input.crouch && this.duck.x > .8 && this.grounded;
    this.decks.squeeze(this.creep ? LIES : low ? ROLLS : crouched ? SNEAKS : TALL, this.x, this.pose ? bones(this.pose) : []);
  }
  /** With something right over its head it stays down, whatever is asked. */
  private keepLow() {
    if (!this.grounded || this.turn_ || this.roll || this.move || this.limp || this.creep || !this.under() || this.duck.x < .5 && !this.decks.within(this.x, 0)) return;
    const { input } = this; input.crouch = true; input.jump = input.flip = input.forth = input.back = this.defied = false; this.burst = 0;
  }
  /** Crouch, at a gap too low to walk through: roll, as many times as it takes. Pressed from further away at a run it waits for the right moment. */
  private meetGap() {
    const { input, facing: f } = this, speed = Math.abs(this.vx), fast = speed > (this.walkSpeed + this.runSpeed) / 2, fresh = input.crouch && !this.ducking;
    const free = this.grounded && !this.creep && !input.crawl && !this.sliding && !this.turn_ && !this.roll && !this.perch && !this.move && !this.rungs && !this.swing && !this.missing[0] && !this.missing[1] && this.jumpT < 0 && this.stun < .3;
    const g = free && input.move * f > 0 && this.vx * f > -.1 ? this.decks.gapAhead(this.x, f, Math.max(1, speed * .6 + 1)) : null;
    if (!g || g.high < ROLLS || Math.abs(this.ground(this.x + f * g.d * .5) - this.ground(this.x)) > .1) { this.underAsk = false; return; }
    const sneaks = g.high >= SNEAKS;
    if (fresh && fast || input.crouch && !sneaks) this.underAsk = true;
    if (!this.underAsk) return;
    this.ducking ||= input.crouch; this.rollAsk = 0; if (fast) input.crouch = false; // it runs up to it on its feet
    const v = Math.max(speed, 2.3); if (g.d > v * DOWN + .45) return;
    this.underAsk = false; this.absorb = 0; this.climbAsk = false;
    const end = (g.end - this.x) * f, next = Math.min(this.decks.gapAhead(g.end + f * .1, f, 4)?.d ?? 9, wallAhead(this.decks.solid, g.end + f * .1, f, 4).d);
    this.turn_ = new TumbleUnder(this.pose, this.footwork.foremost, speed, end, end + next - .5, clamp((g.d - .1) / v, .14, DOWN), this.ground); this.squeeze();
  }
  // ---------- crawling ----------
  private creep: Creep | null = null;
  /** On hands and knees, or flat on the belly. */
  get creeping() { return this.creep !== null; }
  /** How flat he lies, 0 to 1. */
  get flat() { return this.creep ? clamp(this.creep.low.x, 0, 1) : 0; }
  /** Something too low even to roll under, close by on the way he goes. */
  private lowAhead() { const { input, facing: f } = this, g = input.move * f > 0 ? this.decks.gapAhead(this.x, f, 1.1) : null; return !!g && g.high < ROLLS && g.high >= LIES; }
  private maySink() {
    const { input } = this; if (!(input.crawl || input.crouch && this.lowAhead())) return false;
    return this.grounded && this.duck.x > .7 && Math.abs(this.vx) < 1.9 && this.arms > 0 && !this.sliding && !this.turn_ && !this.roll && !this.move && !this.perch && !this.rungs && !this.swing && !this.hang && !this.zip && !this.cling && !this.along && this.jumpT < 0 && this.stun < .3 && this.wading < .05 && !Object.keys(this.reach).length && Math.abs(slopeOf(this.ground, this.x)) < .7;
  }
  private creepOn(on: Creep, dt: number) {
    const { input, height: h, decks, x } = this, f = this.facing, here = this.ground(x);
    // Whatever is asked for on foot gets him up first, if there is room.
    const leave = input.jump || input.flip || this.flipAsk > 0 || input.forth || input.back, near = decks.lowest(x - (f > 0 ? .35 : .75), x + (f > 0 ? .75 : .35)) - here; input.jump = input.flip = input.forth = input.back = false; this.jumpAsk = this.rollAsk = this.flipAsk = this.tap.ask = 0; this.stun = Math.max(0, this.stun - dt * 1.3);
    if (on.down && near > SNEAKS && !on.turning && (leave || !input.crawl && !(input.crouch && this.lowAhead()))) on.rise();
    const far = (way: number) => Math.min(wallAhead(decks.solid, x, way, 1.8).d, edgeAhead(decks.solid, x, way, 1.8) + (way === f ? .25 : .3)), ahead = on.low.x > .5 ? 1.25 : 1.5;
    const close = Math.min(far(f), decks.gapAhead(x, f, 1)?.d ?? 9); if (!on.down && close < .9 && far(-f) > .75) this.x -= f * Math.min(.9 - close, 2.4 * dt); // room for the head to come down in front of a wall
    on.x = this.x; on.v = this.vx;
    const p = this.pose = on.step(dt, f, { move: clamp(input.move, -1, 1), hurry: Math.max(input.run, input.sprint), room: decks.lowest(x - (f > 0 ? 1.1 : ahead), x + (f > 0 ? ahead : 1.1)) - here, ahead: far(f), behind: far(-f), up: leave, heavy: this.heavy });
    if (on.mirror) this.flip();
    this.x = on.x; this.vx = this.lastVx = on.v; h.x = p.pelvis.y; h.v = 0; this.floor.reset(this.ground(this.x)); this.duck.reset(1); this.kneel.reset();
    this.hand.forEach((q, i) => { q.x.reset(p.hands[i].x); q.y.reset(p.hands[i].y); }); this.footwork.carry(p.ankles, p.soles);
    if (on.done) { this.creep = null; this.comeUp(p, on.lead); this.duck.reset(input.crouch ? 1 : .8); }
  }
  /** Too tall for a gap that is still open around its feet. */
  private stopAtGap(dt: number) {
    if (!this.grounded || this.input.crouch && this.duck.x > .8) return;
    for (const way of [1, -1]) { const g = this.decks.gapAhead(this.x, way, .36); if (g && g.high < TALL) { if (this.vx * way > 0) this.vx = 0; this.x -= way * Math.min(.36 - g.d, 1.5 * dt); } }
  }

  /** Getting about with one leg or none, instead of everything else. */
  private goLimping(dt: number) {
    const { input, height: h } = this, legs = [0, 1].filter(i => !this.missing[i]), f = this.facing;
    if (legs.length && input.move * f < 0 && !(this.limp instanceof Hop && this.limp.air)) this.flip();
    const now = { ...this.pose, facing: this.facing, tilt: this.pose.tilt * f * this.facing, soles: this.pose.soles.map(a => a * f * this.facing) };
    const l = this.limp ??= legs.length ? new Hop(now, legs[0], this.vx, this.ground, GRAVITY) : new Crawl(now, [2, 3].filter(i => !this.missing[i]), this.vx, this.ground, GRAVITY);
    l.x = this.x; l.vx = this.vx;
    const p = this.pose = l.step(dt, { move: input.move, run: input.run, sprint: input.sprint, jump: input.jump, control: this.control, heavy: this.heavy }, this.facing);
    input.jump = input.forth = input.back = false; this.jumpAsk = this.rollAsk = this.flipAsk = this.tap.ask = this.carried = 0; this.stun = Math.max(0, this.stun - dt * 1.3);
    this.x = l.x; this.vx = this.lastVx = l.vx; h.x = p.pelvis.y; h.v = l.vy; this.grounded = !l.air; this.landed = l.hit; this.buckled = l.buckled;
    this.hand.forEach((q, i) => { q.x.reset(p.hands[i].x); q.y.reset(p.hands[i].y); });
    this.footwork.carry(p.ankles, p.soles); this.floor.reset(this.ground(this.x));
  }
  /** Lying or crawling on the ground. */
  get crawling() { return this.limp instanceof Crawl; }
  get arms() { return +!this.missing[2] + +!this.missing[3]; }
  /** Is it in a position to handspring away from something at x? */
  canRetreat(from: number) {
    if (this.missing[0] || this.missing[1] || !this.arms) return false;
    if (this.ride || this.creep || this.swim || this.swing || this.zip || this.glide || this.cling || this.hang || this.along || this.rungs || this.perch || this.move || this.sliding || this.jumpT >= 0 && !this.grounded) return false;
    if (this.turn_ instanceof Handspring && (from - this.x) * this.facing < 0) return false;
    return this.springRoom(Math.sign(this.x - from) || -this.facing);
  }
  /** Take in the force of a blast at x and work it off in back handsprings, one after the other. In the air or in a roll it finishes that first. */
  retreat(from: number, force: number) { this.carried += force; this.blastX = from; }
  /** Level, open ground behind it. */
  private springRoom(back: number) {
    const { x } = this, here = this.decks.solid(x);
    let room = !atEnd(x + back * SPRING_ROOM, .6);
    for (let u = .1; u < SPRING_ROOM && room; u += .1) room = Math.abs(this.decks.solid(x + back * u) - here) < .12 + u * .3 && Math.abs(this.decks.solid(x + back * u) - this.decks.solid(x + back * (u - .1))) < .1;
    return room;
  }
  private spring() {
    const turned = (this.blastX - this.x) * this.facing < 0;
    if (this.sliding || !this.springRoom(turned ? this.facing : -this.facing)) { this.stun = Math.max(this.stun, Math.min(1, this.carried)); this.carried = 0; return; } // no room: the rest makes it stagger
    if (turned) { // it faces what it backs away from
      this.flip();
      this.pose = { ...this.pose, facing: this.facing, tilt: -this.pose.tilt, soles: this.pose.soles.map(a => -a) };
    }
    const force = this.carried; this.carried = force > SPEND ? force - SPEND : 0; this.jumpT = -1; this.absorb = 0; this.reach = {}; this.climbAsk = false;
    this.turn_ = new Handspring(this.pose, this.footwork.foremost, force, this.ground);
  }
  // ---------- grappling hook ----------
  readonly hook: Grapple; /** Seconds in which a press still counts. */ private hookAsk = 0;
  /** Whom he could catch with it: where that one's chest is, and if it is somebody he fights. */
  prey: { at: Vec; hostile: boolean } | null = null;
  /** The other one's hook is on its way to him: seconds until it is there. */
  incoming: number | null = null;
  /** Somebody to fight is about, near or a little further away. */
  get duels() { return !!this.prey && (this.prey.hostile || this.fists.engaged) && Math.abs(this.prey.at.x - this.x) < SNARES.far; }
  /** Where a hook thrown now would catch somebody: a little away, before him, nothing in between; or wherever he points. */
  private get bait(): Vec | null {
    const { prey: p, toward: t, pose } = this; if (!p || !this.upright) return null; const s = mix(pose.shoulders[0], pose.shoulders[1], .5), x = p.at.x - s.x, y = p.at.y - s.y, d = Math.abs(p.at.x - this.x); if (d < SNARES.near || d > SNARES.far || Math.abs(y) > 1.2 || x * this.facing < 0) return null;
    if (t ? Math.abs(Math.atan2(t.y, Math.abs(t.x)) - Math.atan2(y, Math.abs(x))) > .3 || t.x * x < 0 : !this.duels) return null; return sees(this.decks, s, p.at) ? p.at : null;
  }
  /** He pulls somebody in: the line runs to there, and how far that one has come, 0 to 1. */
  tug: { to: Vec; k: number } | null = null;
  /** Both hands on the line and in to the chest, with his weight behind it. */
  private drawIn() {
    const { tug, facing: f } = this; if (!tug) return; const q = this.pose = leaned(this.pose, -.3 * Math.sin(Math.PI * clamp(tug.k * .8 + .15, 0, 1)), 0); q.elbows = [...q.elbows]; q.hands = [...q.hands];
    for (const i of [0, 1]) if (!this.missing[2 + i]) { const s = q.shoulders[i], d = Math.hypot(tug.to.x - s.x, tug.to.y - s.y) || 1, r = Math.min(d, lerp(.56, .2, smooth(tug.k)) - i * .1); [q.elbows[i], q.hands[i]] = bend(s, { x: s.x + (tug.to.x - s.x) * r / d, y: s.y + (tug.to.y - s.y) * r / d - .12 * tug.k }, SIZE.upper, SIZE.fore, -1, f); }
  }
  /** Both hands free, or on another line. */
  private get mayHook() { return !(this.adrift || !this.arms || this.line.broken || this.missing[0] || this.missing[1] || this.rungs || this.creep || this.hang || this.zip || this.roll || this.perch || this.move || this.turn_ && !this.towed || this.swim || this.stun >= .3 || Object.keys(this.reach).length); }
  /** Seconds the button has been held, and which way he points. */
  private choosing = 0; private looks = 0; private toward: Vec | null = null;
  /** How far he is in the stance, 0 to 1. */
  private ready = 0; private braced = 0;
  /** Taking aim on his feet: one foot forward and one back, knees bent, looking where the hook is to go. */
  private takeAim(dt: number) {
    const { hook, input, facing: f } = this, busy = hook.state === 'throw' || hook.state === 'out' || !!this.taut, choosing = this.choosing > CHOOSE && hook.free, still = this.grounded && this.mayHook && !this.turn_ && !this.swing && !this.cling && !this.along && !this.sliding && this.jumpT < 0 && Math.abs(this.vx) < .7 && !input.move && this.duck.x < .2 && Math.abs(slopeOf(this.ground, this.x)) < HOLD;
    if (still && choosing && this.toward && this.toward.x * f < -.35) this.turnBack();
    this.ready = clamp(this.ready + (still && (choosing || busy) ? dt / .2 : -dt / (still || this.stun > .15 ? .34 : .14)), 0, 1); if (!this.ready || this.turn_ || !this.grounded) { if (!this.grounded || this.turn_) this.ready = 0; return; }
    const p = this.pose, lead = this.footwork.foremost, k = smooth(this.ready), to = hook.sight ?? hook.caught ?? hook.aim, s = p.shoulders[0], up = to ? clamp(Math.atan2(to.y - s.y, Math.abs(to.x - s.x)) / RAD, -40, 70) : 0;
    const { taut } = this, back = this.braced = clamp(this.braced + clamp((taut ? .3 + .7 * taut.pull : 0) - this.braced, -5 * dt, 5 * dt), 0, 1);
    const stand = blend(READY, BRACED, back), shape = blend(shapeOf(p, lead), { ...stand, tilt: stand.tilt - up * .14 * (1 - back), head: stand.head - up * .45 }, k), own = build(shape, lead, 0, this.facing), shake = taut && taut.pull > .8 ? Math.sin(this.time * 70) * (.004 + .008 * this.loosening) : 0;
    const rest = moved(own, taut ? taut.feet - (own.ankles[0].x + own.ankles[1].x) / 2 + shake : p.pelvis.x, 0); // his feet stay, the weight goes back
    const foot = rest.ankles.map(a => this.ground(a.x) + SIZE.foot.height), y = Math.max(...rest.ankles.map((a, i) => foot[i] - a.y)), q = moved(rest, 0, lerp(p.pelvis.y, y, k)), step = (i: number) => .05 * Math.max(0, Math.sin(Math.PI * clamp(this.ready * 1.6 - (i === lead ? 0 : .6), 0, 1))); // one foot after the other
    for (const i of [0, 1]) { [q.knees[i], q.ankles[i]] = bend(q.hips[i], { x: q.ankles[i].x, y: Math.max(foot[i], lerp(q.ankles[i].y, foot[i], k)) + step(i) }, SIZE.thigh, SIZE.shin, 1, this.facing); q.soles[i] = lerp(p.soles[i], Math.atan(slopeOf(this.ground, q.ankles[i].x)), k); }
    if (taut) for (const i of [0, 1]) { // both hands on the line, drawn in to the chest
      const sh = q.shoulders[i], h = hook.head, d = Math.hypot(h.x - sh.x, h.y - sh.y) || 1, r = Math.min(d, lerp(.55, .36, taut.pull) - i * .1), to = { x: sh.x + (h.x - sh.x) * r / d, y: sh.y + (h.y - sh.y) * r / d - .1 * taut.pull };
      [q.elbows[i], q.hands[i]] = bend(sh, mix(q.hands[i], to, smooth(back / .3)), SIZE.upper, SIZE.fore, -1, this.facing);
    }
    this.pose = q;
  }
  /** Its rope: how worn it is, and the spare ones. */
  readonly line = new Line(); private pressed = false; private force = 0;
  /** It gave way under him: down he goes, without a hand on anything. */
  unroped = false;
  private lineOn(dt: number) {
    const { hook, line, input, heavy } = this, press = input.hook || input.aiming, fast = Math.hypot(this.vx, this.height.v), pulled = WEAR.metre * (1 + WEAR.tension * this.force) * dt, { turn_: turn } = this;
    this.unroped = false; line.step(dt, this.x, this.pose.pelvis.y, true);
    if (hook.state === 'held') {
      const cost = this.taut ? WEAR.strain * this.taut.pull * dt : turn instanceof Tow ? turn.strength !== null ? WEAR.second * dt : turn.speed * pulled : this.reeling ? fast * .4 * WEAR.metre * dt : this.zip ? fast * pulled : this.swing ? WEAR.second * (1 + fast / 6) * dt : 0;
      if (line.wear(cost * heavy)) this.snap(); else if (this.gives !== null && !this.taut && (this.gives -= dt) <= 0) this.tearOut();
    }
    if (line.broken) {
      if (press && !this.pressed) line.ask();
      const calm = this.grounded && !this.sliding && !this.turn_ && !this.roll && !this.move && !this.perch && !this.rungs && !this.hang && !this.cling && !this.creep && !this.swim && !this.missing[0] && !this.missing[1] && this.arms > 0 && this.jumpT < 0 && this.stun < .3 && Math.abs(this.vx) < 2;
      line.tie(dt, lerp(1.7, .9, this.control) * (this.arms < 2 ? 2 : 1), calm);
      if (!line.broken) this.hookAsk = this.choosing = 0;
    }
    this.pressed = press;
    this.ties = clamp(this.ties + (line.wanted && line.tied > 0 ? dt / .18 : -dt / .2), 0, 1); if (this.ties) this.tying();
  }
  /** How far his hands are at the knot, 0 to 1. */
  private ties = 0;
  /** Both hands before the belly, winding the rope round and pulling it tight, with his eyes on it. */
  private tying() {
    const p = this.pose, f = this.facing, k = smooth(this.ties), a = this.time * 13, c = mix(p.shoulders[0], p.pelvis, .52);
    const q = this.pose = { ...p, headAngle: p.headAngle - f * .35 * k, elbows: [...p.elbows], hands: [...p.hands] };
    for (const i of [0, 1]) if (!this.missing[2 + i]) [q.elbows[i], q.hands[i]] = bend(p.shoulders[i], mix(p.hands[i], { x: c.x + f * (.3 + (i ? .035 : .055) * Math.cos(a + i * 2.6)), y: c.y + (i ? .03 : .06) * Math.sin(a + i * 2.6) }, k), SIZE.upper, SIZE.fore, -1, f);
  }
  /** The rope snaps, whatever he is doing on it. */
  private snap() {
    const { hook, line, pose: p } = this, one = this.missing[2] ? 1 : 0, stands = this.control >= SURE, { taut } = this; line.snap(hook.line([p.hands[one]]), this.ground);
    if (taut) { this.taut = null; this.torn = { at: { ...hook.head }, stands, snapped: true }; this.shove(-this.facing * (stands ? 2.8 : 1.4), .8); }
    else this.lineGone(stands);
    hook.stow(); this.hookAsk = this.choosing = 0;
  }
  /** Nothing pulls him any more, wherever he is on his way. */
  private lineGone(stands: boolean) {
    const { turn_: turn } = this;
    if (turn instanceof Tow) { const { falling, speed } = turn; this.offTow(turn); this.jumpAsk = 0; if (!falling && !stands && speed > 3) this.unroped = true; }
    else if (this.swing || this.zip) { this.letGoOfRope(); this.offEdge = .3; this.fallFrom(this.pose); }
    this.reeling = 0;
  }
  /** Weak ground and walls, where the hook does not hold well. */
  soft: readonly Soft[] = [];
  /** How much the ground bears at the spot the hook aims at, or null. */
  get aimedFirm() { return this.hook.aim && firmness(this.soft, this.hook.aim); }
  /** Seconds the hook still holds what pulls on it, or null: for good. */
  private gives: number | null = null;
  /** Too much for the ground it is in, it comes out after a moment. `load`: 1 = the hardest he can pull. */
  private loads(load: number) { const firm = firmness(this.soft, this.hook.caught!); this.gives = load <= firm ? null : (.12 + .45 * firm / load) * lerp(.8, 1.25, this.any()); }
  /** Where the hook has just come out of weak ground while it pulled him. */
  slipped: Vec | null = null;
  private tearOut() { this.gives = null; this.slipped = { ...this.hook.head }; this.line.wear(WEAR.tear * .5, false); this.lineGone(this.control >= SURE); this.hook.back(); this.hookAsk = this.choosing = 0; }
  private hookOn(dt: number) {
    if (this.tripped) return; // down he goes: too late to throw again
    { const { hook, input } = this; if (hook.holds) { this.snared += dt; input.hook = input.aiming = false; if (this.snared > 1.6) hook.back(); } else this.snared = 0; if (this.waits.hook && this.duels && (hook.state === 'in' || hook.state === 'back')) input.hook = input.aiming = false; if (this.prey) hook.after(this.prey.at); } // not again and again
    this.takeAim(dt); this.lineOn(dt);
    const { hook, input, pose: p } = this, on = this.swing, s = mix(p.shoulders[0], p.shoulders[1], .5), ready = this.mayHook;
    // A tap goes for the nearest target; held, he points and it goes there when the button is let go.
    if (input.aiming || input.hook) this.toward = this.choosing > CHOOSE ? input.aim : null; else if (!this.hookAsk) this.toward = null;
    if (this.taut) { this.strain(this.taut, dt, ready); if (this.taut || hook.state === 'held') { hook.step(dt, p, 0, false, 1); return; } }
    if (input.hook && !this.toward && this.choosing > CHOOSE && hook.aim) this.toward = { x: hook.aim.x - s.x, y: hook.aim.y - s.y }; // what was marked when he let go
    this.choosing = input.aiming ? this.choosing + dt : 0;
    this.hookAsk = input.hook ? .3 : Math.max(0, this.hookAsk - dt); input.hook = false;
    if (hook.state === 'held' && (hook.rope ? on?.rope !== hook.rope : !this.zip && !this.towed && !this.taut && !this.reeling && !hook.holds)) hook.back();
    if (this.reeling) this.reel(dt);
    if (this.turn_ instanceof Tow) { this.turn_.held = hook.state === 'held' && !(this.choosing > CHOOSE); this.turn_.line = hook.state === 'held' || hook.state === 'throw' || hook.state === 'out'; }
    if (hook.last && on?.rope !== hook.last) hook.last = null;
    if (hook.free && ready) { if (this.choosing > CHOOSE || this.hookAsk || !(this.looks = (this.looks + 1) % 8)) if (this.glide) hook.scan(this.decks, s, this.facing, this.choosing > CHOOSE, this.toward); else hook.look(this.decks, s, Math.abs(input.move) > .2 ? Math.sign(input.move) : on && Math.abs(on.v.x) > .8 ? Math.sign(on.v.x) : this.facing, !!on, this.choosing > CHOOSE, this.toward, this.grounded && !this.sliding); if (hook.aim?.floor && this.sea(hook.aim.x) !== this.ground(hook.aim.x)) hook.aim = null; const { bait } = this; if (bait) { hook.aim = { x: bait.x, y: bait.y, foe: true }; if (this.choosing > CHOOSE) hook.sight = hook.aim; } else if (hook.aim?.foe) hook.aim = hook.sight = null; } else hook.blind();
    if (this.hookAsk && this.duels && !this.toward && !hook.aim) this.hookAsk = 0; // nothing there: not wasted
    if (this.hookAsk && ready && hook.free && !hook.holds) { this.hookAsk = 0; this.aimed = !!this.toward; if (this.duels) this.waits.hook = SNARES.again; hook.throw(s, this.facing); }
    if (!hook.step(dt, p, this.missing[2] ? 1 : 0, !!on, lerp(1.25, .85, this.control), this.arms > 1 && !on && !this.turn_ && !this.glide)) return;
    if (hook.caught!.foe) { hook.bite(); return; } // the rest is between the two of them
    if (this.glide) { hook.bite(); this.loads(SLINGS); this.reeling = dt; this.line.wear(WEAR.catch * this.heavy, false); return; }
    // Aimed at it and standing still, he first takes up the line and waits.
    if (ready && this.aimed && !this.turn_ && !on && !this.cling && !this.along && this.grounded && this.jumpT < 0 && !input.move && Math.abs(this.vx) < 1 && (hook.caught!.floor || hook.caught!.corner || hook.caught!.surface)) { hook.bite(); this.taut = { t: 0, pull: 0, on: false, feet: (p.ankles[0].x + p.ankles[1].x) / 2, over: 0, takes: 0 }; return; }
    this.pullIn(0);
  }
  /** It was aimed, not just thrown at the nearest thing. */
  private aimed = false; private snared = 0;
  /** Braced against the line before he lets it pull him: for how long, how hard he pulls on it, 0 to 1, whether he does so now, and where his feet are. */
  private taut: { t: number; pull: number; on: boolean; feet: number; /** Seconds he has kept pulling with all his strength, and how many of them the hook can take. */ over: number; takes: number } | null = null;
  /** How much tension he has put on the line, 0 to 1, while he waits there; otherwise null. */
  get tension() { return this.taut && this.taut.pull; }
  /** How near the hook is to coming loose, 0 to 1: he already pulls as hard as he can. */
  get loosening() { return this.taut && this.taut.over > 0 ? clamp(this.taut.over / (this.taut.takes || 1), 0, 1) : 0; }
  /** He has just pulled the hook out of what it held: where, and whether he keeps his feet as the line gives way. */
  torn: { at: Vec; stands: boolean; /** It was the rope, not the hook. */ snapped?: boolean; /** The ground was too weak. */ soft?: boolean } | null = null;
  private strain(on: NonNullable<Body['taut']>, dt: number, ready: boolean) {
    const { hook, input } = this, go = input.hook; input.hook = false; this.hookAsk = this.choosing = 0; hook.blind();
    if (!ready || !this.grounded || this.jumpT >= 0 || this.sliding || input.crouch || this.turn_ || this.swing || this.stun > .25 || hook.state !== 'held') { this.taut = null; if (hook.state === 'held') hook.back(); return; }
    if (input.aiming) { on.on = true; on.pull = Math.min(1, on.pull + dt / lerp(1.5, .9, this.control)); } else if (!go && !on.on) on.t += dt;
    const firm = firmness(this.soft, hook.caught!), soft = firm < 1;
    if (input.aiming && on.pull >= clamp((firm - LIGHT) / (1 - LIGHT), .12, 1)) {
      on.takes ||= lerp(.5, 1.2, this.control) * lerp(.75, 1.25, this.any()) * (soft ? lerp(.35, .8, firm) : 1); on.over += dt;
      const s = this.pose.shoulders[0], c = hook.caught!, d = Math.hypot(s.x - c.x, s.y - c.y) || 1, out = LOOSE * this.loosening ** 2; hook.head = { x: c.x + (s.x - c.x) / d * out, y: c.y + (s.y - c.y) / d * out }; // it works itself out
      if (on.over > on.takes) { this.taut = null; this.torn = { at: { x: c.x, y: c.y }, stands: this.control >= SURE, soft }; this.line.wear(WEAR.tear, false); hook.back(); this.shove(-this.facing * (this.torn.stands ? 2.8 : 1.4), .8); return; }
    }
    if (go || on.on && !input.aiming || on.t > WAITS) { this.taut = null; this.pullIn(on.pull < .12 ? 0 : on.pull); }
  }
  /** The line pulls him there, the harder the more tension he has put on it. */
  private pullIn(force: number) {
    const { hook, input, pose: p } = this, on = this.swing, s = mix(p.shoulders[0], p.shoulders[1], .5), ready = this.mayHook;
    const to = hook.caught!, { corner } = to; if (!ready || to.sling || corner && !pullsTo(this.decks, s, corner)) { hook.back(); return; }
    // It caught: whatever speed he has goes with him.
    const v = on ? on.v : this.turn_ instanceof Tow && this.turn_.falling ? this.turn_.v : { x: this.vx, y: this.grounded ? 0 : this.height.v }, stood = this.grounded && this.jumpT < 0;
    const spot = !to.floor ? null : stood ? { at: this.x, far: drags(this.decks, this.x, to.x), way: to.x < this.x ? -1 : 1 } : swoops(this.decks, s, to.x); if (to.floor && !spot?.far) { hook.back(); return; }
    this.letGoOfRope(); this.force = force; if (to.floor || corner || to.surface) this.loads(LIGHT + (1 - LIGHT) * force); else this.gives = null; this.line.wear(WEAR.catch * this.heavy, false);
    if (spot) {
      hook.bite(); if (spot.way !== this.facing) this.turnBack();
      this.turn_ = new Tow(this.pose, this.footwork.foremost, Math.max(0, v.x * spot.way), to, spot.at + spot.way * spot.far, lerp(9, 13, this.control) / Math.sqrt(this.heavy) * lerp(1, FIERCE, force), 1 / this.heavy, this.ground, stood ? null : { v: { ...v }, at: spot.at }, this.grip(stood, force), lerp(1.6, 5, this.control) / Math.sqrt(this.heavy) * (this.arms < 2 ? .4 : 1), force); this.onward = false; this.lipAhead(spot.at + spot.way * spot.far, spot.way, this.turn_, force);
    }
    else if (corner || to.surface) {
      const goal = pulledTo(to), way = corner?.way ?? to.way ?? (Math.abs(goal.x - s.x) > .3 ? Math.sign(goal.x - s.x) : this.facing);
      hook.bite(); if (way !== this.facing) this.turnBack();
      this.zip = new Zip(this.pose, v, to, lerp(6.5, 9.5, this.control) * lerp(1, FIERCE, force), force, force > 0 && this.any() < 1.4 * (1 - this.control / Math.max(.01, NEEDS * force)));
    } else { const { rope, s: at } = hook.hold(s); this.swing = new Swing(rope, at, p, v, this.ground, GRAVITY, q => this.decks.inside(q)); this.slid = true; }
    this.upHeld = input.up; this.downT = input.crouch ? 1 : 0; this.ducked0 = input.crouch;
    this.ledge = this.gap = this.footwork.mark = null; this.touch = null; this.jumpT = this.slideT = this.rising = -1; this.jumpAsk = this.rollAsk = this.flipAsk = this.tap.ask = this.absorb = this.slam = this.spread = this.carried = this.burst = 0; this.climbAsk = this.underAsk = this.settling = false; this.grounded = !!spot && stood; this.walled = false;
    this.duck.reset(); this.kneel.reset(); this.skid.reset(); this.scramble.reset();
  }
  /** How many metres he keeps his feet while the hook drags him: all the way with enough mastery, otherwise some luck is in it; less when he comes down out of the air. */
  private grip(stood: boolean, force: number) { const sure = Math.max(SURE, NEEDS * force); return this.control >= sure ? Infinity : lerp(1.2, 9, this.control / sure) * lerp(.6, 1.7, this.any()) * (stood ? 1 : .7) * (1 - .4 * force); }
  /** Pulled into what the hook holds, faster than he could catch himself: at what speed. */
  slammed = 0;
  /** He has just tripped while the hook drags him. */
  tripped = false;
  /** Faces the other way, just as he is. */
  private turnBack() { this.flip(); const q = this.pose; this.pose = { ...q, facing: this.facing, tilt: -q.tilt, headAngle: -q.headAngle, soles: q.soles.map(a => -a) }; }
  /** At an edge he takes hold and goes on up; on a bare surface hands and feet hold for a while, the longer the better he masters it. */
  private arrive(at: Anchor, v: Vec) {
    if (at.corner) { this.hangAt(at.corner, null); this.onUp = true; return; }
    const f = this.facing, wall = at.surface === 'wall', to = pulledTo(at); if (!wall) for (const [u, back] of [[1.1, -.3], [-.4, .3]]) for (let i = 0; i < 4 && !this.decks.inside({ x: to.x + f * u, y: at.y + .05 }); i++) to.x += f * back; // all of him under it
    this.cling = new Cling(this.pose, v, at.surface!, wall ? { x: at.x, y: to.y } : { x: to.x, y: at.y }, f, lerp(1.6, 5, this.control) / Math.sqrt(this.heavy) * (this.arms < 2 ? .4 : 1) * lerp(.2, 1, firmness(this.soft, at))); this.ducked0 = this.input.crouch;
  }
  /** Holding on to a wall or a ceiling; jump leaps off it, crouch lets go. */
  private cling: Cling | null = null;
  /** How much longer he can hold on, 1 to 0, or null. */
  get strength() { return this.turn_ instanceof Tow ? this.turn_.strength : this.cling && this.cling.left; }
  private clingOn(on: Cling, dt: number) {
    const { input, facing: f } = this, wall = on.surface === 'wall'; if (!input.crouch) this.ducked0 = false; const jump = input.jump && on.t > .15, drop = input.crouch && !this.ducked0; input.jump = false; this.jumpAsk = this.rollAsk = this.flipAsk = this.tap.ask = 0; this.stun = Math.max(0, this.stun - dt * 1.3);
    if (drop && !wall) on.tire();
    const p = this.pose = on.step(dt, this.heavy), h = this.height; this.x = p.pelvis.x; this.vx = this.lastVx = on.v.x; h.x = p.pelvis.y; h.v = on.v.y; this.offX.reset(); this.lean.reset(.05);
    this.hand.forEach((q, i) => { q.x.reset(p.hands[i].x); q.y.reset(p.hands[i].y); }); this.footwork.carry(p.ankles, p.soles); this.floor.reset(this.ground(this.x));
    const low = wall && h.x - this.ground(this.x) < STAND * .96, gone = wall && !this.decks.inside({ x: p.hands[0].x + f * .12, y: p.shoulders[0].y - .3 });
    if (!jump && !(drop && wall) && !low && !gone && !on.off_) return;
    this.cling = null; this.offEdge = .3; this.comeUp(p, -1); this.crouch.reset(); this.absorb = 0; this.rising = -1; this.lean.reset(.1); this.grounded = false; this.vx = 0; h.v = Math.min(0, h.v);
    if (low && !jump) { // down at the foot of it
      this.offEdge = 0; this.grounded = true; h.v = 0; this.floor.reset(this.ground(this.x)); this.absorb = .5; const c = this.quiet(dt, false); c.grounded = true;
      this.footwork.carry([0, 1].map(i => ({ x: this.x + f * (.12 - i * .14), y: this.ground(this.x) + SIZE.foot.height })), [0, 0]); this.footwork.land(c, -1); return;
    }
    if (jump) { if (wall) { this.flip(); this.vx = -f * 3.8; h.v = 4.2; } else this.vx = clamp(input.move, -1, 1) * 2.6; }
    this.lastVx = this.vx; const left = fallTime(h.v, h.x - this.sea(this.x + this.vx * .4) - STAND * .93, GRAVITY); this.flight = { since: .05, left, lead: jump && wall ? this.footwork.foremost : -1, how: left > FALL_TIME ? 'fall' : undefined, first: this.footwork.foremost };
  }
  /** Being pulled up to an edge by the hook; crouch was already down then; and he goes on up over it by himself. */
  private zip: Zip | null = null; private ducked0 = false; private onUp = false;
  private zipOn(on: Zip, dt: number) {
    const { input, facing: f } = this; if (!input.crouch) this.ducked0 = false; const drop = input.crouch && !this.ducked0 || on.t > 3, jump = input.jump && on.t > .15; input.jump = false; this.jumpAsk = this.rollAsk = this.flipAsk = this.tap.ask = 0; this.stun = Math.max(0, this.stun - dt * 1.3);
    const p = this.pose = on.step(dt, f, this.heavy); this.x = p.pelvis.x; this.vx = this.lastVx = on.v.x; this.height.x = p.pelvis.y; this.height.v = on.v.y; this.offX.reset(); this.lean.reset(.05);
    this.hand.forEach((h, i) => { h.x.reset(p.hands[i].x); h.y.reset(p.hands[i].y); }); this.footwork.carry(p.ankles, p.soles); this.floor.reset(this.ground(this.x));
    if (on.done && on.wild) { this.zip = null; this.slammed = Math.hypot(on.v.x, on.v.y); this.crash = on.v.x || f; this.struck = { at: { ...on.anchor }, v: this.slammed }; return; }
    if (on.done) { this.zip = null; this.arrive(on.anchor, on.v); return; }
    if (!drop && !jump) return;
    this.zip = null; this.offEdge = .3; this.comeUp(p, -1); this.crouch.reset(); this.absorb = 0; this.rising = -1; this.lean.reset(.1); if (drop) { this.vx *= .5; this.height.v = Math.min(1, this.height.v); }
    this.lastVx = this.vx; const { x: h, v } = this.height, left = fallTime(v, h - this.sea(this.x + this.vx * .4) - STAND * .93, GRAVITY);
    this.flight = { since: .05, left, lead: -1, how: left > FALL_TIME ? 'fall' : undefined, first: this.footwork.foremost };
  }
  /** Out of a move in the air into an ordinary fall, with the speed he has. */
  private fallFrom(p: Pose, free = false) {
    this.comeUp(p, -1); this.crouch.reset(); this.absorb = 0; this.rising = -1; this.lean.reset(.1); this.grounded = false; this.lastVx = this.vx;
    const { x: h, v } = this.height, left = fallTime(v, h - this.sea(this.x + this.vx * .4) - STAND * .93, GRAVITY); this.flight = { since: .05, left, lead: -1, how: left > FALL_TIME ? 'fall' : undefined, first: this.footwork.foremost, free };
  }
  // ---------- vehicles ----------
  /** Those that stand about, and the one he is on. */
  rides: readonly Vehicle[] = []; ride: Ride | null = null; private upside = 0;
  get riding() { return this.ride !== null; }
  /** Thrown off, or jumped off too fast: with this speed, turning this fast, and what the jolt was that did it, m/s. */
  thrown: { v: Vec; spin: number; jolt: number; /** He chose to. */ leapt?: boolean } | null = null;
  /** One within reach, if his hands and feet are free for it. */
  get rideNear() { return !this.ride && !this.post && this.arms > 0 && this.upright && this.mayShoot && !this.sliding ? this.rides.filter(q => !q.driver && Math.abs(q.speed) < 2 && Math.abs(q.at.x - this.x) < (q.spec.two ? .95 : 1.35) && Math.abs(q.at.y - this.ground(this.x)) < 1.3).sort((a, b) => Math.abs(a.at.x - this.x) - Math.abs(b.at.x - this.x))[0] ?? null : null; }
  private getOn(q: Vehicle) {
    this.gun.holster(); this.again = this.later = false; this.next = null; this.shootAsk = 0; if (q.way !== this.facing && q.spec.two) q.turnRound();
    this.ride = new Ride(q, this.pose, this.ground); this.vx = this.lastVx = 0; this.upside = 0; this.grounded = false; this.duck.reset(); this.kneel.reset(); this.footwork.mark = null; this.ledge = this.gap = null; this.touch = null; this.driven = this.pushed = 0;
  }
  private rideOn(on: Ride, dt: number) {
    const { input } = this, q = on.on, two = q.spec.two, ask = { move: input.move, run: input.run, sprint: input.sprint, back: input.up, down: input.crouch, hop: input.jump, brake: input.jump || input.charge, skill: this.control };
    if (input.flip && !q.flying && Math.abs(q.speed) < 3 && !on.leaving) q.turnRound(); if (input.stow && on.t > .7) { input.stow = false; this.getOff(on); if (!this.ride) return; }
    input.jump = input.flip = input.forth = input.back = input.hook = input.aiming = input.stow = input.shoot = input.swap = input.nade = input.tossing = input.hurling = input.blade = false; input.aim = null; this.jumpAsk = this.rollAsk = this.flipAsk = this.tap.ask = 0; this.stun = Math.max(0, this.stun - dt * 1.3);
    const p = this.pose = on.step(dt, ask, this.control, [!this.missing[2], !this.missing[3]]); this.facing = p.facing; this.x = p.pelvis.x; this.vx = this.lastVx = q.v.x; this.height.x = p.pelvis.y; this.height.v = q.v.y; this.offX.reset(); this.lean.reset(.05); this.grounded = false;
    this.hand.forEach((h, i) => { h.x.reset(p.hands[i].x); h.y.reset(p.hands[i].y); }); this.footwork.carry(p.ankles, p.soles); this.floor.reset(this.ground(this.x));
    if (on.done) { this.ride = null; on.drop(); const keep = this.input; this.place(this.x, this.facing, STAND); this.input = keep; return; }
    if (on.leaving || on.t < .6) return;
    // What throws him off: his head or his back on the ground, a wall, a landing too hard to hold on, or lying there upside down.
    const { jolt, slope } = q, way = Math.sign(q.v.x - jolt.x) || this.facing, along = -(jolt.x * Math.cos(slope) + jolt.y * Math.sin(slope)) * way, down = Math.abs(jolt.y * Math.cos(slope) - jolt.x * Math.sin(slope)), holds = lerp(.8, 1.35, this.control);
    const under = [p.head, p.spine[2]].some(h => h.y - .07 < this.ground(h.x) || this.decks.inside(h)), hard = Math.max(along / (q.spec.holds * holds), down / ((two ? 13 : 19) * holds)); this.upside = q.upset && !q.flying ? this.upside + dt : 0;
    if (under || hard > 1 || this.upside > .5) { const b = { x: q.v.x - jolt.x * .8, y: q.v.y }, l = Math.max(along, down * .5, under ? Math.hypot(b.x, b.y) * .5 : 0); this.offRide({ x: b.x * (two ? .9 : .55), y: Math.max(.6, Math.min(b.y, 6)) + Math.min(3.2, Math.abs(b.x) * .16) }, -this.facing * Math.min(5, Math.abs(b.x) * .3), l); return; }
    if (this.sea(q.at.x) > q.at.y + .25) { on.drop(); this.ride = null; this.fallFrom(p, true); }
  }
  private offRide(v: Vec, spin: number, jolt: number, leapt = false) { this.ride?.drop(); this.ride = null; this.thrown = { v, spin, jolt, leapt }; this.vx = this.lastVx = v.x; this.fallFrom(this.pose, true); }
  /** Standing still he steps off. On the move he leaps off, and has to run it out; from too fast he can only roll. */
  private getOff(on: Ride) {
    const { v } = on.on, fast = Math.abs(v.x); if (fast < 3 && !on.on.flying) { on.leave(); return; }
    if (fast > lerp(6.5, 11, this.control)) { this.offRide({ x: v.x * .9, y: Math.max(v.y, 0) + 2.6 }, -Math.sign(v.x) * 2.5, 0, true); return; }
    on.drop(); this.ride = null; this.vx = v.x; this.height.v = Math.max(v.y, 0) + 3.2; if (v.x * this.facing < -1) this.turnBack(); this.fallFrom(this.pose, true);
  }
  // ---------- wingsuit ----------
  private glide: Glide | null = null; private pressing = false;
  get gliding() { return this.glide !== null; }
  /** Going round in a loop. */
  get looping() { return !!this.glide?.looping; }
  /** How far the wings are open, 0 to 1. */
  get wings() { return this.glide ? this.glide.open : 0; }
  /** He came down faster than his legs can run. */
  skids = false;
  /** Jump, pressed once more high enough in the air, spreads the wings; also in the middle of a flip. Again, and he folds them. */
  private spread_(dt: number) {
    const { input, turn_: turn } = this, press = input.jump || input.charge, fresh = press && !this.pressing; this.pressing = press; if (!fresh) return;
    if (this.glide) { if (this.glide.t > .25 && !this.glide.looping) { input.jump = false; this.jumpAsk = 0; this.fold(this.glide); } return; }
    const flips = turn instanceof Flip || turn instanceof Dismount || turn instanceof Plunge;
    if (this.grounded && !flips || turn && !flips || this.arms < 2 || this.missing[0] || this.missing[1] || this.stun >= .3 || this.swing || this.zip || this.cling || this.hang || this.along || this.rungs || this.perch || this.move || this.swim || this.roll || this.creep || this.hook.state === 'held') return;
    const p = this.pose, v = flips ? { x: (p.com.x - this.before.x) / dt, y: (p.com.y - this.before.y) / dt } : { x: this.vx, y: this.height.v }, room = p.pelvis.y - this.sea(p.pelvis.x) - STAND;
    if (room < 1.4 || fallTime(v.y, room, GRAVITY) < .5) return; // too low: that press is for the next jump
    input.jump = false; this.jumpAsk = this.rollAsk = this.flipAsk = 0; if (v.x * this.facing < -1) this.turnBack();
    this.turn_ = null; this.grounded = false; this.reach = {}; this.ledge = this.gap = this.footwork.mark = null; this.touch = null; this.jumpT = this.slideT = -1; this.glide = new Glide(this.pose, v, this.facing, GRAVITY, () => this.any());
  }
  /** Seconds the line has been pulling him on in flight, or 0. */
  private reeling = 0;
  /** The line slings him towards where it bit, mostly onwards; before he gets there it lets go, and he can turn the speed into height. */
  private reel(dt: number) {
    const { hook, glide, facing: f, input } = this; if (!glide || hook.state !== 'held') { this.reeling = 0; if (hook.state === 'held') hook.back(); return; }
    const p = this.pose, s = p.shoulders[0], h = hook.head, d = Math.hypot(h.x - s.x, h.y - s.y) || 1, u = { x: (h.x - s.x) / d, y: (h.y - s.y) / d }; this.reeling += dt;
    if (d < 4 || u.x * f < .3 || this.reeling > 2.4 || input.crouch) { this.reeling = 0; hook.back(); return; }
    const pull = lerp(20, 34, this.control) / Math.sqrt(this.heavy) * clamp((lerp(22, 32, this.control) - glide.speed) / 6, 0, 1) * smooth(this.reeling / .12) * dt;
    glide.v.x += u.x * pull; glide.v.y += u.y * pull * (u.y < 0 ? .3 : 1);
    if (this.choosing <= CHOOSE) [p.elbows[0], p.hands[0]] = bend(s, mix(p.hands[0], { x: s.x + u.x * .56, y: s.y + u.y * .56 }, smooth(this.reeling / .12)), SIZE.upper, SIZE.fore, -1, f);
  }
  private fold(on: Glide) {
    this.glide = null; this.vx = on.v.x; this.height.x = this.pose.pelvis.y; this.height.v = on.v.y; this.fallFrom(this.pose, true);
  }
  private glideOn(on: Glide, dt: number) {
    const { input, facing: f } = this; input.jump = false; this.jumpAsk = this.rollAsk = this.flipAsk = this.tap.ask = 0; this.stun = Math.max(0, this.stun - dt * 1.3);
    const was = this.pose.pelvis, low = Math.max(this.ground(was.x), this.ground(was.x + on.v.x * .1), this.ground(was.x + on.v.x * .2)), wet = this.sea(was.x) > this.ground(was.x), p = this.pose = on.step(dt, f, clamp(input.move * f, -1, 1), wet ? 9 : was.y - low - Glide.STANDS, this.control, this.heavy, !this.reeling);
    this.x = p.pelvis.x; this.vx = this.lastVx = on.v.x; this.height.x = p.pelvis.y; this.height.v = on.v.y; this.offX.reset(); this.lean.reset(.05);
    this.hand.forEach((h, i) => { h.x.reset(p.hands[i].x); h.y.reset(p.hands[i].y); }); this.footwork.carry(p.ankles, p.soles); this.floor.reset(this.ground(this.x));
    const way = Math.sign(on.v.x) || f, wall = wallAhead(this.decks.solid, this.x, way, Math.abs(on.v.x) * .09 + .8), deep = Math.min(...p.ankles.map(a => a.y - SIZE.foot.height - this.ground(a.x)), p.pelvis.y - this.ground(this.x) - .5);
    if (wall.d < Infinity && wall.top > p.pelvis.y - .5 || deep < .06 || [p.head, p.spine[2]].some(q => this.decks.inside(q))) {
      const fast = deep < .06 && Math.abs(on.v.x) > lerp(7, 19, this.control); this.fold(on); if (fast) this.skids = true;
    }
  }
  /** Dragged up a ramp: at its end the line flings him off it. The harder he pulled, the further up from the hook that end may be. */
  private lipAhead(goal: number, way: number, tow: Tow, force: number) {
    const d = edgeAhead(this.ground, goal, way, 4 + 8 * force); if (d === Infinity || d > 1 && drags(this.decks, goal, goal + way * d) < d - .7) return;
    for (let u = 0; u < d - .3; u += .25) if (slopeOf(this.ground, goal + way * u, .1) * way < -.02) return; // uphill all the way
    if (slopeOf(this.ground, goal + way * Math.max(0, d - .3), .15) * way > .25) tow.throwAt(goal + way * d);
  }
  private flingOff(tow: Tow) {
    const f = this.facing, s = slopeOf(this.ground, this.x - f * .35, .15) * f, k = tow.speed / Math.hypot(1, s); this.turn_ = null; this.hook.back(); this.vx = f * k; this.height.v = k * s; this.offEdge = .3; this.fallFrom(this.pose, true);
  }
  /** Follow the physical body when it has been pushed off its pose. */
  drift(dx: number) { if (this.adrift) return; if (this.swim) this.swim.x += dx; this.glide?.push(dx); if (!this.swing && !this.hang && !this.zip && !this.cling) this.x += dx; }
  /** Let go of the rope or the ladder. */
  letGoOfRope() {
    this.taut = null; this.braced = 0; this.ride?.drop(); this.ride = null; this.adrift?.end(); this.adrift = null;
    if (this.hang) this.offEdge = .5;
    this.rungs = this.along = this.hang = this.swim = this.zip = this.cling = this.glide = null;
    if (!this.swing) return;
    const { rope } = this.swing; rope.held = null; this.left = { rope, t: .7 }; this.swing = null;
  }
  /** Start again from a low crouch at x, ready to stand up. */
  place(x: number, facing: Facing, height: number, lying: Pose | null = null) {
    if (lying) this.decks.settle(lying.pelvis.y, true); else this.decks.clear(); if (lying) this.decks.squeeze(TALL, x, bones(lying));
    const g = this.ground(x);
    this.letGoOfGun(); this.letGoOfRope(); this.hook.stow(); this.hookAsk = this.shootAsk = 0; this.left = null; this.rungs = null; this.offEdge = 0; this.lowering = false; this.pushing = 0; this.limp = null;
    this.facing = facing; this.x = x; this.vx = this.lastVx = this.pull = this.stun = 0;
    this.grounded = true; this.jumpT = this.slideT = this.rising = -1; this.roll = this.perch = this.move = this.turn_ = this.creep = null; this.climbAsk = this.underAsk = false; this.gap = this.ledge = this.footwork.mark = null; this.touch = null; this.folded.reset(0); this.spread = this.carried = 0; this.onward = false; this.slam = this.letGo = 0; this.jumpAsk = this.rollAsk = this.flipAsk = this.absorb = 0; this.ducking = false; this.reach = {}; this.targets = {}; this.limbs.reset();
    this.input = { ...IDLE };
    this.floor.reset(g); this.height.reset(g + height);
    for (const q of [this.offX, this.skid, this.scramble, this.tilt, this.lean, this.climb, this.crouch, this.duck, this.kneel, this.twist, ...this.rel]) q.reset(); this.burst = 0; this.defied = false;
    this.footwork.place(x, facing);
    this.hand.forEach(h => { h.x.reset(x + facing * .3); h.y.reset(g + .5); });
  }
  /** Get up from lying like this, on the front or on the back. */
  getUp(lying: Pose) {
    const { x } = lying.pelvis, w = this.waters.find(q => q.over(x));
    if (w && w.pool.y - this.ground(x) > STANDS && lying.pelvis.y < w.pool.y + .1) { const f = lying.facing; this.place(x, f, 0, lying); this.pose = lying; this.x = x; this.height.reset(lying.pelvis.y); this.float(lying, { x: 0, y: 0 }); return; }
    if (this.drifter && airAt(this.airs, x)) { const f = lying.facing; this.place(x, f, 0, lying); this.pose = lying; this.x = x; this.height.reset(lying.pelvis.y); this.cast(); this.adrift = new Drift(lying, { x: 0, y: 0 }, f, this.drifter); return; }
    if (this.missing[0] && this.missing[1]) { // no legs to stand on: over onto the front, whichever way the head lies
      const f = lying.head.x < x ? -1 : 1, back = f !== lying.facing; this.place(x, f, .15, lying); this.pose = back ? { ...lying, facing: f, tilt: -lying.tilt, headAngle: -lying.headAngle, soles: lying.soles.map(a => -a) } : lying; return;
    }
    const f = lying.facing;
    this.place(x, f, .5, lying); this.pose = lying;
    this.turn_ = new GetUp(lying, this.ground, (from, way, far) => Math.min(far, wallAhead(this.decks.solid, from, way as Facing, far).d, Math.max(0, way > 0 ? spanAt(from).to - from : from - spanAt(from).from)), this.control);
  }
  /** Face the other way. Lean angles are facing-relative, so negating them keeps the body where it is. */
  private flip() {
    this.facing = this.facing === 1 ? -1 : 1;
    for (const a of [this.tilt, ...this.rel, this.gaze, this.lean, this.climb]) a.negate();
    this.footwork.face(this.facing);
    this.limbs.reset();
  }

  // ---------- 1. travel ----------
  private followTargets(dt: number) {
    const now = this.pose && this.handles(), hz = 1 / this.heavy;
    for (const k of Object.keys({ ...this.reach, ...this.targets }) as Handle[]) {
      const want = this.targets[k];
      if (!want || !now) { delete this.reach[k]; continue; }
      const at = this.reach[k] ?? { ...now[k] }, dx = want.x - at.x, dy = want.y - at.y, d = Math.hypot(dx, dy);
      const go = Math.min(d, (1.5 + d * 9) * dt, 5 * dt) * Math.min(1, hz + .2);
      this.reach[k] = d < 1e-4 ? { ...want } : { x: at.x + dx / d * go, y: at.y + dy / d * go };
    }
  }

  private travel(dt: number): Frame {
    const { input } = this, hz = 1 / this.heavy, manual = input.move !== 0;
    if (manual) for (const k of ['foot0', 'foot1'] as const) { delete this.reach[k]; delete this.targets[k]; }
    const way = Math.sign(input.move), stroll = Math.abs(input.move) * this.walkSpeed;
    const aimed = clamp(this.steadies.step(this.takesAim ? 1 : 0, 3, 1, dt), 0, 1), sure = clamp((this.control - RUNS_AIMING) / (1 - RUNS_AIMING), 0, 1), fastest = lerp(AIMS[0], AIMS[1], sure);
    const wish = this.backs ? (input.crouch ? CREEP : 1) * lerp(BACKS[0], lerp(BACKS[1], BACKS_RUN, sure), Math.max(input.run, input.sprint)) * Math.abs(input.move) : input.crouch ? stroll * CREEP + (this.runSpeed * CREEP_RUN - this.walkSpeed * CREEP) * Math.max(input.run, input.sprint) : stroll + (this.runSpeed - this.walkSpeed) * Math.max(input.run, input.sprint) + (this.sprintSpeed - this.runSpeed) * input.sprint;
    const pace = this.post?.lift ? Math.min(wish, lerp(.65, 1.05, this.control) / Math.sqrt(this.heavy)) : this.takesAim && !this.backs ? Math.min(wish, fastest) : wish;
    // Slope under the body and a little ahead, along the way it faces. Faster means looking further.
    const eye = this.x + this.facing * (.12 + Math.abs(this.vx) * .12), rise = slopeOf(this.ground, eye, .45) * this.facing;
    const climb = this.climb.step(this.grounded ? clamp(rise, -.8, .8) * clamp(Math.abs(this.vx) / .8, 0, 1) : this.climb.x, 2.2, 1, dt);
    const slope = slopeOf(this.ground, this.x), scramble = this.scramble.step(this.scrambling(slope) ? 1 : 0, 2.5, 1, dt);
    const ease = climb > 0 ? lerp(1, QUICK, scramble) / (1 + TOIL * (climb + scramble * .35)) * lerp(1, clamp((LIMIT - Math.abs(slope)) / .5, .35, 1), scramble) : 1 + CARE * climb;
    const holds = this.arms < 2 ? lerp(1, ONE_HOLD, scramble) : 1, hike = smooth((climb - HIKE) / (HIKE_FULL - HIKE)), brisk = Math.min(pace, stroll * (1 + .8 * Math.max(input.run, input.sprint) + .5 * input.sprint));
    this.settling &&= this.grounded && this.absorb > SETTLED && this.jumpT < 0;
    let want = this.settling ? 0 : manual ? way * lerp(pace, brisk, hike) * ease * holds * (1 - .5 * smooth(this.wading / STAND)) : this.pull;
    if (this.squared && this.grounded) want = clamp(want, -STRAFE[1], STRAFE[1]) * (Math.max(input.run, input.sprint) > .5 ? 1 : STRAFE[0] / STRAFE[1]);
    // In the air there is little to push against, and nothing at all that slows down a body flying the way it wants to go.
    const grip = !this.grounded && (this.flight.over || this.flight.free) ? 0 : (this.grounded ? (Math.abs(want) < Math.abs(this.vx) ? 7 : 5.5) : want * this.vx > 0 && Math.abs(want) < Math.abs(this.vx) ? .2 : 1.5) * this.agility * hz * (1 - .7 * this.stun) * (this.burst && this.grounded ? 1 + .35 * this.bursting : 1);
    this.stun = Math.max(0, this.stun - dt * 1.3);
    this.slip(slope);
    if (this.sliding) this.slideOn(slope, dt);
    else this.vx += clamp(want - this.vx, -grip * dt, grip * dt);
    this.stopAtWall(); this.stopAtGap(dt);
    const skid = this.skid.step(this.sliding ? 1 : 0, 3, 1, dt), hold = this.sliding ? 1 - clamp(skid, 0, 1) : 1 - hike * clamp((2.8 - Math.abs(this.vx)) / .8, 0, 1); // back on its feet, the stride must fit the speed at once
    if (manual && !this.settling && this.vx * way > -.05 && this.facing !== way && !this.backs) this.flip();
    const under = this.ground(this.x);
    this.x += this.vx * dt;
    if (this.grounded && under - this.ground(this.x) > .5) this.dropOff();
    // Something to reach behind: turn round for it.
    const aim = this.reach.hand0 ?? this.reach.hand1;
    this.behindT = !manual && aim && this.grounded && (aim.x - this.x) * this.facing < -.3 ? this.behindT + dt : 0;
    if (this.behindT > .25) { this.flip(); this.behindT = 0; }

    const facing = this.facing, speed = Math.abs(this.vx), ahead = this.backs || this.strafes || this.gun.drawn && this.vx * facing < -.1 ? 0 : 1 /* the measured movements only go forward */, drive = speed / ease; // the same effort, whatever speed it gives
    // Crouched on purpose: standing it goes down on a knee, moving it creeps or scurries.
    const duck = clamp(this.duck.step(input.crouch && this.grounded && this.jumpT < 0 && !this.sliding ? 1 - scramble : 0, 2.6 * hz, 1, dt), 0, 1);
    const kneel = clamp(this.kneel.step(duck > .3 && input.crouch && !manual && !this.pull && speed < .3 && this.roomToKneel() ? 1 : 0, 2 * hz, 1, dt), 0, 1);
    const rush = smooth((drive - this.walkSpeed * .75) / (this.runSpeed * CREEP_RUN - this.walkSpeed * .75));
    const jogsFrom = lerp(this.walkSpeed * 1.1, AIMS[0] * 1.03, aimed); // aiming he still walks where he would otherwise begin to run
    const run = clamp((drive - jogsFrom) / Math.max(.5, this.runSpeed - jogsFrom), 0, 1) * hold * (1 - duck) * ahead;
    const sprint = clamp((drive - this.runSpeed * 1.03) / Math.max(.5, this.sprintSpeed - this.runSpeed * 1.03), 0, 1) * hold * (1 - duck) * ahead;
    const accel = (this.vx - this.lastVx) / dt, steep = Math.abs(this.ground(this.x + .4) - this.ground(this.x - .4)) / .8;
    // Stairs need the feet in certain places; a smooth slope is walked like level ground, only tilted.
    const uneven = this.uneven.step(steps(this.ground, this.x), 2, 1, dt), hilly = this.grade.step(clamp(steep, 0, .3), 2, 1, dt), grade = hilly * lerp(lerp(.12, 1, clamp((Math.abs(climb) - .45) / .3, 0, 1)), 1, Math.max(uneven, jogs(drive, this.walkSpeed)));
    this.lastVx = this.vx;
    // The rhythm of a run is there from a jog on; only the effort keeps growing with speed.
    const jog = 1 - (1 - run) ** 3;
    // Walking follows its style only where the ground is even enough for it; stairs and rock need the feet elsewhere.
    const stroller = (1 - run) * clamp((drive - .3) / .7, 0, 1) * (1 - clamp(grade / .15, 0, 1)) * (1 - clamp(this.crouch.x, 0, 1)) * hold * ahead;
    const creep = duck * clamp((drive - .1) / .4, 0, 1) * (1 - clamp(grade / .15, 0, 1)) * ahead, low = duck * clamp((drive - .1) / .4, 0, 1) * ahead;
    const frame: Frame = {
      dt, heavy: this.heavy, hz, facing, x: this.x, vx: this.vx, speed, dir: Math.sign(this.vx) || facing, accel, run, sprint,
      mix: [[WALK, stroller], [RUN, run * (1 - sprint)], [SPRINT, sprint], [SNEAK, creep * (1 - rush)], [SCURRY, creep * rush]], duck, kneel, burst: this.burst ? this.bursting * smooth(this.burst / BURST * 1.6) * smooth((BURST - this.burst) / .07) : 0,
      style: this.style * Math.min(1, stroller + creep + lerp(run, 1, sprint)) * (1 - .8 * scramble) * (1 - clamp(this.absorb, 0, 1)) /* low hips leave no room to swing the legs wide */, bow: this.style * (1 - scramble) * lerp(run * RUN_LEAN, 1, sprint) * (this.grounded ? 1 : .55),
      still: 1 - clamp(speed / .5, 0, 1),
      // Shorter, quicker steps on stairs and steep ground, as people take.
      cycle: lerp(lerp(1.2, lerp(.98, WALK.cycle, this.style), clamp(speed / 1.45, 0, 1)) * (1 - 1.2 * grade), lerp(RUN.cycle, SPRINT.cycle, sprint) * (1 - .6 * grade), jog), duty: lerp(.61, lerp(lerp(.34, RUN.duty, this.style), SPRINT_DUTY, sprint) - .3 * grade + .28 * scramble, jog),
      climb, slide: skid, scramble, grounded: this.grounded, stay: this.settling,
    };
    if (aimed && speed > 1.45) frame.cycle *= lerp(1, 1.45 / speed, aimed * (1 - jog)); // quicker steps, not longer ones
    if (low > 0) { frame.cycle = lerp(frame.cycle, lerp(SNEAK.cycle, SCURRY.cycle, rush) * (1 - .8 * grade), low); frame.duty = lerp(frame.duty, lerp(SNEAK.duty, SCURRY.duty, rush), low); }
    if (!ahead) { const hop = smooth((speed - BACKS[1]) / (BACKS_RUN - BACKS[1])); frame.cycle = lerp(lerp(1.05, .74, clamp(speed / BACKS[1], 0, 1)), .6, hop) * (1 - .5 * grade); frame.duty = lerp(.62, .42, hop); } // short steps
    if (frame.burst) { frame.cycle = lerp(frame.cycle, .6, frame.burst); frame.duty = lerp(frame.duty, .52, frame.burst); } // the first pushes are long
    if (this.gap && this.grounded) frame.cycle *= strideTo(this.gap, facing, this.x, speed, this.footwork.nextLanding() ?? 0, frame.cycle, frame.duty);
    return frame;
  }

  /** Is there level ground for the back foot and the knee, and are both legs free? */
  private roomToKneel() {
    const g = this.ground(this.x), f = this.facing;
    return Object.keys(this.reach).length === 0 && this.absorb < .1 && [-.65, -.5, -.35, -.2, .15, .3].every(u => Math.abs(this.ground(this.x + f * u) - g) < .05 + Math.abs(u) * .2);
  }
  /** Nobody runs up a wall: slow down in time to reach the point where it gets too steep with no speed left. */
  private stopAtWall() {
    const way = Math.sign(this.vx);
    if (!way || !this.grounded || this.stairAhead(way)) return;
    const wall = wallAhead(this.decks.solid, this.x, way, 2).d - ROOM, limit = Math.sqrt(2 * 16 * Math.max(0, wall));
    if (Math.abs(this.vx) > limit) this.vx = way * limit;
    for (let d = 0; d < 1.5; d += .05) {
      const x = this.x + way * d;
      if (slopeOf(this.ground, x) * way < LIMIT) continue;
      const most = Math.sqrt(2 * 16 * d);
      if (Math.abs(this.vx) > most) this.vx = way * most;
      return;
    }
  }

  private underAsk = false;
  /** Walked off an edge: from here on it falls. */
  private dropOff() {
    this.ledge = null; this.grounded = false; this.jumpT = this.slideT = -1; this.height.v = Math.min(0, this.height.v);
    const time = (x: number) => fallTime(0, this.height.x - this.sea(x) - STAND * .93, GRAVITY), drop = time(this.x), left = Math.max(drop, time(this.x + this.vx * drop));
    this.flight = { since: 0, left, lead: Math.abs(this.vx) > LEAP ? this.footwork.foremost : -1, how: left > FALL_TIME ? 'fall' : 'step', first: this.footwork.stepping(this.x) };
    this.footwork.leaveGround();
  }
  /** Is the edge it leapt for still within the arms' reach on this way down? */
  private get holding() {
    if (!this.arms || this.offEdge) return null;
    const { ledge: l } = this, d = l ? (l.far - this.x) * this.facing : 0;
    if (!l || this.height.v > 0 || d <= 0 || d > 2.2 || this.stun >= .3 || this.height.x < l.top + LOWEST_HOLD) return null;
    const t = Math.max(0, d - .4) / Math.max(.5, Math.abs(this.vx)); // until it gets to the wall
    return this.height.x + this.height.v * t - GRAVITY * t * t / 2 < l.top + HIGHEST_HOLD ? l : null;
  }
  /** Fell short of the other side: hold on to its edge, if the hands can get there. */
  private catchLedge() {
    const l = this.holding, f = this.facing; if (!l) return false;
    const room = (l.far - this.x) * f; if (room < .4) { this.x -= f * (.4 - room); this.vx = 0; } // against the wall, sliding down to it
    const s = shoulderOf(this.pose.spine), p = this.pose;
    if (this.height.x > l.top - .12 || Math.hypot(l.far + f * .07 - s.x, l.top - s.y) > HOLDS) return false;
    const o: Obstacle = { d: room, edge: l.far, floor: this.ground(this.x), top: l.top, width: Infinity, beyond: l.top };
    this.pullUp(o, { x: this.vx, y: this.height.v });
    this.hand.forEach(h => { if ((h.x.x - l.far) * f > -.06) { h.x.reset(l.far + f * Math.max(.02, (h.x.x - l.far) * f)); h.y.reset(Math.max(h.y.x, l.top + .035)); } }); // closed on the edge: they stay
    this.ledge = null; this.grounded = true; this.jumpT = this.rising = -1; this.vx = 0;
    return true;
  }
  /** From hanging at an edge, on top of it. */
  private pullUp(o: Obstacle, v: Vec) {
    const f = this.facing, p = this.pose, from = { pelvis: { x: this.x + this.offX.x, y: this.height.x }, ankles: p.ankles, soles: p.soles, lean: this.lean.x }, lead = this.footwork.foremost;
    this.start(this.decks.hollow(o.edge, o.top) ? freehang(o, f, lead, from, Math.abs(v.x), this.toil, v) : this.skilled && this.arms > 1 ? swingUp(o, f, lead, from, v, this.heavy) : haulUp(o, f, lead, from, v, this.effort, this.level(o, f, CRAWL_ROOM)));
  }
  // ---------- hanging from an edge ----------
  /** Creeping over an edge, crouched: it turns round and climbs down to hang there, if that is far enough above the ground. */
  /** A single high stair before him, up or down, that he can take in his stride, and how far off it is. */
  private stairAhead(way: number): Obstacle | null {
    const { input } = this; if (!this.grounded || this.sliding || this.jumpT >= 0 || input.crouch || this.duck.x > .3 || input.move * way <= 0 || this.facing !== way || this.stun > .2 || this.fists.busy || this.backs || this.squared || this.gap || this.ledge) return null;
    const reach = 1.1 + Math.abs(this.vx) * .15, { solid } = this.decks, floor = this.ground(this.x), wall = wallAhead(solid, this.x, way, reach).d, drop = edgeAhead(solid, this.x, way, reach), d = Math.min(wall, drop); if (d === Infinity) return null;
    const edge = this.x + way * (d + .02), top = solid(edge + way * .06), high = Math.abs(top - floor), o = { d, edge, floor, top, width: Infinity, beyond: top };
    for (let u = .1; u <= .8; u += .1) if (Math.abs(solid(edge + way * u) - top) > .1) return null; // a low passage is shut to whoever stands up: a wall
    return high > .4 && high <= STAIR && this.decks.ceiling(edge + way * .3, .3) - Math.max(top, floor) > TALL ? o : null;
  }
  private takeStair() {
    const way = this.facing, speed = Math.abs(this.vx), o = this.stairAhead(way); if (!o || Object.keys(this.reach).length || this.input.jump || this.climbAsk) return;
    if (o.d > (o.top > o.floor ? .5 : .26) + speed * .1) return;
    // The foot in the air goes over the edge, or else the one behind.
    const { list, ankles, foremost } = this.footwork, air = list.findIndex(q => q.mode === 'swing'), lead = air >= 0 ? air : 1 - foremost;
    this.start(stair(o, way, lead, { pelvis: { x: this.x + this.offX.x, y: this.height.x }, ankles: ankles.map(a => ({ ...a })), soles: this.pose.soles, lean: this.lean.x }, Math.max(speed, .95), speed));
  }
  private overEdge() {
    const { input, facing: f } = this;
    if (!this.arms || !this.grounded || this.sliding || !input.crouch || this.duck.x < .6 || input.move * f <= 0 || Math.abs(this.vx) > 1.9 || this.jumpT >= 0 || this.stun > .2 || Object.keys(this.reach).length) return;
    const edge = edgeAt(this.decks.solid, this.x, f, .3), top = this.ground(this.x); if (edge === null || [.15, .3, .45].some(u => Math.abs(this.ground(edge - f * u) - top) > .08)) return;
    const hollow = this.decks.hollow(edge, top), floor = this.ground(edge + f * .4); if (top - floor < (hollow ? 2.1 : 1.6)) return;
    this.flip(); const lead = this.footwork.foremost, p = this.pose = { ...this.pose, facing: this.facing, tilt: -this.pose.tilt, soles: this.pose.soles.map(a => -a) };
    this.start(lower({ d: 0, edge, floor, top, width: Infinity, beyond: top }, this.facing, lead, { pelvis: { x: this.x + this.offX.x, y: this.height.x }, ankles: p.ankles, soles: p.soles, lean: this.lean.x }, this.heavy, hollow));
    this.lowering = true; this.corner = { edge, top, floor, hollow, way: this.facing }; this.duck.reset(); this.kneel.reset(); this.gap = this.ledge = this.footwork.mark = null; this.absorb = 0;
  }
  private corner: Hang['corner'] = null; /** Held since before it hung there: does not count until it is let go. */ private heldOver = { move: false, crouch: false };
  /** Hold on where it is now. */
  private hangAt(corner: Hang['corner'], bar: Hang['bar']) {
    this.hang = new Hang(this.pose, { x: this.vx, y: this.height.v }, corner, bar, this.footwork.foremost, GRAVITY);
    this.onUp = false; this.move = null; this.lowering = false; this.heldOver = { move: !!corner && !!this.input.move, crouch: this.input.crouch }; this.upHeld = this.input.up;
    this.ledge = this.gap = this.footwork.mark = null; this.touch = null; this.jumpT = this.rising = -1; this.jumpAsk = this.rollAsk = this.flipAsk = this.absorb = this.slam = this.spread = 0; this.climbAsk = false; this.grounded = false; this.walled = false;
  }
  /** Flying past a ledge on a wall: take hold, unless crouch says no. */
  private catchSill() {
    if (!this.sills.length || !this.arms || this.offEdge || this.stun >= .3 || this.input.crouch || this.height.v > 2.2 || Object.keys(this.reach).length) return false;
    const s = this.pose.shoulders[0], bar = this.sills.find(q => { const near = clamp(s.x, q.from + .1, q.to - .1); return s.y < q.y - .15 && Math.hypot(near - s.x, q.y - s.y) < HOLDS; }); if (!bar) return false;
    this.hangAt(null, bar); return true;
  }
  /** At a corner: towards the wall, up or jump climbs on top, away from it leans out and jump then leaps off. Along a ledge: left and right, and jump leaps on. Crouch lets go. */
  private hangOn(on: Hang, dt: number) {
    const { input } = this, { corner: c } = on, held = this.heldOver; if (!input.move) held.move = false; if (!input.crouch) held.crouch = false;
    const move = held.move ? 0 : input.move, up = input.up && !this.upHeld || this.onUp && on.t > .22, jump = input.jump && on.t > .15, drop = !this.arms || input.crouch && !held.crouch && on.t > .15; this.upHeld = input.up;
    input.jump = false; this.jumpAsk = this.rollAsk = this.flipAsk = this.tap.ask = 0; this.stun = Math.max(0, this.stun - dt * 1.3);
    const p = this.pose = on.step(dt, c ? Math.max(0, -move * c.way) : clamp(move, -1, 1), Math.max(input.run, input.sprint), this.heavy, this.arms > 1);
    if (on.f !== this.facing) this.flip();
    this.x = p.pelvis.x; this.vx = this.lastVx = on.v.x; this.height.x = p.pelvis.y; this.height.v = on.v.y; this.offX.reset(); this.lean.reset(c ? .05 : 0);
    this.hand.forEach((h, i) => { h.x.reset(p.hands[i].x); h.y.reset(p.hands[i].y); });
    this.footwork.carry(p.ankles, p.soles); this.floor.reset(this.ground(this.x));
    const off = c && move * c.way < -.1;
    if (c && !drop && (move * c.way > .1 || (jump || up) && !off)) {
      this.hang = null; this.comeUp(p, -1); this.crouch.reset(); this.absorb = 0; this.rising = -1; this.lean.reset(.05); this.grounded = true; this.vx = this.height.v = 0;
      this.pullUp({ d: 0, edge: c.edge, floor: c.floor, top: c.top, width: Infinity, beyond: c.top }, { x: 0, y: 0 }); this.move!.rest = Infinity; return;
    }
    if (!drop && !jump) return;
    this.hang = null; this.offEdge = drop ? .5 : c ? .45 : .3; this.comeUp(p, -1); this.crouch.reset(); this.absorb = 0; this.rising = -1; this.lean.reset(.1); this.grounded = false;
    if (!drop) { if (c) this.flip(); this.vx = this.facing * (c ? 2.8 : 3.2 + Math.max(0, on.v.x * this.facing) * .3); this.height.v = c ? 2.6 : 3; }
    this.lastVx = this.vx; const { x: h, v } = this.height, left = fallTime(v, h - this.sea(this.x + this.vx * .4) - STAND * .93, GRAVITY);
    this.flight = { since: drop ? .05 : 0, left, lead: drop ? -1 : this.footwork.foremost, how: left > FALL_TIME ? 'fall' : undefined, first: this.footwork.foremost };
  }
  /** Flying at the edge of a platform: hold on to it if the hands get there, or slide down along it until they do. */
  private meetSlab() {
    if (!this.arms || this.offEdge) return false;
    const way = Math.sign(this.vx) || this.facing, h = this.height, o = this.decks.ahead(this.x, way, .5, h.x - .35, h.x + OVERHEAD + .2); if (!o) return false;
    const s = shoulderOf(this.pose.spine), p = this.pose;
    if (way === this.facing && this.stun < .3 && h.v < 2 && h.x < o.top - .35 && Math.hypot(o.edge + way * .07 - s.x, o.top - s.y) < HOLDS + .06) {
      const from = { pelvis: { x: this.x + this.offX.x, y: h.x }, ankles: p.ankles, soles: p.soles, lean: this.lean.x };
      this.start(freehang(o, this.facing, this.footwork.foremost, from, Math.abs(this.vx), this.toil, { x: this.vx, y: h.v }));
      this.ledge = null; this.grounded = true; this.jumpT = this.rising = -1; this.vx = 0; return true;
    }
    if (o.d < .34 && this.vx * way > 0) { this.x -= way * (.34 - o.d) * .2; this.vx = 0; }
    return false;
  }
  /** Weight, and how much longer an unskilled one takes over the hard ones. */
  /** Weight as a climb feels it. */
  private get effort() { return this.heavy * (this.arms === 1 ? LABOUR : 1); }
  private get toil() { return this.effort * lerp(1.3, 1, clamp(this.control / SKILLED, 0, 1)); }
  /** The nearest rope within `far` metres of the shoulders, and where along it the hands would close. */
  private ropeNear(far: number) {
    if (!this.arms) return null;
    if (this.stun >= .3 || Object.keys(this.reach).length) return null;
    const s = this.pose.shoulders[0]; let best: { rope: Rope; s: number; at: Vec; d: number } | null = null;
    for (const rope of this.ropes) {
      if (rope === this.left?.rope || Math.abs(rope.spec.x - s.x) > rope.spec.length + far) continue;
      for (const up of [.5, .4, .3, .2, .1, 0]) { // as high as it reaches
        const along = rope.reaching(s.y + up); if (along === null || along > rope.spec.length - .15) continue;
        const at = rope.at(along), d = Math.hypot(at.x - s.x, at.y - s.y);
        if (d < (best?.d ?? far)) best = { rope, s: along, at, d };
        if (d < HOLDS - .04) break;
      }
    }
    return best;
  }
  /** Flying past a rope: take hold, and keep all the speed. */
  private catchRope() {
    const near = this.ropeNear(HOLDS); if (!near || this.height.v > 1.2 && Math.abs(this.vx) < 1) return false; // jumping straight up, it takes hold at the top
    this.swing = new Swing(near.rope, near.s, this.pose, { x: this.vx, y: this.height.v }, this.ground, GRAVITY);
    this.ledge = this.gap = this.footwork.mark = null; this.jumpT = this.rising = -1; this.jumpAsk = this.rollAsk = this.flipAsk = this.absorb = this.slam = 0; this.climbAsk = false;
    return true;
  }
  /** On the rope: left and right swing it, jump leaves with a backflip (a plain leap without the skill or the room for it), crouch just drops. */
  private upHeld = false; private downT = 0; private slid = false;
  // ---------- along a wall ----------
  /** Out of a running jump, over a drop, with a wall beside it: the feet go to the wall. */
  private meetPanel() {
    const { x, vx, facing: f, height: h, input } = this, { how } = this.flight;
    if (this.walled || !this.panels.length || how === 'step' || how === 'fall' || vx * f < RUNS_ALONG || input.move * f <= 0 || input.crouch || h.v > 2.8 || h.v < -2.5 || this.stun > .2) return false;
    const p = this.panels.find(q => x > q.from && x < q.to && x + f * 1.2 > q.from && x + f * 1.2 < q.to && h.x > q.y + STAND && h.x < q.top - .7); if (!p || h.x - this.ground(x) < STAND + .7) return false;
    this.along = new WallRun(this.pose, { x: vx, y: h.v }, this.flight.lead < 0 ? this.footwork.foremost : this.flight.lead, lerp(GRIP[0], GRIP[1], this.control) / Math.sqrt(this.heavy), Math.max(Math.abs(vx), input.sprint > .5 ? this.sprintSpeed : this.runSpeed) * QUICKER);
    this.walled = true; this.ledge = null; return true;
  }
  private runAlong(on: WallRun, dt: number) {
    const { input, facing: f, height: h } = this, jump = input.jump && on.t > .15; input.jump = false; this.jumpAsk = this.rollAsk = this.flipAsk = this.tap.ask = 0; this.stun = Math.max(0, this.stun - dt * 1.3);
    const p = this.pose = on.step(dt, f), px = p.pelvis.x; this.x = px; this.vx = this.lastVx = on.v.x; h.x = p.pelvis.y; h.v = on.v.y; this.grounded = false;
    this.hand.forEach((q, i) => { q.x.reset(p.hands[i].x); q.y.reset(p.hands[i].y); });
    this.footwork.carry(p.ankles, p.soles); this.footwork.list.forEach((q, i) => { if (on.feet[i]) q.mode = 'plant'; }); this.floor.reset(this.ground(px));
    const beside = this.panels.some(q => px + f * .3 > q.from && px + f * .3 < q.to && h.x < q.top - .3), ahead = wallAhead(this.decks.solid, px, f, 6), arrives = h.x - this.ground(px + f * .5) < STAND + .1;
    if (!jump && beside && !arrives && !on.slipped && !input.crouch && input.move * f > -.1 && !(ahead.d < .45 && ahead.top > h.x - .6)) return;
    // Off the wall: a kick carries it further, otherwise it drops.
    this.along = null; this.offX.reset(); this.comeUp(p, -1); this.crouch.reset(); this.absorb = 0;
    if (jump) { h.v = KICK; this.vx *= 1.1; } else if (!beside && !on.slipped) h.v = Math.max(h.v, 1.6);
    this.lastVx = this.vx; this.footwork.carry(p.ankles, p.soles);
    this.ledge = ahead.d < 6 && ahead.top < h.x + .6 ? { edge: px, far: px + f * (ahead.d + .02), top: ahead.top } : null;
    const left = fallTime(h.v, h.x - (this.ledge ? this.ledge.top : this.sea(px)) - STAND * .93, GRAVITY); this.flight = { since: .1, left, lead: this.footwork.foremost };
  }

  private swingOn(on: Swing, dt: number) {
    const { input } = this, fresh = input.up && !this.upHeld, jump = input.jump && !fresh; // the same key may mean both: on a rope, up is up
    // Crouch: a tap lets go, holding it slides down; already at the bottom there is nothing left to slide.
    const held = this.downT; this.downT = input.crouch ? held + dt : 0; if (held === 0 && input.crouch) this.slid = !on.lowest;
    const drop = input.crouch ? this.downT > QUICK_TAP && !this.slid : held > 0 && held <= QUICK_TAP, off = on.t > .12 && (jump || drop), spring = jump;
    this.upHeld = input.up;
    input.jump = false; this.jumpAsk = this.flipAsk = 0; this.stun = Math.max(0, this.stun - dt * 1.3);
    const p = this.pose = on.step(dt, clamp(input.move, -1, 1), this.pose, this.heavy, input.up ? 1 : this.downT > QUICK_TAP ? -1 : 0, this.control, this.skilled, this.arms < 2);
    this.x = p.pelvis.x; this.vx = this.lastVx = on.v.x; this.height.x = p.pelvis.y; this.height.v = on.v.y;
    this.hand.forEach((h, i) => { h.x.reset(p.hands[i].x); h.y.reset(p.hands[i].y); });
    this.footwork.carry(p.ankles, p.soles); this.floor.reset(this.ground(this.x));
    if (!off) return;
    const flip = spring && this.skilled ? Dismount.off(p, on.v, on.turning, GRAVITY, this.ground) : null;
    if (flip) { this.rollAsk = 0; this.letGoOfRope(); this.crouch.reset(); this.grounded = true; this.turn_ = flip; return; }
    this.rollAsk = 0; this.letGoOfRope(); this.comeUp(p, -1); this.crouch.reset(); this.absorb = 0;
    if (spring) { this.vx *= 1.08; this.height.v += 1.9; }
    this.lastVx = this.vx; this.grounded = false; this.flight = { since: .1, left: 1, lead: Math.abs(this.vx) > LEAP ? 0 : -1 };
  }
  /** At the foot of a ladder: up, jump or walking on against it steps onto it. Over its top: crouch climbs down. In the air it takes hold of what it flies at. */
  private findLadder(dt: number) {
    this.offLadder = Math.max(0, this.offLadder - dt);
    const { input } = this, l = this.ladders.find(q => Math.abs(q.wall - this.x) < 2), busy = !this.arms || this.roll || this.perch || this.turn_ || this.move || this.sliding || this.stun >= .3 || Object.keys(this.reach).length;
    if (!l || busy || this.offLadder) { this.pushing = 0; return; }
    const { way } = l, away = (railOf(l) - this.x) * way, toward = input.move * way > 0, facing = this.facing === way;
    if (!this.grounded) { if (facing && away > .1 && away < NEAR && Rungs.within(l, this.height.x) && this.height.v < 2 && (this.vx * way > .3 || input.up || toward)) this.mount(l, 'air'); return; }
    if (this.jumpT >= 0 && !input.jump) return;
    if (Math.abs(this.ground(this.x) - l.floor) < .3 && away > .1 && away < NEAR && facing) {
      this.pushing = toward && Math.abs(this.vx) < .6 ? this.pushing + dt : 0;
      if (!input.crouch && (input.jump || input.up || this.pushing > PUSHING)) this.mount(l, 'foot');
    } else if (Math.abs(this.ground(this.x) - l.top) < .1 && (this.x - l.wall) * way < .75 && (this.x - l.wall) * way > 0 && input.crouch && Math.abs(this.vx) < 2) {
      if (!facing) { this.flip(); this.pose = { ...this.pose, facing: this.facing, tilt: -this.pose.tilt, soles: this.pose.soles.map(a => -a) }; }
      this.mount(l, 'top');
    }
  }
  private mount(l: LadderSpec, from: 'foot' | 'top' | 'air') {
    this.rungs = new Rungs(l, this.pose, this.lean.x, { x: this.vx, y: from === 'air' ? this.height.v : 0 }, from); this.offX.reset();
    this.upHeld = true; this.ledge = this.gap = this.footwork.mark = null; this.touch = null; this.jumpT = this.rising = -1; this.pushing = this.spread = 0; this.grounded = true; this.settling = false; this.climbAsk = false;
  }
  /** On the ladder: up or towards it climbs, crouch goes down, jump pushes off backwards. */
  private ladderOn(on: Rungs, dt: number) {
    const { input, height: h } = this, { way } = on.spec, fresh = input.up && !this.upHeld, off = input.jump && !fresh && on.aloft; this.upHeld = input.up;
    input.jump = false; this.jumpAsk = this.rollAsk = this.flipAsk = this.tap.ask = this.absorb = this.slam = 0; this.stun = Math.max(0, this.stun - dt * 1.3);
    const dir = input.crouch ? -1 : input.up || input.move * way > 0 ? 1 : input.move * way < 0 && !on.aloft ? -1 : 0;
    on.lone = this.arms > 1 ? -1 : this.missing[2] ? 0 : 1;
    on.step(dt, dir, lerp(LADDER[0], LADDER[1], this.control) * (this.arms < 2 ? ONE_HANDED : 1) * (Math.max(input.run, input.sprint) > .5 ? HURRY : 1) / Math.sqrt(this.heavy));
    const { pelvis: p, lean, ankles, soles } = on.now();
    h.v = (p.y - h.x) / dt; h.x = p.y; this.vx = (p.x - this.x) / dt; this.x = p.x;
    const c = this.quiet(dt, true);
    this.footwork.carry(ankles, soles); this.crouch.step(0, 3, 1, dt); this.floor.reset(this.ground(this.x));
    if (off) {
      this.rungs = null; this.offLadder = .6; this.flip(); this.vx = -way * 2.6; h.v = 2.4; this.grounded = false;
      const left = fallTime(h.v, h.x - this.sea(this.x - way) - STAND * .93, GRAVITY); this.flight = { since: 0, left, lead: this.footwork.foremost, how: left > FALL_TIME ? 'fall' : undefined, first: this.footwork.foremost };
      this.lastVx = this.vx; return;
    }
    if (on.offAbove && dir >= 0 || on.offBelow && dir <= 0) { this.rungs = null; this.offLadder = .4; h.v = this.vx = 0; this.footwork.land(c, -1); }
    this.lastVx = this.vx;
    this.bendTo(c, { trunk: { pelvis: p, tilt: lean * .5, rel: [lean * .3, lean * .4, lean * .4] }, offset: { x: 0, y: 0 }, baseY: p.y, footing: this.floor.x, lean, crouch: 0, bounce: 0 });
  }
  /** Something upright in the way of a flying body. Slowly it only stops there, fast it crashes. */
  private flyInto() {
    const way = Math.sign(this.vx); if (!way) return;
    const { d, top } = wallAhead(this.decks.solid, this.x, way, BRACE), v = Math.abs(this.vx);
    if (this.holding && d > REACH) return;
    // Skill enough for this speed: legs forward, and land on the wall instead of against it.
    if (this.arms && d < BRACE && v > CRASH && v < CRASH + this.control * MASTERY * (this.arms < 2 ? .6 : 1) && way === this.facing && this.stun < .3 && top > this.height.x - .1 && this.height.x - this.ground(this.x) > STAND + .1) {
      this.struck = { at: { x: this.x + way * d, y: this.height.x - .25 }, v: this.vx * .7 }; // the legs take the edge off
      this.perch = { wall: this.x + way * d, way: this.facing, t: 0 };
      return;
    }
    if (d > REACH || top < this.height.x - .5) return;
    if (Math.abs(this.vx) > CRASH) { this.crash = this.vx; this.struck = { at: { x: this.x + way * d, y: Math.min(top - .1, this.height.x + .3) }, v: this.vx }; }
    this.vx = 0; this.x -= way * (REACH - d);
  }

  /** On the wall: the legs soak up the speed, the hands steady, then the grip slowly goes. Jump kicks off. */
  private holdWall(on: { wall: number; way: Facing; t: number }, dt: number) {
    const { input } = this, h = this.height, { way } = on, hz = 1 / this.heavy;
    on.t += dt;
    // The speed goes into the legs like into a spring.
    const gap = (on.wall - this.x) * way, pull = (2 * Math.PI * 3) ** 2 * (gap - .5) - 2 * .8 * 2 * Math.PI * 3 * this.vx * way;
    this.vx += way * pull * dt; this.x += this.vx * dt;
    if ((on.wall - this.x) * way < .3) { this.x = on.wall - way * .3; this.vx = Math.min(0, this.vx * way) * way; }
    this.lastVx = this.vx;
    const slipping = on.t > .45 + .75 * this.control || input.move * way < 0;
    h.v = slipping ? Math.max(-2.6, h.v - 5 * dt) : h.v * Math.exp(-dt * 11);
    h.x += h.v * dt;
    if (input.jump && on.t > .12) { // kick off, away from the wall
      input.jump = false; this.perch = null;
      this.flip();
      this.vx = -way * 3.8; h.v = 4.6;
      this.flight = { since: 0, left: 1, lead: this.footwork.foremost };
      return this.step(dt);
    }
    input.jump = false; this.jumpAsk = 0;
    const c = this.quiet(dt, false);
    this.offX.step(0, 5 * hz, 1, dt);
    this.footwork.brace(c, on.wall, h.x);
    if (h.x < this.ground(this.x) + STAND * .96) { // down at the foot of the wall
      this.perch = null; this.grounded = c.grounded = true; this.vx = 0; this.floor.reset(this.ground(this.x)); this.absorb = .5;
      this.footwork.carry([0, 1].map(i => ({ x: on.wall - way * (.4 + i * .14), y: this.ground(this.x) + SIZE.foot.height })), [0, 0]);
      this.footwork.land(c, -1);
    }
    const lean = .3 + clamp(.5 - (on.wall - this.x) * way, 0, .3), trunk: Trunk = { pelvis: { x: this.x, y: h.x }, tilt: lean * .5, rel: [lean * .3, lean * .4, lean * .4] };
    const plan: Plan = { trunk, offset: { x: 0, y: 0 }, baseY: h.x, footing: this.ground(this.x), lean, crouch: 0 , bounce: 0};
    this.crouch.step(.4, 4 * hz, .9, dt);
    this.bendTo(c, plan);
  }
  /** A tick in which no gait is running. */
  private quiet(dt: number, grounded: boolean): Frame {
    return {
      dt, heavy: this.heavy, hz: 1 / this.heavy, facing: this.facing, x: this.x, vx: 0, speed: 0, dir: this.facing, accel: 0, run: 0, sprint: 0, mix: [], style: 0, bow: 0,
      still: 1, cycle: 1, duty: .6, climb: 0, slide: 0, scramble: 0, duck: 0, kneel: 0, burst: 0, grounded, stay: false,
    };
  }
  private bendTo(c: Frame, plan: Plan) {
    this.lean.step(plan.lean, 4 * c.hz, .9, c.dt);
    this.tilt.step(plan.trunk.tilt, 5 * c.hz, .8, c.dt); this.rel.forEach((s, i) => s.step(plan.trunk.rel[i], 5 * c.hz, .8, c.dt));
    this.pose = this.solveLimbs(c, plan);
  }

  /** Jump, pressed at an obstacle, gets over it: at a walk by climbing, at a run by a vault or, from further away, a flip: backwards at a run, forwards at a sprint. */
  private tackle() {
    if (!this.arms) { this.climbAsk = false; return; }
    const { input, facing: way } = this, speed = Math.abs(this.vx), running = speed > (this.walkSpeed + this.runSpeed) / 2;
    if (!this.grounded || this.sliding || this.jumpT >= 0 || input.crouch || input.move * way <= 0 || this.stun > .2 || Object.keys(this.reach).length) { this.climbAsk = false; return; }
    if (!input.jump && !this.climbAsk) return;
    const under = this.ground(this.x), slab = this.decks.ahead(this.x, way, running ? 2.2 : 1.3, under + 1.6, under + (running ? RUN_REACH : JUMP_REACH) - (this.arms < 2 ? SHORTER : 0));
    if (slab && edgeAhead(this.decks.solid, this.x, way, slab.d) >= slab.d - ROOM) { // up to its edge, and up from there
      input.jump = false; this.climbAsk = true;
      if (slab.d - ROOM < (running ? speed * .2 : .1)) this.start(freehang(slab, way, this.footwork.foremost, { pelvis: { x: this.x + this.offX.x, y: this.height.x }, ankles: this.footwork.ankles.map(a => ({ ...a })), soles: this.pose.soles, lean: this.lean.x }, speed, this.toil, null));
      return;
    }
    const o = obstacleAhead(this.decks.solid, this.x, way, running ? Math.min(5, speed * FLIP_TIME + ROOM) : 1.3);
    if (!o || edgeAhead(this.decks.solid, this.x, way, o.d) < o.d || o.top - o.floor > (running ? RUN_REACH : JUMP_REACH) - (this.arms < 2 ? SHORTER : 0)) { this.climbAsk = false; return; }
    const lead = this.footwork.foremost, from = { pelvis: { x: this.x + this.offX.x, y: this.height.x }, ankles: this.footwork.ankles.map(a => ({ ...a })), soles: this.pose.soles, lean: this.lean.x };
    const long = o.width >= WIDEST;
    if (running && (long || !this.skilled || !this.climbAsk) && o.top - o.floor <= VAULT_MAX && o.width < LONGEST_VAULT) {
      const close = o.d - ROOM < speed * VAULT_TIME;
      if ((long || !this.skilled) && !close) { input.jump = false; this.climbAsk = true; return; } // too long to flip over, or not able to: run up to it and vault
      if (this.landing(o.edge, way, close ? vaultLanding(o, speed) : flipLanding(o, speed), o.floor)) {
        input.jump = false;
        if (close) this.start(vault(o, way, lead, from, speed));
        else this.turn_ = new Flip(this.pose, { over: o, run: speed }, lead, GRAVITY, speed > (this.runSpeed + this.sprintSpeed) / 2 ? 1 : -1, this.ground);
        return;
      }
      if (!close) return; // nowhere to land: an ordinary jump
    }
    // There must be level room on top for both feet.
    if ([.1, .25, .4, .5].some(u => Math.abs(this.ground(o.edge + way * u) - o.top) > .1)) { this.climbAsk = false; return; }
    input.jump = false; this.climbAsk = true;
    if (o.top - o.floor > CLIMB_MAX) {
      const flat = running && speed > (this.runSpeed + this.sprintSpeed) / 2;
      if (running ? o.d - ROOM < speed * .24 : o.d < ROOM + .1 && speed < .5) this.start(flat ? runUp(o, way, lead, from, speed, this.effort, this.level(o, way, RUN_ROOM)) : running ? scale(o, way, lead, from, speed, this.effort) : clamber(o, way, lead, from, this.effort, !this.skilled && this.level(o, way, CRAWL_ROOM)), flat);
      return;
    }
    if (o.d < ROOM + .1 && speed < .5) this.start(climb(o, way, lead, from, this.effort));
  }
  /** Where the luck of a beginner starts. */
  luck = 23;
  private any() { return (this.luck = this.luck * 16807 % 2147483647) / 2147483647; }
  /** Without the skill for it a flip is a gamble, won at most every other time: how far round it gets. */
  private dare() {
    const won = this.any() < .5 * this.control / SKILLED;
    return won ? 1 : lerp(.45, .72, this.any());
  }
  /** The flip button: a backflip backwards when standing or walking; at a run backwards but flying on, at a sprint forwards. At a wall it is the same as jump. */
  private somersault() {
    const { facing: way } = this, speed = Math.abs(this.vx), running = speed > (this.walkSpeed + this.runSpeed) / 2, lead = this.footwork.foremost;
    if (!this.grounded || this.sliding || this.move || this.jumpT >= 0 || this.input.crouch || this.stun > .2 || Object.keys(this.reach).length) return;
    const reach = this.skilled ? 1 : this.dare();
    if (running) {
      const o = openFlip(this.ground, this.x, way, speed), turn = speed > (this.runSpeed + this.sprintSpeed) / 2 && !this.backwards ? 1 : -1;
      if (obstacleAhead(this.decks.shut, this.x, way, Math.min(5, speed * FLIP_TIME + ROOM))) this.input.jump = true;
      else if (reach === 1 && this.open(way, (o.edge - this.x) * way + flipLanding(o, speed) + .8)) this.turn_ = new Flip(this.pose, { over: o, run: speed }, lead, GRAVITY, turn, this.ground);
      else { const level = this.ground(this.x), ahead = openFlip(() => level, this.x, way, speed); this.turn_ = new Tumble(this.pose, { over: ahead, run: speed }, lead, GRAVITY, turn, this.solid, this.control, reach); }
    } else {
      // Between walls it turns more on the spot. An edge, a slope or a roof is its own risk: it goes all the same.
      const back = [1.7, 1.1, .6].find(far => this.open(-way, far + 1)), walled = wallAhead(this.decks.shut, this.x, -way, 2.7).d < 2.7,
        space = (to: number) => Math.max(0, wallAhead(this.decks.shut, this.x, to, 2).d - ROOM) * 2, run = clamp(this.vx * way, -space(-way), space(way)); // it gathers without going into a wall
      this.turn_ = reach === 1 && (back === 1.7 || back && walled) ? new Flip(this.pose, { back: back!, run }, lead, GRAVITY, -1, this.ground)
        : new Tumble(this.pose, { back: walled ? .6 : 1.7, run }, lead, GRAVITY, -1, this.solid, this.control, reach);
    }
    this.flipAsk = this.absorb = 0; this.climbAsk = false;
  }
  /** The ground with the walls at both ends of the course. */
  private solid: Ground = x => (atEnd(x, .5) ? 99 : this.decks.shut(x));
  /** A flip that had no room for it: it hits something, or it has turned enough and falls on. */
  private tumbleOn(flip: Tumble, p: Pose) {
    const f = this.facing, hit = flip.strikes(p, x => this.decks.ceiling(x)), { v } = flip;
    if (!hit && !flip.done) return;
    this.turn_ = null; this.comeUp(p, -1); this.crouch.reset(); this.absorb = 0;
    this.height.x = p.pelvis.y; this.height.v = v.y; this.vx = this.lastVx = f * v.x; this.grounded = false;
    const left = fallTime(v.y, p.pelvis.y - this.sea(p.pelvis.x) - STAND * .93, GRAVITY);
    this.flight = { since: .1, left, lead: -1, how: 'fall', first: flip.lead };
    if (hit) this.struck = { at: hit.at, v: this.vx };
    if (hit?.what === 'wall') this.crash = this.vx; else if (hit) this.spilled = Math.max(.1, Math.hypot(v.x * .5, v.y)); // some of the speed onwards goes into sliding
  }
  /** Nothing in the way and no hole or steep slope for this far. */
  private open(way: number, far: number) {
    const { x } = this; let y = this.ground(x); if (atEnd(x + way * far, .6)) return false;
    for (let u = .1; u <= far; u += .1) { const next = this.decks.shut(x + way * u); if (Math.abs(next - y) > .075 || this.decks.ceiling(x + way * u, .5) - next < 3.2) return false; y = next; }
    return true;
  }
  /** Is there firm, clear ground `far` behind the edge? */
  private landing(edge: number, way: number, far: number, floor: number) {
    const x = edge + way * far;
    return Math.abs(this.ground(x) - floor) < .35 && Math.abs(slopeOf(this.ground, x)) < HOLD && wallAhead(this.decks.solid, x, way, .8).d > .8 && edgeAhead(this.decks.solid, x, way, .6) > .6;
  }
  /** Is the top level this far in from its edge? */
  private level(o: Obstacle, way: number, far: number) { for (let u = .1; u <= far; u += .1) if (Math.abs(this.ground(o.edge + way * u) - o.top) > .1) return false; return true; }
  private start(m: Move, sweeps = false) {
    // Pulling itself up by one arm, it may fail once or twice before it gets there. A run up the wall carries it over.
    m.falters = this.arms > 1 || sweeps ? 0 : this.control < SKILLED ? 2 : this.control < .8 ? 1 : 0;
    this.move = m; this.lowering = false; this.climbAsk = false; this.x = m.pelvis.x; this.offX.reset(); }
  private moveOn(m: Move, dt: number) {
    const { input } = this, way = this.facing, h = this.height;
    m.step(dt, input.move * way < 0); m = this.move = m.settled(input.move * way > 0);
    const leaps = m.light && (input.jump || this.jumpAsk > 0); /* as soon as he is up there */ input.jump = false; this.jumpAsk = leaps ? .15 : 0; this.rollAsk = this.absorb = this.slam = 0;
    const p = m.pelvis, over = m.done || !m.t, stays = m.done && this.lowering || m.rests && this.arms > 0 && input.move * way <= .1 && !input.up && !input.charge;
    h.v = (p.y - h.x) / dt; h.x = p.y; this.vx = (p.x - this.x) / dt; this.x = p.x;
    const c = this.quiet(dt, true);
    this.footwork.carry(m.ankles, m.soles);
    this.crouch.step(0, 3, 1, dt);
    if (over && !stays) { // on both feet again, up here or back down, or running on behind it
      this.move = null; h.v *= m.leave ? .3 : 0; this.vx = m.done ? way * m.leave : 0; this.floor.reset(this.ground(this.x));
      if (m.leave) { this.rising = m.lead; this.absorb = m.light ? 0 : m.quick ? .1 : .7; /* out of a climb there is no fall to take up */ } else this.footwork.land(c, -1);
    }
    this.lastVx = this.vx;
    const { lean } = m, trunk: Trunk = { pelvis: p, tilt: lean * .5, rel: [lean * .3, lean * .4, lean * .4] };
    this.bendTo(c, { trunk, offset: { x: 0, y: 0 }, baseY: p.y, footing: this.floor.x, lean, crouch: 0 , bounce: 0});
    if (stays) { const { edge, top, floor } = m.over; this.hangAt(this.lowering ? this.corner : { edge, top, floor, way, hollow: this.decks.hollow(edge, top) }, null); }
  }

  /** Climbing ground that is too steep to walk on, for as long as the player keeps pushing uphill. */
  private scrambling(slope: number) {
    const { move, crouch } = this.input, s = Math.abs(slope);
    if (this.sliding && this.slideT < .45) return false; // it takes a moment to catch a slip
    return this.grounded && !crouch && s > HOLD && s < LIMIT - GIVE && move * slope > 0 && this.vx * Math.sign(slope) > -2;
  }
  /** Lose grip, or find it again. */
  private slip(slope: number) {
    const steep = Math.abs(slope) > HOLD, { move } = this.input;
    if (!this.sliding) {
      if (!this.grounded || !steep || this.jumpT >= 0 && !this.input.charge || this.scrambling(slope)) return;
      this.slideT = this.firm = 0;
      this.height.v -= slope * this.vx; // from here on relative to the ground
      return;
    }
    const caught = this.firm > .3 && (Math.abs(this.vx) < .6 || move * this.vx > 0);
    if (this.grounded && !caught && !this.scrambling(slope)) return;
    this.slideT = -1;
    if (!this.grounded) return;
    this.height.v += slope * this.vx; this.floor.v = slope * this.vx;
    this.footwork.stopSliding();
  }
  /** Gravity against friction, along the slope. Pushing uphill digs the heels in, pushing on or crouching goes faster. */
  private slideOn(slope: number, dt: number) {
    const { move, crouch } = this.input, down = -Math.sign(slope), pull = GRAVITY / (1 + slope * slope) * dt;
    const rough = Math.max(.15, lerp(SLIP, HEELS, clamp(this.firm / .5, 0, 1)) + (move && !this.firm ? (move * this.vx > 0 ? -.1 : .2) : 0) - (crouch ? .12 : 0));
    this.slideT += dt; this.firm = Math.abs(slope) > HOLD ? 0 : this.firm + dt;
    this.vx -= slope * pull;
    this.vx -= clamp(this.vx, -rough * pull, rough * pull);
    this.vx = clamp(this.vx, -8, 8);
    // Slipping back from a climb: turn round once it is clear there is no holding it.
    if (this.facing !== down && this.vx * down > 1.5 && this.input.move * down >= 0 && Math.abs(slope) > HOLD) this.flip();
  }

  /** Asked to jump close to a gap: run on to the edge and leap from the last foot that fits. True while busy with it. */
  private runUp(c: Frame) {
    const { facing: f, footwork: feet, input } = this;
    if (!this.gap && (this.jumpAsk > 0 || this.jumpT >= 0) && this.grounded && c.speed > LEAP && c.dir === f && !input.crouch) {
      this.gap = gapAhead(this.ground, this.x, f, c.speed * GAP_TIME + .4);
      if (this.gap) { this.jumpAsk = this.letGo = this.absorb = 0; this.jumpT = -1; }
    }
    const { gap } = this; feet.mark = gap && mark(gap, f); if (!gap) return false;
    if (!this.grounded || c.speed < LEAP || input.move * f < 0) { this.gap = feet.mark = null; return false; }
    const push = feet.pusher(this.x), left = push < 0 ? 9 : (mark(gap, f) - feet.at(push)) * f;
    if (left > c.speed * c.cycle * .2 && (gap.edge - this.x) * f > .1) return true;
    const { vx, vy, time } = arc(this.ground, gap, f, this.x, this.height.x, c.speed, GRAVITY, this.jumpHeight * GAP_RISE);
    this.ledge = gap; this.gap = feet.mark = null; this.grounded = c.grounded = false; this.vx = this.lastVx = f * vx; this.height.v = vy;
    this.flight = { since: 0, left: time, lead: push < 0 ? feet.foremost : 1 - push, over: time };
    feet.leaveGround();
    return true;
  }
  /** The button loads the legs while it is held; letting go releases them. True when that is a headlong jump. */
  private jump(c: Frame): boolean {
    const { input } = this;
    if (input.jump) this.jumpAsk = .15;
    else if (!input.charge) this.jumpAsk -= c.dt; // pressed in the air and still held: starts charging on landing
    input.jump = false;
    this.spread = Math.max(0, this.spread - c.dt * 3.2);
    if (this.runUp(c)) return false;
    this.absorb = Math.max(0, this.absorb - c.dt * (this.slam ? 1.7 : 2.8)); this.slam = Math.max(0, this.slam - c.dt * 1.15);
    if (this.jumpAsk > 0 && this.grounded && this.jumpT < 0) { this.jumpT = this.letGo = this.jumpAsk = 0; }
    if (this.jumpT < 0 || !this.grounded) return false;
    this.jumpT += c.dt;
    if (input.charge) return false;
    this.letGo += c.dt;
    const feet = this.footwork, leap = c.speed > LEAP, push = leap ? feet.pusher(this.x) : -1;
    // A leap goes as soon as a foot is under the body; a jump dips first.
    if (leap ? push < 0 && this.letGo < .14 : this.jumpT <= .15 * this.heavy) return false;
    const power = this.charge;
    this.jumpT = -1; this.ledge = leap ? gapAhead(this.ground, this.x, this.facing, 4) : null;
    this.grounded = c.grounded = false;
    // Whatever height the hips start from, they reach the same top.
    const aim = this.jumpHeight * lerp(LEAST, 1, power), top = this.ground(this.x) + STAND + aim;
    this.height.v = Math.sqrt(2 * GRAVITY * Math.max(.05, top - this.height.x));
    if (c.speed > .5) this.vx = clamp(this.vx * (1 + THRUST * power), -9, 9);
    const lead = leap ? (push < 0 ? feet.foremost : 1 - push) : -1, f = this.facing, rise = this.height.v, time = (floor: number) => fallTime(rise, this.height.x - floor - STAND * .93, GRAVITY);
    const floor = this.sea(this.x + this.vx * time(this.sea(this.x))), left = time(floor), far = Math.abs(this.vx) * left;
    // Something to hold on to or to come up against needs the arms in front.
    const wet = this.waterAt(this.x + this.vx * left), into = !!wet && wet.pool.y - this.ground(this.x + this.vx * left) > AFLOAT && this.sea(this.x) === this.ground(this.x);
    // Into deep water, and more than a tap: head first, no higher than what hangs over it allows.
    const roof = into ? Math.min(...[0, .25, .5, .75, 1].map(u => this.decks.ceiling(this.x + this.vx * left * u, .5))) : Infinity, up = Math.min(rise, Math.sqrt(2 * GRAVITY * Math.max(0, roof - .8 - this.height.x)));
    if (into && up > 1.5 && leap && power > FEET && this.arms && this.skilled && c.dir === f && !this.input.crouch) {
      this.turn_ = new Plunge(this.pose, lead, Math.abs(this.vx), up, GRAVITY, x => { const w = this.waterAt(x), g = this.ground(x); return w && w.pool.y - g > AFLOAT ? w.pool.y - 1.7 : g; }, true); this.ledge = null; this.grounded = true; this.height.v = 0; this.absorb = 0; return true;
    }
    const busy = !!this.ledge || !!this.decks.ahead(this.x, f, far + 1, -Infinity, Infinity) || wallAhead(this.decks.solid, this.x, f, far + 1).d <= far + 1 || this.ropes.some(({ spec: r }) => Math.abs((r.x - this.x) * f - far / 2) < far / 2 + r.length);
    if (leap && !busy && this.arms && this.skilled && c.dir === f && Math.hypot(rise, FORWARD * this.vx) > PLUNGE && power > HEADLONG && aim > HIGH && !this.input.crouch) {
      const plunge = new Plunge(this.pose, lead, Math.abs(this.vx), rise, GRAVITY, this.ground);
      if (this.open(f, plunge.far + .8)) { this.turn_ = plunge; this.grounded = true; this.height.v = 0; this.absorb = 0; return true; }
    }
    this.flight = { since: 0, left, lead, bold: lerp(.45, 1, this.control), how: leap ? (busy ? undefined : power > FEET || left > FLOAT ? 'feet' : 'hurdle') : this.ground(this.x) - floor > DEEP ? 'drop' : undefined };
    feet.leaveGround();
    return false;
  }

  /** The legs take what they can. A hard landing goes into a deep crouch with a hand on the ground, or into a roll when there is speed to carry it. */
  private touchDown(c: Frame, x: number, lead: number, slope = slopeOf(this.ground, x), give = 1) {
    const hit = slope * this.vx - this.height.v;
    // Flying into a steep slope: too hard is a crash, otherwise only the speed along it is left.
    if (slope * this.vx > 0 && Math.abs(slope) > HOLD && hit / Math.hypot(1, slope) > HARD * give + this.control * MASTERY) { this.crash = this.vx; this.struck = { at: { x: x + Math.sign(this.vx) * .25, y: this.ground(x + Math.sign(this.vx) * .25) }, v: this.vx }; }
    if (slope * this.vx > 0 && Math.abs(slope) > .5) { const left = (this.vx + slope * this.height.v) / (1 + slope * slope); this.vx = left * this.vx > 0 ? left : 0; }
    this.grounded = c.grounded = true; this.landed = Math.max(0, hit);
    this.floor.x = this.ground(x);
    const load = Math.hypot(hit, FORWARD * this.vx), over = this.flight.over && hit < HARD + 2.4;
    if ((over ? load > ROLL_OUT : hit > HARD || load > ROLL_OUT) && c.speed > ROLLING && this.roomToRoll()) {
      this.dive(lead < 0 ? this.footwork.foremost : lead, 2.5, 'land');
      return;
    }
    if (over) { // the leap it planned: low on both feet, and on into the next step
      const first = this.footwork.foremost, f = this.facing, k = clamp((load - HAND_DOWN) / (ROLL_OUT - HAND_DOWN), 0, 1);
      this.vx *= lerp(.92, .78, k); this.absorb = lerp(1.15, 1.45, k); this.crouch.x = Math.max(this.crouch.x, .5); this.spread = 1.3; this.footwork.land(c, first);
      if (k) { this.slam = .5 + .25 * k; this.touch = { hand: 1 - first, x: shoulderOf(this.pose.spine).x + f * (Math.abs(this.vx) * .24 + .2) }; }
      return;
    }
    const hard = clamp((hit - HARD) / 2 + .5, 0, 1) * (hit > HARD ? 1 : 0), { how } = this.flight;
    this.catch = how === 'drop' || how === 'fall' && hit >= STEEP ? 'hands' : how === 'step' || how === 'fall' ? 'arms' : 'hand';
    this.slam = hard;
    this.absorb = Math.max(clamp(hit / 4.2, 0, 1) * (lead < 0 ? 1.15 : .35), hard * (this.catch === 'hand' ? 1.7 : 2.1));
    if (this.catch !== 'hand' && (lead < 0 || hard)) { this.settling = c.stay = true; this.vx *= .35; }
    this.footwork.land(c, hard ? -1 : lead);
  }
  /** Running, on firm ground and not about to jump. */
  private mayDive() {
    return this.grounded && !this.sliding && this.jumpT < 0 && this.stun < .3 && Math.abs(this.vx) > (this.walkSpeed + this.runSpeed) / 2 && this.roomToRoll();
  }
  /** Moving forwards, on ground gentle enough, with no wall or edge within the length of a roll. */
  private roomToRoll() {
    const way = Math.sign(this.vx), far = Math.abs(this.vx) * .65 + 1, ahead = slopeOf(this.ground, this.x + way * 1.2);
    return way === this.facing && Math.abs(slopeOf(this.ground, this.x)) < HOLD && Math.abs(ahead) < HOLD && ahead * way < .5
      && wallAhead(this.decks.solid, this.x, way, far).d > far && edgeAhead(this.decks.solid, this.x, way, far) > far;
  }
  /** Go into a roll that costs `loss` m/s every second. */
  private dive(lead: number, loss: number, manner?: Manner, streaking = false) {
    const v = Math.abs(this.vx); this.roll = new Roll(this.pose, this.x, lead, v, this.ground, manner ?? (v < this.runSpeed * .92 ? 'stand' : v > (this.runSpeed + this.sprintSpeed) / 2 ? 'sprint' : 'run'), streaking);
    this.rollLoss = loss; this.rollAsk = 0;
  }
  /** The steps back come back with time, whatever else happens, also while it lies on the ground; the energy for dashes does as long as he has nobody to fight. */
  recharge(dt: number) { this.justForth -= dt; this.fists.spirit.step(dt); if (!this.duels) this.fists.spirit.rest(dt); for (const k of ['back', 'hook'] as const) this.waits[k] = Math.max(0, this.waits[k] - dt); this.justBack -= dt; if (this.waits.back) { this.stepsBack = 0; this.stepNext = clamp(1 - this.waits.back / STEP_BACK, 0, 1); this.refills = true; }
    else if (!this.stepsBack) { this.stepsBack = 1; this.stepNext = this.resting = 0; }
    else if (this.refills && this.resting > 0) this.resting -= dt;
    else if (this.refills && (this.stepNext += dt / STEP_BACK) >= 1) { this.stepNext = 0; this.refills = ++this.stepsBack < STEPS_BACK; }
  }
  /** The dash buttons: one press goes at once, a second one soon after makes more of it and belongs to the same use. */
  private tapped(dt: number) {
    const { input, tap, turn_: on } = this, way = input.forth ? 1 : input.back ? -1 : 0; input.forth = input.back = false;
    tap.t += dt; tap.ask = Math.max(0, tap.ask - dt);
    this.linkAsk -= dt; if (way > 0 && this.fists.links && this.rival && !this.rival.down) { this.linkAsk = this.fists.blow?.flips ? 1.2 : .5; return; } // paid with his energy, whatever the dash itself still has to wait
    if (!way) return;
    const second = way === tap.way && tap.t < DOUBLE && !tap.twice;
    if (way > 0 && this.rival?.ahead !== undefined && (this.rival.ahead - this.x) * this.facing > 0) { tap.way = 0; tap.ask = 0; this.after = .5; return; }
    if (!second && (way > 0 ? !this.fists.spirit.dashes : this.waits.back)) return;
    tap.twice = second; tap.way = way; tap.t = 0; tap.ask = .15;
    if (!tap.twice || !(on instanceof Dash) || on.way !== way) return;
    tap.ask = 0;
    if (way < 0 && this.skilled && this.springRoom(-this.facing)) return; // once this step is done
    if (way > 0) this.onward = true; else this.pushOn(on, AWAY);
    tap.twice = false; tap.way = 0;
  }
  /** Further the same way, as far as there is room. Pressed early, it makes up for the first push. */
  private pushOn(on: Dash, more: Burst) {
    const most = more.far + Math.min(on.left, 1.3), far = this.clear(on.way * this.facing, most), longer = most / more.far;
    if (far > on.left + .3) on.further({ ...more, far, fade: more.fade / longer, time: more.time * longer });
  }
  /** Out of the slide, as its burst dies down, straight into a roll. Without the room for one it slides on. */
  private rollOut(on: Dash | null, lead: number) {
    const v = this.vx; this.onward = false; this.vx = this.facing * OUT;
    if (this.roomToRoll()) { this.turn_ = null; this.lastVx = this.vx; this.dive(lead, 2, 'sprint', true); return; }
    this.vx = v; if (on) this.pushOn(on, ON);
  }
  /** Just now he dashed forward: pressing again belongs to that, s. */
  private justForth = -9;
  /** He means to dash into another combination, s: first the blow under way has to land. */
  private linkAsk = 0;
  private link() {
    const { rival: r, facing: f } = this; if (!r || !this.fists.links) { this.linkAsk = 0; return; } if (!this.fists.breaks || !this.grounded || this.sliding || this.move || this.jumpT >= 0) return;
    const far = Math.max(.45, this.clear(f, clamp((r.x - this.x) * f + .1, .5, 2.8))); if ((r.x - this.x) * f < 0 || !this.fists.renew()) return; this.linkAsk = 0; this.tap.ask = this.tap.way = 0; this.saved = null;
    const on = this.turn_ = new Dash(this.pose, 1, this.footwork.foremost, { ...THROUGH, far }, Math.max(0, this.vx * f), .3, this.ground); on.twice = on.links = true; this.absorb = this.driven = 0; this.climbAsk = this.onward = false;
  }
  /** He has sent somebody flying the way he looks: a dash catches up with him, and costs nothing. */
  private get chasable() { const { rival: r, facing: f } = this; return r?.ahead !== undefined && (r.ahead - this.x) * f > SHORT + .4 && !this.armed && !this.gun.drawn && !this.turn_; }
  /** For so long he still means to, s: first his leg has to come home. */
  private after = 0;
  /** Caught in a combination: no button does anything, but the quick step back takes him out of it, when he has one. */
  private heldFast() {
    const { input } = this, { back } = input; Object.assign(input, IDLE, { back }); this.wants = 0; this.saved = null;
    if (back && !this.waits.back && this.upright) { this.fists.escape(); this.stun = this.driven = this.pushed = 0; }
  }
  /** On a dash forwards, and fast enough to knock somebody off his balance. */
  get ramming() { return this.turn_ instanceof Dash && this.turn_.way > 0 && !this.turn_.chases && !this.turn_.halted && this.turn_.speed > (this.turn_.links ? 1.2 : 2.2); }
  /** He has run into him: there it ends, and he is ready to strike. */
  rammed() { if (this.turn_ instanceof Dash) { this.turn_.halt(); this.onward = false; this.tap.twice = false; this.tap.way = this.tap.ask = 0; } }
  /** It is his own bounce he slides back from: what he presses meanwhile comes at the end of it. */ private rebounds = false;
  /** He ran into something and bounces off it, so fast, m/s. `goes on`: off a guard, back on sliding feet, and what he has pressed meanwhile still comes. */
  rebuff(v: number, goesOn = false) { const { saved } = this; const on = this.turn_; if (!(on instanceof Dash)) return; this.turn_ = null; this.onward = false; this.tap.twice = false; this.tap.way = this.tap.ask = 0; this.saved = null; this.vx = this.lastVx = 0; this.comeUp(this.pose, on.lead); if (goesOn) { this.repel(-this.facing * v); this.rebounds = true; this.saved = saved; } else this.driven = -this.facing * v; }
  get chasing() { return this.turn_ instanceof Dash && this.turn_.chases; }
  private chase(dt: number) {
    this.after -= dt; const { fists } = this; if (fists.busy && !(fists.doing === 'recover' && fists.part > .5)) return; this.after = 0; if (!this.chasable) return; // near enough already
    if (!this.grounded || this.sliding || this.move || this.jumpT >= 0) return; const f = this.facing, far = this.clear(f, Math.min(CHASE.far, (this.rival!.ahead! - this.x) * f - SHORT)); if (far < .4) return;
    this.fists.stop(); const on = this.turn_ = new Dash(this.pose, 1, this.footwork.foremost, { ...CHASE, far }, Math.max(0, this.vx * f), .7, this.ground); on.twice = on.chases = true; this.absorb = this.driven = 0; this.climbAsk = this.onward = false;
  }
  /** What he pressed during that dash comes as soon as he is there. */
  private saved: Press | null = null;
  private dash() {
    const { tap, facing: f } = this, way = tap.way as 1 | -1, along = this.vx * f;
    if (!this.grounded || this.sliding || this.move || this.jumpT >= 0 || this.stun > .3 || Object.keys(this.reach).length) return;
    tap.ask = 0;
    if (tap.twice && way < 0 && this.springAway()) { this.used(way, true); return; }
    if (tap.twice && way > 0 && this.justForth > 0) { tap.twice = false; tap.way = 0; this.rollOut(null, this.footwork.foremost); return; } // the slide is over already
    const burst = way > 0 ? FORTH : BACK, { rival: r } = this, d = way > 0 && r && !r.down ? (r.x - this.x) * f : 0, far = this.clear(way * f, Math.max(burst.far + Math.max(0, along * way) * .2, d < REACHES ? d + .3 : 0)); // as far as him, if that is not much more
    if (far < .4) return;
    this.used(way);
    const onward = this.input.move * f * way > 0 ? Math.max(this.walkSpeed, along * way) : .7;
    this.turn_ = new Dash(this.pose, way, this.footwork.foremost, { ...burst, far }, Math.max(0, along * way) * way, onward, this.ground);
    this.absorb = 0; this.climbAsk = false;
    this.onward = tap.twice && way > 0; if (this.onward) tap.way = 0;
  }
  /** A dash that really happened costs energy forwards, and one of his steps backwards. */
  private used(way: number, more = false) {
    if (way > 0) { this.fists.spirit.dash(); this.justForth = .6; return; } if (more && this.justBack > 0) return; // the same one, only further
    this.justBack = 1; this.fists.mend(); if (--this.stepsBack <= 0) { this.waits.back = STEPS_REST + STEP_BACK; this.stepNext = 0; } else if (this.refills) { this.resting = STEPS_REST; this.stepNext = 0; }
  }
  /** A quick back handspring away from whatever is in front. It takes the same skill as a flip. */
  private springAway() {
    if (!this.arms) return false;
    this.tap.twice = false; this.tap.way = 0;
    if (!this.skilled || !this.springRoom(-this.facing)) return false;
    this.turn_ = new Handspring(this.pose, this.footwork.foremost, 1, this.ground); this.absorb = 0; this.climbAsk = false;
    return true;
  }
  /** Metres of open ground this way, up to `far`: a dash stops short of walls, steps and edges. */
  private clear(way: number, far: number) {
    const { x } = this; let y = this.decks.solid(x), u = .1;
    for (; u <= far + .5; u += .1) { const next = this.decks.solid(x + way * u); if (Math.abs(next - y) > .075 || atEnd(x + way * u, .6)) break; y = next; }
    return clamp(u - .6, 0, far);
  }
  private flipOn(flip: Flip | Dismount | Plunge | Handspring | Dash | GetUp | TumbleUnder | Tow, dt: number) {
    const f = this.facing; if (flip instanceof Tow && (this.input.jump || this.jumpAsk > 0)) { this.offTow(flip); return; } this.input.jump = false; this.jumpAsk = this.rollAsk = 0;
    const flying = flip instanceof Plunge && !flip.down, falling = flip instanceof Tow && flip.falling, p = this.pose = flip.step(dt, f, this.input.move * f > .2 ? lerp(this.walkSpeed, this.runSpeed, Math.max(this.input.run, this.input.sprint)) : 0, this.input.crouch);
    if (flying && flip.down) this.landed = flip.hit;
    if (falling && !flip.falling) { this.grounded = true; this.landed = flip.hard; } // the line has set him down
    this.x = p.com.x; this.vx = this.lastVx = f * (flip instanceof Tow ? flip.over : flip.speed);
    this.height.reset(p.pelvis.y); if (falling) this.height.v = flip.v.y; this.floor.reset(this.ground(this.x));
    this.hand.forEach((h, i) => { h.x.reset(p.hands[i].x); h.y.reset(p.hands[i].y); });
    this.footwork.carry(p.ankles, p.soles);
    if (flip instanceof Tow && flip.tripped && this.hook.state === 'held') this.tripped = true;
    if (falling && flip.falling && flip.t > 1.6) { this.offTow(flip); return; }
    if (flip instanceof Tow && flip.past && this.hook.state === 'held') this.hook.back();
    if (flip instanceof Tow && flip.flung) { this.flingOff(flip); return; }
    if (flip instanceof Tumble) { this.tumbleOn(flip, p); return; }
    if (flip instanceof Dash && flip.way < 0 && this.tap.twice && flip.left < .25 && this.springAway()) return; // straight out of the step
    if (flip instanceof Dash && flip.way > 0 && this.onward && flip.fading && flip.speed < OUT) { this.rollOut(flip, flip.lead); if (this.roll) return; }
    if (!flip.done) return;
    this.turn_ = null;
    if (flip instanceof Handspring) {
      this.vx = this.lastVx = 0; this.offX.reset(p.pelvis.x - this.x); this.limbs.reset();
      if (this.carried) { this.spring(); if (this.turn_) return; }
    }
    this.comeUp(p, flip.lead);
    if (flip instanceof Dismount) this.stick(flip.hit);
    if (flip instanceof TumbleUnder) this.duck.reset(this.input.crouch ? .6 : 0);
    if (flip instanceof Dash || flip instanceof Tow) { this.crouch.reset(.4); this.absorb = .3; }
    if (flip instanceof GetUp) { this.vx = this.lastVx = 0; this.crouch.reset(.1); this.absorb = 0; }
  }
  /** Jump on the line: off it, with as much of the speed as his legs can keep up with. */
  private offTow(tow: Tow) {
    this.turn_ = null; this.comeUp(this.pose, tow.lead); this.vx = this.lastVx = this.facing * Math.min(tow.speed, this.sprintSpeed); this.crouch.reset(.4);
    if (!tow.falling) { this.jumpAsk = .1; return; }
    this.input.jump = false; this.jumpAsk = this.absorb = 0; this.rising = -1; this.height.v = tow.v.y; const left = fallTime(tow.v.y, this.height.x - this.sea(this.x + this.vx * .4) - STAND * .93, GRAVITY);
    this.flight = { since: .05, left, lead: -1, how: left > FALL_TIME ? 'fall' : undefined, first: this.footwork.foremost };
  }
  /** Down from the rope: deep into the legs, a hand on the ground when it came fast, a roll when it was too much. */
  private stick(hit: number) {
    this.landed = Math.max(0, hit);
    const f = this.facing, load = Math.hypot(hit, FORWARD * this.vx), stick = lerp(STICK[0], STICK[1], this.control), k = clamp((load - HAND_DOWN) / (stick - HAND_DOWN), 0, 1);
    if (load > stick && this.vx * f > ROLLING && this.roomToRoll()) { this.rising = -1; this.dive(0, 2.5, 'land'); return; }
    this.vx *= lerp(.9, .7, k); this.lastVx = this.vx; this.absorb = lerp(.75, .85, k); this.spread = 1.3;
    if (k > .2 && this.vx * f > .5) { this.slam = .5 + .25 * k; this.touch = { hand: 1, x: shoulderOf(this.pose.spine).x + f * (Math.abs(this.vx) * .24 + .2) }; }
  }
  private rollOn(roll: Roll, dt: number) {
    const { input } = this, f = this.facing, pace = input.move * f > 0 ? 2.4 : 1;
    if (input.jump) this.jumpAsk = .15;
    input.jump = false;
    this.stun = Math.max(0, this.stun - dt * 1.3);
    // Rolling costs speed, more when the player does not want to go on.
    this.vx = f * Math.max(Math.min(pace, Math.abs(this.vx)), Math.abs(this.vx) - (pace > 1 ? this.rollLoss : 6) * dt);
    this.stopAtWall();
    this.x += this.vx * dt; this.lastVx = this.vx;
    const p = this.pose = roll.step(this.x, f, dt);
    this.height.reset(p.pelvis.y); this.floor.reset(this.ground(this.x));
    this.hand.forEach((h, i) => { h.x.reset(p.hands[i].x); h.y.reset(p.hands[i].y); });
    this.footwork.carry(p.ankles, p.soles);
    if (!roll.done) return;
    this.roll = null;
    this.comeUp(p, roll.lead);
  }
  /** Up on the feet after a full turn: the springs take over from exactly this pose. */
  private comeUp(p: Pose, lead: number) {
    const f = this.facing; this.rising = lead;
    const up = [0, 1, 2].map(i => Math.atan2((p.spine[i + 1].x - p.spine[i].x) * f, p.spine[i + 1].y - p.spine[i].y)), tilt = wrap(p.tilt);
    this.offX.reset(p.pelvis.x - this.x); this.tilt.reset(tilt); this.rel.forEach((s, i) => s.reset(up[i] - (i ? up[i - 1] : tilt)));
    this.gaze.reset(); this.twist.reset(); this.lean.reset(.4); this.crouch.reset(.75); this.absorb = .75; this.limbs.reset();
  }

  // ---------- 3. plan the trunk ----------
  /** How far the shoulders must move for every hand / chest / head request to come within reach. */
  private demand(t: Trunk): Vec {
    const f = this.facing, pts = spinePoints(t, f), sh = shoulderOf(pts);
    let x = 0, y = 0, w = 0;
    const add = (ex: number, ey: number) => {
      const m = Math.hypot(ex, ey);
      if (m < 1e-6) return;
      const s = Math.min(1, 1 / m) * m;
      x += ex * s; y += ey * s; w += m;
    };
    [this.reach.hand0, this.reach.hand1].forEach((h, i) => {
      if (!h) return;
      const s = spread(sh, i, this.twist.x, .06, f), dx = h.x - s.x, dy = h.y - s.y, d = Math.hypot(dx, dy), r = ARM * .95;
      if (d > r) add(dx * (1 - r / d), dy * (1 - r / d));
    });
    const { chest, head } = this.reach;
    if (chest) add(chest.x - sh.x, chest.y - sh.y);
    if (head) {
      const a = chestLean(t), n = pts[3], r = SIZE.neck + SIZE.head * .8;
      add(head.x - (n.x + f * Math.sin(a * .5) * r), head.y - (n.y + Math.cos(a * .5) * r));
    }
    return w ? { x: x / w, y: y / w } : { x: 0, y: 0 };
  }

  private com(t: Trunk) { return centreOfMass(t, this.facing, this.hand.map(h => ({ x: h.x.x, y: h.y.x })), this.footwork.ankles); }

  private planTrunk(c: Frame): Plan {
    const { facing: f, run: r, still, hz, dt } = c, { footwork: feet, input } = this, jumping = this.jumpT >= 0;
    const planted = feet.planted;
    const footing = this.sliding ? (this.floor.reset(this.ground(this.x)), this.floor.x) : this.floor.step(!this.grounded ? this.ground(this.x) : feet.moving ? feet.path(this.x + this.vx * .05) : feet.footing(), feet.moving ? 6 : 3, 1, dt);
    const crouch = this.crouch.step(input.crouch ? 1 : Math.max(c.scramble * lerp(.95, .45, clamp((Math.abs(slopeOf(this.ground, this.x)) - HOLD) / .5, 0, 1)), jumping ? (Math.abs(this.vx) > LEAP ? .3 + .4 * this.charge : 1 + .25 * this.charge) : Math.max(this.stun * .35, Math.min(.5, Math.abs(this.pushed) * .16), this.footwork.wide || this.backs ? lerp(SQUATS, FIGHTS, this.fists.up) : 0), this.absorb), (jumping || this.absorb ? 4.5 : 2.4) * hz, .95, dt);
    const lean = this.lean.step(
      this.leaping ? airLean(this.flight) : clamp(this.vx * f * .035, -.08, .05) + r * .13 + clamp(c.accel * f * .022, -.16, .16) + crouch * .42 + c.duck * .24 * (1 - still) + c.kneel * .32 + c.burst * .75 + (this.touch ? 1.2 : this.slam * (this.catch === 'hands' ? 1.25 : .85)) + this.stun * .15 + Math.min(.34, Math.abs(this.pushed) * .1) + (this.grounded ? 0 : this.holding ? -.25 : airLean(this.flight)), (this.touch ? 6.5 : c.burst ? 5 : this.grounded && !this.slam ? 2.2 : this.holding ? 5 : 3.5) * hz, .8, dt);
    const breath = Math.sin(this.time * 1.7) * .012 * (still * .7 + .3);
    const bounce = feet.moving ? r * lerp(BOUNCE, BOUNCE_SPRINT, c.sprint) * feet.beat(c.duty, lerp(.015, 0, c.sprint)) : 0;
    const baseY = footing + STAND - (this.touch ? .14 : 0) - crouch * .3 - c.kneel * KNEEL - r * lerp(RIDE, SPRINT.low, c.sprint) - bounce + breath * .15;
    const middle = planted.length ? planted.reduce((s, q) => s + q.x + f * .03, 0) / planted.length : this.x;

    const styled = SPRINT.lean.map((a, i) => (a - (i ? SPRINT.lean[i - 1] : 0)) * RAD), bow = (this.leaping ? 0 : c.bow) * (1 - this.folded.step(this.touch ? 1 : 0, (this.touch ? 7 : 3) * hz, 1, dt)), mixed = (own: number, i: number) => lerp(own, styled[i], bow);
    // Lean into the hill or back from it. A sprinter is already far forward, so climbing adds less.
    const most = c.climb > 0 ? MOST_UP : MOST_DOWN, steep = Math.atan(c.climb) * (c.climb > 0 ? LEAN_UP * (1 - .5 * c.bow) : lerp(LEAN_DOWN, LEAN_DOWN_RUN, r)), hill = most * Math.tanh(steep / most);
    // Climbing on all fours, the back stays about parallel to the rock, just clear of it.
    const along = Math.PI / 2 - Math.atan(Math.abs(slopeOf(this.ground, this.x + f * .25))) + 6 * RAD, climbing = (own: number, share: number) => lerp(own, along * share, c.scramble);
    const rest = (): Trunk => ({ pelvis: { x: 0, y: 0 }, tilt: climbing(mixed(lean * .45, 0) + hill * .55, .7), rel: [lean * .15 - .05, lean * .2 + .05 + breath, lean * .2 + .05 + breath].map((a, i) => climbing(mixed(a, i + 1) + hill * .15, .1)) });
    const ready = this.fists.busy || !this.upright ? 0 : this.fists.up, offset = { x: Math.sin(this.time * .55) * .008 * still + Math.sin(this.time * 4.6) * .035 * ready, y: -.022 * ready * (1 + Math.sin(this.time * 9.2)) / 2 } /* ready to fight, he never stands still: from foot to foot */, grab = this.reach.pelvis;
    let trunk = rest(), leftover: Vec = { x: 0, y: 0 };
    for (let k = 0; k < 7; k++) {
      // Bend first...
      trunk = rest();
      trunk.pelvis = { x: this.x + offset.x, y: baseY + offset.y };
      const e = this.demand(trunk);
      if (e.x || e.y) {
        const s = shoulderOf(spinePoints(trunk, f));
        bendSpine(trunk, { x: s.x + e.x * (.7 + k * .05), y: s.y + e.y * (.7 + k * .05) }, f);
      }
      // ...then move the pelvis by what bending could not reach.
      leftover = this.demand(trunk);
      let mx = leftover.x * .8, my = leftover.y * .8;
      if (grab) { mx = grab.x - trunk.pelvis.x; my = grab.y - trunk.pelvis.y; leftover = { x: mx, y: 0 }; }
      for (const q of feet.list) { // a foot pulled too far takes the pelvis along
        if (q.mode !== 'held') continue;
        const dx = q.ankle.x - trunk.pelvis.x, dy = q.ankle.y - trunk.pelvis.y, d = Math.hypot(dx, dy);
        if (d > LEG * .96) { mx += dx * (1 - LEG * .96 / d); my += dy * (1 - LEG * .96 / d); }
      }
      // Balance: hips go back as the chest goes forward.
      if (this.grounded && !grab) mx -= (this.com(trunk).x - middle) * .55 * still * (1 - clamp(Math.hypot(leftover.x, leftover.y) / .12, 0, 1));
      offset.x = clamp(offset.x + mx, -.26, .26);
      offset.y = clamp(offset.y + my, .4 - (baseY - footing), .07);
      // Deep down, the hips must stay behind the feet or the knees would go into the floor.
      const goes = feet.moving || this.strafes && Math.abs(this.vx) > .3; // under way the hips are over where he is going, not between his feet
      if (planted.length && !goes) {
        const deep = clamp((.75 - (baseY + offset.y - footing)) / .25, 0, 1);
        const over = (this.x + offset.x - middle) * f + .1 * deep;
        if (deep > 0 && over > 0) offset.x -= f * over * deep;
      }
      if (goes) offset.x = offset.x * .5 + f * c.burst * .08; // bursting off, the hips drive forward over the foot that pushes
    }
    // Whatever bending could not reach, walking must.
    const pulled = Object.keys(this.reach).some(k => !k.startsWith('foot')), gap = Math.abs(leftover.x);
    this.pull = pulled && gap > (this.pull ? .012 : .05) ? Math.sign(leftover.x) * clamp(gap * 4, .35, 1.7) : 0;
    return { trunk, offset, baseY, footing, lean, crouch, bounce };
  }

  // ---------- 4. move the trunk ----------
  private moveTrunk(c: Frame, plan: Plan) {
    const { hz, dt } = c, { offset, baseY, footing } = plan, h = this.height, feet = this.footwork;
    this.offX.step(offset.x, 3 * hz, .9, dt);
    this.tilt.step(plan.trunk.tilt, 3.6 * hz, .8, dt);
    this.rel.forEach((s, i) => s.step(plan.trunk.rel[i], (4.2 - i * .5) * hz, .7, dt));
    const px = this.x + this.offX.x, bounced = this.bounced; this.bounced = this.grounded && feet.moving ? plan.bounce : null;
    if (!this.grounded) {
      if (this.catchRope() || this.catchLedge()) return;
      if (this.meetSlab()) return;
      if (this.catchSill() || this.meetPanel()) return;
      this.flyInto();
      h.v -= GRAVITY * dt;
      h.x += h.v * dt;
      const most = this.decks.ceiling(px, .12) - OVERHEAD; if (h.x > most) { h.x = Math.max(most, h.x - 3 * dt); h.v = Math.min(0, h.v); } // the head against the underside
      const fl = this.flight, ahead = fallTime(h.v, h.x - this.sea(px) - STAND * .93, GRAVITY);
      fl.since += dt; if (fl.over && fl.since > fl.over * 1.2) fl.over = undefined; // fell short
      fl.left = fallTime(h.v, h.x - this.sea(px + this.vx * Math.min(1, ahead)) - STAND * .93, GRAVITY);
      // Past the top of a jump and still a long way up: it is no jump any more, it falls.
      if (h.v < 0 && fl.how !== 'fall' && !fl.over && fl.left > FALLING && !this.holding) this.flight = { since: fl.left * .5, left: fl.left, lead: fl.lead, how: 'fall', first: fl.lead < 0 ? feet.foremost : fl.lead };
      // A steep face stops it on the way up too, once the legs are folded as far as they go. What it hits is where the head and shoulders are.
      const face = slopeOf(this.ground, px + Math.sign(this.vx) * .6), into = face * this.vx > 0 && Math.abs(face) > HOLD && face * this.vx > h.v && h.x - this.ground(px) < FOLDED;
      if (feet.fly(c, { x: px, y: h.x }, h.v, fl) || into) this.touchDown(c, px, fl.lead, into ? face : undefined, into ? .75 : 1); // folded legs take less
      else if (h.x - this.ground(px) < .3 && h.v < 0) this.spilled = -h.v; // the feet missed it: sat down hard on the very edge
      return;
    }
    if (this.sliding) {
      // The ground carries the hips down; the spring only works on the height above it.
      const g = this.ground(px);
      h.x += g - this.ground(px - this.vx * dt);
      h.step(Math.min(g + LOW - plan.crouch * .16 + Math.sin(this.time * 9) * .008, feet.slideCeiling(px)), 3.2 * hz, .8, dt);
      h.x = Math.max(h.x, g + .4);
      return;
    }
    const tiptoe = offset.y > .01;
    const speed = (feet.moving || this.jumpT >= 0 || this.absorb ? HIP_HZ : 3) * hz;
    // The spring follows late by a known time, so aim that far ahead.
    const lag = feet.moving ? HIP_LAG / hz : 0;
    const path = (t: number) => feet.path(px + this.vx * t);
    let goal = baseY + offset.y;
    // The wave of a run is followed as it is; the spring only works on the height around it.
    if (bounced !== null && this.bounced !== null) h.x += bounced - this.bounced;
    if (feet.moving) goal += path(lag) - footing + .006;
    goal = Math.min(goal, feet.ceiling(c, px, STRAIGHT, tiptoe, lag));
    // Come down in a smooth curve that bottoms out as the foot lands, instead of dropping onto it.
    // Downhill the whole path sinks as well, so only the rest has to be braked.
    const next = feet.nextLanding();
    if (feet.moving && next !== null)
      goal = Math.min(goal, feet.ceiling(c, px, STRAIGHT, tiptoe, next + 1e-6) - Math.min(0, path(Math.max(next, lag)) - path(lag)) + lerp(SINK, FALL, c.run) / 2 * Math.max(0, next - lag) ** 2);
    if (feet.moving) {
      // Climbing, the front leg pushes the body up at a limited speed instead of springing it up.
      const push = .35 + 1.5 * Math.max(0, (path(.1) - path(0)) / .1);
      goal = Math.min(goal, h.x + push * .85 / (Math.PI * speed));
    }
    h.step(goal, speed, .85, dt);
    const cap = feet.ceiling(c, px, .997, tiptoe), low = footing + .38;
    if (h.x > cap) { h.x = Math.max(cap, h.x - 2.2 * dt); h.v = Math.min(h.v, 0); }
    if (h.x < low) { h.x = low; h.v = Math.max(h.v, 0); }
  }

  // ---------- 5. limbs and head ----------
  private solveLimbs(c: Frame, plan: Plan): Pose {
    const { facing: f, dt, hz } = c, feet = this.footwork;
    const trunk: Trunk = { pelvis: { x: this.x + this.offX.x, y: this.height.x }, tilt: this.tilt.x, rel: this.rel.map(s => s.x) };
    const spine = spinePoints(trunk, f), chest = chestLean(trunk), stride = feet.stride;
    const reachTwist = (this.reach.hand0 ? .9 : 0) + (this.reach.hand1 ? -.9 : 0);
    const twist = this.twist.step(clamp(-stride * .9 + reachTwist, -1, 1), 3.5 * hz, .8, dt);
    const hips = [0, 1].map(i => spread(trunk.pelvis, i, stride, .035, f));
    const shoulders = [0, 1].map(i => spread(shoulderOf(spine), i, twist, .06, f));

    feet.settle(c, hips);
    const legs = feet.list.map((q, i) => this.limbs.leg(i, hips[i], q.ankle, f, trunk.tilt, dt));
    const arms = shoulders.map((s, i) => this.limbs.arm(i, s, this.moveHand(c, plan, i, s, trunk.pelvis.x, chest), f, chest, dt));
    return {
      facing: f, pelvis: trunk.pelvis, tilt: trunk.tilt, spine, ...this.moveHead(c, spine[3], chest),
      hips, knees: legs.map(l => l.mid), ankles: legs.map(l => l.end), soles: feet.list.map(q => q.pitch + q.slope),
      shoulders, elbows: arms.map(a => a.mid), hands: arms.map(a => a.end),
      com: this.com(trunk), support: feet.support(),
    };
  }

  private moveHand(c: Frame, plan: Plan, i: number, shoulder: Vec, pelvisX: number, chest: number): Vec {
    const { facing: f, run: r, dt, hz } = c, s = this.hand[i];
    let goal = this.reach[i ? 'hand1' : 'hand0'], speed = 7, damp = .75;
    if (!goal) {
      this.aiming[i] = 0; goal = this.hangingHand(c, plan, i, shoulder, pelvisX, chest, r); const along = 1 - this.aiming[i];
      speed = this.grounded && this.jumpT < 0 ? 4.5 + 4 * c.style : 7; damp = .65;
      // Carry the hand with the body so only the swing is springy, not the travel.
      s.x.x += this.vx * dt * (1 - c.scramble) * along; s.y.x += along * (!this.grounded ? this.height.v : this.sliding ? slopeOf(this.ground, this.x) * this.vx : 0) * dt;
      s.x.v = clamp(s.x.v, -6 - 6 * c.style, 6 + 6 * c.style);
    }
    if (this.touch?.hand === i && this.grounded) { speed = 11; damp = 1; }
    if (this.aiming[i]) { speed = lerp(speed, 12, this.aiming[i]); damp = lerp(damp, 1, this.aiming[i]); }
    if (c.scramble > .01 && this.grounded) { speed = lerp(speed, 14, c.scramble); damp = lerp(damp, 1, c.scramble); }
    if (this.perch || this.move?.hand(i) || this.rungs?.hand(i)) { // reach straight for the wall, whatever the arms were doing before
      speed = this.rungs ? this.rungs.pull(i) : this.move?.quick ? 11 : this.perch || this.move?.leave ? 9 : 6; damp = 1;
      if (this.perch && this.perch.t <= dt) { s.x.v *= .3; s.y.v *= .3; }
    }
    s.x.step(goal.x, speed * hz, damp, dt); s.y.step(goal.y, speed * hz, damp, dt);
    // A wall stops the hand; ground only lifts it.
    const side = Math.sign(s.x.x - this.x), wall = wallAhead(this.decks.solid, this.x, side, .9), most = wall.d - .035;
    if (wall.top > s.y.x && (s.x.x - this.x) * side > most) { s.x.x = this.x + side * most; s.x.v = 0; }
    s.y.x = Math.max(s.y.x, this.ground(s.x.x) + .04);
    return { x: s.x.x, y: s.y.x };
  }
  /** A free arm swings against its own leg, and the elbow folds up when running. */
  private hangingHand(c: Frame, plan: Plan, i: number, shoulder: Vec, pelvisX: number, chest: number, r: number): Vec {
    const f = c.facing, leg = clamp((this.feet[i].ankle.x - pelvisX) * f / .45, -1, 1) * (1 - c.still);
    // Both hands on the wall, one higher than the other.
    if (this.perch) return { x: this.perch.wall - f * .035, y: shoulder.y + (i ? .3 : .06) };
    const grip = this.rungs?.hand(i) ?? this.move?.hand(i);
    if (grip) return grip;
    const toil = lerp(Math.max(0, c.climb - .35), Math.max(0, c.climb), r); // running uphill the arms pump harder; walking, only where it is steep
    let a = -leg * lerp(.38, .8, r) * (1 + 1.6 * toil) + .06 + chest * .35 + plan.crouch * .35 + r * .1;
    let bend = lerp(.28, 1.5, r) + toil * 1.6 * (1 - r) + plan.crouch * .5 + Math.max(0, -leg) * .25;
    if (c.style) {
      const turn = this.footwork.turn(i), at = (s: Style) => stridePhase(s, turn, c.duty);
      // The arms swing from the chest, so standing taller brings the whole swing forward.
      a = lerp(a, blended(c.mix, s => sample(s.upperArm, at(s)) + (s.lean[3] * RAD - chest) * .8), c.style); bend = lerp(bend, blended(c.mix, s => sample(s.elbow, at(s))), c.style);
    }
    if (c.burst && this.grounded) { // the arms swing wide with the first long steps
      const up = clamp((this.feet[1 - i].ankle.x - this.feet[i].ankle.x) * f / .5, -1, 1); a = lerp(a, chest * .5 + (up > 0 ? 1 : 1.25) * up, c.burst); bend = lerp(bend, up > 0 ? 1.7 : .8, c.burst);
    }
    if (c.kneel > .01 && this.grounded && this.jumpT < 0) { // one hand on the front knee, the other hanging by the thigh
      const front = this.footwork.foremost, knee = this.pose.knees[front];
      if (i === front) return { x: lerp(shoulder.x + f * (Math.sin(a) * SIZE.upper + Math.sin(a + bend) * SIZE.fore), knee.x - f * .02, c.kneel), y: lerp(shoulder.y - Math.cos(a) * SIZE.upper - Math.cos(a + bend) * SIZE.fore, knee.y + .09, c.kneel) };
      a = lerp(a, .15, c.kneel); bend = lerp(bend, .5, c.kneel);
    }
    if (!this.grounded) {
      const [up, fold] = airArm(this.flight, i), own = this.flight.lead < 0 || this.flight.over ? 0 : smooth(1 - this.flight.left / .2) * .6;
      a = lerp(up, a, own); bend = lerp(fold, bend, own);
    } else if (this.spread) {
      const k = smooth(this.spread); a = lerp(a, i ? -1.2 : -.35, k); bend = lerp(bend, i ? .3 : .6, k);
    } else if (this.jumpT >= 0 && Math.abs(this.vx) < LEAP) { a = -.95 - .35 * this.charge + Math.sin(this.time * 38) * .025 * this.charge; bend = .35; }
    if (c.slide > .01 && this.grounded) { // one arm out in front, the other behind, both wavering for balance
      const w = Math.sin(this.time * 7 + i * 2) * .14;
      a = lerp(a, i ? -1.15 + w : 1.25 + w, c.slide); bend = lerp(bend, .4, c.slide);
    }
    const free = {
      x: shoulder.x + f * (Math.sin(a) * SIZE.upper + Math.sin(a + bend) * SIZE.fore),
      y: shoulder.y - Math.cos(a) * SIZE.upper - Math.cos(a + bend) * SIZE.fore,
    };
    const rope = this.grounded ? null : this.ropeNear(1.5);
    if (rope && (rope.at.x - shoulder.x) * f > -.2) { // both hands go for the rope
      const k = this.aiming[i] = smooth((1.5 - rope.d) / .7), y = rope.at.y - i * .13;
      return { x: lerp(free.x, rope.at.x, k), y: lerp(free.y, y, k) };
    }
    const l = this.grounded ? null : this.holding;
    if (l) { // both hands go for the edge
      const to = { x: l.far + f * (.04 + i * .06), y: l.top + .1 }, k = this.aiming[i] = smooth((2 - Math.hypot(to.x - shoulder.x, to.y - shoulder.y)) / .8);
      return { x: lerp(free.x, to.x, k), y: lerp(free.y, to.y, k) };
    }
    if (this.touch && i === this.touch.hand && this.grounded) { // down in front, the body goes over it, and off again
      const { x } = this.touch, d = (x - shoulder.x) * f;
      if (d < -.32 || !this.slam) this.touch = null;
      else return { x, y: this.ground(x) + .035 };
    } else if (this.slam > .05 && this.catch === 'arms' && !this.spread && this.grounded) { // held out in front for balance
      const k = smooth(this.slam * 2.5), up = (64 + i * 8) * RAD, to = up + 14 * RAD;
      return { x: lerp(free.x, shoulder.x + f * (Math.sin(up) * SIZE.upper + Math.sin(to) * SIZE.fore), k), y: lerp(free.y, shoulder.y - Math.cos(up) * SIZE.upper - Math.cos(to) * SIZE.fore, k) };
    } else if (this.slam > .05 && (i === 0 || this.catch === 'hands') && !this.spread && this.grounded) { // a hand on the ground takes its share of a hard landing
      const k = smooth(this.slam * 2.5), x = shoulder.x + f * (this.catch === 'hands' ? .02 + i * .1 : .1);
      return { x: lerp(free.x, x, k), y: lerp(free.y, this.ground(x) + .035, k) };
    }
    if (c.scramble < .01 || !this.grounded) { this.holds = []; return free; }
    const hold = this.holdOn(c, i, shoulder);
    return { x: lerp(free.x, hold.x, c.scramble), y: lerp(free.y, hold.y, c.scramble) };
  }
  /** Climbing on all fours: a hand keeps its hold while the body pulls past it, then reaches for the next one. One hand always holds. */
  private holdOn(c: Frame, i: number, shoulder: Vec): Vec {
    const f = c.facing, on = (x: number) => ({ x, y: this.ground(x) + .035 }), h = this.holds[i] ??= { x: shoulder.x + f * (i ? .1 : .3), from: on(shoulder.x + f * .15), t: 0 };
    const other = this.holds[1 - i], ahead = (h.x - shoulder.x) * f;
    if (h.t >= 1 && (ahead < .02 || Math.hypot(ahead, shoulder.y - on(h.x).y) > ARM * .98 && ahead < .3 || ahead > .55) && (!other || other.t >= 1)) { h.from = on(h.x); h.t = 0; }
    if (h.t < 1) {
      h.t = Math.min(1, h.t + c.dt / lerp(.3, .17, c.run));
      h.x = shoulder.x + f * .34 + this.vx * (1 - h.t) * .15;
    }
    const to = on(h.x), k = smooth(h.t);
    return { x: lerp(h.from.x, to.x, k), y: lerp(h.from.y, to.y, k) + Math.sin(Math.PI * k) * .09 };
  }

  /** The head stays level and looks at whatever is being moved. */
  private moveHead(c: Frame, neck: Vec, chest: number) {
    const f = c.facing, { hand0, hand1, foot0, foot1, head: held } = this.reach, look = hand0 ?? hand1 ?? foot0 ?? foot1;
    let gaze = this.lean.x * .25;
    if (look && !held) gaze = clamp(-Math.atan2(look.y - neck.y - .2, Math.max(.15, (look.x - neck.x) * f)) * .7, -.6, .9);
    if (held) gaze = chest * .6;
    const headAngle = this.gaze.step(clamp(gaze, chest - .9, chest + .7), 3.2 * c.hz, .75, c.dt);
    const a = lerp(lerp(chest, headAngle, .5), SPRINT.lean[4] * RAD, c.bow * (held || look ? 0 : 1)), len = SIZE.neck + SIZE.head * .8;
    return { head: { x: neck.x + f * (Math.sin(a) * len + .02), y: neck.y + Math.cos(a) * len }, headAngle };
  }
}
