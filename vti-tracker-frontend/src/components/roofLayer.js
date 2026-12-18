import { createProgram, localMatrix } from "./mapMesh";
import { buildRoofs } from "./roofGeometry";

const vertexShader = `#version 300 es
    layout(location = 0) in vec4 vertex;
    uniform mat4 camera;
    out float shade;
    void main() {
      gl_Position = camera * vec4(vertex.xyz, 1.0);
      shade = vertex.w;
    }`;
const fragmentShader = `#version 300 es
    precision highp float;
    in float shade;
    out vec4 color;
    void main() {
      vec3 surface = mix(vec3(0.14, 0.24, 0.31), vec3(1.0, 0.965, 0.91), clamp((shade - 0.18) / 0.82, 0.0, 1.0));
      if (shade < 0.0) surface = -shade * vec3(0.94, 0.35, 0.24);
      if (shade > 1.0) surface = (shade / 2.6) * vec3(1.0, 0.78, 0.13);
      color = vec4(surface, 1.0);
    }`;

export function roofLayer(building) {
  let map, program, buffer, vao, camera, mesh;
  let dirty = true;
  const invalidate = () => { dirty = true; };
  const onData = (event) => {
    if (event.sourceId === building.source && event.isSourceLoaded) invalidate();
  };

  return {
    id: "city-roof-details",
    type: "custom",
    renderingMode: "3d",
    onAdd(instance, gl) {
      map = instance;
      program = createProgram(gl, vertexShader, fragmentShader);
      if (!program) return;
      camera = gl.getUniformLocation(program, "camera");
      buffer = gl.createBuffer();
      vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
      gl.bindVertexArray(null);
      map.on("moveend", invalidate);
      map.on("sourcedata", onData);
    },
    render(gl, { defaultProjectionData }) {
      if (!program || map.getPitch() === 0 || map.getZoom() < 16) return;
      if (dirty && !map.isMoving()) {
        const { origin, unit, data } = buildRoofs(map, building.source, building["source-layer"]);
        mesh = { origin, unit, count: data.length / 4 };
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        dirty = false;
      }
      if (!mesh?.count) return;
      gl.disable(gl.CULL_FACE);
      gl.useProgram(program);
      gl.uniformMatrix4fv(camera, false, localMatrix(defaultProjectionData.mainMatrix, mesh));
      gl.bindVertexArray(vao);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
      gl.bindVertexArray(null);
    },
    onRemove(instance, gl) {
      instance.off("moveend", invalidate);
      instance.off("sourcedata", onData);
      gl.deleteVertexArray(vao);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    },
  };
}
