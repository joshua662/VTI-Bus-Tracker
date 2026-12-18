import { LngLat } from "maplibre-gl";

// Longitude, latitude. Follow the water between islands, leaving the actual
// coastline to the vector tiles. The narrow gaps are at Caticlan and Iloilo.
const offshore = [
  [121.81, 11.73], [121.85, 11.92], [121.92, 11.928],
  [121.946, 11.938], [121.95, 11.941], [121.957, 11.941],
  [121.961, 11.938], [121.975, 11.938],
  [122.4, 11.835], [122.77, 11.63], [123.17, 11.615],
  // Follow the channels east of Carles and Estancia, west of Binuluangan.
  [123.174, 11.551], [123.154, 11.501], [123.151, 11.493],
  [123.155, 11.489], [123.174, 11.487], [123.168, 11.477],
  [123.168, 11.467], [123.163, 11.465], [123.162, 11.448],
  [123.152, 11.42], [123.16, 11.391], [123.158, 11.351],
  // Keep the Concepcion shore clear of the offshore islands.
  [123.133, 11.31], [123.114, 11.265], [123.114, 11.223],
  [123.118, 11.213], [123.121, 11.201], [123.139, 11.176],
  [123.139, 11.166], [123.102, 11.151], [123.092, 11.14],
  [123.045, 11.14], [123.032, 11.116], [122.97, 10.98],
  [122.81, 10.9], [122.78, 10.74], [122.71, 10.735],
  [122.664, 10.762], [122.62, 10.755], [122.604, 10.725],
  [122.602, 10.69], [122.59, 10.68], [122.53, 10.668],
  [122.43, 10.58], [122.17, 10.5], [121.98, 10.36],
  [121.86, 10.395], [121.89, 10.72], [122, 11.03],
  [121.99, 11.29], [122.023, 11.56], [122.025, 11.705],
  [121.81, 11.73],
];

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
    paint: { "fill-color": "#929292", "fill-antialias": false },
  });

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
  const bottom = compact ? 88 : 22;
  const availableWidth = width - 2 * side;
  const availableHeight = height - top - bottom;
  if (availableWidth <= 0 || availableHeight <= 0) return null;

  // Choose a shallower tilt on portrait screens, and let the island
  // occupy more of the width on landscape screens.
  const bounds = [[121.83, 10.4], [123.17, 11.95]];
  const aspect = 0.85; // Width / height of Panay in Mercator coordinates.
  const ratio = aspect * availableHeight / availableWidth;
  const pitch = threeD ? Math.min(55, Math.max(14, Math.acos(Math.min(1, ratio)) * 180 / Math.PI)) : 0;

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
