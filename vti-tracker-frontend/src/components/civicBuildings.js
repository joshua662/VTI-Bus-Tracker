import { cityMesh } from "./cityMesh.js";
import { flag } from "./schoolFlags.js";

// Prefer a broad facade facing the nearest plaza for the municipal entrance.
export function addCivicFacade(vertices, ring, height, site, plazas) {
  const mesh = cityMesh(vertices);
  const { face, box, triangle } = mesh;
  const hall = site.kind === "hall";
  let front, best = 0;
  for (let i = 1; i < ring.length; i++) {
    const [x, y] = ring[i - 1], [u, v] = ring[i];
    const length = Math.hypot(u - x, v - y);
    if (length < .5) continue;
    const dx = (u - x) / length, dy = (v - y) / length;
    const wall = (a, b, z) => [x + dx * a + dy * b, y + dy * a - dx * b, z];
    function panel(start, end, depth, low, high, shade) {
      face(wall(start, depth, low), wall(end, depth, low), wall(end, depth, high), wall(start, depth, high), shade);
    }
    const trim = hall ? .95 : 25.39;
    panel(0, length, .08, 0, height, .85 + .08 * dx - .06 * dy);
    panel(0, length, .13, 0, .57, .53);
    const floors = Math.min(10, Math.max(1, Math.round(height / 3.65)));
    const h = height / floors;
    const bays = Math.floor(length / (hall ? 3.4 : 4.7));
    for (let j = 0; j < floors; j++) {
      const z = j * h;
      panel(0, length, .16, z + h - .45, z + h, trim);
      for (let k = 0; k < bays; k++) {
        const a = (k + .5) * length / bays, w = length / bays * (hall ? .28 : .39);
        panel(a - w, a + w, .12, z + h * .24, z + h * .8, 30.19 + .09 * ((j + k) % 4));
        panel(a - .06, a + .06, .17, z + h * .24, z + h * .8, .84);
        panel(a - w - .12, a + w + .12, .18, z + h * .22, z + h * .26, trim);
      }
      if (!hall && length > 10) {
        box(wall, 0, 0, length, .75, z + h - .5, z + h - .32, .93);
        if (j) panel(0, length, .67, z + .36, z + .53, 25.36);
      }
    }
    const towardPlaza = plazas.some(p => {
      const a = p.x - (x + u) / 2, b = p.y - (y + v) / 2;
      const distance = Math.hypot(a, b);
      return distance < 180 && a * dy - b * dx > distance * .68;
    });
    const score = length * (towardPlaza ? 2 : 1);
    if (length >= 6 && score > best) {
      best = score;
      front = (a, b, z) => wall(length / 2 + a, b, z);
      front.width = Math.min(length * .78, hall ? 13 : 6);
    }
  }
  if (!front) return;
  const w = front.width / 2, h = Math.min(height, hall ? 8.4 : 3.6);
  box(front, -1.4, .2, 2.8, .15, 0, h * .72, 30.22);
  for (let i = 0; i < 3; i++) box(front, -w, 0, w * 2, 1.7 - .3 * i, 0, .16 * (i + 1), .9);
  for (const offset of hall ? [-.91, -.36, .36, .91] : [-.91, .91]) {
    box(front, w * offset - .22, .8, .44, .44, .4, h, .98);
    box(front, w * offset - .34, .68, .68, .68, h - .72, h - .4, .85);
  }
  box(front, -w, 0, 2 * w, 1.54, h - .4, h, hall ? .98 : 25.56);
  if (!hall) return;
  const peak = h + w * .35;
  triangle(front(-w, 1.5, h), front(w, 1.5, h), front(0, 1.5, peak), .89);
  for (const side of [-1, 1]) {
    face(front(side * w, 1.6, h), front(0, 1.6, peak), front(0, -.15, peak), front(side * w, -.15, h), 27.63);
  }
  flag(mesh, (u, v, z) => front(u, v - .5, height + z), 6.5, 1.75);
}
