import { terminalSites } from "./terminals";
import places from "../data/panay.json";

const town = ["match", ["get", "type"], ["town", "city"], true, false];
const POI_MIN_ZOOM = { poi_r1: 13, poi_r7: 16, poi_r20: 18 };
const ROAD_MIN_ZOOM = { "highway-name-major": 11, "highway-name-minor": 13, "highway-name-path": 15 };

export function addPlaceLabels(map) {
  const names = ["coalesce", ["get", "name"], ["get", "name:en"], ["get", "name_en"]];
  const localNames = [...new Set(places.filter((place) => ["school", "landmark", "terminal", "stop"].includes(place.type))
    .flatMap((place) => [place.name, ...(place.tileNames || [])]))];

  for (const layer of map.getStyle().layers) {
    const { id } = layer;
    const source = layer["source-layer"];
    if (!layer.layout?.["text-field"] || id.includes("shield")) continue;
    // The local extract has every town at island zoom, before the vector
    // tile feed starts supplying smaller settlements.
    if (["label_city", "label_city_capital", "label_town"].includes(id)) {
      map.setLayoutProperty(id, "visibility", "none");
      continue;
    }
    if (id === "label_other") map.setLayerZoomRange(id, 9, 17);
    if (source === "poi") {
      const filters = ["all", ["!", ["in", names, ["literal", localNames]]]];
      // Only the Passi branch has a custom label. Other CityMall branches
      // share the short name in the tile feed.
      filters.push(["any", ["!=", names, "CityMall"], ["!", ["within", {
        type: "Polygon", coordinates: [[[122.6416,11.1016],[122.6425,11.1016],[122.6425,11.1025],
          [122.6416,11.1025],[122.6416,11.1016]]],
      }]]]);
      // The police post inside the northbound parcel is tagged with the
      // generic station name. Suppress that duplicate only on this site.
      filters.push(["any", ["!=", names, "Ceres Bus Terminal"],
        ["!", ["within", { type: "Polygon", coordinates: [[
          [122.57054, 10.75411], [122.57179, 10.75314], [122.57279, 10.75459],
          [122.57155, 10.75555], [122.57054, 10.75411],
        ]] }]]]);
      if (layer.filter) filters.push(layer.filter);
      if (id.startsWith("poi_r")) {
        filters.push(["match", ["get", "class"], ["airport", "bus", "rail"], false, true]);
      }
      map.setFilter(id, filters);
    }
    const minZoom = POI_MIN_ZOOM[id] || ROAD_MIN_ZOOM[id];
    if (minZoom) map.setLayerZoomRange(id, minZoom, layer.maxzoom ?? 24);
    if (!["place", "poi", "transportation_name", "water_name"].includes(source)) continue;
    map.setLayoutProperty(id, "text-field", names);
    if (source === "transportation_name") {
      map.setLayoutProperty(id, "text-pitch-alignment", ["step", ["zoom"], "viewport", 17, "map"]);
      map.setLayoutProperty(id, "text-size", ["interpolate", ["linear"], ["zoom"], 13, 11, 17, 14, 19, 18]);
    }
  }

  map.addSource("panay-places", {
    type: "geojson",
    data: {
      type: "FeatureCollection",
      features: places.map(({ coords, id, name, type, rank }) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: coords },
        properties: { id, type, name, rank, modeled: Boolean(terminalSites[id]) },
      })),
    },
  });
  map.addLayer({
    id: "place-dots", type: "circle", source: "panay-places",
    paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 8, 3, 13, 5],
      "circle-color": "#005237",
      "circle-stroke-color": "#ffffff",
      "circle-stroke-width": 1.5,
    },
  });

  function addNames(id, isTown) {
    map.addLayer({
      id, type: "symbol", source: "panay-places",
      filter: isTown ? town : ["!", town],
      layout: {
        "text-field": ["get", "name"],
        "text-font": ["Noto Sans Bold"],
        "text-size": ["interpolate", ["linear"], ["zoom"],
          7, ["case", ["<", ["get", "rank"], 5], 13, 11],
          10, ["case", ["<", ["get", "rank"], 5], 16, 13], 15, 15],
        "text-max-width": 12,
        "text-variable-anchor": ["top", "bottom", "left", "right", "top-left", "top-right", "bottom-left", "bottom-right"],
        "text-radial-offset": isTown ? 0.45 : 0.9,
        "text-padding": 5,
        "text-pitch-alignment": "viewport",
        "symbol-sort-key": ["get", "rank"],
      },
      paint: {
        "text-color": isTown ? "#273d35" : "#005237",
        "text-halo-color": "#ffffff",
        "text-halo-width": 1.8,
      },
    });
  }
  addNames("place-names", false);
  addNames("municipal-names", true);
  map.setFilter("municipal-names", ["all", town, ["any", ["<", ["get", "rank"], 21], [">=", ["zoom"], 9]]]);
  addNames("terminal-names", false);
  map.setLayerZoomRange("terminal-names", 9, 24);
  map.setFilter("terminal-names", ["==", ["get", "modeled"], true]);
  const largeHall = ["match", ["get", "id"], ["w551200994", "w300751390", "w326235191"], true, false];
  map.setLayoutProperty("terminal-names", "text-radial-offset",
    ["interpolate", ["exponential", 2], ["zoom"], 10, 0.95, 16, 1.1,
      18, ["case", largeHall, 8.2, 2.5], 19, ["case", largeHall, 11, 4.7]]);

  // Only terminal markers open a detailed view. Other names are passive labels.
  map.on("click", ["place-dots", "place-names", "terminal-names"], ({ features, point }) => {
    // Text can extend across a neighbouring marker, especially on the coast.
    // Prefer a direct marker hit, then the topmost terminal label.
    const hits = features.filter((item) => item.properties.type === "terminal");
    const distance = (item) => map.project(item.geometry.coordinates).dist(point);
    const feature = hits.filter((item) => item.layer.id === "place-dots")
      .sort((a, b) => distance(a) - distance(b))[0] || hits[0];
    if (!feature) return;
    const site = terminalSites[feature.properties.id];
    const tilted = map.getPitch() > 0;
    map.flyTo({
      center: feature.geometry.coordinates,
      zoom: site?.zoom ?? 17.6,
      pitch: tilted ? 56 : 0,
      bearing: tilted ? site?.bearing ?? -22 : 0,
      duration: 950,
    });
  });
}

export function showPlaces(map, activeLayers) {
  const visible = Object.keys(activeLayers).filter((type) => activeLayers[type]);
  const enabled = ["in", ["get", "type"], ["literal", [...visible, "landmark"]]];
  const detail = ["match", ["get", "type"], "terminal", 10, "stop", 13, "school", 13, "river", 10, 14];
  const modeled = ["==", ["get", "modeled"], true];
  map.setLayoutProperty("terminal-names", "visibility", activeLayers.terminal ? "visible" : "none");
  map.setFilter("place-dots", ["all", enabled, ["any", modeled, [">=", ["zoom"], detail]]]);
  map.setFilter("place-names", ["all", enabled, ["!", modeled], [">=", ["zoom"], detail]]);
}
