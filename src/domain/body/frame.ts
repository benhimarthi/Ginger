import type { Facing } from '../math';
import type { Mix } from '../style/style';

/** What every stage needs to know about the current tick. */
export interface Frame {
  dt: number;
  /** Body weight setting, and its inverse as a speed factor. */
  heavy: number; hz: number;
  facing: Facing;
  x: number; vx: number; speed: number;
  /** Taking up a landing: both feet stay where they are. */
  stay: boolean;
  /** Direction of travel. */
  dir: number;
  accel: number;
  /** 0 = walking, 1 = full run. */
  run: number;
  /** 0 = running, 1 = full sprint. */
  sprint: number;
  /** How much of the measured style is mixed in, 0 to 1. */
  style: number;
  /** Which movements it is made of: walk, run, sprint. */
  mix: Mix;
  /** The same for its forward lean. */
  bow: number;
  /** 1 = standing still. */
  still: number;
  /** Seconds per full stride, and the part of it a foot spends on the ground. */
  cycle: number; duty: number;
  /** Slope being climbed, as rise over run. Negative going down, 0 when standing still. */
  climb: number;
  /** 1 = crouched on purpose, 1 = down on one knee, and 1 = bursting out of it into a run. */
  duck: number; kneel: number; burst: number;
  /** 1 = sliding down ground too steep to stand on. */
  slide: number;
  /** 1 = scrambling up it, hands on the ground. */
  scramble: number;
  grounded: boolean;
}
