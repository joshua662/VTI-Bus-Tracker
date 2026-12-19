import maplibregl from "maplibre-gl";
import places from "../data/panay.json" with { type: "json" };

const { MercatorCoordinate } = maplibregl;

// Approximate curb offsets in metres for OpenMapTiles transportation classes.
const offsets = { motorway: 10, trunk: 8, primary: 7, secondary: 6, tertiary: 5, minor: 4 };

function lamp(vertices, x, y, dx, dy) {
  // Local axes run along the road and back toward the traffic lane.
  function box(u, v, halfWidth, halfDepth, bottom, top, material) {
    const corners = [[-1,-1], [1,-1], [1,1], [-1,1]].map(([i, j]) => {
      const a = u + i * halfWidth, b = v + j * halfDepth;
      return [x + dx * a + dy * b, y + dy * a - dx * b];
    });
    const face = (a,b,c,d) => {
      for (const point of [a,b,c,a,c,d]) vertices.push(...point, material);
    };
    const lower = corners.map(p => [...p, bottom]);
    const upper = corners.map(p => [...p, top]);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      face(lower[i], lower[j], upper[j], upper[i]);
    }
    face(...upper);
    face(...lower);
  }
  box(0, 0, .15, .15, 0, 7.5, 12);
  box(0, 1, .13, 1.1, 7.3, 7.55, 12);
  box(0, 2, .46, .73, 6.95, 7.36, 13);
  // Interpolate the warm pool of light from its center to a transparent rim.
  const cx = x + 2 * dy, cy = y - 2 * dx;
  for (let i = 0; i < 12; i++) {
    vertices.push(cx, cy, .1, 15);
    for (const angle of [i * Math.PI / 6, (i + 1) * Math.PI / 6]) {
      vertices.push(cx + 5 * Math.cos(angle), cy + 5 * Math.sin(angle), .1, 14);
    }
  }
}

export function addStreets(vertices, map, source, bounds, origin, unit) {
  const local = coords => {
    const p = MercatorCoordinate.fromLngLat(coords);
    return [(p.x - origin.x) / unit, (p.y - origin.y) / unit];
  };
  const sites = places.filter(p => bounds.contains(p.coords)).map(p => local(p.coords));
  const occupied = new Set();
  const trees = [];
  const roads = map.querySourceFeatures(source, { sourceLayer: "transportation" });
  for (const { properties, geometry } of roads) {
    const offset = offsets[properties.class];
    if (!offset || properties.brunnel || properties.ramp === 1) continue;
    const lines = geometry.type === "LineString" ? [geometry.coordinates]
      : geometry.type === "MultiLineString" ? geometry.coordinates : [];
    for (const line of lines) {
      let distance = 18;
      let [x, y] = local(line[0]);
      for (const point of line.slice(1)) {
        const [endX, endY] = local(point);
        const length = Math.hypot(endX - x, endY - y);
        if (!length) continue;
        const dx = (endX - x) / length, dy = (endY - y) / length;
        while (distance < length) {
          const px = x + dx * distance - dy * offset;
          const py = y + dy * distance + dx * offset;
          distance += 48;
          const key = Math.round(px / 18) + "," + Math.round(py / 18);
          if (occupied.has(key)) continue;
          const position = new MercatorCoordinate(origin.x + px * unit, origin.y + py * unit);
          if (!bounds.contains(position.toLngLat())) continue;
          const nearPlace = sites.some(([a,b]) => (px-a)**2 + (py-b)**2 < 180**2);
          if (properties.class === "minor" && !nearPlace) continue;
          occupied.add(key);
          lamp(vertices, px, py, dx, dy);
          if (trees.length < 80 && offset >= 5 && distance - 32 < length) {
            const tree = new MercatorCoordinate(position.x + (dx * 16 - dy * 1.5) * unit,
              position.y + (dy * 16 + dx * 1.5) * unit).toLngLat();
            trees.push([tree.lng, tree.lat, nearPlace ? 6 : 5]);
          }
          if (occupied.size >= 500) return trees;
        }
        distance -= length;
        x = endX;
        y = endY;
      }
    }
  }
  return trees;
}
