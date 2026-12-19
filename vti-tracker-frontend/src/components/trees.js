import { MercatorCoordinate } from "maplibre-gl";
import trees from "../data/panay-trees.json";

// Seed the branching pattern and crown shape from the mapped location.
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
    const radius = height * (0.26 + random() * 0.16);
    const triangle = (a, b, c, shade) => {
      for (const point of [a, b, c]) vertices.push(...point, shade);
    };
    const circle = (cx, cy, z, r, a) => [cx + r * Math.cos(a), cy + r * Math.sin(a), z];
    const shadeOffset = height * .19;
    const tone = random() * .2 - .11;
    const trunk = Math.min(.32, height * .033);
    const spread = .86 + random() * .4;
    const rotation = random() * 2 * Math.PI;
    for (let j = 0; j < 10; j++) {
      const a = j * Math.PI / 5, b = (j + 1) * Math.PI / 5;
      vertices.push(x + shadeOffset, y + shadeOffset, .06, 19);
      for (const angle of [a, b]) {
        const reach = shadeOffset * (1 + .58 * Math.cos(angle - Math.PI / 4));
        vertices.push(...circle(x + reach, y + reach, .06, radius * (.96 + random() * .24), angle), 18.12);
      }
      triangle(circle(x, y, 0, trunk, a), circle(x, y, 0, trunk, b), [x, y, height * .73], .29 + .05 * Math.cos(a));
    }
    // Smaller off-centre clusters break up the outline. Interpolate sunlight
    // across the vertices so the shape stays round at the closest zoom.
    const clusters = 7 + Math.floor(random() * 4);
    for (let lobe = 0; lobe < clusters; lobe++) {
      const angle = rotation + lobe * 2.4;
      const r = radius * (lobe ? .32 + .28 * random() : .69);
      const [cx, cy, z] = circle(x, y, height * (lobe ? .48 + .31 * random() : .76),
        lobe ? radius * (.47 + .33 * random()) : 0, angle);
      if (lobe) {
        const fork = height * (.22 + random() * .12);
        const tip = [cx, cy, z];
        triangle([x - .11, y, fork], [x + .11, y, fork], tip, .31);
        triangle([x, y - .11, fork], [x, y + .11, fork], tip, .27);
      }
      const exposure = tone + (z / height - .55) * .36;
      const base = [cx, cy, z - r * spread, 10.12 + exposure];
      let lower = Array(6).fill(base);
      for (let tier = 0; tier < 4; tier++) {
        const upper = Array.from({ length: 6 }, (_, i) => {
          const t = (tier + 1) * Math.PI / 4;
          const a = angle + i * Math.PI / 3 + tier * .35;
          const light = -.24 * Math.cos(t) - .26 * Math.sin(t) * Math.cos(a - Math.PI / 4);
          const point = circle(cx, cy, z - r * Math.cos(t) * spread,
            r * Math.sin(t) * (.76 + random() * .48), a);
          return [...point, 10.35 + light + exposure + random() * .11];
        });
        for (let j = 0; j < 6; j++) {
          const next = (j + 1) % 6;
          if (tier > 0) vertices.push(...lower[j], ...lower[next], ...upper[j]);
          if (tier < 3) vertices.push(...upper[j], ...upper[next], ...lower[next]);
        }
        lower = upper;
      }
    }
  }
}
