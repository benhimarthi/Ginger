/** Plays short recordings, any number at once, and two or three that go on for as long as they are wanted. Browsers keep it silent until the first key or tap. */
export interface Speaker {
  /** One of the takes of a sound. Loudness 0 to 1, speed (and with it pitch), and where from: -1 left, 1 right. */
  play(name: string, gain: number, rate?: number, pan?: number): void;
  /** A sound that goes on: how loud it should be from now. */
  level(name: string, gain: number, rate?: number): void;
}

const FILES = import.meta.glob<string>('./clips/*.mp3', { eager: true, query: '?inline', import: 'default' });
/** Length of one round of the endless ones in seconds; the file has a little more on both sides, because MP3 adds silence there. */
const ROUND: Record<string, number> = { slide: .8, wind: 2, motor: 1.6083, engine: 1.5891, skid: 0.4917 }, SKIP = .07;

/** The recordings are made with room to spare; the limiter behind this keeps many at once from distorting. */
const LOUDEST = 2.3;

const bytes = (url: string) => Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), c => c.charCodeAt(0)).buffer;

export class Player implements Speaker {
  private ctx: AudioContext | null = null; private out!: GainNode;
  private takes: Record<string, AudioBuffer[]> = {}; private last: Record<string, number> = {};
  private on: Record<string, { gain: GainNode; src: AudioBufferSourceNode }> = {};
  private loud = LOUDEST;

  /** To be called from a key press or a tap. */
  wake() {
    if (!this.ctx) {
      if (typeof AudioContext === 'undefined') return;
      const ctx = this.ctx = new AudioContext({ latencyHint: 'interactive' }), limit = ctx.createDynamicsCompressor();
      limit.threshold.value = -12; limit.ratio.value = 14; limit.attack.value = .001; limit.release.value = .15;
      this.out = ctx.createGain(); this.out.gain.value = this.loud; this.out.connect(limit).connect(ctx.destination);
      for (const [path, url] of Object.entries(FILES)) {
        const name = path.replace(/^.*\/|\d*\.mp3$/g, '');
        ctx.decodeAudioData(bytes(url)).then(b => { (this.takes[name] ??= []).push(b); }, () => {});
      }
    }
    if (this.ctx.state !== 'running' && !document.hidden) this.ctx.resume().catch(() => {});
  }
  /** Nothing goes on sounding behind a hidden page. */
  sleep() { this.ctx?.suspend().catch(() => {}); }
  set volume(v: number) { this.loud = LOUDEST * v * v; if (this.ctx) this.out.gain.setTargetAtTime(this.loud, this.ctx.currentTime, .02); }

  play(name: string, gain: number, rate = 1, pan = 0) {
    const { ctx } = this, takes = this.takes[name]; if (!ctx || ctx.state !== 'running' || !takes || gain < .01) return;
    // Never the same take twice in a row.
    let k = Math.floor(Math.random() * takes.length); if (k === this.last[name] && takes.length > 1) k = (k + 1) % takes.length; this.last[name] = k;
    const src = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner();
    src.buffer = takes[k]; src.playbackRate.value = rate; g.gain.value = gain; p.pan.value = pan;
    src.connect(g).connect(p).connect(this.out); src.start();
  }
  level(name: string, gain: number, rate = 1) {
    const { ctx } = this; if (!ctx || ctx.state !== 'running') return;
    let s = this.on[name];
    if (!s) {
      const b = this.takes[name]?.[0]; if (!b || gain < .01) return;
      const src = ctx.createBufferSource(), g = ctx.createGain(); g.gain.value = 0;
      src.buffer = b; src.loop = true; src.loopStart = SKIP; src.loopEnd = SKIP + ROUND[name]; src.connect(g).connect(this.out); src.start(0, SKIP);
      s = this.on[name] = { gain: g, src };
    }
    s.gain.gain.setTargetAtTime(gain, ctx.currentTime, .05); s.src.playbackRate.setTargetAtTime(rate, ctx.currentTime, .05);
  }
}
