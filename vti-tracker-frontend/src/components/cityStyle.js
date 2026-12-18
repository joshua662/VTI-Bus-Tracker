import { roofLayer } from "./roofLayer";

// Two storeys per tile. Wider storefronts on low buildings, recessed bays
// on mid-rise buildings, and continuous glazing on tall towers.
function facadePattern(kind) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const paint = (color, x, y, w, h) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  const bays = kind === "low" ? 2 : kind === "mid" ? 3 : 4;
  const step = 128 / bays;
  const inset = kind === "tower" ? 1 : 5;
  const glass = step - 2 * inset;
  paint("#f9f5ef", 0, 0, 128, 128);
  for (const y of [0, 64]) {
    paint("#857e76", 0, y, 128, 3);
    paint("#e3dad0", 0, y + 3, 128, 6);
    for (let bay = 0; bay < bays; bay++) {
      const x = bay * step + inset;
      const value = 140 + ((bay * 29 + y) % 49);
      const reflection = ctx.createLinearGradient(x, y + 9, x + 12, y + 53);
      reflection.addColorStop(0, "#667985");
      reflection.addColorStop(0.58, `rgb(${value} ${value} ${value})`);
      reflection.addColorStop(0.59, "#b4bcc0");
      reflection.addColorStop(1, "#80939f");
      paint("#76716d", x - 1, y + 9, glass + 2, 46);
      paint(reflection, x + 2, y + 12, glass - 3, 41);
      paint("#eee5da", x + glass / 2, y + 12, 2, 41);
      paint("#989188", x, y + 24, glass, 2);
      paint("#b6b1aa", x - inset, y + 55, step, 4);
      paint("#fff", x - inset, y + 58, step, 5);
    }
  }
  return ctx.getImageData(0, 0, 128, 128);
}

function addArchitecture(map, building) {
  const footprint = {
    source: building.source,
    "source-layer": building["source-layer"],
    filter: building.filter,
    minzoom: 14,
  };
  const base = ["to-number", ["get", "render_min_height"], 0];
  const height = ["max", base, ["to-number", ["get", "render_height"], 4]];
  const cornice = ["max", base, ["-", height, 0.45]];
  for (const kind of ["low", "mid", "tower"]) {
    map.addImage("city-" + kind, facadePattern(kind), { pixelRatio: 8 });
  }
  // The shadows and light are both anchored to the screen. Fade the
  // shadows with distance from the walls and scale them with zoom.
  for (const [id, offset, opacity] of [["contact", 4, 0.32], ["near", 13, 0.22], ["far", 26, 0.12]]) {
    map.addLayer({
      ...footprint, id: "city-shadow-" + id, type: "fill",
      paint: {
        "fill-color": "#344f63",
        "fill-opacity": ["interpolate", ["linear"], height, 0, 0, 5, opacity, 30, opacity * 1.5],
        "fill-translate": ["interpolate", ["exponential", 2], ["zoom"],
          14, ["literal", [offset / 16, offset / 20]], 19, ["literal", [offset * 2, offset * 1.6]]],
        "fill-translate-anchor": "viewport",
      },
    }, building.id);
  }
  map.addLayer({
    ...footprint, id: "city-walls", type: "fill-extrusion",
    paint: {
      "fill-extrusion-base": base,
      "fill-extrusion-height": cornice,
      "fill-extrusion-pattern": ["step", height, "city-low", 8, "city-mid", 20, "city-tower"],
    },
  }, building.id);
  map.addLayer({
    ...footprint, id: "city-roofs", type: "fill-extrusion",
    paint: {
      "fill-extrusion-base": cornice,
      "fill-extrusion-height": height,
      "fill-extrusion-color": ["step", height, "#eae0d5", 6, "#f4ede3", 12, "#fffaf3"],
    },
  }, building.id);
  map.addLayer(roofLayer(building), building.id);
}

export function applyCityStyle(map) {
  const layers = map.getStyle().layers;
  const building = layers.find(({ id }) => id === "building-3d");
  if (building) addArchitecture(map, building);
  for (const layer of layers) {
    const { id, type, layout, paint } = layer;
    const color = (key, value) => map.setPaintProperty(id, key, value);
    const setLayout = (key, value) => map.setLayoutProperty(id, key, value);
    if (type === "background") color("background-color", "#f3eee7");
    if (type === "fill") {
      const fills = { water: ["interpolate", ["linear"], ["zoom"], 10, "#ffffff", 14, "#bbccd4"], park: "#d8d9d2", landcover_wood: "#b5bdb9", building: "#f9f5ef" };
      color("fill-color", fills[id] || "#e7e1d9");
      if (paint?.["fill-outline-color"]) color("fill-outline-color", "#bdb4aa");
      if (paint?.["fill-pattern"]) color("fill-pattern", null);
    }
    if (type === "line") {
      const edge = /casing|outline|boundary|waterway|rail/.test(id);
      color("line-color", edge ? "#b4b1ac" : "#fffdf9");
    }
    if (type === "symbol") {
      if (layout?.["icon-image"]) setLayout("icon-image", null);
      if (!layout?.["text-field"] || id.includes("shield")) {
        setLayout("visibility", "none");
        continue;
      }
      setLayout("text-overlap", "never");
      setLayout("text-ignore-placement", false);
      const road = id.startsWith("highway-name");
      setLayout("text-padding", road ? 10 : 5);
      if (road) setLayout("symbol-spacing", 430);
      const landmark = layer["source-layer"] === "poi" || id === "place-names" || id === "terminal-names";
      color("text-color", landmark ? "#305667" : "#4a5155");
      color("text-halo-color", "#ffffff");
      color("text-halo-width", landmark ? 2 : 1.5);
      if (landmark) {
        setLayout("text-font", ["Noto Sans Bold"]);
        setLayout("text-padding", ["step", ["zoom"], 16, 16, 9]);
        setLayout("text-max-width", 12);
        if (id === "poi_transit") {
          // Opposite platforms often carry the same stop name.
          setLayout("text-anchor", "center");
          setLayout("text-padding", 20);
        } else {
          setLayout("text-variable-anchor", id === "place-names"
            ? ["right", "left", "top", "bottom"] : ["top", "bottom", "right", "left"]);
          if (id !== "terminal-names") setLayout("text-radial-offset", id === "place-names" ? 1.1 : 0.5);
        }
        setLayout("text-offset", null);
        setLayout("text-letter-spacing", 0.01);
        setLayout("text-pitch-alignment", "viewport");
        setLayout("text-size", ["interpolate", ["linear"], ["zoom"], 8, 11, 14, 12, 17, 14, 19, 16]);

      }
    }
    if (type === "circle") color("circle-color", id === "place-dots" ? "#305667" : "#878787");
    if (layer === building) setLayout("visibility", "none");
  }
  map.setLight({ anchor: "viewport", position: [1.5, 220, 42], intensity: 0.52, color: "#ffffff" });
}

export function showArchitecture(map, visible) {
  const style = map.getStyle();
  if (!style) return;
  const layers = ["city-walls", "city-roofs", "city-shadow-contact", "city-shadow-near", "city-shadow-far"];
  for (const { id } of style.layers) {
    if (id.startsWith("model-base-")) layers.push(id);
  }
  for (const id of layers) {
    if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", visible ? "visible" : "none");
  }
}
