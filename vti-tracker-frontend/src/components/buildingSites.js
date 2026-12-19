import places from "../data/panay.json" with { type: "json" };

const schoolPlaces = places.filter(place => place.type === "school");
export const dumarao = places.find(place => place.id === "n3051278479").coords;
export const passiMall = places.find(place => place.id === "w492705205").coords;
// Second CAPSU university point, beside the loop road south of the named site.
export const dumaraoSouth = [122.677733, 11.244583];

// A building tile can group an entire neighborhood into one feature. Match
// individual polygons to the points of interest, never to nearby stop names.
export function buildingSites(map, source, project) {
  const sites = [], plazas = [], shelters = [], campuses = [], monuments = [], water = [];
  const bounds = map.getBounds();
  const [west, north] = project(bounds.getNorthWest());
  const [east, south] = project(bounds.getSouthEast());
  const seen = new Set();
  const schools = [], markets = [];
  const [campusX, campusY] = project(dumarao);
  const [southX, southY] = project(dumaraoSouth);
  const [mallX, mallY] = project(passiMall);
  function addSchool(coords, name) {
    const [x, y] = project(coords);
    if (x < west - 200 || x > east + 200 || y < north - 200 || y > south + 200) return;
    if (schools.some(s => Math.hypot(s.x - x, s.y - y) < (name && name === s.name ? 110 : 15))) return;
    const school = { x, y, kind: "school", coords, name };
    schools.push(school);
    sites.push(school);
  }
  for (const place of schoolPlaces) addSchool(place.coords, place.name);
  for (const feature of map.querySourceFeatures(source, { sourceLayer: "poi" })) {
    const { class: category, subclass, name = "" } = feature.properties;
    let kind;
    if (subclass === "marketplace") kind = "market";
    else if (subclass === "mall") kind = "mall";
    else if (category === "place_of_worship" && subclass === "christian") kind = "church";
    else if (category === "town_hall" || subclass === "townhall") kind = "hall";
    else if (["school", "college", "university", "kindergarten"].includes(category)) kind = "school";
    else if (category === "park" && /\bplaza\b/i.test(name)) kind = "plaza";
    else if (category === "shelter" || (/\bband\s?stand\b/i.test(name) && subclass !== "bus_stop")) kind = "bandstand";
    else if (category === "monument" || subclass === "artwork" || subclass === "fountain") kind = "monument";
    else continue;
    const { geometry } = feature;
    if (geometry.type !== "Point") continue;
    const [x, y] = project(geometry.coordinates);
    if (x < west - 200 || x > east + 200 || y < north - 200 || y > south + 200) continue;
    const key = [kind, ...geometry.coordinates].join(",");
    if (seen.has(key)) continue;
    seen.add(key);
    const site = { x, y, kind, coords: geometry.coordinates };
    if (kind === "school") addSchool(site.coords, name);
    else if (kind === "market") markets.push(site);
    else if (kind === "plaza") plazas.push(site);
    else if (kind === "monument") monuments.push(site);
    else if (kind === "bandstand") shelters.push(site);
    else sites.push(site);
  }
  // Campus labels often sit in a courtyard, away from the classroom blocks.
  function areas(sourceLayer, classes, visit) {
    for (const feature of map.querySourceFeatures(source, { sourceLayer })) {
      if (classes && !classes.includes(feature.properties.class)) continue;
      const { type, coordinates } = feature.geometry;
      const polygons = type === "Polygon" ? [coordinates] : type === "MultiPolygon" ? coordinates : [];
      for (const polygon of polygons) {
        const ring = polygon[0];
        if (ring.every(p => p[0] < bounds.getWest()) || ring.every(p => p[0] > bounds.getEast()) ||
            ring.every(p => p[1] < bounds.getSouth()) || ring.every(p => p[1] > bounds.getNorth())) continue;
        const [outline, ...holes] = polygon.map(path => path.map(project));
        const inside = (x, y) => contains(outline, x, y) && !holes.some(hole => contains(hole, x, y));
        visit(inside, outline);
      }
    }
  }
  areas("landuse", ["school", "college", "university", "kindergarten"], (inside, outline) => {
    campuses.push(inside);
    const onCampus = schools.filter(s => inside(s.x, s.y));
    if (onCampus.length) {
      // A university tile can also label every academic department as a
      // college. Keep their facades but fly one flag for the university.
      if (onCampus.some(s => /university/i.test(s.name))) {
        for (const s of onCampus) {
          if (/^college of |\bbuilding$/i.test(s.name)) s.department = true;
        }
      }
      return;
    }
    const [x, y] = outline.slice(1).reduce(([a, b], p) =>
      [a + p[0] / (outline.length - 1), b + p[1] / (outline.length - 1)], [0, 0]);
    if (inside(x, y)) {
      schools.push({ x, y });
    } else {
      // A concave campus or courtyard can put the average outside the grounds.
      for (const [a, b] of outline) {
        const u = a * .85 + x * .15, v = b * .85 + y * .15;
        if (inside(u, v)) {
          schools.push({ x: u, y: v });
          break;
        }
      }
    }
  });
  if (plazas.length) areas("water", null, inside => water.push(inside));
  const available = (x, y) => !water.some(inside => inside(x, y)) &&
    !monuments.some(p => Math.hypot(x - p.x, y - p.y) < 6);
  if (plazas.length) areas("landcover", ["grass"], (inside, outline) => {
    for (const plaza of plazas) {
      if (plaza.outline || !inside(plaza.x, plaza.y)) continue;
      plaza.outline = outline;
      plaza.inside = (x, y) => inside(x, y) && available(x, y);
      const distance = p => Math.hypot(p.x - plaza.x, p.y - plaza.y);
      // A road-side waiting shed can also be tagged as a shelter. Require
      // room around the site for the octagonal stage and the entrance steps.
      plaza.stage = shelters.filter(p => distance(p) < 85 && plaza.inside(p.x, p.y) &&
        inside(p.x - 7, p.y) && inside(p.x + 7, p.y) && inside(p.x, p.y - 7) && inside(p.x, p.y + 7))
        .sort((a, b) => distance(a) - distance(b))[0];
      if (plaza.stage) sites.push(plaza.stage);
    }
  });
  function findSite(box, ring, holes) {
    const site = sites.find(({ x, y }) =>
      x >= box.left && x <= box.right && y >= box.top && y <= box.bottom &&
      contains(ring, x, y) && !holes.some(hole => contains(hole, x, y)));
    if (site) return site;
    const x = (box.left + box.right) / 2, y = (box.top + box.bottom) / 2;
    // The two wings at the Dumarao marker lack a campus boundary in the tiles.
    if (x > campusX && x < campusX + 19 && y > campusY - 33 && y < campusY + 8) return { x, y, kind: "school" };
    // The east and south wings flank the open court at the second site.
    const u = x - southX, v = y - southY;
    if ((u > 28 && u < 90 && v > -86 && v < 10) ||
        (u > -47 && u < 15 && v > 22 && v < 86)) return { x, y, kind: "school" };
    if (Math.hypot(x - mallX - 9.5, y - mallY - 11.5) < 3) return { x, y, kind: "passiWing" };
    if (Math.max(box.right - box.left, box.bottom - box.top) >= 14 && campuses.some(inside => inside(x, y))) {
      return { x, y, kind: "school" };
    }
  }
  return { findSite, plazas: plazas.filter(p => p.outline), schools: schools.filter(s => !s.department), markets };
}

