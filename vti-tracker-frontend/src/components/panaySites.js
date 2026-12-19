import { cityMesh } from "./cityMesh.js";
import { dumarao, dumaraoSouth, passiMall } from "./buildingSites.js";
import { bench } from "./waitingSheds.js";
import maplibregl from "maplibre-gl";

// A marketplace point may be in the central aisle. Choose one hall, giving
// priority to containment and never moving a market onto a different POI.
export function matchMarkets(markets, buildings) {
  for (const market of markets) {
    const { x, y } = market;
    let hall, gap = 13;
    for (const b of buildings) {
      if (b.site || b.height > 16 || Math.max(b.right - b.left, b.bottom - b.top) < 17 ||
          x < b.left - gap || x > b.right + gap || y < b.top - gap || y > b.bottom + gap) continue;
      if (b.contains(x, y)) {
        hall = b;
        break;
      }
      for (let i = 1; i < b.ring.length; i++) {
        const [a, c] = b.ring[i - 1], [u, v] = b.ring[i];
        const dx = u - a, dy = v - c;
        const t = Math.min(1, Math.max(0, ((x - a) * dx + (y - c) * dy) / (dx * dx + dy * dy)));
        const distance = Math.hypot(x - a - t * dx, y - c - t * dy);
        if (distance < gap) {
          gap = distance;
          hall = b;
        }
      }
    }
    if (hall) hall.site = market;
  }
}

export function addMarket(vertices, ring, height) {
  const { face, box, triangle } = cityMesh(vertices);
  const canopy = Math.min(3.4, height * .77);
  for (let i = 1; i < ring.length; i++) {
    const [x, y] = ring[i - 1], [u, v] = ring[i];
    const length = Math.hypot(u - x, v - y);
    if (length < 1) continue;
    const dx = (u - x) / length, dy = (v - y) / length;
    const wall = (a, b, z) => [x + dx * a + dy * b, y + dy * a - dx * b, z];
    box(wall, 0, -.15, length, .36, height - .52, height + .27, 28.47);
    const bays = Math.min(28, Math.floor(length / 4));
    for (let j = 0; j < bays; j++) {
      const w = length / bays, start = j * w;
      const shade = [26.74, 28.52, 27.58, 26.48][(j + i) % 4];
      face(wall(start, .1, .08), wall(start + w, .1, .08),
        wall(start + w, .1, canopy), wall(start, .1, canopy), 30.12);
      box(wall, start, 0, .25, .32, 0, canopy, .94);
      for (let k = 0; k < 6; k++) {
        const a = start + w * k / 6, b = a + w / 6;
        face(wall(a, .05, canopy), wall(b, .05, canopy),
          wall(b, 1.35, canopy - .55), wall(a, 1.35, canopy - .55), k % 2 ? .97 : shade);
      }
      box(wall, start, 1.29, w, .12, canopy - .81, canopy - .54, shade);
      if (j % 5 !== 2) {
        box(wall, start + .44, .2, w - .76, .78, 0, .82, .65);
        for (let k = 0; k < 3; k++) box(wall, start + .5 + k * (w - .8) / 3, .3,
          (w - 1.1) / 3, .59, .82, 1.13, [2.35, 10.65, 26.68][k]);
      }
    }
  }
  // Ventilated parallel roof spans on rectangular market halls.
  if (ring.length !== 5) return;
  let [a, b, c, d] = ring;
  const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  if (dist(a, b) < dist(b, c)) [a, b, c, d] = [b, c, d, a];
  const width = dist(a, d), length = dist(a, b);
  if (width < 5 || Math.abs(dist(a, c) - dist(b, d)) > width * .3) return;
  const roof = (u, v, h) => [0, 1].map(i => (a[i] + u * (b[i] - a[i])) * (1 - v) +
    (d[i] + u * (c[i] - d[i])) * v).concat(height + h);
  const spans = Math.min(6, Math.ceil(width / 17));
  for (let i = 0; i < spans; i++) {
    const mid = (i + .5) / spans, rise = Math.min(3.4, width / spans * .23);
    for (const side of [-1, 1]) {
      const edge = mid + side * .5 / spans;
      face(roof(0, edge, .2), roof(1, edge, .2), roof(1, mid, rise), roof(0, mid, rise), side > 0 ? 28.46 : 28.86);
      for (let x = 2; x < length - .3; x += 3) {
        face(roof(x / length, edge, .25), roof((x + .14) / length, edge, .25),
          roof((x + .14) / length, mid, rise + .05), roof(x / length, mid, rise + .05), .51);
      }
    }
    for (const end of [0, 1]) triangle(roof(end, i / spans, .2), roof(end, (i + 1) / spans, .2),
      roof(end, mid, rise), .94);
    box(roof, 0, mid - .045 / spans, 1, .09 / spans, rise - .22, rise + .35, .43);
    box(roof, 0, mid - .06 / spans, 1, .12 / spans, rise + .35, rise + .55, .93);
  }
}

