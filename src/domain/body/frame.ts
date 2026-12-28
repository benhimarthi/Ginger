import type { Facing } from '../math';

/** What every stage needs to know about the current tick. */
export interface Frame {
  dt: number;
  /** Body weight setting, and its inverse as a speed factor. */
  heavy: number; hz: number;
  facing: Facing;
  x: number; vx: number; speed: number;
  /** Direction of travel. */
  dir: number;
  accel: number;
  /** 0 = walking, 1 = full run. */
  run: number;
  /** 1 = standing still. */
  still: number;
  /** Seconds per full stride, and the part of it a foot spends on the ground. */
  cycle: number; duty: number;
  grounded: boolean;
}
