import { downloadMap } from "./downloadMap";
import { reserveLabelSpace } from "./labelClearance";
import { applyCityStyle } from "./cityStyle";
import { fitPanay, isolatePanay } from "./panay";
import { useEffect, useMemo, useRef, useState } from "react";
import ceresCoach from "../assets/ceres-coach.svg";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

const PANAY_POIS = [
  // Terminals (each city / province)
  {
    type: "terminal",
    name: "Iloilo City Tagbak / Ceres Terminal",
    province: "Iloilo",
    coords: [10.7545, 122.5872],
  },
  {
    type: "terminal",
    name: "Ungka ITGSI Terminal (Pavia)",
    province: "Iloilo",
    coords: [10.7748, 122.5432],
  },
  {
    type: "terminal",
    name: "Passi City Integrated Terminal",
    province: "Iloilo",
    coords: [11.1088, 122.6422],
  },
  {
    type: "terminal",
    name: "Roxas City Integrated Terminal",
    province: "Capiz",
    coords: [11.5853, 122.7511],
  },
  {
    type: "terminal",
    name: "Kalibo Transport Terminal",
    province: "Aklan",
    coords: [11.7061, 122.3649],
  },
  {
    type: "terminal",
    name: "Caticlan Jetty Port Terminal",
    province: "Aklan",
    coords: [11.9308, 121.9531],
  },
  {
    type: "terminal",
    name: "San Jose de Buenavista Terminal",
    province: "Antique",
    coords: [10.745, 121.941],
  },

  // Bus Stops
  {
    type: "stop",
    name: "Pototan Public Bus Stop",
    province: "Iloilo",
    coords: [10.945, 122.635],
  },
  {
    type: "stop",
    name: "Dumarao Highway Bus Stop",
    province: "Capiz",
    coords: [11.265, 122.688],
  },
  {
    type: "stop",
    name: "Dao Public Market Stop",
    province: "Capiz",
    coords: [11.3917, 122.685],
  },
  {
    type: "stop",
    name: "Ivisan Stopover",
    province: "Capiz",
    coords: [11.5225, 122.6889],
  },
  {
    type: "stop",
    name: "Ibajay Town Plaza Stop",
    province: "Aklan",
    coords: [11.8219, 122.1636],
  },
  {
    type: "stop",
    name: "Patnongon Coastal Stop",
    province: "Antique",
    coords: [10.913, 121.994],
  },

  // School Zones
  {
    type: "school",
    name: "UP Visayas / WVSU School Zone",
    province: "Iloilo City",
    coords: [10.7138, 122.5625],
  },
  {
    type: "school",
    name: "Central Philippine University (CPU)",
    province: "Iloilo City",
    coords: [10.7308, 122.5488],
  },
  {
    type: "school",
    name: "Capiz State University (CapSU)",
    province: "Roxas City",
    coords: [11.5806, 122.7548],
  },
  {
    type: "school",
    name: "Aklan State University (ASU)",
    province: "Banga, Aklan",
    coords: [11.6368, 122.3335],
  },
  {
    type: "school",
    name: "University of Antique (UA)",
    province: "Sibalom, Antique",
    coords: [10.7885, 122.0155],
  },

  // Major Rivers
  {
    type: "river",
    name: "Iloilo River",
    province: "Iloilo City",
    coords: [10.7015, 122.556],
  },
  {
    type: "river",
    name: "Jalaur River",
    province: "Iloilo",
    coords: [10.985, 122.675],
  },
  {
    type: "river",
    name: "Panay River",
    province: "Capiz",
    coords: [11.495, 122.735],
  },
  {
    type: "river",
    name: "Aklan River",
    province: "Aklan",
    coords: [11.685, 122.355],
  },
  {
    type: "river",
    name: "Sibalom River",
    province: "Antique",
    coords: [10.795, 121.995],
  },
];

// fitPanay sets the final position from the available screen space before paint.
const ISLAND_VIEW = { center: [122.5, 11.17], zoom: 7, pitch: 45, bearing: 0 };
const STREET_PITCH = 56;

// Telemetry uses latitude first, while GeoJSON uses longitude first.
const lngLat = ([lat, lng]) => [lng, lat];
const hdRatio = () => Math.min(3, Math.max(2, window.devicePixelRatio));