// Simple raised lettering drawn in the facade's coordinate frame.
const letters = {
  A: [2,5,7,5,5], C: [7,4,4,4,7], I: [7,2,2,2,7], L: [4,4,4,4,7],
  M: [17,27,21,17,17], P: [7,5,7,4,4], S: [7,4,7,1,7], T: [7,2,2,2,2],
  U: [5,5,5,5,7], Y: [5,5,2,2,2],
};
function sign(face, point, text, size) {
  let x = -(text.length * 4 + (text.includes("M") ? 1 : -1)) / 2;
  for (const letter of text) {
    const width = letter === "M" ? 5 : 3;
    for (let j = 0; j < 5; j++) {
      for (let i = 0; i < width; i++) {
        if (!(letters[letter][j] & (1 << (width - i - 1)))) continue;
        const p = (a, b) => point((x + i + a) * size, (4 - j + b) * size);
        face(p(0, 0), p(1, 0), p(1, 1), p(0, 1), 1);
      }
    }
    x += width + 1;
  }
}

// The Passi tile has a shopping-centre point and the narrow eastern wing.
// Fit the main hall into the gap between that wing and the bridge approach.
export function addPassiMall(vertices, bounds, project) {
  if (!bounds.contains(passiMall)) return;
  const [x, y] = project(passiMall);
  const { box, face, glow } = cityMesh(vertices);
  const point = (u, v, z) => [x + .61 * u - .793 * v, y + .793 * u + .61 * v, z];
  face(point(-51, -22, .04), point(21, -22, .04), point(21, 34, .04), point(-51, 34, .04), 18.56);
  // Continue the storefront along the tile's existing east wing.
  box(point, 6.8, -29.5, 13.5, 59.5, 0, 6.3, .94);
  box(point, 6.6, -29.7, 13.9, 59.9, 5.6, 6.7, 32);
  box(point, 6.9, -29.4, 13.3, 59.3, 6.7, 6.8, .83);
  for (let v = -29; v < 29; v += 4) {
    box(point, 20.3, v, .12, 3.7, .32, 4.55, 30.32);
  }
  box(point, 20.3, -29, 1.5, 59, 4.55, 4.92, .98);
  box(point, -49, -19, 56, 50, 0, 9.8, .94);
  box(point, -49.4, -19.4, 56.8, 50.8, 8.6, 10.45, 32);
  box(point, -48.7, -18.7, 55.4, 49.4, 10.45, 10.55, .78);
  for (let v = -17; v < 28; v += 5) {
    box(point, -49.18, v, .24, 4.65, 1, 6.22, 30.42);
    box(point, -49.26, v, .24, 4.65, 3.2, 3.4, .95);
  }
  for (let u = -45; u < -29; u += 3) box(point, u, -28, .16, 5.6, .04, .085, 20);
  for (let u = -46; u < 6; u += 4) {
    face(point(u, -19.1, .2), point(u + 3.8, -19.1, .2), point(u + 3.8, -19.1, 5), point(u, -19.1, 5), 30.44);
    box(point, u, -21.5, .35, .35, 0, 4.8, .88);
  }
  box(point, -48.5, -21.7, 54, 2.8, 4.65, 4.98, .96);
  box(point, -48.5, -21.75, 54, .2, 4.32, 4.68, 32);
  box(point, -32, -20, 21, 6, 5.1, 13.5, 32);
  sign(face, (a, z) => point(-21.5 - a, -20.08, 8.15 + z), "CITYMALL", .5);
  box(point, -31.5, -24, 20, 5, 5, 5.45, 16.68);
  for (const u of [-30, -13]) {
    box(point, u, -23.6, .6, .6, 0, 5, .98);
    glow(point, u, -23, .06, 5);
  }
  for (let u = -45; u < 4; u += 5) {
    box(point, u, 19, 3.1, 3.1, 10.55, 11.85, .95);
    box(point, u + .4, 19.4, 2.3, 2.3, 11.85, 11.93, .4);
  }
  for (const u of [-39, -24, -9]) {
    box(point, u, -9, 5, 24, 10.55, 11.26, 16.64);
    for (let v = -9; v <= 15; v += 3) box(point, u, v, 5, .16, 11.26, 11.34, .94);
  }
}

