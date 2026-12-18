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
  paint("#fafafa", 0, 0, 128, 128);
  for (const y of [0, 64]) {
    paint("#696969", 0, y, 128, 3);
    paint("#d5d5d5", 0, y + 3, 128, 6);
    for (let bay = 0; bay < bays; bay++) {
      const x = bay * step + inset;
      const value = 140 + ((bay * 29 + y) % 49);
      const reflection = ctx.createLinearGradient(x, y + 9, x + 12, y + 53);
      reflection.addColorStop(0, "#494949");
      reflection.addColorStop(0.58, `rgb(${value} ${value} ${value})`);
      reflection.addColorStop(0.59, "#959595");
      reflection.addColorStop(1, "#737373");
      paint("#444", x - 1, y + 9, glass + 2, 46);
      paint(reflection, x + 2, y + 12, glass - 3, 41);
      paint("#cfcfcf", x + glass / 2, y + 12, 2, 41);
      paint("#666", x, y + 24, glass, 2);
      paint("#aaa", x - inset, y + 55, step, 4);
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
  for (const [id, offset, opacity] of [["contact", 3, 0.2], ["near", 9, 0.14], ["far", 17, 0.08]]) {
    map.addLayer({
      ...footprint, id: "city-shadow-" + id, type: "fill",
      paint: {
        "fill-color": "#171717",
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
      "fill-extrusion-color": ["step", height, "#e2e2e2", 6, "#f2f2f2", 12, "#ffffff"],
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
    if (type === "background") color("background-color", "#ebebeb");
    if (type === "fill") {
      const fills = { water: "#929292", park: "#cdcdcd", landcover_wood: "#c3c3c3", building: "#fafafa" };
      color("fill-color", fills[id] || "#dedede");
      if (paint?.["fill-outline-color"]) color("fill-outline-color", "#a2a2a2");
      if (paint?.["fill-pattern"]) color("fill-pattern", null);
    }
    if (type === "line") {
      const edge = /casing|outline|boundary|waterway|rail/.test(id);
      color("line-color", edge ? "#969696" : "#ffffff");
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
      const landmark = layer["source-layer"] === "poi" || id === "place-names";
      color("text-color", landmark ? "#005237" : "#424242");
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
          setLayout("text-variable-anchor", ["top", "bottom", "right", "left"]);
          setLayout("text-radial-offset", id === "place-names" ? 1.1 : 0.5);
        }
        setLayout("text-offset", null);
        setLayout("text-letter-spacing", 0.01);
        setLayout("text-pitch-alignment", "viewport");
        setLayout("text-size", ["interpolate", ["linear"], ["zoom"], 8, 11, 14, 12, 17, 14, 19, 16]);
        if (id === "place-names") setLayout("text-transform", "uppercase");
      }
    }
    if (type === "circle") color("circle-color", id === "place-dots" ? "#005237" : "#878787");
    if (layer === building) setLayout("visibility", "none");
  }
  map.setLight({ anchor: "viewport", position: [1.5, 220, 42], intensity: 0.52, color: "#ffffff" });
}
