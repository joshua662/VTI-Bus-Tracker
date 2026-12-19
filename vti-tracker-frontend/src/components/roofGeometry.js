import { addTrees } from "./trees";
import { addStreets } from "./streets";
import { addTerminals } from "./terminals";
import { addLandmarks, addChurch } from "./landmarks";
import { buildingSites, contains, fitPlan } from "./buildingSites";
import { addSchoolFlags } from "./schoolFlags";
import { addMarket, matchMarkets, addPassiMall, addDumarao } from "./panaySites";
import { addCivicFacade } from "./civicBuildings";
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

// A glazed shopping arcade with curved ribs and smaller parallel light wells.
function addMall({ point, length, width }, height, face, block) {
  const project = (x, y, z) => point(x, y, height + z);
  const span = Math.min(120, length * .76);
  const radius = Math.min(12, width * .31, span * .24);
  function arcade(y, run, r) {
    const start = -run / 2, end = run / 2;
    // Contact shadow beneath the edge of the raised glazing.
    const spread = Math.min(.95, width * .5 - Math.abs(y) - r, (length - run) / 2);
    face(project(start - spread, y - r - spread, .08), project(end + spread, y - r - spread, .08),
      project(end + spread, y + r + spread, .08), project(start - spread, y + r + spread, .08), 18.62);
    block(start - .6, y - r - .55, run + 1.2, r * 2 + 1.1, .22, .38, project);
    block(start - .35, y - r - .3, run + .7, r * 2 + .6, 1, .98, project);
    const curve = (x, i, offset = 0) => {
      const angle = Math.PI * i / 12;
      return project(x, y + (r + offset) * Math.cos(angle), 1 + (r * .62 + offset) * Math.sin(angle));
    };
    const bays = Math.ceil(run / Math.min(5, r));
    for (let i = 0; i < 12; i++) {
      const glass = 16.26 + .43 * Math.sin(Math.PI * (i + .5) / 12) + i * .014;
      face(curve(start, i), curve(end, i), curve(end, i + 1), curve(start, i + 1), glass);
      face(curve(start, i), curve(end, i), curve(end, i + .09, .06), curve(start, i + .09, .06), .46);
      for (let j = 0; j <= bays; j++) {
        const x = start + j * run / bays;
        const rib = j % 3 ? .07 : .17;
        face(curve(x - rib, i, .09), curve(x + rib, i, .09),
          curve(x + rib, i + 1, .09), curve(x - rib, i + 1, .09), j % 3 ? .54 : .96);
      }
      for (const x of [start, end]) {
        const center = project(x, y, 1);
        face(center, curve(x, i), curve(x, i + 1), center, 16.24 + (i % 2) * .14);
      }
    }
  }
  arcade(0, span, radius);
  if (width > 23) {
    for (const side of [-1, 1]) {
      arcade(side * width * .403, span * .68, width * .064);
    }
  }
  if (length > 40 && width > 12) {
    for (const end of [-1, 1]) {
      const x = end * (span / 2 + 2.5);
      for (let y = -width * .32; y < width * .32; y += 4) {
        block(x - 1.35, y, 2.7, 2.7, 1.4, .93, project);
        block(x - .95, y + .4, 1.9, 1.9, 1.48, .38, project);
      }
    }
  }
}