export function addDumarao(vertices, bounds, project, trees, origin, unit) {
  const { box, face, glow } = cityMesh(vertices);
  const plant = ([x, y]) => {
    const tree = new maplibregl.MercatorCoordinate(origin.x + x * unit, origin.y + y * unit).toLngLat();
    trees.push([tree.lng, tree.lat, 6.7]);
  };
  if (bounds.contains(dumaraoSouth)) {
    const [sx, sy] = project(dumaraoSouth);
    const court = (u, v, z) => [sx + u, sy + v, z];
    box(court, -30, -28, 62, 55, 0, .025, 34);
    box(court, -39, -2, 102, 4, .025, .06, .94);
    box(court, -1.65, -54, 3.3, 96, .025, .06, .94);
    for (const side of [-1, 1]) {
      for (const i of [-24, -12, 12, 24]) plant(court(i, side * 23, 0));
      bench(box, (u, v, z) => court(7 + u, side * (4 + v), .03 + z));
    }
  }
  if (!bounds.contains(dumarao)) return;
  const [x, y] = project(dumarao);
  const point = (u, v, z) => [x + v, y - u, z];
  // Entrance on the highway side of the mapped academic buildings.
  box(point, -18, -16, 58, 44, 0, .025, 34);
  box(point, -4, -27, 8, 28, .025, .065, .84);
  box(point, -11, -6, 35, 3, .025, .065, .92);
  box(point, 16, -4, 3, 10, .025, .065, .92);
  for (const u of [-14, -8, 9, 17, 25, 32]) {
    plant(point(u, -12, 0));
    box(point, u, -15, .45, .45, .03, 1.6, .93);
  }
  for (const [a, b] of [[-17, -5], [5, 34]]) {
    box(point, a, -15, b - a, .25, .03, .63, .91);
    box(point, a, -15, b - a, .2, 1.23, 1.38, 31);
  }
  for (const u of [-5, 5]) {
    box(point, u - .56, -14, 1.12, 1.3, 0, 5.8, .95);
    box(point, u - .75, -14.2, 1.5, 1.7, 0, 1.3, 31);
    glow(point, u, -14.3, .1, 3);
  }
  box(point, -6, -14.3, 12, 1.7, 4.55, 6.8, 31);
  box(point, -6.15, -14.45, 12.3, 2, 6.8, 7.05, 33);
  sign(face, (a, z) => point(-a, -14.39, 4.86 + z), "CAPSU", .32);
  for (const u of [-9, 9]) bench(box, (a, b, z) => point(u + a, -8 + b, z));
}
