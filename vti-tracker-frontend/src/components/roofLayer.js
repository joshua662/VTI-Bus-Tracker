import { buildRoofs } from "./roofGeometry";

function createProgram(gl) {
  const program = gl.createProgram();
  const compile = (type, code) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  };
  compile(gl.VERTEX_SHADER, `#version 300 es
    layout(location = 0) in vec4 vertex;
    uniform mat4 camera;
    out float shade;
    void main() {
      gl_Position = camera * vec4(vertex.xyz, 1.0);
      shade = vertex.w;
    }`);
  compile(gl.FRAGMENT_SHADER, `#version 300 es
    precision highp float;
    in float shade;
    out vec4 color;
    void main() { color = vec4(vec3(shade), 1.0); }`);
  gl.linkProgram(program);
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program;
  console.warn("Roof details unavailable", gl.getProgramInfoLog(program));
  gl.deleteProgram(program);
  return null;
}

// Keep the mesh close to a local origin. Uploading global Mercator positions
// directly as 32-bit floats would make roof edges jump at street zoom.
function localMatrix(matrix, { origin, unit }) {
  const local = new Float32Array(16);
  for (let i = 0; i < 12; i++) local[i] = matrix[i] * unit;
  for (let i = 0; i < 4; i++) {
    local[i + 12] = matrix[i + 12] + matrix[i] * origin.x + matrix[i + 4] * origin.y;
  }
  return local;
}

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
      program = createProgram(gl);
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
      if (!program || map.getZoom() < 16) return;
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
