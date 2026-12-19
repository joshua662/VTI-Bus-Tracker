import { cityMesh } from "./cityMesh.js";

// A two-to-one Philippine flag. The double-sided emblems stay visible when
// the map rotates around the pole. Dimensions are in local metres.
export function flag(mesh, point, height, size) {
  const { box, face, triangle } = mesh;
  box(point, -.098, -.098, .196, .196, 0, height, .82);
  box(point, -.14, -.14, .28, .28, height, height + .26, 33);
  const fabric = (u, v, depth = 0) => point(u * size, depth, height - .15 - v * size);
  triangle(fabric(0, 0), fabric(0, 1), fabric(.866, .5), 1);
  for (const [edge, shade] of [[0, 31], [1, 32]]) {
    face(fabric(0, edge), fabric(1, edge), fabric(1, .5), fabric(.866, .5), shade);
    const wave = (x, y) => point(x * size, .19 * Math.sin((x - 1) * 4), height - .15 - (y + .08 * (x - 1)) * size);
    for (let i = 0; i < 5; i++) {
      const u = 1 + i / 5;
      face(wave(u, edge), wave(u + .2, edge), wave(u + .2, .5), wave(u, .5), shade);
    }
  }
  for (const depth of [-.025, .025]) {
    for (const [x, y, radius, rays] of [[.29,.5,.206,8],[.093,.16,.066,5],[.093,.84,.066,5],[.68,.5,.066,5]]) {
      const tip = i => {
        const angle = i * Math.PI / rays;
        const r = i % 2 ? radius * .48 : radius;
        return fabric(x + r * Math.sin(angle), y - r * Math.cos(angle), depth);
      };
      for (let i = 0; i < rays * 2; i++) triangle(fabric(x, y, depth), tip(i), tip(i + 1), 33);
    }
  }
}

export function addSchoolFlags(vertices, schools, buildings, bounds) {
  const mesh = cityMesh(vertices);
  for (const { x, y, coords } of schools) {
    if (coords && !bounds.contains(coords)) continue;
    // A school POI may be inside a building or in the assembly grounds.
    let roof = 0;
    for (const b of buildings) {
      if (x >= b.left && x <= b.right && y >= b.top && y <= b.bottom && b.contains(x, y)) {
        roof = Math.max(roof, b.height);
      }
    }
    const point = (u, v, z) => [x + u, y + v, roof + z];
    if (!roof) {
      mesh.box(point, -1.5, -1.5, 3, 3, 0, .24, .9);
      mesh.box(point, -.85, -.85, 1.7, 1.7, .24, .6, .73);
    }
    flag(mesh, point, roof ? 10 : 12.5, 2.65);
  }
}