function addRoof(vertices, ring, height, hasHoles, variant, site, plan) {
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
  const mall = site?.kind === "mall" && plan && plan.length >= 16;
  const church = site?.kind === "church" && addChurch(vertices, site, plan, height);
  for (let i = 1; i < ring.length; i++) {
    const a = ring[i - 1], b = ring[i];
    face([...a, height - 0.28], [...b, height - 0.28], [...b, top], [...a, top], 0.35);
    if ((mall || church) && distance(a, b) > .5) {
      // Vector tile exteriors wind clockwise in the map's y-down coordinates.
      const length = distance(a, b);
      const dx = (b[0] - a[0]) / length, dy = (b[1] - a[1]) / length;
      const wall = (u, v, z) => [a[0] + dx * u + dy * v, a[1] + dy * u - dx * v, z];
      const fascia = (base, z, depth, shade) => face(wall(0, depth, base), wall(length, depth, base),
        wall(length, depth, z), wall(0, depth, z), shade);
      if (church) {
        // Carry the church masonry down over the tile's residential window pattern.
        fascia(0, top, .08, .77 + .12 * dx - .07 * dy);
        fascia(0, .7, .12, .56);
        fascia(top - .4, top, .14, .95);
        continue;
      }
      fascia(top - 1.8, top, .15, .98);
      fascia(top - 1.8, top - 1.36, .2, 16.15);
      const canopy = Math.min(4, height * .54);
      fascia(.12, canopy, .12, 30.4);
      for (let u = 0; u < length - .35; u += 3) {
        face(wall(u, .22, 0), wall(u + .3, .22, 0), wall(u + .3, .22, canopy), wall(u, .22, canopy), .91);
      }
      face(wall(0, 0, canopy), wall(length, 0, canopy), wall(length, 1.2, canopy), wall(0, 1.2, canopy), 16.72);
      fascia(canopy - .25, canopy, 1.2, .95);
    }
    if (ring.length !== 5) {
      const length = distance(a, b);
      if (length < .5) continue;
      const dx = (b[0] - a[0]) * .23 / length;
      const dy = (b[1] - a[1]) * .23 / length;
      face([a[0] - dy, a[1] + dx, top], [b[0] - dy, b[1] + dx, top],
        [b[0] + dy, b[1] - dx, top], [a[0] + dy, a[1] - dx, top], .95);
    }
  }
  if (mall) {
    addMall(plan, height, face, block);
    return;
  }
  if (church || site?.kind === "hall" || site?.kind === "passiWing") return;
  if (hasHoles) return;
  if (ring.length !== 5) {
    const local = serviceCore(ring);
    if (!local) return;
    const project = (u, v, z) => local(u, v, height + z);
    if (height < 7 && variant % 2 === 0) {
      // A clerestory with mullions set back from irregular roof edges.
      block(-4, -1.8, 8, 3.6, .5, .52, project);
      for (const side of [-1, 1]) {
        for (let i = -4; i < 4; i++) {
          face(project(i, side * 1.8, .5), project(i + .93, side * 1.8, .5),
            project(i + .93, 0, 1.6), project(i, 0, 1.6), side > 0 ? 16.35 : 16.77);
        }
      }
      for (const end of [-4, 4]) {
        const peak = project(end, 0, 1.6);
        face(project(end, -1.8, .5), project(end, 1.8, .5), peak, peak, .59);
      }
    } else {
      block(-3.5, -2, 5, 4, 2.3, 0.92, project);
      block(-3.1, -1.6, 4.2, 3.2, 2.36, 0.77, project);
      for (const y of [-2, 0.3]) {
        block(2, y, 1.8, 1.8, 1.1, 0.88, project);
        block(2.25, y + 0.25, 1.3, 1.3, 1.16, 0.43, project);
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

  // Gabled or hipped metal roofs, using the footprint to keep the same
  // profile and finish when a tile is rebuilt.
  const school = site?.kind === "school";
  if ((height <= 6 || (school && height < 15)) && width < 22) {
    const hip = width > 7 && variant % 3 !== 0 ? width * .37 : 0;
    const rise = Math.min(3.2, width * (hip ? .24 : .19));
    const half = width / 2;
    // Mix weathered zinc, clay, blue steel, and muted green metal.
    const finish = school ? 25 : [0, 26, 27, 29, 0, 28, 29, 27, 0][variant % 9];
    for (const x of [0, length]) {
      const shade = hip ? finish + (x ? .42 : .69) : .87;
      vertex(point(x, 0, 0), shade);
      vertex(point(x, width, 0), shade);
      vertex(point(x ? length - hip : hip, half, rise), shade);
    }
    const light = a[0] + b[0] < c[0] + d[0];
    for (const y of [0, width]) {
      const shade = finish + ((y === 0) === light ? .86 : .56) - (variant % 4) * .035;
      face(point(0, y, 0), point(length, y, 0),
        point(length - hip, half, rise), point(hip, half, rise), shade);
      for (let x = 1.5; x < length - 0.1; x += 1.5) {
        const ridgeX = Math.min(length - hip, Math.max(hip, x));
        const t = hip ? 1 - Math.abs(x - ridgeX) / hip : 1;
        const endY = y + (half - y) * t;
        face(point(x, y, 0.04), point(x + 0.09, y, 0.04),
          point(x + .09, endY, rise * t + .04), point(x, endY, rise * t + .04), shade - .19);
      }
      const eave = y ? width + .24 : -.24;
      face(point(0, eave, -.28), point(length, eave, -.28), point(length, eave, 0), point(0, eave, 0), .87);
      face(point(0, eave, 0), point(length, eave, 0), point(length, y, 0), point(0, y, 0), .4);
    }
    face(point(hip, half - .14, rise), point(length - hip, half - .14, rise),
      point(length - hip, half + .14, rise), point(hip, half + .14, rise), .52);
    if (!school && height >= 3 && length <= 24) {
      const x = length * (variant % 2 ? .34 : .66);
      const side = variant % 5 < 2 ? -1 : 1;
      const entry = (u, v, z) => point(x + u, half + side * (half + v), z - top);
      const lintel = Math.min(height - .45, 3.15);
      face(entry(-1, .05, 0), entry(1, .05, 0), entry(1, .05, lintel), entry(-1, .05, lintel), .89);
      face(entry(-.68, .09, 0), entry(.68, .09, 0), entry(.68, .09, lintel - .24), entry(-.68, .09, lintel - .24), .29);
      face(entry(-1.25, 0, lintel), entry(1.25, 0, lintel),
        entry(1.25, .82, lintel - .23), entry(-1.25, .82, lintel - .23), finish + .69);
    }
    return;
  }

  // Edge coping and a setback utility enclosure on larger flat roofs.
  block(0, 0, length, 0.3, 0.35, 0.97);
  block(0, width - 0.3, length, 0.3, 0.35, 0.97);
  block(0, 0.3, 0.3, width - 0.6, 0.35, 0.97);
  block(length - 0.3, 0.3, 0.3, width - 0.6, 0.35, 0.97);
  if (width > 9 && length > 14) {
    block(2, 2, 5, 3.5, 2.2, 0.97);
    block(2.3, 2.3, 4.4, 2.9, 2.25, .72);
    for (let x = 9; x < Math.min(19, length - 3); x += 3) {
      block(x, 2.5, 1.8, 2, 1, 0.8);
      block(x + .25, 2.8, 1.3, 1.4, 1.06, .39);
    }
    if (width >= 14 && variant % 3 === 0) {
      for (let y = 8; y < Math.min(16, width - 3); y += 2.6) {
        for (let x = 3; x < Math.min(24, length - 4); x += 1.45) {
          face(point(x, y, .15), point(x + 1.35, y, .15),
            point(x + 1.35, y + 2.1, .63), point(x, y + 2.1, .63), 16.08);
        }
      }
    }
  }
}

export function buildRoofs(map, source, sourceLayer) {
  const origin = MercatorCoordinate.fromLngLat(map.getCenter());
  const unit = origin.meterInMercatorCoordinateUnits();
  const bounds = map.getBounds();
  const vertices = [];
  if (map.getPitch() === 0) {
    addStreets(vertices, map, source, bounds, origin, unit);
    return { origin, unit, data: new Float32Array(vertices) };
  }
  const seen = new Set();
  const buildings = [];
  const project = coord => {
    const p = MercatorCoordinate.fromLngLat(coord);
    return [(p.x - origin.x) / unit, (p.y - origin.y) / unit];
  };
  const { findSite, plazas, schools, markets } = buildingSites(map, source, project);
  const west = bounds.getWest(), east = bounds.getEast();
  const north = bounds.getNorth(), south = bounds.getSouth();
  // Vector tiles group many buildings with the same height into one MultiPolygon.
  for (const feature of map.querySourceFeatures(source, { sourceLayer })) {
    const { render_height: height, hide_3d: hidden } = feature.properties;
    if (hidden != null || !Number.isFinite(height) || height < 2) continue;
    const { type, coordinates } = feature.geometry;
    const polygons = type === "Polygon" ? [coordinates] : coordinates;
    if (type !== "Polygon" && type !== "MultiPolygon") continue;
    for (const polygon of polygons) {
      const outline = polygon[0];
      if (outline.length < 4) continue;
      // A large mall can fill the screen with all of its corners off-screen.
      if (outline.every(p => p[0] < west) || outline.every(p => p[0] > east) ||
          outline.every(p => p[1] < south) || outline.every(p => p[1] > north)) continue;
      const key = [outline[0], outline[1], outline.length, height].join(",");
      if (seen.has(key)) continue;
      seen.add(key);
      const box = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
      const ring = outline.map((coord) => {
        const [x, y] = project(coord);
        box.left = Math.min(box.left, x);
        box.right = Math.max(box.right, x);
        box.top = Math.min(box.top, y);
        box.bottom = Math.max(box.bottom, y);
        return [x, y];
      });
      const holes = polygon.slice(1).map(path => path.map(project));
      const site = feature.properties.render_min_height > 0 ? null : findSite(box, ring, holes);
      const variant = Math.round((outline[0][0] + outline[0][1]) * 1e6);
      buildings.push({ ...box, height, ring, holes, site, variant,
        contains: (x, y) => contains(ring, x, y) && !holes.some(hole => contains(hole, x, y)) });
    }
  }
  matchMarkets(markets, buildings);
  for (const { ring, holes, height, site, variant } of buildings) {
    if (site?.kind === "market") {
      addMarket(vertices, ring, height);
      continue;
    }
    if (site?.kind === "hall" || site?.kind === "school") addCivicFacade(vertices, ring, height, site, plazas);
    if (site?.kind === "bandstand" && height <= 8) {
      const radius = Math.max(...ring.map(([x, y]) => Math.hypot(x - site.x, y - site.y)));
      if (radius <= 10) {
        Object.assign(site, { radius, height });
        continue;
      }
    }
    const plan = (site?.kind === "mall" || site?.kind === "church") && fitPlan(ring, holes, site);
    addRoof(vertices, ring, height, holes.length > 0, variant, site, plan);
  }
  addSchoolFlags(vertices, schools, buildings, bounds);
  addPassiMall(vertices, bounds, project);
  addLandmarks(vertices, bounds, origin, unit);
  addTerminals(vertices, bounds, origin, unit);
  const roadside = addStreets(vertices, map, source, bounds, origin, unit, buildings, plazas);
  addDumarao(vertices, bounds, project, roadside, origin, unit);
  addTrees(vertices, bounds, origin, unit, roadside);
  return { origin, unit, data: new Float32Array(vertices) };
}
