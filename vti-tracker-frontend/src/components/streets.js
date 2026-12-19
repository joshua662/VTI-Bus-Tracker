import maplibregl from "maplibre-gl";
import { rampWidth, roadWidths, streetClasses } from "./streetStyle.js";
import { addCrossings } from "./crossings.js";
import { addBridge } from "./bridges.js";
import { addPlazas } from "./plazas.js";
import { addWaitingSheds } from "./waitingSheds.js";
import { terminalSites } from "./terminals.js";

const { MercatorCoordinate } = maplibregl;

function lamp(vertices, x, y, dx, dy) {
  // Local axes run along the road and back toward the traffic lane.
  function box(u, v, halfWidth, halfDepth, bottom, top, material, slope = 0) {
    const corners = [[-1,-1], [1,-1], [1,1], [-1,1]].map(([i, j]) => {
      const a = u + i * halfWidth, b = v + j * halfDepth;
      return [x + dx * a + dy * b, y + dy * a - dx * b, slope * j];
    });
    const face = (a,b,c,d) => {
      for (const point of [a,b,c,a,c,d]) vertices.push(...point, material);
    };
    const lower = corners.map(([a, b, rise]) => [a, b, bottom + rise]);
    const upper = corners.map(([a, b, rise]) => [a, b, top + rise]);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      face(lower[i], lower[j], upper[j], upper[i]);
    }
    face(...upper);
    face(...lower);
  }
  // Cast-metal base, rising arm and recessed lens facing the roadway.
  box(0, 0, .32, .32, 0, .22, .49);
  box(0, 0, .21, .21, .22, 1.05, 12);
  box(0, 0, .12, .12, 1, 7.25, 12);
  box(0, .75, .1, .82, 7.36, 7.54, 12, .36);
  box(0, 1.96, .36, .71, 7.57, 7.89, 12);
  box(0, 1.96, .29, .58, 7.42, 7.57, 13);
  // Narrow shadow cast from the foot of the post.
  const foot = [x - .1, y + .1, .04, 18.6], tip = [x + 4.6, y + 4.4, .04, 18.6];
  vertices.push(...foot, x + .1, y - .1, .04, 18.6, ...tip,
    ...foot, ...tip, x + 4.4, y + 4.6, .04, 18.6);
  // Interpolate the warm pool of light from its center to a transparent rim.
  const cx = x + 2 * dy, cy = y - 2 * dx;
  for (const [radius, z] of [[6.8, .1], [1.65, 7.4]]) {
    for (let i = 0; i < 16; i++) {
      vertices.push(cx, cy, z, 15);
      for (const angle of [i * Math.PI / 8, (i + 1) * Math.PI / 8]) {
        vertices.push(cx + radius * Math.cos(angle), cy + radius * Math.sin(angle), z, 14);
      }
    }
  }
}

// Test proposed planting and lighting sites against nearby road segments,
// including driveways whose own centerlines don't get any street furniture.
function onRoad(x, y, segment, buffer = .55) {
  const { startX, startY, dx, dy, length, halfWidth } = segment;
  const along = Math.min(length, Math.max(0, (x - startX) * dx + (y - startY) * dy));
  return (x - startX - dx * along) ** 2 + (y - startY - dy * along) ** 2 < (halfWidth + buffer) ** 2;
}

