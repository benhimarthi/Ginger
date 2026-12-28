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
}
export interface Commands { move: number; run: boolean; crouch: boolean; jump: boolean }