function addPlaceLabels(map) {
  // Reveal local details sooner.
  const earlierLabels = {
    poi_r1: 13,
    poi_r7: 16,
    poi_r20: 18,
    "highway-name-major": 11,
    "highway-name-minor": 13,
    "highway-name-path": 15,
  };
  for (const layer of map.getStyle().layers) {
    if (!layer.layout?.["text-field"]) continue;
    if (layer.id.startsWith("poi_r") && layer.filter) {
      // The dedicated transit layer already labels these features.
      map.setFilter(layer.id, ["all", layer.filter,
        ["match", ["get", "class"], ["airport", "bus", "rail"], false, true]]);
    }
    const minZoom = earlierLabels[layer.id];
    if (minZoom) map.setLayerZoomRange(layer.id, minZoom, layer.maxzoom ?? 24);
    const source = layer["source-layer"];
    if (!["place", "poi", "transportation_name"].includes(source)) continue;
    if (layer.id.includes("shield")) continue;
    map.setLayoutProperty(layer.id, "text-field", ["coalesce", ["get", "name"], ["get", "name_en"]]);
    map.setPaintProperty(layer.id, "text-halo-color", "#ffffff");
    map.setPaintProperty(layer.id, "text-halo-width", 1.5);
    if (source === "transportation_name") {
      map.setLayoutProperty(layer.id, "text-pitch-alignment", "viewport");
      map.setLayoutProperty(layer.id, "text-size", ["interpolate", ["linear"], ["zoom"], 13, 11, 17, 13, 19, 15]);
    }
  }

  map.addSource("panay-places", {
    type: "geojson",
    data: {
      type: "FeatureCollection",
      features: PANAY_POIS.map(({ coords, type, name, province }) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: lngLat(coords) },
        properties: { type, name, province },
      })),
    },
  });
  map.addLayer({
    id: "place-dots",
    type: "circle",
    source: "panay-places",
    paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 8, 3, 13, 6],
      "circle-color": "#005237",
      "circle-stroke-color": "#ffffff",
      "circle-stroke-width": 2,
    },
  }, map.getLayer("label_town") ? "label_town" : undefined);
  map.addLayer({
    id: "place-names",
    minzoom: 8,
    type: "symbol",
    source: "panay-places",
    layout: {
      "text-field": ["get", "name"],
      "text-font": ["Noto Sans Bold"],
      "text-size": ["interpolate", ["linear"], ["zoom"], 8, 11, 15, 14],
      "text-max-width": 13,
      "text-variable-anchor": ["top", "bottom", "left", "right"],
      "text-radial-offset": 1.05,
      "text-padding": 4,
      "text-pitch-alignment": "viewport",
      "symbol-sort-key": ["match", ["get", "type"], "terminal", 0, "stop", 1, 2],
    },
    paint: {
      "text-color": "#005237",
      "text-halo-color": "#ffffff",
      "text-halo-width": 2,
    },
  }, map.getLayer("label_town") ? "label_town" : undefined);
  const popup = new maplibregl.Popup({ offset: 10, className: "text-slate-800" });
  const targets = ["place-dots", "place-names", "label_city", "label_town", "label_village"]
    .filter((id) => map.getLayer(id));
  map.on("click", targets, ({ features }) => {
    const feature = features.find((item) => item.source === "panay-places") || features[0];
    const { properties, geometry } = feature;
    if (geometry.type !== "Point") return;
    if (map.getZoom() < 15) {
      map.flyTo({
        center: geometry.coordinates,
        zoom: 17,
        pitch: map.getPitch() > 0 ? STREET_PITCH : 0,
        duration: 1100,
      });
    }
    if (feature.source !== "panay-places") return;
    popup.setLngLat(geometry.coordinates)
      .setText(properties.name + " · " + properties.province)
      .addTo(map);
  });
  return popup;
}

function fitRoute(map, coords) {
  const bounds = new maplibregl.LngLatBounds();
  coords.forEach((point) => bounds.extend(lngLat(point)));
  map.fitBounds(bounds, {
    padding: { top: 78, bottom: 110, left: 64, right: 72 },
    maxZoom: 16,
    pitch: map.getPitch(),
    duration: 500,
  });
}

const ROAD_CACHE = new Map();

