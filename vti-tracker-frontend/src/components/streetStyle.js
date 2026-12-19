// Use the same widths in metres to draw the roads and position trees and lamps.
export const roadWidths = {
  motorway: 16, trunk: 13, primary: 11, secondary: 9, tertiary: 8, minor: 6,
  service: 3.8, track: 3.2, path: 1.7, pedestrian: 3,
};

export const rampWidth = 4.5;
export const streetClasses = ["motorway", "trunk", "primary", "secondary", "tertiary", "minor"];
const ramp = ["==", ["get", "ramp"], 1];
const metres = ["case", ramp, rampWidth, ["match", ["get", "class"], ...Object.entries(roadWidths).flat(), 4]];

// Panay is close to 11° N. At zoom 19 a metre spans about 6.82 CSS pixels.
function scaled(width, original) {
  // Keep the small-scale road hierarchy, including the later appearance of driveways.
  const stops = [];
  if (original?.[0] === "interpolate") {
    for (let i = 3; i < original.length && original[i] < 16; i += 2) {
      stops.push(original[i], original[i + 1]);
    }
  }
  return ["interpolate", ["exponential", 2], ["zoom"], ...stops,
    16, ["*", 6.82 / 8, width], 19, ["*", 6.82, width]];
}

export function lineColors(id) {
  if (id.startsWith("waterway")) return ["#6da1b5", "#16354c"];
  if (id === "park_outline") return ["#a1b77a", "#34504c"];
  if (/rail|boundary|outline/.test(id)) return ["#b7b8b4", "#344a60"];
  if (id.endsWith("path_pedestrian")) return ["#fffdf2", "#687783"];
  if (id.includes("casing")) return ["#777b80", "#253848"];
  if (id === "city-sidewalks") return ["#fffdf7", "#56616b"];
  if (id === "city-curbs") return ["#eeeee9", "#929fa9"];
  if (id === "city-lanes") return ["#fffef8", "#c8d0d6"];
  const surface = id.includes("service_track") ? "#bec0c1" : "#93969c";
  return [["interpolate", ["linear"], ["zoom"], 13, "#fffdf9", 16, surface], "#455568"];
}

export function styleStreets(map, layers) {
  const roads = layers.filter(layer => layer.type === "line" &&
    layer["source-layer"] === "transportation" && !layer.id.includes("rail"));
  for (const { id, paint } of roads) {
    const border = id.includes("service_track") ? 0.4 : 0.9;
    const width = id.endsWith("_casing") ? ["+", metres, border] : metres;
    map.setPaintProperty(id, "line-width", scaled(width, paint?.["line-width"]));
    if (id === "road_path_pedestrian") map.setPaintProperty(id, "line-dasharray", null);
  }

  const ground = roads.filter(layer => layer.id.startsWith("road_"));
  const firstSurface = ground.find(layer => !layer.id.endsWith("_casing"));
  if (!firstSurface) return;
  const base = {
    source: firstSurface.source, "source-layer": "transportation", type: "line", minzoom: 16,
    layout: { "line-join": "round", "line-cap": "round" },
    filter: ["all", ["==", ["geometry-type"], "LineString"],
      ["!", ["in", ["get", "brunnel"], ["literal", ["bridge", "tunnel"]]]],
      ["!", ramp], ["in", ["get", "class"], ["literal", streetClasses]]],
  };
  const opacity = ["interpolate", ["linear"], ["zoom"], 16, 0, 17.3, 1];
  function add(id, width, before, paint = {}) {
    map.addLayer({
      ...base, id,
      paint: { "line-color": lineColors(id)[0], "line-width": scaled(width), "line-opacity": opacity, ...paint },
    }, before);
  }
  add("city-sidewalks", ["+", metres, 4.4], ground[0].id);
  add("city-curbs", ["+", metres, 0.48], firstSurface.id);
  const aboveRoads = layers[layers.indexOf(ground.at(-1)) + 1];
  add("city-lanes", 0.18, aboveRoads?.id, {
    "line-dasharray": [14, 19],
    "line-opacity": ["interpolate", ["linear"], ["zoom"], 16, 0, 18, ["case", ["==", ["get", "class"], "minor"], 0.52, 0.92]],
  });
}
