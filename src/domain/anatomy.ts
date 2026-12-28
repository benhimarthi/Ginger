/** Proportions of the character, in metres. */
export const SIZE = {
  thigh: .45, shin: .43, upper: .30, fore: .31, spine: [.15, .17, .18], neck: .10, head: .115,
  foot: { height: .08, heel: .06, ball: .12, toe: .19 },
};
export const LEG = SIZE.thigh + SIZE.shin;
export const ARM = SIZE.upper + SIZE.fore;
/** Pelvis height when standing relaxed. */
export const STAND = .95;