const BUS_TELEMETRY = {
  "BUS-101": {
    eta: "48 min",
    progress: 64,
    insurance: "GSIS-78120",
    vehicleCode: "VTI 8801 IC",
    originName: "Iloilo City Integrated Terminal",
    destName: "Roxas City Central Terminal",
    nextStop: "Dao Public Market",
    distance: "116 km",
    duration: "142 min",
    avgSpeed: "49 km/h",
    onTime: "98%",
    fuelRate: "3.4 km/L",
    shift: "Morning (06:00 - 14:00)",
    route: [
      [10.7202, 122.5621],
      [10.95, 122.637],
      [11.1086, 122.6419],
      [11.265, 122.688],
      [11.5853, 122.7511],
    ],
    activity: [
      { start: 6.0, end: 7.4, color: "#3b82f6" },
      { start: 7.4, end: 8.6, color: "#dbeafe" },
      { start: 8.6, end: 9.2, color: "#60a5fa" },
      { start: 9.2, end: 9.5, color: "#f87171" },
      { start: 9.5, end: 10.5, color: "#93c5fd" },
      { start: 10.5, end: 10.7, color: "#fb923c" },
      { start: 10.7, end: 12.4, color: "#60a5fa" },
      { start: 12.4, end: 13.2, color: "#2563eb" },
    ],
    events: [
      {
        id: "ev-1",
        time: "12:11",
        isNow: true,
        type: "driving",
        title: "Driving",
        location: "Iloilo–Capiz Road, Dumarao, Capiz",
        badges: ["42 km/h", "48 min", "116 km"],
      },
      {
        id: "ev-2",
        time: "10:34",
        type: "alert",
        title: "Harsh braking",
        location: "Passi City Highway Junction, Iloilo",
      },
      {
        id: "ev-3",
        time: "09:15",
        type: "stopped",
        title: "Stopped",
        location: "Pototan Public Terminal, Iloilo",
      },
      {
        id: "ev-4",
        time: "06:55",
        type: "started",
        title: "Started Driving",
        location: "Iloilo City Integrated Terminal, Iloilo",
      },
      {
        id: "ev-5",
        time: "06:40",
        type: "driving",
        title: "Driving",
        location: "Jaro Terminal approach, Iloilo City",
      },
    ],
  },
  "BUS-102": {
    eta: "62 min",
    progress: 58,
    insurance: "GSIS-99210",
    vehicleCode: "VTI 8802 AK",
    originName: "Iloilo City Integrated Terminal",
    destName: "Kalibo Transport Terminal",
    nextStop: "Jamindan Crossing",
    distance: "148 km",
    duration: "165 min",
    avgSpeed: "44 km/h",
    onTime: "95%",
    fuelRate: "3.2 km/L",
    shift: "Morning (06:00 - 14:00)",
    route: [
      [10.7202, 122.5621],
      [10.7753, 122.5439],
      [11.1239, 122.5364],
      [11.2611, 122.5378],
      [11.4094, 122.5086],
      [11.7061, 122.3649],
    ],
    activity: [
      { start: 6.5, end: 7.8, color: "#3b82f6" },
      { start: 7.8, end: 8.4, color: "#dbeafe" },
      { start: 8.4, end: 10.2, color: "#60a5fa" },
      { start: 10.2, end: 10.4, color: "#f87171" },
      { start: 10.4, end: 12.6, color: "#93c5fd" },
    ],
    events: [
      {
        id: "ev-1",
        time: "12:08",
        isNow: true,
        type: "driving",
        title: "Driving",
        location: "Tapaz–Jamindan Road, Capiz",
        badges: ["38 km/h", "62 min", "148 km"],
      },
      {
        id: "ev-2",
        time: "10:14",
        type: "alert",
        title: "Harsh braking",
        location: "Calinog Checkpoint, Iloilo",
      },
      {
        id: "ev-3",
        time: "07:45",
        type: "stopped",
        title: "Stopped",
        location: "Pavia Transport Hub, Iloilo",
      },
      {
        id: "ev-4",
        time: "06:30",
        type: "started",
        title: "Started Driving",
        location: "Iloilo City Integrated Terminal, Iloilo",
      },
    ],
  },
  "BUS-103": {
    eta: "At depot",
    progress: 0,
    insurance: "GSIS-10920",
    vehicleCode: "VTI 8803 JR",
    originName: "VTI Jaro Maintenance Bay",
    destName: "Scheduled Inspection",
    nextStop: "No active dispatch",
    distance: "0 km",
    duration: "0 min",
    avgSpeed: "0 km/h",
    onTime: "100%",
    fuelRate: "N/A",
    shift: "Maintenance Bay",
    route: [
      [10.7285, 122.5628],
      [10.7367, 122.5581],
    ],
    activity: [{ start: 8, end: 12, color: "#cbd5e1" }],
    events: [
      {
        id: "ev-1",
        time: "08:00",
        isNow: true,
        type: "stopped",
        title: "Stopped",
        location: "VTI Service Bay 2, Jaro, Iloilo City",
        badges: ["0 km/h", "Service"],
      },
    ],
  },
  "BUS-104": {
    eta: "31 min",
    progress: 72,
    insurance: "GSIS-77340",
    vehicleCode: "VTI 8804 AK",
    originName: "Roxas City Integrated Terminal",
    destName: "Caticlan Jetty Port",
    nextStop: "Ibajay Town Plaza",
    distance: "128 km",
    duration: "138 min",
    avgSpeed: "55 km/h",
    onTime: "92%",
    fuelRate: "3.1 km/L",
    shift: "Full Shift (08:00 - 18:00)",
    route: [
      [11.5853, 122.7511],
      [11.5225, 122.6889],
      [11.421, 122.655],
      [11.5397, 122.4922],
      [11.7061, 122.3649],
      [11.8219, 122.1636],
      [11.9308, 121.9531],
    ],
    activity: [
      { start: 8.0, end: 9.2, color: "#3b82f6" },
      { start: 9.2, end: 9.5, color: "#dbeafe" },
      { start: 9.5, end: 11.4, color: "#60a5fa" },
      { start: 11.4, end: 11.6, color: "#fb923c" },
      { start: 11.6, end: 12.8, color: "#2563eb" },
    ],
    events: [
      {
        id: "ev-1",
        time: "12:10",
        isNow: true,
        type: "driving",
        title: "Driving",
        location: "Aklan West Road, Kalibo, Aklan",
        badges: ["55 km/h", "31 min", "128 km"],
      },
      {
        id: "ev-2",
        time: "11:48",
        type: "alert",
        title: "Harsh braking",
        location: "Altavas highway, Aklan",
      },
      {
        id: "ev-3",
        time: "09:15",
        type: "stopped",
        title: "Stopped",
        location: "Ivisan Stopover, Capiz",
      },
      {
        id: "ev-4",
        time: "08:02",
        type: "started",
        title: "Started Driving",
        location: "Roxas City Integrated Terminal, Capiz",
      },
    ],
  },
};

