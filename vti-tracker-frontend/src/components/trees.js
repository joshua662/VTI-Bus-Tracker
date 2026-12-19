import { MercatorCoordinate } from "maplibre-gl";
import trees from "../data/panay-trees.json";

// Make a cluster of faceted crowns per mapped tree. Seed variation from
// its location so the silhouette stays stable while the camera moves.
export function addTrees(vertices, bounds, origin, unit, roadside = []) {
  for (const [lng, lat, recorded] of trees.concat(roadside)) {
    if (!bounds.contains([lng, lat])) continue;
    const position = MercatorCoordinate.fromLngLat([lng, lat]);
    const x = (position.x - origin.x) / unit, y = (position.y - origin.y) / unit;
    let seed = Math.round(lng * 1e6) ^ Math.round(lat * 1e6);
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    const height = recorded > 1 && recorded < 40 ? recorded : 5.5 + random() * 5;
    const radius = height * (0.25 + random() * 0.15);
    const triangle = (a, b, c, shade) => {
      for (const point of [a, b, c]) vertices.push(...point, shade);
    };
    const circle = (cx, cy, z, r, a) => [cx + r * Math.cos(a), cy + r * Math.sin(a), z];
    for (let j = 0; j < 10; j++) {
      const a = j * Math.PI / 5, b = (j + 1) * Math.PI / 5;
      triangle([x, y, 0.06], circle(x, y, 0.06, radius, a), circle(x, y, 0.06, radius, b), 0.66);
      triangle(circle(x, y, 0, 0.23, a), circle(x, y, 0, 0.23, b), [x, y, height * 0.72], 0.35);
    }
    for (let lobe = 0; lobe < 6; lobe++) {
      const angle = lobe * Math.PI * 0.4;
      const r = radius * (lobe ? 0.46 + 0.22 * random() : 0.77);
      const [cx, cy, z] = circle(x, y, height * (lobe ? 0.46 + 0.23 * random() : 0.77),
        lobe ? radius * 0.58 : 0, angle);
      let lower = Array(7).fill([cx, cy, z - r * 1.15]);
      for (let tier = 0; tier < 4; tier++) {
        const upper = Array.from({ length: 7 }, (_, i) => {
          const t = (tier + 1) * Math.PI / 4;
          return circle(cx, cy, z - r * Math.cos(t) * 1.15,
            r * Math.sin(t) * (0.82 + random() * 0.32), i * 2 * Math.PI / 7 + 0.25 * tier);
        });
        for (let j = 0; j < 7; j++) {
          const next = (j + 1) % 7;
          const shade = 0.34 + 0.07 * tier - 0.09 * Math.cos(j * 2 * Math.PI / 7) + random() * 0.09;
          if (tier > 0) triangle(lower[j], lower[next], upper[j], 10 + shade);
          if (tier < 3) triangle(upper[j], upper[next], lower[next], 10 + shade + 0.04);
        }
        lower = upper;
      }
    }
  }
}
