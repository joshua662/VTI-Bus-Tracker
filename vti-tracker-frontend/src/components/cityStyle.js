import { roofLayer } from "./roofLayer";
import { lineColors, styleStreets } from "./streetStyle";

// Two storeys per tile. Painted plaster on low buildings, recessed bays
// on mid-rise buildings, and continuous glazing on tall towers.
function facadePattern(kind, lit) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const paint = (color, x, y, w, h) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  const bays = kind === "low" ? 2 : kind === "mid" ? 3 : 4;
  const step = 128 / bays;
  const inset = kind === "tower" ? 2 : kind === "low" ? 16 : 8;
  const glass = step - 2 * inset;
  paint("#dfded3", 0, 0, 128, 128);
  if (kind === "mid") {
    for (let row = 0; row < 16; row++) {
      paint("#c7c4b9", 0, row * 8, 128, 1);
      for (let x = row % 2 * 16; x < 128; x += 32) paint("#bcbdb4", x, row * 8, 1, 8);
    }
  }
  for (const y of [0, 64]) {
    if (kind === "low") paint(y ? "#e5d9c6" : "#f6f0df", 0, y, 128, 64);
    if (kind === "tower") paint("#607986", 0, y, 128, 64);
    paint("#857e76", 0, y, 128, 3);
    paint("#e3dad0", 0, y + 3, 128, 6);
    for (let bay = 0; bay < bays; bay++) {
      const x = bay * step + inset;
      if (lit) {
        // Stagger occupied bays between floors and keep the frames dark.
        const occupied = (bay + y / 64 + bays) % 3 !== 0;
        const pane = ctx.createLinearGradient(x, y + 10, x, y + 54);
        pane.addColorStop(0, occupied ? "#ffb959" : "#34455d");
        pane.addColorStop(.45, occupied ? "#fff4ba" : "#202e44");
        pane.addColorStop(1, occupied ? "#ffcc77" : "#152438");
        paint("#253247", x - inset, y, step, 64);
        paint("#101e30", x - 1, y + 9, glass + 2, 46);
        paint(pane, x + 2, y + 12, glass - 3, 41);
        paint("#475061", x + glass / 2, y + 12, 2, 41);
        paint("#394559", x, y + 24, glass, 2);
        paint("#405063", x - inset, y + 56, step, 3);
        continue;
      }
      const value = 86 + ((bay * 29 + y) % 42);
      const reflection = ctx.createLinearGradient(x, y + 9, x + 12, y + 53);
      reflection.addColorStop(0, kind === "tower" ? "#bcd9de" : "#263541");
      reflection.addColorStop(0.58, `rgb(${value - 14} ${value} ${value + 12})`);
      reflection.addColorStop(0.59, "#92a6ac");
      reflection.addColorStop(1, "#455966");
      if (kind === "low") {
        paint("#b4a795", x - 4, y + 15, glass + 8, 33);
        paint("#fdfaf1", x - 3, y + 14, glass + 6, 32);
        paint("#34434b", x, y + 16, glass, 28);
        paint(reflection, x + 2, y + 18, glass - 4, 24);
        paint("#35424b", x + glass / 2 - 1, y + 18, 2, 24);
        paint("#c6bba6", x - 6, y + 46, glass + 12, 3);
        paint("#fffdf5", x - 6, y + 44, glass + 12, 2);
        paint("#b2a998", x - inset, y + 59, step, 5);
        continue;
      }
      if (kind === "mid") {
        paint("#c2bdae", x - inset, y + 8, 3, 47);
        paint("#fffdf3", x - inset + 4, y + 8, 3, 47);
        paint("#b2ae9f", x - 3, y + 8, glass + 6, 49);
      }
      paint("#313638", x - 1, y + 9, glass + 2, 46);
      paint(reflection, x + 2, y + 12, glass - 3, 41);
      paint("#34424a", x + glass / 2 - 1, y + 12, 2, 41);
      paint("#394650", x, y + 27, glass, 2);
      paint("rgba(23,31,41,.34)", x + 1, y + 12, 4, 41);
      paint("#fdfbf3", x - 3, y + 53, glass + 6, 2);
      paint("#b6b1aa", x - inset, y + 55, step, 4);
      paint("#fff", x - inset, y + 58, step, 5);
    }
  }
  return ctx.getImageData(0, 0, 128, 128);
}