export function contains(ring, x, y) {
  let inside = false;
  for (let i = 1; i < ring.length; i++) {
    const [a, b] = ring[i - 1], [c, d] = ring[i];
    if ((b > y) !== (d > y) && x < a + (c - a) * (y - b) / (d - b)) inside = !inside;
  }
  return inside;
}

// Fit a rectangle around a known interior point. Clip each boundary segment
// to a strip along the longest wall, stopping at courtyards and recesses.
export function fitPlan(ring, holes, site) {
  let longest = 0, cos = 1, sin = 0;
  for (let i = 1; i < ring.length; i++) {
    const dx = ring[i][0] - ring[i - 1][0], dy = ring[i][1] - ring[i - 1][1];
    const length = Math.hypot(dx, dy);
    if (length > longest) {
      longest = length;
      cos = dx / length;
      sin = dy / length;
    }
  }
  const boundaries = [ring, ...holes].map(path => path.map(([x, y]) => [
    (x - site.x) * cos + (y - site.y) * sin, (y - site.y) * cos - (x - site.x) * sin,
  ]));
  let best, score = 0;
  for (let half = 3; half <= (site.kind === "mall" ? 32 : 11); half++) {
    let left = -Infinity, right = Infinity;
    for (const path of boundaries) {
      for (let i = 1; i < path.length; i++) {
        const [a, b] = path[i - 1], [c, d] = path[i];
        if (Math.min(b, d) > half || Math.max(b, d) < -half) continue;
        const clip = (x, y) => Math.abs(y) <= half ? x :
          a + (c - a) * (Math.sign(y) * half - b) / (d - b);
        const x1 = clip(a, b), x2 = clip(c, d);
        if (Math.max(x1, x2) < 0) left = Math.max(left, x1, x2);
        else if (Math.min(x1, x2) > 0) right = Math.min(right, x1, x2);
        else return best;
      }
    }
    const length = right - left;
    if (!Number.isFinite(length) || length < 2 * half || length * half <= score) continue;
    score = length * half;
    const center = (right + left) / 2;
    const direction = center < 0 ? -1 : 1;
    best = {
      length, width: half * 2,
      point: (u, v, z) => [
        site.x + center * cos + direction * (u * cos - v * sin),
        site.y + center * sin + direction * (u * sin + v * cos), z,
      ],
    };
  }
  return best;
}
