import { MercatorCoordinate } from "maplibre-gl";

// Planar symbol collision checks can't see the sides of tall buildings.
// Approximate their screen bounds at the current tilt and zoom.
function reserveTowers(map, box, reserveRect) {
  if (map.getZoom() < 16 || map.getPitch() < 15 || !map.getLayer("city-roofs")) return;
  const origin = MercatorCoordinate.fromLngLat(map.getCenter());
  const pixelsPerMeter = 512 * 2 ** map.getZoom() * origin.meterInMercatorCoordinateUnits();
  const rise = pixelsPerMeter * Math.sin(map.getPitch() * Math.PI / 180);
  const towers = map.queryRenderedFeatures({
    layers: ["city-roofs"],
    filter: [">=", ["get", "render_height"], 28],
  });
  for (const { geometry, properties } of towers) {
    const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
    for (const [outline] of polygons) {
      let left = box.width, right = 0, top = box.height, bottom = 0;
      for (const coord of outline) {
        const { x, y } = map.project(coord);
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y - properties.render_height * rise);
        bottom = Math.max(bottom, y);
      }
      left = Math.max(0, left);
      top = Math.max(0, top);
      const width = Math.min(box.width, right) - left;
      const height = Math.min(box.height, bottom) - top;
      if (width >= 20 && height >= 40) reserveRect(left, top, width, height);
    }
  }
}

// Transparent symbols share MapLibre's collision index with street and place
// names. Reserve the areas covered by the HTML controls, even after resizing.
export function reserveLabelSpace(map) {
  const container = map.getContainer();
  const controls = container.parentElement.querySelectorAll(
    ".vti-map-toolbar .vti-map-group, .vti-map-tools, .vti-panel-tools, .vti-map-legend, .maplibregl-ctrl-attrib",
  );
  const id = "label-clearance";
  const shapes = { control: [32, 32], horizontal: [128, 2], vertical: [2, 128] };
  for (const [name, [w, h]] of Object.entries(shapes)) {
    map.addImage(id + name, new ImageData(w, h));
  }
  map.addSource(id, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
  map.addLayer({
    id, type: "symbol", source: id,
    layout: {
      "icon-image": ["get", "sprite"],
      "icon-allow-overlap": true,
      "icon-ignore-placement": false,
      "icon-pitch-alignment": "viewport",
      "icon-padding": 3,
    },
  });

  function update() {
    const features = [];
    const box = container.getBoundingClientRect();
    function reserve(x, y, shape) {
      features.push({
        type: "Feature",
        properties: { sprite: id + shape },
        geometry: { type: "Point", coordinates: map.unproject([x, y]).toArray() },
      });
    }
    function reserveRect(left, top, width, height) {
      const cols = Math.ceil(width / 30);
      const rows = Math.ceil(height / 30);
      for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
          reserve(left + (i + 0.5) * width / cols, top + (j + 0.5) * height / rows, "control");
        }
      }
    }
    for (const control of controls) {
      const rect = control.getBoundingClientRect();
      reserveRect(rect.left - box.left, rect.top - box.top, rect.width, rect.height);
    }
    reserveTowers(map, box, reserveRect);
    for (let x = 0; x < box.width + 60; x += 110) {
      reserve(x, 1, "horizontal");
      reserve(x, box.height - 1, "horizontal");
    }
    for (let y = 0; y < box.height + 60; y += 110) {
      reserve(1, y, "vertical");
      reserve(box.width - 1, y, "vertical");
    }
    map.getSource(id)?.setData({ type: "FeatureCollection", features });
  }

  map.on("moveend", update);
  // Recheck once the incoming building tiles have actually been painted.
  const buildingSource = map.getLayer("city-roofs")?.source;
  map.on("sourcedata", (event) => {
    if (event.tile && event.sourceId === buildingSource && event.isSourceLoaded && !map.isMoving()) {
      map.once("render", update);
    }
  });
  const observer = new ResizeObserver(update);
  controls.forEach((control) => observer.observe(control));
  map.once("remove", () => observer.disconnect());
  update();
}