async function fetchRoadRoute(waypoints) {
  const path = waypoints.map(([lat, lng]) => `${lng},${lat}`).join(";");
  const url = `https://router.project-osrm.org/route/v1/driving/${path}?overview=full&geometries=geojson&steps=false`;
  const response = await fetch(url);
  if (!response.ok) throw new Error("route request failed");
  const data = await response.json();
  const coordinates = data?.routes?.[0]?.geometry?.coordinates;
  if (!coordinates?.length) throw new Error("empty route");
  return coordinates.map(([lng, lat]) => [lat, lng]);
}

function EventIcon({ type }) {
  if (type === "alert") {
    return (
      <span className="flex h-7 w-7 items-center justify-center rounded-full border border-rose-200 bg-rose-50 text-rose-500">
        <svg
          className="h-3.5 w-3.5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
        >
          <circle cx="12" cy="12" r="9" />
          <path strokeLinecap="round" d="M12 8v5m0 3h.01" />
        </svg>
      </span>
    );
  }
  if (type === "stopped") {
    return (
      <span className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-500">
        <svg
          className="h-3.5 w-3.5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
        >
          <circle cx="12" cy="12" r="8" />
          <path strokeLinecap="round" d="M10 9v6m4-6v6" />
        </svg>
      </span>
    );
  }
  if (type === "started") {
    return (
      <span className="flex h-7 w-7 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 text-emerald-600">
        <svg
          className="h-3.5 w-3.5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M5 12h14m-6-6 6 6-6 6"
          />
        </svg>
      </span>
    );
  }
  return (
    <span className="flex h-7 w-7 items-center justify-center rounded-full border border-sky-200 bg-sky-50 text-sky-600">
      <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor">
        <path d="M12 2.2 3.6 20.4l.9.8L12 17.4l7.5 3.8.9-.8z" />
      </svg>
    </span>
  );
}

function DayTrack({ segments }) {
  const start = 6;
  const end = 16;
  const span = end - start;
  const ticks = ["06:00", "08:00", "10:00", "12:00", "14:00", "16:00"];

  return (
    <div>
      <div className="mb-1.5 flex justify-between text-[10px] font-medium text-slate-400">
        {ticks.map((tick) => (
          <span key={tick}>{tick}</span>
        ))}
      </div>
      <div className="relative h-8 overflow-hidden rounded-md bg-slate-100">
        {segments.map((segment, index) => (
          <div
            key={`${segment.start}-${index}`}
            className="absolute top-0 bottom-0"
            style={{
              left: `${((segment.start - start) / span) * 100}%`,
              width: `${((segment.end - segment.start) / span) * 100}%`,
              background: segment.color,
            }}
          />
        ))}
      </div>
    </div>
  );
}