export function addStreets(vertices, map, source, bounds, origin, unit, buildings = [], plazas = []) {
  const local = coords => {
    const p = MercatorCoordinate.fromLngLat(coords);
    return [(p.x - origin.x) / unit, (p.y - origin.y) / unit];
  };
  const [west, north] = local(bounds.getNorthWest());
  const [east, south] = local(bounds.getSouthEast());
  const segments = [];
  const bridges = new Set();
  const roads = map.querySourceFeatures(source, { sourceLayer: "transportation" });
  for (const { properties, geometry } of roads) {
    const roadClass = properties.ramp === 1 ? "ramp" : properties.class;
    const width = roadClass === "ramp" ? rampWidth : roadWidths[roadClass];
    if (!width || (properties.brunnel && properties.brunnel !== "bridge")) continue;
    const lines = geometry.type === "LineString" ? [geometry.coordinates]
      : geometry.type === "MultiLineString" ? geometry.coordinates : [];
    for (const line of lines) {
      if (properties.brunnel === "bridge") {
        if (!map.getPitch() || line.length < 2) continue;
        const key = [line[0], line.at(-1), line.length].join(",");
        if (bridges.has(key)) continue;
        bridges.add(key);
        const path = line.map(local);
        if (path.every(p => p[0] < west - 12) || path.every(p => p[0] > east + 12) ||
            path.every(p => p[1] < north - 12) || path.every(p => p[1] > south + 12)) continue;
        addBridge(vertices, path, width, roadClass === "path" || roadClass === "pedestrian");
        continue;
      }
      let distance = 0;
      let [x, y] = local(line[0]);
      for (const point of line.slice(1)) {
        const [endX, endY] = local(point);
        const length = Math.hypot(endX - x, endY - y);
        if (!length) continue;
        if (Math.max(x, endX) >= west - 12 && Math.min(x, endX) <= east + 12 &&
            Math.max(y, endY) >= north - 12 && Math.min(y, endY) <= south + 12) {
          segments.push({ startX: x, startY: y, dx: (endX - x) / length, dy: (endY - y) / length,
            length, distance, halfWidth: width / 2, roadClass });
        }
        distance += length;
        x = endX;
        y = endY;
      }
    }
  }

  const occupied = addCrossings(vertices, map, bounds, local, segments, onRoad);
  if (map.getPitch() === 0) return [];
  const initialCount = occupied.length;
  const trees = [];
  const plant = (x, y, height = 6.5) => {
    const tree = new MercatorCoordinate(origin.x + x * unit, origin.y + y * unit).toLngLat();
    trees.push([tree.lng, tree.lat, height]);
  };
  const clear = (x, y, buffer) =>
    x >= west && x <= east && y >= north && y <= south &&
    !buildings.some(b => x > b.left - buffer && x < b.right + buffer && y > b.top - buffer && y < b.bottom + buffer) &&
    !segments.some(segment => onRoad(x, y, segment, buffer));
  addWaitingSheds(vertices, bounds, local, segments, occupied, clear, terminalSites);
  addPlazas(vertices, plazas, (x, y, buffer) => clear(x, y, buffer) &&
    !occupied.some(p => Math.hypot(p.x - x, p.y - y) < 5), plant);
  // Keep spacing continuous around bends. Stagger the lamps on opposite
  // sidewalks, with smaller, more widely spaced trees on local streets.
  for (const { startX, startY, dx, dy, distance, length, halfWidth, roadClass } of segments) {
    if (!streetClasses.includes(roadClass)) continue;
    const minor = roadClass === "minor";
    const spacing = minor ? 13 : 9;
    for (let index = Math.ceil((distance - 7) / spacing); ; index++) {
      const along = 7 + index * spacing - distance;
      if (along >= length) break;
      for (const side of [1, -1]) {
        const light = index % 4 === (side === 1 ? 0 : 2);
        if (!light && (trees.length >= 180 || (minor && index % 2 === 0))) continue;
        const offset = side * (halfWidth + (light ? .95 : 1.6));
        const x = startX + dx * along - dy * offset;
        const y = startY + dy * along + dx * offset;
        if (x < west || x > east || y < north || y > south) continue;
        const buffer = light ? .35 : 1.5;
        if (buildings.some(b => x > b.left - buffer && x < b.right + buffer &&
            y > b.top - buffer && y < b.bottom + buffer)) continue;
        if (segments.some(segment => onRoad(x, y, segment))) continue;
        if (occupied.some(p => (p.x - x) ** 2 + (p.y - y) ** 2 < 6 ** 2)) continue;
        occupied.push({ x, y });
        if (light) {
          lamp(vertices, x, y, dx * side, dy * side);
        } else {
          plant(x, y, (minor ? 4.4 : 5.5) + (index % 3) * .65);
        }
        if (occupied.length - initialCount >= 500) return trees;
      }
    }
  }
  return trees;
}
