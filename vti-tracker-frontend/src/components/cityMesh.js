// Geometry is in local metres, with the same material codes as roofLayer.
export function cityMesh(vertices) {
  function triangle(a, b, c, shade) {
    vertices.push(...a, shade, ...b, shade, ...c, shade);
  }
  function face(a, b, c, d, shade) {
    triangle(a, b, c, shade);
    triangle(a, c, d, shade);
  }
  function box(point, x, y, width, depth, bottom, top, shade) {
    const ring = z => [point(x, y, z), point(x + width, y, z),
      point(x + width, y + depth, z), point(x, y + depth, z)];
    const low = ring(bottom), high = ring(top);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      face(low[i], low[j], high[j], high[i], shade <= 1 ? shade * (i % 2 ? .77 : .91) : shade);
    }
    face(...high, shade);
  }
  // The streetlight shader fades from material 15 at the lamp to 14 at the rim.
  function glow(point, u, v, z, radius) {
    const edge = i => point(u + radius * Math.cos(i * Math.PI / 8), v + radius * Math.sin(i * Math.PI / 8), z);
    const center = point(u, v, z);
    for (let i = 0; i < 16; i++) vertices.push(...center, 15, ...edge(i), 14, ...edge(i + 1), 14);
  }
  return { face, triangle, box, glow };
}
