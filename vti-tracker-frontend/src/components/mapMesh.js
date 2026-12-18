export function createProgram(gl, vertexShader, fragmentShader) {
  const program = gl.createProgram();
  const compile = (type, code) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  };
  compile(gl.VERTEX_SHADER, vertexShader);
  compile(gl.FRAGMENT_SHADER, fragmentShader);
  gl.linkProgram(program);
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program;
  console.warn("Map geometry unavailable", gl.getProgramInfoLog(program));
  gl.deleteProgram(program);
  return null;
}

// Keep the mesh close to a local origin. Uploading global Mercator positions
// directly as 32-bit floats would make roof edges jump at street zoom.
export function localMatrix(matrix, { origin, unit }) {
  const local = new Float32Array(16);
  for (let i = 0; i < 12; i++) local[i] = matrix[i] * unit;
  for (let i = 0; i < 4; i++) {
    local[i + 12] = matrix[i + 12] + matrix[i] * origin.x + matrix[i + 4] * origin.y;
  }
  return local;
}
