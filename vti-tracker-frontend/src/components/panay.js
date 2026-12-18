import { addRelief } from "./relief";
import { LngLat } from "maplibre-gl";

import offshore from "../data/panay-coast.json";

// The same buffered mainland outline clips the tiles, filters labels
// and constrains panning. A narrow buffer keeps the vector shoreline visible.
export function isolatePanay(map) {
  const layers = map.getStyle().layers;
  map.addSource("outside-panay", {
    type: "geojson",
    data: {
      type: "Polygon",
      coordinates: [
        [[90, -20], [155, -20], [155, 42], [90, 42], [90, -20]],
        offshore,
      ],
    },
  });
  map.addLayer({
    id: "outside-panay",
    source: "outside-panay",
    type: "fill",
    paint: { "fill-color": "#ffffff", "fill-antialias": false },
  });

  addRelief(map);

  // Keep coastal names readable across the mask edge. Use the feature's
  // location to decide which labels belong on the map.
  const inside = ["within", { type: "Polygon", coordinates: [offshore] }];
  for (const layer of layers) {
    if (layer.type !== "symbol" || layer.layout?.visibility === "none") continue;
    if (layer.source !== "panay-places") {
      const filters = ["all", inside];
      if (layer.filter) filters.push(layer.filter);
      // Some small islets have label points inside the coastal buffer.
      if (layer["source-layer"] === "place") {
        filters.push(["any",
          ["!=", ["get", "class"], "island"],
          ["in", ["get", "name"], ["literal", ["Panay", "Panay Island"]]],
        ]);
      }
      map.setFilter(layer.id, filters);
    }
    map.moveLayer(layer.id);
  }
}

// Clamp a drag to the nearest segment instead of letting the camera get
// stranded in the masked corners of a rectangular bounding box.
function limitCenter(point) {
  const { lng, lat } = point;
  let inside = false;
  let distance = Infinity;
  let closest;
  for (let i = 1; i < offshore.length; i++) {
    const [x, y] = offshore[i - 1];
    const [endX, endY] = offshore[i];
    const dx = endX - x;
    const dy = endY - y;
    if ((y > lat) !== (endY > lat) && lng < x + dx * (lat - y) / dy) inside = !inside;
    const t = Math.max(0, Math.min(1, ((lng - x) * dx + (lat - y) * dy) / (dx * dx + dy * dy)));
    const nearestX = x + t * dx;
    const nearestY = y + t * dy;
    const d = (nearestX - lng) ** 2 + (nearestY - lat) ** 2;
    if (d < distance) {
      distance = d;
      closest = new LngLat(nearestX, nearestY);
    }
  }
  return inside ? point : closest;
}

function overviewCamera(map, threeD) {
  const { clientWidth: width, clientHeight: height } = map.getContainer();
  if (!width || !height) return null;

  // Compact screens put the map tools in a second row above the island.
  const compact = width <= 560;
  const side = compact ? 16 : 62;
  // Leave room for Caticlan's label below the reset button and keep
  // Iloilo clear of the two-row place filters on phones.
  const top = compact ? 118 : width < 840 ? 68 : 55;
  const bottom = compact ? 94 : 46;
  const availableWidth = width - 2 * side;
  const availableHeight = height - top - bottom;
  if (availableWidth <= 0 || availableHeight <= 0) return null;

  // Choose a shallower tilt on portrait screens, and let the island
  // occupy more of the width on landscape screens.
  const bounds = [[121.83, 10.4], [123.17, 11.95]];
  const aspect = 0.85; // Width / height of Panay in Mercator coordinates.
  const ratio = aspect * availableHeight / availableWidth;
  const pitch = threeD ? Math.min(55, Math.max(31, Math.acos(Math.min(1, ratio)) * 180 / Math.PI)) : 0;

  // cameraForBounds fits a flat map. Project both vertical margins back
  // onto the ground plane to account for perspective and the tilted camera.
  const angle = pitch * Math.PI / 180;
  const half = height / 2;
  const distance = half / Math.tan(map.getVerticalFieldOfView() * Math.PI / 360);
  const ground = (y) => y / (Math.cos(angle) + y * Math.sin(angle) / distance);
  const camera = map.cameraForBounds(bounds, {
    padding: {
      left: side, right: side,
      top: half + ground(top - half),
      bottom: half - ground(half - bottom),
    },
  });
  return camera && { ...camera, bearing: 0, pitch };
}

export function fitPanay(map, { threeD = map.getPitch() > 0, reset = false, animate = false } = {}) {
  const atOverview = map.getZoom() <= map.getMinZoom() + 0.01;
  const view = overviewCamera(map, threeD);
  if (!view) return;
  map.setTransformConstrain((point, zoom) => ({
    center: zoom <= view.zoom ? view.center : limitCenter(point),
    zoom: Math.min(19, Math.max(view.zoom, zoom)),
  }));
  map.setMinZoom(view.zoom);
  if (reset || atOverview || map.getZoom() <= view.zoom) {
    if (animate) map.easeTo({ ...view, duration: 500 });
    else map.jumpTo(view);
  } else if (animate) {
    map.easeTo({ pitch: threeD ? 42 : 0, bearing: 0, duration: 500 });
  }
}
