/** What the firearms and all that can be put on them look like: made of straight bars, for the scene and for a picture on the page. */
import { BIG, BRAKE, CHOKE, FOREGRIP, LASER, SCOPE, SILENCER, type Attachment } from '../domain/body/attachments';
import { AK47, PISTOL, type Firearm } from '../domain/body/gun';
import type { Vec } from '../domain/math';
import { COLOR } from './palette';

export type Part = { hex: string; z: number; a: Vec; b: Vec; w: number; /** Runs back with the shot. */ runs?: boolean; /** Slides with the pump. */ pumps?: boolean; /** Comes out while he loads. */ magazine?: boolean };
export const v = (x: number, y: number): Vec => ({ x, y });
/** What each looks like, from the hand: along the barrel and above it. */
export const LOOKS: Record<string, Part[]> = {
  Pistol: [{ hex: COLOR.gun, z: .42, a: v(-.045, .055), b: v(.2, .055), w: .05, runs: true }, { hex: COLOR.ink, z: .44, a: v(-.012, .04), b: v(-.045, -.065), w: .045 }, { hex: COLOR.gun, z: .45, a: v(-.031, -.01), b: v(-.055, -.09), w: .034, magazine: true }],
  Carbine: [
    { hex: COLOR.wood, z: .45, a: v(-.26, -.04), b: v(-.11, -.002), w: .078 }, { hex: COLOR.wood, z: .45, a: v(-.14, -.004), b: v(.03, .022), w: .046 }, { hex: COLOR.ink, z: .44, a: v(-.262, .004), b: v(-.25, -.082), w: .014 }, // the butt, the neck, the plate
    { hex: COLOR.wood, z: .45, a: v(-.02, .022), b: v(.38, .03), w: .056 }, { hex: COLOR.wood, z: .45, a: v(.36, .036), b: v(.56, .04), w: .042 }, { hex: COLOR.ink, z: .43, a: v(.55, .042), b: v(.58, .043), w: .05 }, // the long stock and its band
    { hex: COLOR.gun, z: .44, a: v(-.05, .05), b: v(.16, .05), w: .034 }, { hex: COLOR.ink, z: .46, a: v(.14, .05), b: v(.7, .05), w: .02 }, { hex: COLOR.ink, z: .44, a: v(.19, .066), b: v(.255, .072), w: .014 }, { hex: COLOR.ink, z: .46, a: v(.57, .03), b: v(.63, .03), w: .009 },
    { hex: COLOR.gun, z: .43, a: v(-.1, .052), b: v(0, .052), w: .022, runs: true }, // the bolt
    ...([[.045, .0, .035, -.03], [.035, -.03, .0, -.032], [.0, -.032, -.012, -.002]] as const).map(([a, b, c, d]) => ({ hex: COLOR.ink, z: .41, a: v(a, b), b: v(c, d), w: .008 })), // round the trigger
  ],
  Shotgun: [
    { hex: COLOR.ink, z: .45, a: v(-.27, -.03), b: v(-.1, .008), w: .07 }, { hex: COLOR.ink, z: .45, a: v(-.12, .004), b: v(-.02, .028), w: .044 }, { hex: COLOR.accent, z: .44, a: v(-.272, .008), b: v(-.262, -.068), w: .016 }, // the stock and its pad
    { hex: COLOR.gun, z: .43, a: v(-.05, .035), b: v(.17, .035), w: .07 }, { hex: COLOR.ink, z: .42, a: v(.03, .045), b: v(.1, .045), w: .02, runs: true },
    { hex: COLOR.gun, z: .45, a: v(.15, .055), b: v(.52, .055), w: .03 }, { hex: COLOR.ink, z: .46, a: v(.15, .024), b: v(.47, .024), w: .026 }, { hex: COLOR.ink, z: .42, a: v(.22, .024), b: v(.38, .024), w: .05, pumps: true }, { hex: COLOR.info, z: .43, a: v(.51, .076), b: v(.518, .076), w: .012 },
    ...([[.045, .0, .035, -.03], [.035, -.03, .0, -.032], [.0, -.032, -.012, -.002]] as const).map(([a, b, c, d]) => ({ hex: COLOR.ink, z: .41, a: v(a, b), b: v(c, d), w: .008 })),
  ],
  'AK-47': [
    { hex: COLOR.woodLight, z: .45, a: v(-.27, -.035), b: v(-.08, .014), w: .062 }, { hex: COLOR.ink, z: .44, a: v(-.274, .0), b: v(-.262, -.068), w: .012 }, // the stock
    { hex: COLOR.ink, z: .43, a: v(-.09, .03), b: v(.17, .03), w: .064 }, { hex: COLOR.gun, z: .44, a: v(-.08, .064), b: v(.15, .064), w: .016 }, { hex: COLOR.gun, z: .41, a: v(.05, .048), b: v(.075, .048), w: .022, runs: true }, // the receiver, its lid, the handle
    { hex: COLOR.woodLight, z: .43, a: v(.17, .026), b: v(.33, .03), w: .046 }, { hex: COLOR.woodLight, z: .43, a: v(.19, .068), b: v(.33, .068), w: .024 }, { hex: COLOR.ink, z: .45, a: v(.17, .044), b: v(.56, .044), w: .018 }, { hex: COLOR.ink, z: .45, a: v(.33, .068), b: v(.4, .062), w: .016 },
    { hex: COLOR.ink, z: .44, a: v(.5, .045), b: v(.5, .092), w: .014 }, { hex: COLOR.ink, z: .44, a: v(.155, .06), b: v(.19, .088), w: .014 }, { hex: COLOR.woodLight, z: .45, a: v(-.018, .01), b: v(-.052, -.08), w: .034 }, // sights, grip
    { hex: COLOR.gun, z: .46, a: v(.095, .01), b: v(.11, -.055), w: .05, magazine: true }, { hex: COLOR.gun, z: .46, a: v(.108, -.045), b: v(.14, -.105), w: .05, magazine: true }, { hex: COLOR.gun, z: .46, a: v(.135, -.095), b: v(.185, -.142), w: .05, magazine: true }, // curved
    ...([[.045, .0, .035, -.026], [.035, -.026, .0, -.028], [.0, -.028, -.012, -.002]] as const).map(([a, b, c, d]) => ({ hex: COLOR.ink, z: .41, a: v(a, b), b: v(c, d), w: .008 })),
  ],
  RPG: [
    { hex: COLOR.steel, z: .45, a: v(-.5, .075), b: v(.36, .075), w: .05 }, { hex: COLOR.woodLight, z: .44, a: v(-.3, .075), b: v(.06, .075), w: .074 }, { hex: COLOR.wood, z: .43, a: v(-.3, .05), b: v(.06, .05), w: .018 }, // the tube, and the wood round it
    { hex: COLOR.ink, z: .44, a: v(.335, .075), b: v(.36, .075), w: .062 }, { hex: COLOR.ink, z: .44, a: v(.08, .108), b: v(.1, .108), w: .05 }, { hex: COLOR.ink, z: .44, a: v(-.02, .13), b: v(.105, .135), w: .034 }, { hex: COLOR.ink, z: .44, a: v(0, .09), b: v(0, .13), w: .02 }, { hex: COLOR.ink, z: .44, a: v(.28, .1), b: v(.28, .15), w: .012 }, // its mouth, the sight
    { hex: COLOR.woodLight, z: .42, a: v(-.004, .04), b: v(-.028, -.055), w: .034 }, { hex: COLOR.ink, z: .43, a: v(-.03, .035), b: v(.07, .035), w: .02 }, { hex: COLOR.ink, z: .42, a: v(.155, .045), b: v(.145, -.03), w: .03 }, // both grips
    ...([[.045, .03, .035, -.01], [.035, -.01, .0, -.012]] as const).map(([a, b, c, d]) => ({ hex: COLOR.ink, z: .41, a: v(a, b), b: v(c, d), w: .008 })),
  ],
};
/** Where the middle of a sight or a laser goes on each of them, and where a grip hangs. */
const MOUNTS: Record<string, { sight?: Vec; rail?: Vec; grip?: Vec }> = { Pistol: { rail: v(.122, .02) }, Carbine: { sight: v(.065, .112) }, Shotgun: { rail: v(.43, -.004) }, 'AK-47': { sight: v(.035, .112), rail: v(.29, -.005), grip: v(.235, .01) } };
/** How it sits on this gun. */
export function attached(a: Attachment, k: Firearm): Part[] {
  const { out, up } = k.muzzle, at = MOUNTS[k.name] ?? {}, bar = (hex: string, z: number, o: Vec, ax: number, ay: number, bx: number, by: number, w: number): Part => ({ hex, z, a: v(o.x + ax, o.y + ay), b: v(o.x + bx, o.y + by), w }), m = v(out, up);
  switch (a) {
    case SILENCER: return [bar(COLOR.ink, .425, m, -.02, 0, .17, 0, .036)];
    case BRAKE: return [bar(COLOR.ink, .425, m, -.015, 0, .07, 0, .032), ...[.015, .042].map(x => bar(COLOR.mark, .42, m, x, -.012, x, .012, .009))];
    case CHOKE: return [bar(COLOR.steel, .425, m, -.02, 0, .06, 0, .042)];
    case SCOPE: { const s = at.sight!; return [bar(COLOR.ink, .43, s, -.095, 0, .095, 0, .024), bar(COLOR.ink, .42, s, .065, 0, .12, 0, .04), bar(COLOR.ink, .42, s, -.12, 0, -.08, 0, .034), bar(COLOR.near, .41, s, .116, 0, .122, 0, .032), ...[-.045, .045].map(x => bar(COLOR.gun, .44, s, x, -.052, x, -.007, .014))]; }
    case LASER: { const s = at.rail!; return [bar(COLOR.ink, .42, s, -.034, 0, .034, 0, .023), bar(COLOR.accent, .415, s, .03, 0, .037, 0, .014)]; }
    case FOREGRIP: { const s = at.grip!; return [bar(COLOR.ink, .42, s, .004, 0, -.006, -.085, .03)]; }
    default: return [];
  }
}
/** The magazine, short or long, where it sits. */
export const magazineLook = (k: Firearm): Part[] => [...LOOKS[k.name].filter(o => o.magazine), ...(!k.big ? [] : k.name === 'Pistol' ? [{ hex: COLOR.gun, z: .45, a: v(-.053, -.08), b: v(-.069, -.135), w: .036 }] : [{ hex: COLOR.gun, z: .46, a: v(.178, -.134), b: v(.245, -.168), w: .05 }])];
/** Those that drop magazines, with the short and with the long one. */
export const DROPPING: readonly Firearm[] = [PISTOL, AK47].flatMap(k => [k, BIG.on(k)]);
/** A drawing of the whole gun for the page. */
export function pictureOf(k: Firearm, on: readonly Attachment[]) {
  const bars = [...LOOKS[k.name].filter(o => !o.magazine), ...magazineLook(k), ...on.flatMap(a => attached(a, { ...k, muzzle: bare(k, on) }))].sort((a, b) => b.z - a.z), xs = bars.flatMap(o => [o.a.x, o.b.x]), ys = bars.flatMap(o => [o.a.y, o.b.y]), x = Math.min(...xs) - .05, y = Math.min(...ys) - .05, w = Math.max(...xs) + .05 - x, h = Math.max(...ys) + .05 - y;
  return `<svg viewBox="${x} ${-y - h} ${w} ${h}" role="img" aria-label="${k.name}">${bars.map(o => `<line x1="${o.a.x}" y1="${-o.a.y}" x2="${o.b.x}" y2="${-o.b.y}" stroke="${o.hex}" stroke-width="${o.w}"/>`).join('')}</svg>`;
}
/** Where the barrel itself ends. */
const bare = (k: Firearm, on: readonly Attachment[]) => { const more = on.filter(a => a.slot === 'muzzle').reduce((s, a) => s + a.on(k).muzzle.out - k.muzzle.out, 0); return { ...k.muzzle, out: k.muzzle.out - more }; };
