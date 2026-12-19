import { cityMesh } from "./cityMesh.js";
import { streetClasses } from "./streetStyle.js";
import places from "../data/panay.json" with { type: "json" };

const passengerSites = places.filter(p => p.type === "stop" || p.type === "terminal");

// Front faces negative v. Leave space between the seat and the platform edge.
export function bench(box, point, length = 2.6) {
  for (const side of [-1, 1]) {
    const u = side * (length / 2 - .28);
    box(point, u - .08, -.24, .16, .48, 0, .52, 12);
    box(point, u - .065, .2, .13, .11, .5, 1.12, 12);
  }
  for (let i = 0; i < 3; i++) {
    box(point, -length / 2, -.31 + i * .215, length, .19, .49, .58, 26.64);
    box(point, -length / 2, .19, length, .09, .67 + i * .16, .8 + i * .16, 26.55);
  }
}

function shed(mesh, point, half) {
  const { box, face, glow } = mesh;
  const terminal = half > 3, height = terminal ? 3.65 : 3.05;
  box(point, -half, -1.03, half * 2, 2.06, 0, .18, .87);
  box(point, -half, -1.04, half * 2, .16, .18, .21, 2.5);
  for (const u of terminal ? [-half + .22, 0, half - .22] : [-half + .22, half - .22]) {
    box(point, u - .1, .65, .2, .2, .18, height, 12);
    box(point, u - .11, -1, .22, 1.85, height - .21, height, 12);
  }
  for (const u of terminal ? [-2.7, 2.7] : [0]) {
    bench(box, (a, b, z) => point(u + a, .24 + b, z + .18), 3.35);
    box(point, u - 1.28, -.32, 2.56, .18, height - .17, height, 13);
    glow(point, u, -.53, .23, 2.3);
  }
  // Sloped metal roof with a gold fascia, a windscreen and route information.
  const roof = (u, v, lift) => point(u, v, height + .18 - .15 * v + lift);
  face(roof(-half, -1.1, 0), roof(half, -1.1, 0), roof(half, 1, 0), roof(-half, 1, 0), 25.47);
  for (let i = -half; i < half; i += .72) {
    face(roof(i, -1.1, .04), roof(i + .06, -1.1, .04), roof(i + .06, 1, .04), roof(i, 1, .04), 25.84);
  }
  box(point, -half, -1.12, half * 2, .16, height - .03, height + .36, 2.6);
  box(point, -half + .16, .81, 2 * half - .32, .07, 1.16, height - .32, 16.43);
  box(point, half - 1.31, .7, .88, .11, 1.32, 2.6, .98);
  for (let j = 0; j < 4; j++) box(point, half - 1.2, .67, .66, .04, 1.55 + j * .24, 1.63 + j * .24, 12);
  // Blue bus-stop plate at the leading end of the curb.
  box(point, -half + .14, -.91, .13, .13, .18, 3.85, 12);
  box(point, -half - .3, -1, 1.04, .16, 3.51, 4.48, 31);
  box(point, -half - .1, -1.04, .64, .24, 3.7, 4.31, 20);
  box(point, -half, -1.07, .44, .3, 3.92, 4.19, 12);
}

export function addWaitingSheds(vertices, bounds, local, roads, occupied, clear, terminals) {
  const mesh = cityMesh(vertices);
  const streets = roads.filter(s => streetClasses.includes(s.roadClass) || s.roadClass === "service");
  for (const place of passengerSites) {
    if (!bounds.contains(place.coords) || terminals[place.id]) continue;
    const terminal = place.type === "terminal";
    const [x, y] = local(place.coords);
    let best, distance = terminal ? 55 : 17;
    for (const { startX, startY, dx, dy, length, halfWidth } of streets) {
      const along = Math.min(length, Math.max(0, (x - startX) * dx + (y - startY) * dy));
      const px = startX + dx * along, py = startY + dy * along;
      const gap = Math.hypot(px - x, py - y);
      if (gap >= distance) continue;
      const side = (y - py) * dx - (x - px) * dy < 0 ? -1 : 1;
      best = { x: px - side * dy * (halfWidth + 1.57), y: py + side * dx * (halfWidth + 1.57),
        dx: side * dx, dy: side * dy };
      distance = gap;
    }
    if (!best && !terminal) continue;
    const { x: a, y: b, dx, dy } = best || { x, y, dx: 1, dy: 0 };
    // Try a shorter single-bench shelter when a full bay won't clear the curb.
    placement: for (const half of terminal ? [5.4, 3] : [3, 2.2]) {
      for (const shift of [0, 3, -3, 6, -6, 9, -9]) {
        const point = (u, v, z) => [a + (shift + u) * dx - v * dy, b + (shift + u) * dy + v * dx, z];
        const [cx, cy] = point(0, 0, 0);
        if (occupied.some(p => Math.hypot(p.x - cx, p.y - cy) < half + 3.2)) continue;
        if (![-half, -half / 2, 0, half / 2, half].every(u => {
          const [px, py] = point(u, 0, 0);
          return clear(px, py, 1.14);
        })) continue;
        shed(mesh, point, half);
        occupied.push({ x: cx, y: cy });
        break placement;
      }
    }
  }
}
