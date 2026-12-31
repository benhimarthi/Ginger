import type { LadderSpec } from '../ladder';
import type { Vec } from '../math';
import type { RopeSpec } from '../rope';
import type { Ground, LowGap, Panel, Ring, Sill, Slab, Soft, Span } from '../terrain';
import type { Pool } from '../water';
import type { Plan } from '../zone/zone';
import type { Beam } from './route';

/** A land with everything that stands in it, and who waits there. */
export interface Land {
  ground: Ground; ropes: RopeSpec[]; slabs: Slab[]; ladders: LadderSpec[]; gaps: LowGap[]; panels: Panel[]; sills: Sill[]; pools: Pool[]; rings: Ring[]; beams: Beam[]; coils: Vec[]; soft: Soft[];
  /** Posts along it. */ road?: Span;
  /** What is loose here and has its own law. */ plan?: Plan; islands?: readonly Span[]; /** For the eye: how high it is there, even where there is nothing. */ level?: (x: number) => number;
  parked: { bicycle: number; motorcycle: number; car: number } | null;
  /** The machine gun that stands about. */
  gun: { x: number; way: 1 | -1 } | null;
  /** Practice dummies, and at last one who fights back; which way they look. */
  foes: { at: number[]; fighter: number | null; way: 1 | -1 };
}
