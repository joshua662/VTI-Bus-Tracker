import { cityMesh } from "./cityMesh.js";

// Join adjacent spans at their angle bisector so the deck follows the road
// through bends. A short approach at each end meets the ground-level map.
export function addBridge(vertices, path, width, footway) {
  const { box, face, glow } = cityMesh(vertices);
  const joins = [];
  let total = 0;
  for (const [x, y] of path) {
    const last = joins.at(-1);
    if (last) {
      const length = Math.hypot(x - last.x, y - last.y);
      if (length < .1) continue;
      total += length;
      last.nx = (last.y - y) / length;
      last.ny = (x - last.x) / length;
    }
    joins.push({ x, y, distance: total });
  }
  if (total < 3) return;
  const lane = width / 2;
  const edge = lane + (footway ? .18 : 1.05);
  const rise = Math.min(1.65, total * .04);
  const ramp = Math.min(14, total * .24);
  for (let i = 0; i < joins.length; i++) {
    const p = joins[i], a = joins[i - 1] || p, b = joins[i + 1] ? p : a;
    const scale = Math.max(1, 1 + a.nx * b.nx + a.ny * b.ny);
    p.mx = (a.nx + b.nx) / scale;
    p.my = (a.ny + b.ny) / scale;
  }
  for (let i = 1; i < joins.length; i++) {
    const a = joins[i - 1], b = joins[i];
    const point = (u, v, z) => {
      const t = (u - a.distance) / (b.distance - a.distance);
      const elevation = .08 + rise * Math.min(1, u / ramp, (total - u) / ramp);
      return [a.x + t * (b.x - a.x) + v * (a.mx + t * (b.mx - a.mx)),
        a.y + t * (b.y - a.y) + v * (a.my + t * (b.my - a.my)), elevation + z];
    };
    const cuts = [a.distance, ...[ramp, total - ramp].filter(u => u > a.distance && u < b.distance), b.distance];
    for (let j = 1; j < cuts.length; j++) {
      const start = cuts[j - 1], end = cuts[j];
      const strip = (v, w, base, top, shade) => box(point, start, v, end - start, w, base, top, shade);
      strip(-edge, edge * 2, -.56, 0, footway ? .81 : .64);
      if (!footway && width >= 6) {
        for (let u = Math.floor(start / 6) * 6; u < end; u += 6) {
          const x = Math.max(start, u), y = Math.min(end, u + 3);
          if (y > x) face(point(x, -.1, .04), point(y, -.1, .04), point(y, .1, .04), point(x, .1, .04), 2.5);
        }
      }
      for (const side of [-1, 1]) {
        const rail = side * (edge - .11);
        if (!footway) {
          strip(side > 0 ? lane : -edge, edge - lane, 0, .17, .93);
          strip(side * (lane - .26) - .075, .15, 0, .03, 20);
        }
        strip(rail - .1, .2, .05, .35, .87);
        strip(rail - .06, .12, .69, .78, 12);
        strip(rail - .09, .18, 1.18, 1.32, .93);
      }
    }
    const spacing = total / Math.ceil(total / 2.6);
    for (let n = Math.ceil(a.distance / spacing); n * spacing < b.distance; n++) {
      const u = n * spacing;
      for (const side of [-1, 1]) {
        const v = side * (edge - .11);
        box(point, u - .1, v - .11, .2, .22, .25, 1.24, .8);
        if (n % 10 !== 4 || u > total - 4 || (footway && side < 0)) continue;
        box(point, u - .11, v - .11, .22, .22, 1.25, 5.7, 12);
        box(point, u - .12, v - .12 - (side > 0 ? 1.3 : 0), .24, 1.54, 5.6, 5.82, 12);
        box(point, u - .3, v - side * 1.3 - .42, .6, .84, 5.38, 5.62, 13);
        glow(point, u, footway ? 0 : side * lane * .5, .09, footway ? 1.1 : lane * .65);
      }
    }
  }
}
