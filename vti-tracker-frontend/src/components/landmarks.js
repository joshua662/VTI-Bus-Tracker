import { MercatorCoordinate } from "maplibre-gl";

// u follows the nave from the entrance, v is the transverse axis.
function churchModel(vertices, point) {
  function face(a, b, c, d, shade) {
    for (const p of [a, b, c, a, c, d]) vertices.push(...p, shade);
  }
  function box(u, v, w, d, base, top, shade = 0.92) {
    const corners = [[u, v], [u + w, v], [u + w, v + d], [u, v + d]];
    const ring = (z) => corners.map(([a, b]) => point(a, b, z));
    const low = ring(base), high = ring(top);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      face(low[i], low[j], high[j], high[i], shade * (i % 2 ? 0.95 : 0.76));
    }
    face(...high, shade);
  }
  function arch(at, width, base, top) {
    const radius = width / 2;
    const spring = top - radius * 1.35;
    face(at(-radius, base), at(radius, base), at(radius, spring), at(-radius, spring), 30.18);
    for (let i = 0; i < 8; i++) {
      const curve = j => at(radius * Math.cos(Math.PI * j / 8), spring + radius * 1.35 * Math.sin(Math.PI * j / 8));
      face(at(0, spring), curve(i), curve(i + 1), at(0, spring), 30.28);
    }
  }
  function nave(length, width, eaves, ridge) {
    const half = width / 2;
    box(0, -half, length, width, 0, eaves);
    for (const sign of [-1, 1]) {
      const edge = sign * (half + 0.35);
      const roof = (u, t, lift = 0) => point(u, edge * (1 - t), eaves + (ridge - eaves) * t + lift);
      face(roof(-.3, 0), roof(length, 0), roof(length, 1), roof(-.3, 1), sign < 0 ? 25.47 : 25.81);
      for (let u = 1; u < length; u += 1.6) {
        face(roof(u, 0, .045), roof(u + .09, 0, .045), roof(u + .09, 1, .045), roof(u, 1, .045), 25.29);
      }
      box(0, edge - .22, length, .44, eaves - .65, eaves, .98);
      box(0, edge - .15, length, .3, 3.4, 3.8, .87);
      for (let i = 8; i < length - 1; i += 6) {
        box(i, sign * half - 0.65, 1.1, 1.3, 0, eaves, 0.96);
        box(i - .18, sign * half - .82, 1.46, 1.64, 0, 3.8, .84);
        arch((v, z) => point(i - 2.5 + v, sign * (half + .1), z), 2.3, 4, eaves - 1.45);
        box(i - 2.59, sign * half - .2, .18, .4, 4, eaves - 1.5, .87);
      }
    }
    box(-.3, -.2, length + .4, .4, ridge - .12, ridge + .16, .86);
    for (const u of [0, length]) {
      const peak = point(u, 0, ridge);
      face(point(u, -half, eaves), point(u, half, eaves), peak, peak, 0.9);
    }
    // Set the doorway in front of the lower footprint from the base tiles.
    box(-1.6, -half, 1.8, width, 0, eaves, 0.95);
    box(-1.9, -half, 2.1, width, eaves - 0.5, eaves, 1);
    for (const side of [-1, 1]) {
      box(-2.1, side * 3 - 0.4, 1, 0.8, 0, eaves, 0.82);
      arch((v, z) => point(-1.75, side * 5 + v, z), 1.7, 2.1, eaves - 2);
      box(-2.24, side * 3 - .58, 1.4, 1.16, eaves - 1.7, eaves - 1.1, .99);
      box(-2, side * 2.05 - .15, .5, .3, 0, 4, .96);
      face(point(-.47, side * half, eaves), point(-.47, 0, ridge),
        point(-.47, 0, ridge - .5), point(-.47, side * half, eaves - .5), .72);
    }
    box(-1.8, -1.9, 0.4, 3.8, 0, 4, 0.27);
    box(-1.95, -.09, .2, .18, 0, 4, .53);
    for (let i = 0; i < 3; i++) box(-3 + i * .4, -2.6, 1.5, 5.2, 0, .14 * (i + 1), .9);
    for (let i = 0; i < 16; i++) {
      const a = Math.PI * i / 16, b = Math.PI * (i + 1) / 16;
      const center = point(-1.8, 0, 4);
      face(center, point(-1.8, 1.9 * Math.cos(a), 4 + 2.4 * Math.sin(a)),
        point(-1.8, 1.9 * Math.cos(b), 4 + 2.4 * Math.sin(b)), center, 0.27);
      const rose = point(-1.8, 0, eaves - 2.4);
      face(rose, point(-1.8, 1.35 * Math.cos(2 * a), eaves - 2.4 + 1.35 * Math.sin(2 * a)),
        point(-1.8, 1.35 * Math.cos(2 * b), eaves - 2.4 + 1.35 * Math.sin(2 * b)), rose,
        i % 2 ? 30.27 : 30.64);
    }
    box(-0.35, -0.15, 0.4, 0.3, ridge - 0.6, ridge + 2.6, 0.38);
    box(-0.35, -1, 0.4, 2, ridge + 1.5, ridge + 1.8, 0.38);
  }
  function tower(u, v, size, height, rise, dome = false) {
    const r = size / 2;
    box(u - r, v - r, size, size, 0, height);
    for (let z = 6; z <= height; z += 5) {
      box(u - r - 0.2, v - r - 0.2, size + 0.4, size + 0.4, z - 0.5, z, 1);
      for (const side of [-1, 1]) {
        for (const offset of [-r * .33, r * .33]) {
          arch((t, h) => point(u + side * (r + .08), v + offset + t, h), r * .47, z - 4, z - 1);
          arch((t, h) => point(u + offset + t, v + side * (r + .08), h), r * .47, z - 4, z - 1);
        }
      }
    }
    for (const a of [-r, r]) for (const b of [-r, r]) {
      box(u + a - .24, v + b - .24, .48, .48, 0, height + .85, .97);
      box(u + a - .39, v + b - .39, .78, .78, height, height + .35, .82);
    }
    box(u - .12, v - .12, .24, .24, height + rise - .3, height + rise + 1.8, .4);
    box(u - .12, v - .65, .24, 1.3, height + rise + 1, height + rise + 1.23, .4);
    const segments = dome ? 16 : 8;
    const levels = dome ? 6 : 1;
    function cap(i, j) {
      const a = i * 2 * Math.PI / segments, b = j * Math.PI / (2 * levels);
      return point(u + r * Math.cos(a) * Math.cos(b), v + r * Math.sin(a) * Math.cos(b),
        height + rise * Math.sin(b));
    }
    for (let j = 0; j < levels; j++) {
      for (let i = 0; i < segments; i++) {
        const light = 0.63 + 0.21 * Math.sin(2 * Math.PI * i / segments) + 0.03 * j;
        face(cap(i, j), cap(i + 1, j), cap(i + 1, j + 1), cap(i, j + 1), dome ? 25 + light : -light);
      }
    }
  }
  return { nave, tower };
}