export default function LiveTrackingMap({ buses, selectedBusId, onSelectBus }) {
  const mapContainerRef = useRef(null);
  const overlayRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const popupRef = useRef(null);

  const [panelTab, setPanelTab] = useState("tracking");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [is3D, setIs3D] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [hd, setHd] = useState(true);
  const [mapError, setMapError] = useState("");
  const [mapLoading, setMapLoading] = useState(true);
  const [showDriverCard, setShowDriverCard] = useState(false);
  const [showTrackingCard, setShowTrackingCard] = useState(false);
  const [activeLayers, setActiveLayers] = useState({
    terminal: true,
    stop: true,
    school: true,
    river: true,
  });
  const [routesByBus, setRoutesByBus] = useState({});

  const activeBus = useMemo(
    () => buses.find((bus) => bus.id === selectedBusId) || buses[0],
    [buses, selectedBusId],
  );

  const telemetry = BUS_TELEMETRY[activeBus?.id] || BUS_TELEMETRY["BUS-101"];
  const roadCoords = routesByBus[activeBus?.id] || telemetry.route;

  useEffect(() => {
    if (!showDriverCard && !showTrackingCard) return;
    const handlePointerDown = (e) => {
      if (overlayRef.current && !overlayRef.current.contains(e.target)) {
        setShowDriverCard(false);
        setShowTrackingCard(false);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown, true);
    return () =>
      document.removeEventListener("pointerdown", handlePointerDown, true);
  }, [showDriverCard, showTrackingCard]);

  useEffect(() => {
    let cancelled = false;

    async function loadRoutes() {
      const entries = await Promise.all(
        Object.entries(BUS_TELEMETRY).map(async ([id, data]) => {
          if (ROAD_CACHE.has(id)) return [id, ROAD_CACHE.get(id)];
          try {
            const coords = await fetchRoadRoute(data.route);
            ROAD_CACHE.set(id, coords);
            return [id, coords];
          } catch {
            ROAD_CACHE.set(id, data.route);
            return [id, data.route];
          }
        }),
      );
      if (cancelled) return;
      setRoutesByBus(Object.fromEntries(entries));
    }

    loadRoutes();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let map;
    try {
      map = new maplibregl.Map({
        container: mapContainerRef.current,
        style: "https://tiles.openfreemap.org/styles/liberty",
        ...ISLAND_VIEW,
        minZoom: 6,
        maxZoom: 19,
        canvasContextAttributes: { antialias: true },
        pixelRatio: hdRatio(),
        renderWorldCopies: false,
        crossSourceCollisions: true,
        fadeDuration: 0,
        attributionControl: { compact: true },
      });
    } catch {
      queueMicrotask(() => setMapError("Enable WebGL 2 in your browser to display the map."));
      return;
    }
    mapInstanceRef.current = map;
    const timeout = setTimeout(() => {
      setMapError("Map data is taking too long to load. Check your connection.");
    }, 20000);
    map.once("load", () => {
      clearTimeout(timeout);
      popupRef.current = addPlaceLabels(map);
      applyCityStyle(map);
      isolatePanay(map);
      reserveLabelSpace(map);
      setMapError("");
      setMapLoading(false);
    });
    map.on("pitchend", () => setIs3D(map.getPitch() > 0));
    map.setVerticalFieldOfView(9);
    fitPanay(map, { reset: true });
    const observer = new ResizeObserver(() => {
      map.resize();
      fitPanay(map);
    });
    observer.observe(mapContainerRef.current);
    return () => {
      clearTimeout(timeout);
      observer.disconnect();
      popupRef.current?.remove();
      popupRef.current = null;
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || mapLoading) return;
    popupRef.current?.remove();
    const visible = Object.keys(activeLayers).filter((type) => activeLayers[type]);
    const filter = ["all",
      ["in", ["get", "type"], ["literal", visible]],
      [">=", ["zoom"], ["match", ["get", "type"], "school", 10, "river", 9, 0]],
    ];
    map.setFilter("place-dots", filter);
    map.setFilter("place-names", filter);
  }, [activeLayers, mapLoading]);

  const showPanay = () => {
    const map = mapInstanceRef.current;
    popupRef.current?.remove();
    if (map) fitPanay(map, { reset: true, animate: true });
  };

  const handleZoomIn = () => mapInstanceRef.current?.zoomIn();
  const handleZoomOut = () => mapInstanceRef.current?.zoomOut();
  const handleRecenter = () => {
    if (mapInstanceRef.current) fitRoute(mapInstanceRef.current, roadCoords);
  };

  async function saveImage() {
    setSaving(true);
    setSaveError(false);
    try {
      await downloadMap(mapInstanceRef.current);
    } catch {
      setSaveError(true);
    } finally {
      setSaving(false);
    }
  }

  const statusLabel = activeBus?.status || "In Service";
  const roadMatch =
    (roadCoords?.length || 0) > telemetry.route.length
      ? "Snapped to Panay roads"
      : "Waiting for the road network";

  return (
    <div
      className={`vti-live-map vti-city overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-b from-sky-200 via-blue-100 to-slate-200 shadow-2xl ${
        isFullscreen
          ? "fixed inset-4 z-[9999]"
          : "relative h-[calc(100vh-14rem)] min-h-[480px]"
      }`}
    >
      <div ref={mapContainerRef} className="absolute inset-0 z-0" />
      {mapError && (
        <div role="alert" className="absolute inset-0 z-[850] grid place-items-center bg-slate-900/90 p-6 text-center text-white">
          {mapError}
        </div>
      )}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-sky-900/15 to-transparent z-[500]" />
      {/* Initial Map Loading Overlay (transparent glass backdrop) */}
      <div
        aria-hidden={!mapLoading || !!mapError}
        className={`absolute inset-0 z-[850] flex flex-col items-center justify-center bg-transparent backdrop-blur-[2px] transition-opacity duration-300 ${
          mapLoading && !mapError ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
      >
        <div className="flex flex-col items-center rounded-2xl border border-white/15 bg-slate-950/60 px-6 py-5 shadow-2xl backdrop-blur-md">
          <div className="relative flex h-14 w-14 items-center justify-center">
            <span className="absolute inset-0 rounded-full border-2 border-blue-400/30 animate-ping" />
            <span className="h-11 w-11 rounded-full border-4 border-slate-700 border-t-blue-500 animate-spin" />
          </div>
          <div className="mt-3.5 text-sm font-semibold tracking-wide text-white">
            Loading Panay Live Map...
          </div>
          <div className="mt-1 text-xs text-slate-300">
            Loading place names and routes
          </div>
        </div>
      </div>
      <div className="vti-map-toolbar">
        <div className="vti-map-group">
          <button type="button" className="vti-city-reset" title="Show all of Panay" onClick={showPanay}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m2 6 7-3 6 3 7-3v15l-7 3-6-3-7 3V6Zm7-3v15m6-12v15"/></svg>
            Panay
          </button>
        </div>
        <div className="vti-map-group" role="group" aria-label="Display">
          <button type="button" aria-pressed={is3D}
            title={is3D ? "Switch to 2D flat view" : "Switch to 3D perspective view"}
            onClick={() => {
              if (mapInstanceRef.current) fitPanay(mapInstanceRef.current, { threeD: !is3D, animate: true });
            }}>
            {is3D ? "3D" : "2D"}
          </button>
          <button type="button" aria-pressed={hd}
            title={hd ? "Switch to standard resolution" : "Switch to high resolution"}
            onClick={() => {
              mapInstanceRef.current?.setPixelRatio(hd ? 1 : hdRatio());
              setHd(!hd);
            }}>
            {hd ? "HD" : "SD"}
          </button>
        </div>
      </div>
      <div className="vti-map-group vti-map-legend" role="group" aria-label="Places">
        {Object.entries({ terminal: "Terminals", stop: "Bus stops", school: "Schools", river: "Rivers" })
          .map(([key, label]) => (
            <button key={key} type="button" aria-pressed={activeLayers[key]}
              onClick={() => setActiveLayers((prev) => ({ ...prev, [key]: !prev[key] }))}>
              <span />
              {label}
            </button>
          ))}
      </div>
      {saving && <div role="status" className="absolute inset-0 z-[1150] grid cursor-wait place-items-center">
        <span className="rounded-lg bg-white px-4 py-2 text-sm text-slate-900 shadow">Saving high-resolution map…</span>
      </div>}
      {saveError && <div role="alert" className="absolute bottom-32 left-4 z-[1100] rounded-lg bg-white p-3 text-sm text-slate-900 shadow">
        Couldn’t export the map. Wait for tiles to load and try again.
      </div>}
      <div className="pointer-events-none absolute inset-0 z-[1000]">
        <div
          ref={overlayRef}
          className="vti-panel-shell pointer-events-none absolute top-16 left-3 flex max-h-[calc(100%-5rem)] items-start gap-3"
        >
          {/* Vertical 2-Icon Stack with Side Hover Labels */}
          <div className="vti-panel-tools pointer-events-auto flex shrink-0 flex-col gap-2">
            <div className="group relative">
              <button
                type="button"
                onClick={() => {
                  setShowDriverCard((prev) => {
                    const next = !prev;
                    if (next) setShowTrackingCard(false);
                    return next;
                  });
                }}
                aria-label="Driver & Vehicle"
                className={`flex h-10 w-10 items-center justify-center rounded-xl border border-white/80 shadow-[0_8px_24px_rgba(15,23,42,0.16)] backdrop-blur-md transition-all duration-300 cursor-pointer ${
                  showDriverCard
                    ? "bg-blue-600 text-white"
                    : "bg-white/95 text-slate-700 hover:bg-slate-100"
                }`}
              >
                <svg
                  className="h-4 w-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M4 16V7a3 3 0 013-3h10a3 3 0 013 3v9M4 16h16M4 16v2a1 1 0 001 1h1a1 1 0 001-1v-2m10 0v2a1 1 0 001 1h1a1 1 0 001-1v-2M4 11h16"
                  />
                </svg>
              </button>
              {!showDriverCard && (
                <span className="pointer-events-none absolute left-12 top-1/2 -translate-y-1/2 whitespace-nowrap rounded-lg bg-slate-900/95 px-2.5 py-1 text-[11px] font-semibold text-white opacity-0 -translate-x-1 shadow-lg transition-all duration-200 group-hover:opacity-100 group-hover:translate-x-0 z-20">
                  Driver &amp; Vehicle
                </span>
              )}
            </div>

            <div className="group relative">
              <button
                type="button"
                onClick={() => {
                  setShowTrackingCard((prev) => {
                    const next = !prev;
                    if (next) setShowDriverCard(false);
                    return next;
                  });
                }}
                aria-label="Tracking Timeline"
                className={`flex h-10 w-10 items-center justify-center rounded-xl border border-white/80 shadow-[0_8px_24px_rgba(15,23,42,0.16)] backdrop-blur-md transition-all duration-300 cursor-pointer ${
                  showTrackingCard
                    ? "bg-blue-600 text-white"
                    : "bg-white/95 text-slate-700 hover:bg-slate-100"
                }`}
              >
                <svg
                  className="h-4 w-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                  />
                </svg>
              </button>
              {!showTrackingCard && (
                <span className="pointer-events-none absolute left-12 top-1/2 -translate-y-1/2 whitespace-nowrap rounded-lg bg-slate-900/95 px-2.5 py-1 text-[11px] font-semibold text-white opacity-0 -translate-x-1 shadow-lg transition-all duration-200 group-hover:opacity-100 group-hover:translate-x-0 z-20">
                  Tracking Timeline
                </span>
              )}
            </div>
          </div>

          {/* Side-Opening Collapsible Cards (aligned with their respective icons) */}
          <div className="pointer-events-auto relative w-[350px] max-w-[calc(100cqw-5rem)]">
            <div
              className={`grid transition-[grid-template-rows,opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] origin-top-left ${
                showDriverCard
                  ? "grid-rows-[1fr] opacity-100 scale-100"
                  : "grid-rows-[0fr] opacity-0 scale-95 pointer-events-none absolute inset-x-0 top-0"
              }`}
            >
              <div className="overflow-hidden">
                <div className="rounded-2xl border border-slate-200/80 bg-white p-4 text-slate-900 shadow-[0_12px_40px_rgba(15,23,42,0.12)]">
                  <div className="flex gap-1 overflow-x-auto pb-3">
                    {buses.map((bus) => {
                      const selected = bus.id === activeBus?.id;
                      return (
                        <button
                          key={bus.id}
                          type="button"
                          onClick={() => onSelectBus(bus.id)}
                          className={`shrink-0 cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                            selected
                              ? "bg-blue-600 text-white"
                              : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                          }`}
                        >
                          {bus.id}
                        </button>
                      );
                    })}
                  </div>

                  {activeBus && (
                    <>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="truncate text-[17px] font-semibold tracking-tight text-slate-900">
                              {activeBus.driver}
                            </h3>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                activeBus.status === "In Service"
                                  ? "bg-emerald-50 text-emerald-600"
                                  : "bg-slate-100 text-slate-500"
                              }`}
                            >
                              {statusLabel}
                            </span>
                          </div>
                          <div className="mt-1 text-xs font-medium text-slate-500">
                            #{activeBus.id} • {activeBus.plate}
                          </div>
                        </div>
                        <img src={ceresCoach} alt="Ceres bus" className="w-[42%] max-w-32 shrink-0 self-center" />
                      </div>

                      <div className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3">
                        <div>
                          <div className="text-[10px] text-slate-400">
                            Vehicle Model
                          </div>
                          <div className="mt-0.5 truncate text-xs font-semibold text-slate-800">
                            {activeBus.model}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-400">
                            Tracker ID
                          </div>
                          <div className="mt-0.5 truncate text-xs font-semibold text-slate-800">
                            {activeBus.tracker}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-400">
                            Route
                          </div>
                          <div className="mt-0.5 truncate text-xs font-semibold text-slate-800">
                            {activeBus.route}
                          </div>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div
              className={`mt-12 grid max-h-[calc(100vh-19rem)] transition-[grid-template-rows,opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] origin-top-left ${
                showTrackingCard
                  ? "grid-rows-[1fr] opacity-100 scale-100"
                  : "grid-rows-[0fr] opacity-0 scale-95 pointer-events-none absolute inset-x-0 top-0"
              }`}
            >
              <div className="overflow-hidden min-h-0 flex flex-col">
                <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white text-slate-900 shadow-[0_12px_40px_rgba(15,23,42,0.12)]">
                  <div className="grid shrink-0 grid-cols-3 border-b border-slate-100 text-[13px] font-medium">
                    {[
                      { id: "tracking", label: "Tracking" },
                      { id: "analytics", label: "Analytics" },
                      { id: "details", label: "Details" },
                    ].map((tab) => {
                      const active = panelTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setPanelTab(tab.id)}
                          className={`cursor-pointer border-b-2 py-3 text-center ${
                            active
                              ? "border-blue-600 text-slate-900"
                              : "border-transparent text-slate-400 hover:text-slate-600"
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3.5">
                    {panelTab === "tracking" && (
                      <div>
                        <div className="mb-3 flex items-center justify-between">
                          <span className="text-[13px] font-semibold text-slate-800">
                            Route snapshot
                          </span>
                          <span className="text-[12px] font-medium text-slate-500">
                            Static position
                          </span>
                        </div>
                        <DayTrack segments={telemetry.activity} />
                        <div className="mt-4 space-y-4">
                          {telemetry.events.map((event, index) => (
                            <div key={event.id} className="relative flex gap-3">
                              {index < telemetry.events.length - 1 && (
                                <div className="absolute top-8 bottom-[-16px] left-[13px] w-px bg-slate-200" />
                              )}
                              <div className="z-10 shrink-0">
                                <EventIcon type={event.type} />
                              </div>
                              <div className="w-12 shrink-0 pt-0.5">
                                {event.isNow && (
                                  <div className="flex items-center gap-1 text-[10px] font-bold text-blue-600">
                                    <span className="h-1.5 w-1.5 rounded-full bg-blue-600" />
                                    Now
                                  </div>
                                )}
                                <div className="text-[11px] font-medium text-slate-400">
                                  {event.time}
                                </div>
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="text-[13px] font-semibold text-slate-900">
                                  {event.title}
                                </div>
                                <div className="mt-0.5 text-[12px] leading-snug text-slate-500">
                                  {event.location}
                                </div>
                                {event.badges && (
                                  <div className="mt-2 flex flex-wrap gap-1.5">
                                    {event.badges.map((badge) => (
                                      <span
                                        key={badge}
                                        className="rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-bold text-white"
                                      >
                                        {badge}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {panelTab === "analytics" && (
                      <div className="space-y-3">
                        <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                          <div className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
                            Heading to
                          </div>
                          <div className="mt-1 text-sm font-semibold text-slate-900">
                            {telemetry.destName}
                          </div>
                          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200">
                            <div
                              className="h-full rounded-full bg-blue-600"
                              style={{ width: `${telemetry.progress}%` }}
                            />
                          </div>
                          <div className="mt-1.5 text-[11px] text-slate-500">
                            {telemetry.progress}% complete · ETA {telemetry.eta}
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-center">
                          {[
                            ["Distance", telemetry.distance],
                            ["Duration", telemetry.duration],
                            ["Avg Speed", telemetry.avgSpeed],
                            ["On-Time", telemetry.onTime],
                          ].map(([label, value]) => (
                            <div
                              key={label}
                              className="rounded-xl border border-slate-100 bg-slate-50 p-3"
                            >
                              <div className="text-[10px] text-slate-400">
                                {label}
                              </div>
                              <div className="mt-0.5 text-sm font-semibold text-slate-900">
                                {value}
                              </div>
                            </div>
                          ))}
                        </div>
                        <div className="rounded-xl border border-emerald-100 bg-emerald-50 px-3 py-2.5">
                          <div className="text-[10px] font-bold tracking-wide text-emerald-700 uppercase">
                            Next stop
                          </div>
                          <div className="text-xs font-semibold text-slate-900">
                            {telemetry.nextStop}
                          </div>
                        </div>
                      </div>
                    )}

                    {panelTab === "details" && activeBus && (
                      <div className="space-y-3 text-xs">
                        {[
                          ["Assigned route", activeBus.route],
                          ["Origin", telemetry.originName],
                          ["Destination", telemetry.destName],
                          ["Shift", telemetry.shift],
                          ["Fuel economy", telemetry.fuelRate],
                          ["GPS hardware", activeBus.tracker],
                          ["Road match", roadMatch],
                        ].map(([label, value]) => (
                          <div
                            key={label}
                            className="flex items-start justify-between gap-3 border-b border-slate-100 pb-2"
                          >
                            <span className="shrink-0 text-slate-400">
                              {label}
                            </span>
                            <span className="text-right font-semibold text-slate-800">
                              {value}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="vti-map-tools pointer-events-auto absolute top-4 right-3 -z-10 flex flex-col items-end gap-2">
          <button
            type="button"
            onClick={() => setIsFullscreen((prev) => !prev)}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-md hover:bg-slate-50"
            title={isFullscreen ? "Exit fullscreen" : "Fullscreen map"}
          >
            <svg
              className="h-4 w-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3m13-5v3a2 2 0 0 1-2 2h-3"
              />
            </svg>
          </button>

          <div className="vti-zoom flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-md">
            <button
              type="button"
              onClick={handleZoomIn}
              className="flex h-9 w-9 cursor-pointer items-center justify-center border-b border-slate-200 text-lg font-medium text-slate-700 hover:bg-slate-50"
              title="Zoom in"
            >
              +
            </button>
            <button
              type="button"
              onClick={handleZoomOut}
              className="flex h-9 w-9 cursor-pointer items-center justify-center text-lg font-medium text-slate-700 hover:bg-slate-50"
              title="Zoom out"
            >
              −
            </button>
          </div>

          <button
            type="button"
            onClick={handleRecenter}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-blue-600 shadow-md hover:bg-slate-50"
            title="Fit route on Panay"
          >
            <svg
              className="h-4 w-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <circle cx="12" cy="12" r="3" />
              <path strokeLinecap="round" d="M12 3v3m0 12v3M3 12h3m12 0h3" />
            </svg>
          </button>
          <button type="button" onClick={saveImage}
            disabled={saving || mapLoading || !!mapError}
            title="Download high-resolution map (PNG)"
            className="grid h-9 w-9 cursor-pointer place-items-center rounded-lg border border-slate-200 bg-white text-emerald-900 shadow-md hover:bg-slate-50 disabled:cursor-wait">
            {saving ? <span role="status" aria-label="Saving map" className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> :
              <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5" />
              </svg>}
          </button>
        </div>
      </div>
    </div>
  );
}
