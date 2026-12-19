import controls from "../data/panay-crossings.json" with { type: "json" };

// Restrict snapping to carriageways. The vector tiles can simplify a road by
// a few metres or split it into several pieces at an intersection.
function nearestRoad(x, y, roads) {
  let best;
  let distance = 4;
  for (const { startX, startY, dx, dy, length, halfWidth } of roads) {
    const along = Math.min(length, Math.max(0, (x - startX) * dx + (y - startY) * dy));
    const px = startX + dx * along, py = startY + dy * along;
    const gap = Math.hypot(px - x, py - y);
    if (gap >= distance) continue;
    best = { x: px, y: py, dx, dy, halfWidth };
    distance = gap;
  }
  return best;
}

function drawControl(vertices, site, flat, bearing, blocked) {
  const { x, y, dx, dy, halfWidth, marking, signal } = site;
  // u follows the traffic direction, v points to the right curb.
  const point = (u, v, z) => [x + u * dx - v * dy, y + u * dy + v * dx, z];
  function face(a, b, c, d, shade) {
    for (const p of [a, b, c, a, c, d]) vertices.push(...p, shade);
  }
  const edge = halfWidth - .25;
  if (marking === "lines") {
    for (const u of [-1.6, 1.3]) {
      face(point(u, -edge, .025), point(u + .3, -edge, .025),
        point(u + .3, edge, .025), point(u, edge, .025), 20);
    }
  } else if (marking === "zebra") {
    const stripes = Math.max(3, Math.round(edge * 2 / .95));
    const step = edge * 2 / stripes;
    for (let i = 0; i < stripes; i++) {
      const left = -edge + (i + .2) * step, right = left + .6 * step;
      face(point(-1.65, left, .025), point(1.65, left, .025),
        point(1.65, right, .025), point(-1.65, right, .025), 20);
    }
  }
  if (!signal) return;

  // A static three-lens housing identifies a signal without suggesting a live phase.
  const curb = halfWidth + .85;
  const offsets = marking ? [-2.65, -4, -5.5] : [-8, -10, -12, -14];
  const offset = offsets.find(u => {
    const [px, py] = point(u, curb, 0);
    return !blocked(px, py);
  });
  if (offset == null) return;
  const [px, py] = point(offset, curb, 0);
  if (!flat) {
    function box(u, v, w, d, bottom, top) {
      const ring = z => [point(u - w, v - d, z), point(u + w, v - d, z),
        point(u + w, v + d, z), point(u - w, v + d, z)];
      const a = ring(bottom), b = ring(top);
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        face(a[i], a[j], b[j], b[i], i % 2 ? .32 : .46);
      }
      face(...b, .54);
    }
    box(offset, curb, .28, .28, 0, .55);
    box(offset, curb, .135, .135, .55, 6.15);
    box(offset, curb - 1.2, .125, 1.3, 5.9, 6.15);
    box(offset, curb - 2.4, .27, .52, 4.4, 6.95);
  }
  const angle = bearing * Math.PI / 180;
  function panel(u, v) {
    if (flat) {
      return [px + u * Math.cos(angle) + v * Math.sin(angle),
        py + u * Math.sin(angle) - v * Math.cos(angle), .15];
    }
    return point(offset - .28, curb - 2.4 + u, 5.68 + v);
  }
  const scale = flat ? 1.55 : 1;
  face(panel(-.54 * scale, -1.3 * scale), panel(.54 * scale, -1.3 * scale),
    panel(.54 * scale, 1.3 * scale), panel(-.54 * scale, 1.3 * scale), 21);
  for (let i = 0; i < 3; i++) {
    const center = (.78 - i * .78) * scale;
    const lens = a => panel(.315 * scale * Math.cos(a), center + .315 * scale * Math.sin(a));
    for (let j = 0; j < 10; j++) {
      for (const p of [panel(0, center), lens(j * Math.PI / 5), lens((j + 1) * Math.PI / 5)]) {
        vertices.push(...p, 22 + i);
      }
    }
  }
  return { x: px, y: py };
}

export function addCrossings(vertices, map, bounds, local, segments, onRoad) {
  const roads = segments.filter(s => s.roadClass !== "path" && s.roadClass !== "pedestrian");
  const sites = [];
  for (const [lng, lat, marking, signal] of controls) {
    if (!bounds.contains([lng, lat])) continue;
    const [x, y] = local([lng, lat]);
    const road = nearestRoad(x, y, roads);
    if (!road) continue;
    const duplicate = sites.find(s => Math.hypot(s.x - road.x, s.y - road.y) < 2.5);
    if (duplicate) {
      duplicate.signal ||= signal;
      duplicate.marking ||= marking;
    } else {
      sites.push({ ...road, marking, signal });
    }
  }
  // A junction can have both a central signal node and separate stop lines.
  // Prefer the approaches, orienting each head toward incoming traffic.
  const junctions = sites.filter(s => !s.marking && s.signal);
  const approaches = sites.filter(s => s.marking && s.signal);
  const occupied = [];
  const poles = [];
  const blocked = (x, y) => roads.some(road => onRoad(x, y, road)) ||
    poles.some(p => Math.hypot(x - p.x, y - p.y) < 4);
  for (const site of sites) {
    const nearby = other => Math.hypot(site.x - other.x, site.y - other.y) < 21;
    if (!site.marking && approaches.some(nearby)) continue;
    const center = junctions.find(nearby);
    if (center && (center.x - site.x) * site.dx + (center.y - site.y) * site.dy < 0) {
      site.dx *= -1;
      site.dy *= -1;
    }
    const pole = drawControl(vertices, site, map.getPitch() === 0, map.getBearing(), blocked);
    if (pole) poles.push(pole);
    if (site.marking) {
      for (const side of [-1, 1]) {
        occupied.push({ x: site.x - side * site.dy * site.halfWidth, y: site.y + side * site.dx * site.halfWidth });
      }
    }
  }
  return occupied.concat(poles);
}