// These three churches have individual plans below. Suppress the generic
// ridge on their base polygons even when the tile's POI is off-center.
const custom = [[122.54476, 10.6974], [122.23545, 10.642], [122.55615, 10.72339]];

export function addChurch(vertices, { coords }, plan, height) {
  if (custom.some(([x, y]) => Math.hypot(x - coords[0], y - coords[1]) < .00032)) return true;
  if (!plan || plan.length < 12 || plan.length > 115 || height > 20) return false;
  const scale = Math.min(1.25, plan.width / 17, plan.length / 27);
  const length = plan.length / scale - 4;
  const church = churchModel(vertices, (u, v, z) =>
    plan.point((u + 3.5) * scale - plan.length / 2, v * scale, Math.max(0, height - 5 * scale) + z * scale));
  church.nave(length, 15, 10, 15);
  church.tower(3, 5, 5, 16, 7);
  return true;
}

// Plan offsets in metres east and north of the first mapped outline node.
// The roof profiles and elevations are visual approximations.
export function addLandmarks(vertices, bounds, origin, unit) {
  function site(anchor, east, north, angle) {
    const ref = MercatorCoordinate.fromLngLat(anchor);
    const x = (ref.x - origin.x) / unit + east;
    const y = (ref.y - origin.y) / unit - north;
    const c = Math.cos(angle), s = Math.sin(angle);
    return churchModel(vertices, (u, v, z) => [x + u * c - v * s, y - u * s - v * c, z]);
  }

  // Saint Anne Parish Church (Molo), OSM way 170832522.
  if (bounds.contains(custom[0])) {
    const molo = site([122.5444099, 10.6973757], 6, -12.5, 0.443);
    molo.nave(77, 19, 11, 17);
    for (const side of [-1, 1]) molo.tower(4, side * 10, 8, 21, 14);
  }
  // Miag-ao Church, OSM way 186076787. The two belfries differ in height.
  if (bounds.contains(custom[1])) {
    const miagao = site([122.2350732, 10.6419561], 66, 17, -2.34);
    miagao.nave(60, 22, 12, 19);
    miagao.tower(4, 14, 11, 21, 3, true);
    miagao.tower(4, -14, 11, 16, 3, true);
  }
  // Jaro Cathedral, OSM ways 1527559825–36. Domes follow the mapped
  // crossing and entrance towers. The detached belfry has its own extrusion.
  if (bounds.contains(custom[2])) {
    const jaro = site([122.5559388, 10.7233312], 53, 47, -2.215);
    jaro.nave(67, 14, 12, 16);
    jaro.tower(51, 0, 13, 16, 7, true);
    for (const side of [-1, 1]) jaro.tower(3, side * 11, 5, 21, 4, true);
  }
}
