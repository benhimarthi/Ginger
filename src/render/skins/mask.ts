/** The masked one, drawn pixel by pixel: a tall clay mask, a straw collar hung with little bells, a yellow cloth, body paint and hollow clay pots at the knees. */
import type { Skin } from '../skin-view';

/** Metres a pixel. */
const PIXEL = .025;
const PAINT: Record<string, string> = {
  k: '1b1420', d: '3a2226', b: '5a3228', B: '7f4a36', c: '43343f', C: '6a5261', L: '94787c', r: 'a83a28', o: 'd9743a',
  y: 'c0821c', Y: 'f0b72e', s: '8a672a', S: 'c9a448', W: 'f1e6c8', m: '85838f', M: 'd3d0da',
};
const DRAWN = {
  head: `
......ckkC........
.....cCCCLL.......
...c.cCCCLL.L.....
....ccCCCCLLL.....
.....rrrrooo......
..c.crrrroooo.L...
...cccCCCCCLLLL...
....ccCCCCCCLL....
..c.ccCCCCCCLL.L..
...cccCCCCWWWLLL..
....ccCCCCCWWWL...
.c..ccCCCWWWWWLL..
..ccccCCCWrrkWLL..
...cccrrrWWWWWoo..
.c.cccrrrroWWWWL..
..ccccCCCCWWkkkkW.
...cccCCCCWkkkkkk.
.c.cccCCCCWkkkkkk.
..ccccCCCCWkkkkkk.
...cccrrrrWkkkkkk.
.c.cccrrrrWkkkkkk.
..ccccCCCCWWkkkkW.
...cccCCCCCWWWWL..
...cccCCCCCCLLLL..
....ccCCCCCCLLL...`,
  collar: `
..........SYYSSS..........
.......SSSSYYSSSSSS.......
.....SSSSSSSYSSSSSSSS.....
...sSSsSSSsSSSsSSSsSSSS...
..ssSSsSSSsSSSsSSSsSSSsS..
.sssSssSSssSSssSSssSSssSs.
.ddsddssddssddssddssddsdd.
.mMddmMddmMddmMddmMddmMdd.
.mmkkmmkkmmkkmmkkmmkkmmkk.
..ddddsdddsdddsdddsdddsd..
..dmMddmMddmMddmMddmMddm..
..kmmkkmmkkmmkkmmkkmmkkm..
...kk..kk..kk..kk..kk.....`,
  trunk: `
...bBBBB...
..dbBBBBb..
.ddbbBBBBb.
.ddbbBBBBB.
dddbbBWBBB.
dddbbWBWBB.
dddbWbBBWB.
dddbbBWBBB.
.ddbbWBWBB.
.ddbWbBBWB.
.ddbbBBBBb.
.sssSSsSSs.
..dbbBBBb..
..sSsSsSSs.
..dbbBBBb..
..dbbBBBb..
.yyyYYYYYy.
yyyYYyYYYYy
yyYYyyYYYYY
.yyyyYYyYYy
.ddyyyYYYy.
.ddbyyYYyb.
.ddbbbBBBb.
.ddbbbBBBb.
..dbbbBBb..`,
  cloth: `
yYYYy
yYYYy
yYYyy
yYYyy
yYYyy
yYYYy
rrrrr
yYYYy
yYYyy
rrrrr
yYYyy
yYYyy
y.YY.
y..y.`,
  string: `
m
m
m
m
m
m
m
m
m
m
s
S`,
  thigh: `
..bBB..
.dbBBB.
ddbBBBB
ddbBBBB
drrrroo
ddbbBBB
drrrroo
ddbbBBB
drrrroo
ddbbBBB
ddbbBBB
.dbYYY.
.dbYbY.
.dbYbY.
.dbYYY.
.dbbBB.
.dbbBB.
.dbbBB.
.dbbBB.
.dbWWB.
.dbbBB.
.dbbBB.
..dbb..
...b...`,
  shin: `
.....dbB.....
..cC.dbBB.cL.
.ckCCdbBBcCkL
.cccCcCCCCCLL
..ccCCCCCCCL.
.cccCCkkCCLL.
.ccCCCkkCCCL.
..rrrrrroooo.
.ccCCCCCCkkL.
.cckkCCCCkkL.
..ckkCCCCCL..
...ccCCCCL...
....cccCC....
.....dbB.....
.....dbB.....
....yYYY.....
.....dbB.....
....yYYY.....
.....dbB.....
....sSsS.....
....dbbB.....
.....db......`,
  foot: `
..dbB.....
.ddbBB....
.sSsSsSb..
ddbbbBBBb.
ddbbbbbWWW`,
  upper: `
..bB..
.dbBB.
ddbBBB
ddbBBB
.dbBB.
.yYYY.
.dbBB.
.yYYY.
.dbBB.
.dbBB.
.dWBW.
.dbWB.
.dbBB.
.dbBB.
.dbBB.
.dbBB.
..bB..`,
  fore: `
..dbB..
.ddbBB.
.rrroo.
cccCCLL
.ckCCL.
cccCCLL
.ccCkL.
crrrooL
.ccCCL.
cckCCLL
.ccCCL.
..dbB..
..yYY..
..dbB..
..dbB..`,
  fist: `
.dbB.
ddbBB
dbBbB
dbbBB
.dbb.`,
};
type Name = keyof typeof DRAWN; type Box = readonly [number, number, number, number];
/** All of them one below the other in one picture. */
const sheet = () => {
  const rows = Object.entries(DRAWN).map(([name, text]) => [name as Name, text.trim().split('\n')] as const), w = Math.max(...rows.map(([, r]) => r[0].length)), h = rows.reduce((n, [, r]) => n + r.length, 0), rgba = new Uint8Array(w * h * 4), box = {} as Record<Name, Box>; let y = 0;
  for (const [name, lines] of rows) { box[name] = [0, y, lines[0].length, lines.length]; for (const line of lines) { [...line].forEach((c, x) => { const hex = PAINT[c]; if (hex) rgba.set([...[0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16)), 255], (y * w + x) * 4); }); y++; } }
  return { w, h, rgba, box };
};
const { w, h, rgba, box } = sheet(), wide = PIXEL, hang = (x: number, y: number) => ({ box: box.string, a: [.5, 0], wide, on: 'neck', x, y, z: .605, hangs: 1 } as const);
export const MASK: Skin = {
  pixels: { rgba, size: PIXEL }, size: [w, h], depth: { head: 1.9, trunk: 2 },
  thigh: { box: box.thigh, a: [3.5, 3], b: [3.5, 21], wide }, shin: { box: box.shin, a: [6.5, 3], b: [6.5, 20], wide }, shoe: { box: box.foot, a: [3, 1.8], b: [3, 5], wide },
  upper: { box: box.upper, a: [3, 2.5], b: [3, 14.5], wide }, fore: { box: box.fore, a: [3.5, 2], b: [3.5, 14.4], wide }, fist: { box: box.fist, a: [2.5, 2.5], b: [2.5, 5], wide },
  head: { box: box.head, a: [9, 20.5], b: [9, 25], wide },
  trunk: { box: box.trunk, rows: [20, 14, 7, 0], mid: 5.5, wide },
  worn: [
    { box: box.cloth, a: [2.5, 0], wide, on: 'hips', x: 3, y: 0, z: 1.38, hangs: .8 },
    ...[[-10, -9], [-5, -10], [4, -10], [9, -9]].map(([x, y]) => hang(x, y)),
    { box: box.collar, a: [12.5, 3], wide, on: 'neck', x: 0, y: 0, z: .6, hangs: 0 },
  ],
};
