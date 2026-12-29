import type { Style } from './style';

/** Crouched walk, read off a recording ("Crouched Walking"): knees always bent, the feet well ahead of the hips, the back far forward with the head up. */
export const SNEAK: Style = {
  cycle: 1.07, duty: .69,
  thigh: [66, 62, 56, 51, 45, 40, 53, 63],
  knee: [60, 66, 78, 84, 87, 95, 103, 74],
  upperArm: [-18, -10, 8, 25, 38, 36, 18, -6],
  elbow: [25, 25, 30, 35, 40, 40, 32, 27],
  lean: [24, 32, 40, 46, 20],
  low: 0,
};
/** Crouched run, worked out from the walk: the same low hips and long reach, twice the rhythm, the leg stretching further behind, elbows folded. One foot is always down. */
export const SCURRY: Style = {
  cycle: .62, duty: .5,
  thigh: [68, 54, 34, 14, 6, 34, 66, 76],
  knee: [64, 72, 68, 54, 72, 112, 112, 84],
  upperArm: [-52, -42, -16, 14, 32, 16, -18, -44],
  elbow: [70, 74, 80, 78, 72, 74, 78, 74],
  lean: [28, 36, 45, 52, 24],
  low: 0,
};