// Small variations in the concrete and joints catch light on the broad,
// irregular roofs where there is no measured roof plan.
function terracePattern() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#a8aeb5";
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 32) {
    for (let x = 0; x < 128; x += 64) {
      ctx.fillStyle = (x / 64 + y / 32) % 3 === 0 ? "#bdc4ca" : "#c5cbd1";
      ctx.fillRect(x + 1, y + 1, 63, 31);
    }
  }
  const image = ctx.getImageData(0, 0, 128, 128);
  let seed = 2026;
  for (let i = 0; i < image.data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const grain = 24 * (seed / 4294967296 - .5);
    for (let channel = 0; channel < 3; channel++) image.data[i + channel] += grain;
  }
  return image;
}

export function lightWindows(map, lit) {
  if (!map.getLayer("city-walls")) return;
  for (const kind of ["low", "mid", "tower"]) {
    map.updateImage("city-" + kind, facadePattern(kind, lit));
  }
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
    map.addImage("city-" + kind, facadePattern(kind), { pixelRatio: kind === "low" ? 4 : 3.6 });
  }
  map.addImage("city-terrace", terracePattern(), { pixelRatio: 2 });
  // Overlapping silhouettes keep the darkest shade close to the foundation.
  for (const [id, offset, opacity] of [["contact", 3, 0.22], ["near", 8, 0.17], ["far", 16, 0.21]]) {
    map.addLayer({
      ...footprint, id: "city-shadow-" + id, type: "fill",
      paint: {
        "fill-color": "#242c43",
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
      "fill-extrusion-pattern": "city-terrace",
    },
  }, building.id);
  map.addLayer(roofLayer(building), building.id);
}

export function applyCityStyle(map) {
  const layers = map.getStyle().layers;
  const building = layers.find(({ id }) => id === "building-3d");
  if (building) addArchitecture(map, building);
  styleStreets(map, layers);
  const land = layers.find(layer => layer["source-layer"] === "landuse");
  if (land) {
    map.addLayer({
      id: "city-station-grounds", type: "fill", source: land.source, "source-layer": "landuse",
      minzoom: 14, filter: ["==", ["get", "class"], "bus_station"],
      paint: { "fill-color": "#d9dbd9", "fill-outline-color": "#bec1bb" },
    }, land.id);
  }
  const fills = {
    water: ["interpolate", ["linear"], ["zoom"], 10, "#ffffff", 14, "#6a9caf"],
    park: "#b7cc79", landcover_grass: "#bacc7c", landcover_wood: "#799953",
    landcover_wetland: "#9dbc9c", landcover_sand: "#eee3c9",
    landuse_pitch: "#abbe78", landuse_cemetery: "#c4d399", landuse_school: "#e4e5cf",
    road_area_pattern: "#e2e2de", building: "#d1d2ce",
  };
  for (const layer of layers) {
    const { id, type, layout, paint } = layer;
    const color = (key, value) => map.setPaintProperty(id, key, value);
    const setLayout = (key, value) => map.setLayoutProperty(id, key, value);
    if (type === "background") color("background-color", "#eeeee9");
    if (type === "fill") {
      color("fill-color", fills[id] || "#e3e4df");
      if (id === "landcover_grass" || id === "landcover_wood") color("fill-opacity", 0.88);
      if (paint?.["fill-outline-color"]) color("fill-outline-color", id === "park" ? "#a1b77a" : "#b9bbb9");
      if (paint?.["fill-pattern"]) color("fill-pattern", null);
    }
    if (type === "line") color("line-color", lineColors(id)[0]);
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
      color("text-color", landmark ? "#264354" : "#34393e");
      color("text-halo-color", "#ffffff");
      color("text-halo-width", landmark ? 1.8 : 1.5);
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
          if (id === "place-names") {
            setLayout("text-radial-offset", ["interpolate", ["exponential", 2], ["zoom"], 16, 1.1,
              19, ["match", ["get", "id"], "n3051278479", 8, "w492705205", 5,
                ["case", ["==", ["get", "type"], "stop"], 2.1, 1.1]]]);
          } else if (id !== "terminal-names") setLayout("text-radial-offset", .5);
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
  // The base style normally hands off from footprints to extrusions at zoom 14.
  if (map.getLayer("building")) map.setLayerZoomRange("building", 13, visible ? 14 : 24);
  const layers = ["city-walls", "city-roofs", "city-shadow-contact", "city-shadow-near", "city-shadow-far"];
  for (const { id } of style.layers) {
    if (id.startsWith("model-base-")) layers.push(id);
  }
  for (const id of layers) {
    if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", visible ? "visible" : "none");
  }
}
