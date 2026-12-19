import { createProgram, localMatrix } from "./mapMesh";
import { buildRoofs } from "./roofGeometry";

const vertexShader = `#version 300 es
    layout(location = 0) in vec4 vertex;
    uniform mat4 camera;
    uniform vec3 textureOrigin;
    out float shade;
    out vec3 position;
    void main() {
      gl_Position = camera * vec4(vertex.xyz, 1.0);
      shade = vertex.w;
      position = vec3(textureOrigin.xy + vertex.xy * textureOrigin.z, vertex.z);
    }`;
const fragmentShader = `#version 300 es
    precision highp float;
    in float shade;
    in vec3 position;
    uniform bool night;
    uniform bool streetlights;
    out vec4 color;

    // Tile the grain in world coordinates so it stays attached while panning.
    float grain(vec2 cell) {
      vec3 p = fract(mod(vec3(cell.xyx), 512.) * vec3(.1031,.103,.0973));
      p += dot(p, p.yzx + 33.33);
      return fract((p.x + p.y) * p.z);
    }
    float noise(vec2 p) {
      vec2 grid = floor(p);
      vec2 f = smoothstep(vec2(0.), vec2(1.), fract(p));
      return mix(mix(grain(grid), grain(grid + vec2(1,0)), f.x),
                 mix(grain(grid + vec2(0,1)), grain(grid + 1.), f.x), f.y);
    }
    void main() {
      vec3 surface;
      vec2 uv = position.xy + position.z * vec2(.53,.79);
      if (shade > 33.5) {
        surface = vec3(.66,.76,.44) * (.94 + .11 * noise(uv * .62));
      } else if (shade > 30.95) {
        // Painted signs and Philippine flag fabric.
        surface = shade > 32.5 ? vec3(1.,.82,.07) :
          shade > 31.5 ? vec3(.81,.067,.15) : vec3(.015,.22,.66);
      } else if (shade >= 30.) {
        // Recessed church windows and storefront glazing.
        float panel = shade - 30.;
        surface = mix(vec3(.045,.095,.15), vec3(.42,.68,.74), panel);
        if (night) {
          color = vec4(mix(vec3(.57,.31,.13), vec3(1.,.86,.56), panel), 1.);
          return;
        }
      } else if (shade > 24.5) {
        // Standing-seam roofs. Integer selects the finish, fraction the light.
        vec3 metal = vec3(.45,.61,.63);
        if (shade > 26.) metal = vec3(.73,.39,.3);
        if (shade > 27.) metal = vec3(.43,.55,.67);
        if (shade > 28.) metal = vec3(.54,.61,.55);
        if (shade > 29.) metal = vec3(.74,.72,.67);
        surface = metal * (.47 + fract(shade) * .77 + noise(uv) * .09);
      } else if (shade > 19.5) {
        // Reflective paint, black signal housing, and the three tinted lenses.
        vec3 pigment = night ? vec3(.76,.81,.83) : vec3(.99,.98,.94);
        if (shade > 20.5) pigment = vec3(.045,.06,.075);
        if (shade > 21.5) pigment = vec3(1.,.17,.12);
        if (shade > 22.5) pigment = vec3(1.,.71,.06);
        if (shade > 23.5) pigment = vec3(.08,.86,.48);
        color = vec4(pigment, 1.);
        return;
      } else if (shade > 17.5) {
        float alpha = (night ? .23 : .47) * smoothstep(18., 18.8, shade);
        alpha *= .86 + .23 * noise(uv * 2.);
        color = vec4(vec3(.1,.14,.19) * alpha, alpha);
        return;
      } else if (shade > 15.5) {
        surface = mix(vec3(.27,.39,.44), vec3(.89,.96,.97), shade - 16.);
        surface += .14 * (noise(uv) - .5) + .055 * (noise(uv * 4.) - .5);
      } else if (shade > 13.5) {
        if (!streetlights) discard;
        float alpha = .68 * smoothstep(14.,15.1,shade);
        color = vec4(vec3(1.,.76,.35) * alpha, alpha);
        return;
      } else if (shade > 12.5) {
        color = streetlights ? vec4(1.,.96,.72,1.) : vec4(.77,.81,.79,1.);
        return;
      } else if (shade > 11.5) {
        surface = vec3(.19,.23,.26);
      } else if (shade > 9.) {
        float clusters = noise(uv * 2.);
        float leaves = mix(noise(uv * 6.), noise(position.xz * 5.), .46);
        float light = clamp(shade - 10. + (clusters - .5) * .61 + (leaves - .5) * .92, 0., 1.);
        if (leaves < .24 && clusters < .45) discard;
        surface = mix(vec3(.016,.066,.025), vec3(.24,.42,.11), light);
        surface += vec3(.23,.22,.075) * smoothstep(.74,1.,light);
      } else if (shade > 1.) {
        surface = (shade / 2.6) * vec3(1.,.78,.13);
      } else if (shade < 0.) {
        surface = -shade * vec3(.94,.35,.24);
      } else {
        surface = mix(vec3(.1,.15,.21), vec3(.96,.95,.91), clamp((shade - .18) / .82, 0., 1.));
        surface *= .91 + .1 * noise(position.xy) + .08 * noise(vec2(position.x + position.y, position.z) * 4.);
      }
      if (night) surface *= vec3(.38,.5,.66);
      color = vec4(surface, 1.);
    }`;

export function roofLayer(building) {
  let map, program, buffer, vao, camera, mesh, night, streetlights, textureOrigin;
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
      textureOrigin = gl.getUniformLocation(program, "textureOrigin");
      night = gl.getUniformLocation(program, "night");
      streetlights = gl.getUniformLocation(program, "streetlights");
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
      const flat = map.getPitch() === 0;
      if (dirty && !map.isMoving()) {
        const { origin, unit, data } = buildRoofs(map, building.source, building["source-layer"]);
        mesh = { origin, unit, count: data.length / 4, flat };
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        dirty = false;
      }
      if (!mesh?.count || mesh.flat !== flat) return;
      gl.disable(gl.CULL_FACE);
      gl.useProgram(program);
      gl.uniform1i(night, map.getContainer().dataset.sky === "night" ? 1 : 0);
      gl.uniform1i(streetlights, map.getContainer().dataset.streetlights === "true" ? 1 : 0);
      // Approximate length in metres of a parallel through Panay at 11° N.
      const scale = 39340000;
      gl.uniform3f(textureOrigin, mesh.origin.x * scale % 512, mesh.origin.y * scale % 512, mesh.unit * scale);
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
