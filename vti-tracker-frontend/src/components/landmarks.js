import { MercatorCoordinate } from "maplibre-gl";

// Plan offsets in metres east and north of the first mapped outline node.
// The roof profiles and elevations are visual approximations. Negative
// intensities mark terracotta, positive intensities use the base stone palette.
export function addLandmarks(vertices, bounds, origin, unit) {
  function site(anchor, east, north, angle) {
    const ref = MercatorCoordinate.fromLngLat(anchor);
    const x = (ref.x - origin.x) / unit + east;
    const y = (ref.y - origin.y) / unit - north;
    const c = Math.cos(angle), s = Math.sin(angle);
    // u follows the nave from the entrance, v is the transverse axis.
    const point = (u, v, z) => [x + u * c - v * s, y - u * s - v * c, z];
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
    function nave(length, width, eaves, ridge) {
      const half = width / 2;
      box(0, -half, length, width, 0, eaves);
      for (const sign of [-1, 1]) {
        const edge = sign * (half + 0.35);
        face(point(-0.3, edge, eaves), point(length, edge, eaves),
          point(length, 0, ridge), point(-0.3, 0, ridge), sign < 0 ? 0.54 : 0.76);
        for (let i = 8; i < length - 1; i += 6) {
          box(i, sign * half - 0.65, 1.1, 1.3, 0, eaves, 0.96);
          box(i - 3.5, sign * half - 0.12, 1.4, 0.25, 4, eaves - 1.6, 0.34);
        }
      }
      for (const u of [0, length]) {
        const peak = point(u, 0, ridge);
        face(point(u, -half, eaves), point(u, half, eaves), peak, peak, 0.9);
      }
      // Set the doorway in front of the lower footprint from the base tiles.
      box(-1.6, -half, 1.8, width, 0, eaves, 0.95);
      box(-1.9, -half, 2.1, width, eaves - 0.5, eaves, 1);
      for (const side of [-1, 1]) {
        box(-2.1, side * 3 - 0.4, 1, 0.8, 0, eaves, 0.82);
      }
      box(-1.8, -1.9, 0.4, 3.8, 0, 4, 0.27);
      for (let i = 0; i < 16; i++) {
        const a = Math.PI * i / 16, b = Math.PI * (i + 1) / 16;
        const center = point(-1.8, 0, 4);
        face(center, point(-1.8, 1.9 * Math.cos(a), 4 + 2.4 * Math.sin(a)),
          point(-1.8, 1.9 * Math.cos(b), 4 + 2.4 * Math.sin(b)), center, 0.27);
        const rose = point(-1.8, 0, eaves - 2.4);
        face(rose, point(-1.8, 1.35 * Math.cos(2 * a), eaves - 2.4 + 1.35 * Math.sin(2 * a)),
          point(-1.8, 1.35 * Math.cos(2 * b), eaves - 2.4 + 1.35 * Math.sin(2 * b)), rose,
          i % 2 ? 0.42 : 0.59);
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
          box(u + side * r - 0.1, v - 0.8, 0.2, 1.6, z - 4, z - 1, 0.3);
          box(u - 0.8, v + side * r - 0.1, 1.6, 0.2, z - 4, z - 1, 0.3);
        }
      }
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
          face(cap(i, j), cap(i + 1, j), cap(i + 1, j + 1), cap(i, j + 1), dome ? light : -light);
        }
      }
    }
    return { nave, tower };
  }

  // Saint Anne Parish Church (Molo), OSM way 170832522.
  if (bounds.contains([122.54476, 10.6974])) {
    const molo = site([122.5444099, 10.6973757], 6, -12.5, 0.443);
    molo.nave(77, 19, 11, 17);
    for (const side of [-1, 1]) molo.tower(4, side * 10, 8, 21, 14);
  }
  // Miag-ao Church, OSM way 186076787. The two belfries differ in height.
  if (bounds.contains([122.23545, 10.642])) {
    const miagao = site([122.2350732, 10.6419561], 66, 17, -2.34);
    miagao.nave(60, 22, 12, 19);
    miagao.tower(4, 14, 11, 21, 3, true);
    miagao.tower(4, -14, 11, 16, 3, true);
  }
  // Jaro Cathedral, OSM ways 1527559825–36. Domes follow the mapped
  // crossing and entrance towers. The detached belfry has its own extrusion.
  if (bounds.contains([122.55615, 10.72339])) {
    const jaro = site([122.5559388, 10.7233312], 53, 47, -2.215);
    jaro.nave(67, 14, 12, 16);
    jaro.tower(51, 0, 13, 16, 7, true);
    for (const side of [-1, 1]) jaro.tower(3, side * 11, 5, 21, 4, true);
  }
}
