import { MercatorCoordinate } from "maplibre-gl";
import elevation from "../data/panay-elevation.bin?url";
import coast from "../data/panay-coast.json";
import { createProgram, localMatrix } from "./mapMesh";

// Zoom 9 Web Mercator samples, clipped to mainland Panay. Heights in
// metres are square-root encoded to keep more detail in the lowlands.
const width = 512, height = 600;
const world = 256 * 2 ** 9;
const origin = new MercatorCoordinate(109880.5 / world, 61144.5 / world);
const unit = origin.meterInMercatorCoordinateUnits();
const spacing = 1 / (unit * world);

function reliefMesh(samples) {
  if (samples.length !== width * height) throw Error("Invalid Panay elevation grid");
  const raw = Float32Array.from(samples, (v) => v ? ((v - 1) / 5) ** 2 : 0);
  const heights = new Float32Array(samples.length);
  // Reject isolated coastal spikes and soften the sampled ridgelines.
  for (let i = width + 1; i < raw.length - width - 1; i++) {
    if (!samples[i]) continue;
    const neighbours = raw[i - 1] + raw[i + 1] + raw[i - width] + raw[i + width];
    const mean = neighbours / 4;
    heights[i] = Math.min(raw[i], mean + 140) * 0.46 + mean * 0.54;
  }
  const vertices = new Float32Array(heights.length * 4);
  const triangles = [];
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const h = heights[i];
      if (!samples[i]) continue;
      const dx = (heights[i + 1] - heights[i - 1]) / (2 * spacing);
      const dy = (heights[i + width] - heights[i - width]) / (2 * spacing);
      // Sun from the upper left. Check the slope towards the sun to
      // account for adjacent ridges casting shadows across the valleys.
      let horizon = 0;
      for (const step of [1, 2, 4, 8, 12, 18]) {
        if (y < step || x < step) break;
        horizon = Math.max(horizon, (heights[i - step * (width + 1)] - h) / (step * spacing));
      }
      const light = (0.65 + 2.7 * dx + 1.9 * dy) / Math.hypot(1, 4 * dx, 4 * dy);
      vertices[i * 4] = x * spacing;
      vertices[i * 4 + 1] = y * spacing;
      vertices[i * 4 + 2] = h;
      vertices[i * 4 + 3] = Math.min(1, Math.max(0, 0.46 + 0.58 * light - Math.min(0.4, horizon * 0.75)));
      if (samples[i + 1] && samples[i + width] && samples[i + width + 1]) {
        triangles.push(i, i + 1, i + width, i + 1, i + width + 1, i + width);
      }
    }
  }
  return { vertices, indices: new Uint32Array(triangles) };
}

const vertexShader = `#version 300 es
  layout(location = 0) in vec4 samplePoint;
  uniform mat4 camera;
  uniform float exaggeration;
  out vec2 relief;
  void main() {
    gl_Position = camera * vec4(samplePoint.xy, samplePoint.z * exaggeration, 1.0);
    relief = samplePoint.zw;
  }`;
const fragmentShader = `#version 300 es
  precision highp float;
  in vec2 relief;
  uniform float opacity;
  out vec4 color;
  void main() {
    float alpha = opacity * smoothstep(5.0, 84.0, relief.x);
    if (alpha < 0.005) discard;
    vec3 stone = mix(vec3(0.31, 0.39, 0.45), vec3(0.88, 0.82, 0.76), smoothstep(0.0,0.72,relief.y));
    stone = mix(stone, vec3(1.0,0.973,0.925), smoothstep(0.65,1.0,relief.y));
    color = vec4(stone * alpha, alpha);
  }`;

function reliefLayer() {
  let map, program, vao, positions, faces, count = 0;
  let camera, opacity, exaggeration;
  let controller;
  return {
    id: "panay-relief", type: "custom", renderingMode: "3d",
    onAdd(instance, gl) {
      map = instance;
      controller = new AbortController();
      const { signal } = controller;
      program = createProgram(gl, vertexShader, fragmentShader);
      if (!program) return;
      camera = gl.getUniformLocation(program, "camera");
      opacity = gl.getUniformLocation(program, "opacity");
      exaggeration = gl.getUniformLocation(program, "exaggeration");
      fetch(elevation, { signal })
        .then((response) => response.arrayBuffer())
        .then((bytes) => {
          if (signal.aborted) return;
          const { vertices, indices } = reliefMesh(new Uint8Array(bytes));
          vao = gl.createVertexArray();
          positions = gl.createBuffer();
          faces = gl.createBuffer();
          gl.bindVertexArray(vao);
          gl.bindBuffer(gl.ARRAY_BUFFER, positions);
          gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
          gl.enableVertexAttribArray(0);
          gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, faces);
          gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
          gl.bindVertexArray(null);
          count = indices.length;
          map.triggerRepaint();
        })
        .catch((error) => {
          if (!signal.aborted) console.warn("Relief data unavailable", error);
        });
    },
    render(gl, { defaultProjectionData }) {
      const zoom = map.getZoom();
      if (!count || zoom >= 13) return;
      // Reduce vertical exaggeration on the approach to street scale.
      const fade = Math.min(1, (13 - zoom) / 2);
      gl.disable(gl.CULL_FACE);
      gl.useProgram(program);
      gl.uniformMatrix4fv(camera, false, localMatrix(defaultProjectionData.mainMatrix, { origin, unit }));
      const darkness = map.getContainer().dataset.sky === "night" ? 0.24 : 1;
      gl.uniform1f(opacity, darkness * fade * (map.getPitch() ? 0.98 : 0.38));
      gl.uniform1f(exaggeration, map.getPitch() ? Math.min(7.5, 7.5 * 2 ** (9 - zoom)) : 0);
      gl.bindVertexArray(vao);
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0);
      gl.bindVertexArray(null);
    },
    onRemove(instance, gl) {
      controller.abort();
      count = 0;
      gl.deleteVertexArray(vao);
      gl.deleteBuffer(positions);
      gl.deleteBuffer(faces);
      gl.deleteProgram(program);
    },
  };
}

export function addRelief(map) {
  map.addSource("panay-model", {
    type: "geojson",
    attribution: '<a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Terrain: Mapzen, USGS, NOAA</a>',
    data: { type: "Polygon", coordinates: [coast] },
  });

  // Stack offset silhouettes under the terrain for the cut edge and
  // contact shadow. They fade out before individual roads take priority.
  const slices = [
    [9, 23, "#587084", 0.06], [6, 20, "#587084", 0.09], [3, 17, "#587084", 0.14],
    [0, 15, "#acaaa7", 1], [0, 14, "#d6cdc4", 1], [0, 11, "#dfd6cc", 1],
    [0, 8, "#e5dcd2", 1], [0, 5, "#ede4db", 1], [0, 2, "#bfb8b1", 1],
    [0, 0, "#f3eee7", 1],
  ];
  slices.forEach(([x, y, color, alpha], index) => {
    map.addLayer({
      id: "model-base-" + index, source: "panay-model", type: "fill", maxzoom: 11,
      layout: { visibility: map.getPitch() ? "visible" : "none" },
      paint: {
        "fill-color": color, "fill-translate-anchor": "viewport",
        "fill-translate": ["interpolate", ["linear"], ["zoom"], 7, ["literal", [x * 0.4, y * 0.4]],
          9, ["literal", [x, y]], 11, ["literal", [0, 0]]],
        "fill-opacity": ["interpolate", ["linear"], ["zoom"], 10, alpha, 11, 0],
      },
    });
  });
  map.addLayer(reliefLayer());
  map.moveLayer("place-dots");
}
