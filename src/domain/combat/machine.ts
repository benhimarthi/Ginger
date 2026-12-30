/** A state machine: always in exactly one state, and out of it only along the ways its table names. */
export interface State<N extends string, C> {
  enter?(c: C): void;
  /** Where to, and when: the first that holds is taken. `t`: seconds in this state. */
  to: readonly { go: N; when(c: C, t: number): boolean }[];
}
export type Table<N extends string, C> = Readonly<Record<N, State<N, C>>>;

export class Machine<N extends string, C> {
  t = 0;
  constructor(private table: Table<N, C>, public at: N, private c: C) {}
  /** Straight there, whatever the table says: something from outside. */
  go(n: N) { this.at = n; this.t = 0; this.table[n].enter?.(this.c); }
  step(dt: number) {
    this.t += dt;
    for (let n = 0; n < 4; n++) { const way = this.table[this.at].to.find(q => q.when(this.c, this.t)); if (!way) return; this.go(way.go); }
  }
}
