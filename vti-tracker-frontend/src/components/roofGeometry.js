import { addTrees } from "./trees";
import { addStreets } from "./streets";
import { addTerminals } from "./terminals";
import { addLandmarks } from "./landmarks";
import { MercatorCoordinate } from "maplibre-gl";

// Architectural accents only. The vector tiles supply footprints and heights,
// but not individual roof plans. Keep the roof work inside each footprint.
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const mix = (a, b, t) => a.map((n, i) => n + (b[i] - n) * t);

// An inset service core is safe only when its whole circumscribed circle
// fits in the polygon. This also keeps it off L-shaped cutouts.
function serviceCore(ring) {
  const points = ring.slice(0, -1);
  const center = [0, 1].map((k) => points.reduce((sum, p) => sum + p[k], 0) / points.length);
  const [x, y] = center;
  let inside = false;
  let longest = 0, angle = 0;
  for (let i = 0; i < points.length; i++) {
    const [u, v] = ring[i], [endX, endY] = ring[i + 1];
    const dx = endX - u, dy = endY - v;
    const length = Math.hypot(dx, dy);
    if (!length) continue;
    if ((v > y) !== (endY > y) && x < u + (y - v) * dx / dy) inside = !inside;
    const t = Math.max(0, Math.min(1, ((x - u) * dx + (y - v) * dy) / (length * length)));
    if (Math.hypot(x - u - t * dx, y - v - t * dy) < 5.5) return null;
    if (length > longest) {
      longest = length;
      angle = Math.atan2(dy, dx);
    }
  }
  if (!inside) return null;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  return (u, v, z) => [x + u * cos - v * sin, y + u * sin + v * cos, z];
}

function addRoof(vertices, ring, height, hasHoles) {
  const vertex = (point, shade) => vertices.push(point[0], point[1], point[2], shade);
  function face(a, b, c, d, shade) {
    vertex(a, shade);
    vertex(b, shade);
    vertex(c, shade);
    vertex(a, shade);
    vertex(c, shade);
    vertex(d, shade);
  }

  // Trim the edge of every roof, including irregular and curved footprints.
  const top = height + (height > 6 ? 0.48 : 0.12);
  for (let i = 1; i < ring.length; i++) {
    const a = ring[i - 1], b = ring[i];
    face([...a, height - 0.28], [...b, height - 0.28], [...b, top], [...a, top], 0.35);
  }
  if (hasHoles) return;
  if (ring.length !== 5) {
    if (height >= 7) {
      const local = serviceCore(ring);
      if (local) {
        const project = (u, v, z) => local(u, v, height + z);
        block(-3.5, -2, 5, 4, 2.3, 0.92, project);
        block(-3.1, -1.6, 4.2, 3.2, 2.36, 0.77, project);
        for (const y of [-2, 0.3]) {
          block(2, y, 1.8, 1.8, 1.1, 0.88, project);
          block(2.25, y + 0.25, 1.3, 1.3, 1.16, 0.43, project);
        }
      }
    }
    return;
  }
  let [a, b, c, d] = ring;
  if (distance(a, b) < distance(b, c)) [a, b, c, d] = [b, c, d, a];
  const length = distance(a, b), width = distance(b, c);
  // Reject thin slivers and non-rectangular quads before adding ridges.
  if (width < 4 || length > 120 || Math.abs(distance(a, c) - distance(b, d)) > width * 0.3 ||
      Math.abs(distance(c, d) - length) > length * 0.15 || Math.abs(distance(a, d) - width) > width * 0.15) return;

  // Coordinates in metres along the long and short edges of this roof.
  function point(x, y, z) {
    return [...mix(mix(a, b, x / length), mix(d, c, x / length), y / width), top + z];
  }
  function block(x, y, w, h, z, color, project = point) {
    const corners = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
    const bottom = corners.map(([u, v]) => project(u, v, -0.5));
    const upper = corners.map(([u, v]) => project(u, v, z));
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      face(bottom[i], bottom[j], upper[j], upper[i], i % 2 ? 0.44 : 0.65);
    }
    face(...upper, color);
  }

  // Low, regular footprints get folded metal roofs with seams and a ridge cap.
  if (height <= 6 && width < 22) {
    const rise = Math.min(2.4, width * 0.19);
    const half = width / 2;
    for (const x of [0, length]) {
      vertex(point(x, 0, 0), 0.75);
      vertex(point(x, width, 0), 0.75);
      vertex(point(x, half, rise), 0.75);
    }
    const light = a[0] + b[0] < c[0] + d[0];
    for (const y of [0, width]) {
      const shade = (y === 0) === light ? 0.94 : 0.71;
      face(point(0, y, 0), point(length, y, 0), point(length, half, rise), point(0, half, rise), shade);
      for (let x = 1.5; x < length - 0.1; x += 1.5) {
        face(point(x, y, 0.04), point(x + 0.09, y, 0.04),
          point(x + 0.09, half, rise + 0.04), point(x, half, rise + 0.04), shade - 0.24);
      }
    }
    face(point(0, half - 0.14, rise), point(length, half - 0.14, rise),
      point(length, half + 0.14, rise), point(0, half + 0.14, rise), 0.52);
    return;
  }

  // Edge coping and a setback utility enclosure on larger flat roofs.
  block(0, 0, length, 0.3, 0.35, 0.97);
  block(0, width - 0.3, length, 0.3, 0.35, 0.97);
  block(0, 0.3, 0.3, width - 0.6, 0.35, 0.97);
  block(length - 0.3, 0.3, 0.3, width - 0.6, 0.35, 0.97);
  if (width > 9 && length > 14) {
    block(2, 2, 5, 3.5, 2.2, 0.97);
    for (let x = 9; x < Math.min(19, length - 3); x += 3) {
      block(x, 2.5, 1.8, 2, 1, 0.8);
    }
  }
}

export function buildRoofs(map, source, sourceLayer) {
  const origin = MercatorCoordinate.fromLngLat(map.getCenter());
  const unit = origin.meterInMercatorCoordinateUnits();
  const bounds = map.getBounds();
  const vertices = [];
  const seen = new Set();
  // Vector tiles group many buildings with the same height into one MultiPolygon.
  for (const feature of map.querySourceFeatures(source, { sourceLayer })) {
    const { render_height: height, hide_3d: hidden } = feature.properties;
    if (hidden != null || !Number.isFinite(height) || height < 2) continue;
    const { type, coordinates } = feature.geometry;
    const polygons = type === "Polygon" ? [coordinates] : coordinates;
    if (type !== "Polygon" && type !== "MultiPolygon") continue;
    for (const polygon of polygons) {
      const outline = polygon[0];
      if (outline.length < 4 || !outline.some((p) => bounds.contains(p))) continue;
      const key = [outline[0], outline[1], outline.length, height].join(",");
      if (seen.has(key)) continue;
      seen.add(key);
      const ring = outline.map((coord) => {
        const p = MercatorCoordinate.fromLngLat(coord);
        return [(p.x - origin.x) / unit, (p.y - origin.y) / unit];
      });
      addRoof(vertices, ring, height, polygon.length > 1);
    }
  }
  addLandmarks(vertices, bounds, origin, unit);
  addTerminals(vertices, bounds, origin, unit);
  const roadside = addStreets(vertices, map, source, bounds, origin, unit);
  addTrees(vertices, bounds, origin, unit, roadside);
  return { origin, unit, data: new Float32Array(vertices) };
}
