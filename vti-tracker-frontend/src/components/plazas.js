import { cityMesh } from "./cityMesh.js";

function bandstand({ face, box, triangle, glow }, { x, y, radius = 3.6, height }) {
  // Enclose a mapped shelter's extrusion with a recessed arcade. A point-only
  // shelter can have open sides all the way through to the opposite columns.
  const r = radius * 1.1 + .55, eave = (height ?? 4.6) + .64;
  const point = (u, v, z) => [x + u, y + v, z];
  const rim = (i, size, z) => point(size * Math.cos(i * Math.PI / 4), size * Math.sin(i * Math.PI / 4), z);
  for (let i = 0; i < 8; i++) {
    const band = (a, b, low, high, shade) => face(rim(i, a, low), rim(i + 1, a, low),
      rim(i + 1, b, high), rim(i, b, high), shade);
    const light = .64 - .2 * Math.cos(i * Math.PI / 4);
    for (let step = 0; step < 4; step++) {
      const size = r + 1.45 - step * .35, z = .2 * (step + 1);
      band(size, size, z - .2, z, .57);
      band(size, step === 3 ? 0 : size - .35, z, z, .95);
    }
    if (height) {
      band(r - .43, r - .43, .8, eave, .32);
      band(r - .38, r - .38, eave - 1.45, eave - 1.13, 30.48);
    }
    if (i % 4 !== 1) {
      band(r, r, 1.73, 1.9, .99);
      const [ax, ay] = rim(i, r, 0), [bx, by] = rim(i + 1, r, 0);
      for (let j = 1; j < 8; j++) {
        box(point, ax + (bx - ax) * j / 8 - x - .08, ay + (by - ay) * j / 8 - y - .08,
          .16, .16, .79, 1.76, .95);
      }
    }
    const [cx, cy] = rim(i, r, 0);
    const pillar = (w, base, top, shade) => box(point, cx - x - w / 2, cy - y - w / 2, w, w, base, top, shade);
    pillar(.56, .8, eave, .98);
    pillar(.9, .8, 1.43, .79);
    pillar(.85, eave - .64, eave, .94);
    if (i % 2) glow(point, (cx - x) * 1.3, (cy - y) * 1.3, .09, 3.35);
    band(r + .54, r + .54, eave - .43, eave, .99);
    band(r + .7, r * .24, eave, eave + r * .4, 26 + light);
    face(rim(i - .016, r + .71, eave + .04), rim(i + .016, r + .71, eave + .04),
      rim(i + .016, r * .24, eave + r * .4 + .04), rim(i - .016, r * .24, eave + r * .4 + .04), 26.3);
    band(r * .24, r * .24, eave + r * .4, eave + r * .4 + .76, 30.37);
    triangle(rim(i, r * .32, eave + r * .4 + .76), rim(i + 1, r * .32, eave + r * .4 + .76),
      point(0, 0, eave + r * .6 + .86), 26 + light);
  }
  box(point, -.1, -.1, .2, .2, eave + r * .6 + .75, eave + r * .6 + 1.65, 2.4);
}

export function addPlazas(vertices, plazas, clear, plant) {
  const mesh = cityMesh(vertices);
  const { box } = mesh;
  const drawn = new Set();
  for (const { outline, inside, stage } of plazas) {
    if (stage && !drawn.has(stage) && (stage.radius || clear(stage.x, stage.y, 5))) {
      bandstand(mesh, stage);
      drawn.add(stage);
    }
    // Follow long edges of the actual lawn, preserving mapped walkways.
    for (let i = 1; i < outline.length; i++) {
      const [x, y] = outline[i - 1], [u, v] = outline[i];
      const length = Math.hypot(u - x, v - y);
      if (length < 15 || length > 400) continue;
      const dx = (u - x) / length, dy = (v - y) / length;
      const count = Math.floor(length / 11);
      for (let j = 0; j < count; j++) {
        const t = (j + .5) / count;
        const a = x + (u - x) * t - dy * 4.5, b = y + (v - y) * t + dx * 4.5;
        if (!inside(a, b) || !clear(a, b, 1.6) || (stage && Math.hypot(stage.x - a, stage.y - b) < 10)) continue;
        if (j % 2 === 0) {
          plant(a, b);
          continue;
        }
        const point = (s, d, z) => [a + dx * s - dy * d, b + dy * s + dx * d, z];
        for (const side of [-1, 1]) box(point, side * .85, -.28, .18, .56, 0, .48, 12);
        box(point, -1.2, -.31, 2.4, .62, .48, .6, 26.48);
        box(point, -1.2, -.31, 2.4, .12, .6, 1.08, 26.56);
        box(point, 1.63, -.13, .22, .22, 0, 3.25, 12);
        box(point, 1.46, -.3, .56, .56, 3.25, 3.93, 13);
        box(point, 1.39, -.37, .7, .7, 3.93, 4.1, 12);
        mesh.glow(point, 1.74, 0, .09, 4.5);
      }
    }
  }
}
