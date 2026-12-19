import places from "../data/panay.json" with { type: "json" };
import { lineColors } from "./streetStyle.js";

const towns = places.filter(p => p.type === "town" || p.type === "city");
const stations = towns.filter(p => ["Iloilo City", "Kalibo", "Roxas City", "San Jose de Buenavista", "Passi City", "Culasi", "Tapaz", "Estancia"].includes(p.name));

function category(code) {
  if (code == null) return "Weather offline";
  if (code >= 95) return "Storm";
  if (code >= 51) return "Rain";
  if (code >= 45) return "Fog";
  return code >= 2 ? "Cloudy" : "Sunny";
}

export function summarizeForecast(data, names) {
  const reports = Array.isArray(data) ? data : [data];
  const areas = reports.map((report, index) => {
    const daily = report.daily;
    const counts = new Map();
    // The API returns a full Manila day starting at local midnight.
    report.hourly?.weather_code?.forEach((code, i) => {
      const time = report.hourly.time[i];
      if (code == null || time < daily.sunrise[0] || time >= daily.sunset[0]) return;
      const key = category(code);
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    const label = [...counts].sort((a,b) => b[1] - a[1])[0]?.[0] ?? category(daily.weather_code[0]);
    const chance = daily.precipitation_probability_max?.[0];
    return { label, detail: names[index] + " · " + label + (chance == null ? "" : " · Peak rain chance " + chance + "%") };
  });
  const labels = new Set(areas.map(a => a.label));
  const median = key => reports.map(r => r.daily[key][0]).sort((a,b) => a-b)[Math.floor(reports.length / 2)];
  return {
    label: labels.size > 1 ? "Mixed" : areas[0].label,
    detail: areas.map(a => a.detail).join("\n"),
    daily: { sunrise: [median("sunrise")], sunset: [median("sunset")] },
  };
}

// Panay uses UTC+8 year-round. Fall back to 6 am / 6 pm without solar data.
export function conditions(now, report) {
  const hour = ((now / 3600000) + 8) % 24;
  const sunrise = report?.daily?.sunrise?.[0];
  const sunset = report?.daily?.sunset?.[0];
  const night = sunrise && sunset
    ? now < sunrise * 1000 || now >= sunset * 1000
    : hour < 6 || hour >= 18;
  const evening = !night && (sunset ? now >= sunset * 1000 - 3600000 : hour >= 17);
  const forecast = report?.label ?? category(report?.daily?.weather_code?.[0]);
  const rain = forecast === "Rain" || forecast === "Storm";
  const cloudy = ["Mixed", "Cloudy", "Fog"].includes(forecast);
  const label = night && forecast === "Sunny" ? "Clear" : forecast;
  return { night, evening, rain, cloudy, label, hour, detail: report?.detail };
}

// Save the project's daytime colors so a sunrise can restore the exact style.
function nightPalette(map) {
  const changes = [];
  for (const { id, type, paint } of map.getStyle().layers) {
    const save = (key, color) => {
      if (paint?.[key] != null) changes.push([id, key, paint[key], color]);
    };
    if (type === "background") save("background-color", "#182839");
    if (type === "fill" && !id.startsWith("city-shadow")) {
      const water = /water|outside-panay/.test(id);
      const land = /park|wood|grass|pitch|cemetery/.test(id) ? "#193937" : "#233447";
      save("fill-color", water ? "#0b2036" : id === "building" ? "#41536a" : land);
      save("fill-outline-color", "#31485c");
    }
    if (type === "line") save("line-color", lineColors(id)[1]);
    if (type === "symbol") {
      save("text-color", "#e1efff");
      save("text-halo-color", "#102034");
    }
    if (type === "circle" && id === "place-dots") save("circle-color", "#afddff");
  }
  return night => {
    for (const [id, key, day, dark] of changes) map.setPaintProperty(id, key, night ? dark : day);
  };
}

const manilaDay = () => Math.floor((Date.now() + 8 * 3600000) / 86400000);
const forecasts = new Map();
let forecastDay;

export function watchWeather(map, update, lightWindows) {
  const palette = nightPalette(map);
  const container = map.getContainer();
  let report, lastNight, lastLight, request, location, delay;
  function paint() {
    const state = conditions(Date.now(), report);
    const { night, evening, rain, cloudy, hour } = state;
    if (night !== lastNight) {
      if (night || lastNight !== undefined) palette(night);
      lastNight = night;
    }
    const mood = night ? "night" : rain ? "rain" : cloudy ? "cloud" : evening ? "evening" : "day";
    container.dataset.sky = mood;
    container.dataset.rain = String(rain);
    const lit = evening || night;
    if (container.dataset.streetlights !== String(lit)) {
      lightWindows(map, lit);
      container.dataset.streetlights = String(lit);
    }
    const angle = Math.round(hour * 15);
    const light = mood + angle + container.dataset.streetlights;
    if (lastLight !== light) {
      lastLight = light;
      map.setLight({
        anchor: "map", position: [1.5, angle, night ? 50 : Math.min(78, 22 + Math.abs(hour - 12) * 9)],
        intensity: night ? 0.68 : rain || cloudy ? 0.3 : 0.54,
        color: night ? "#839ac2" : rain || cloudy ? "#c8daec" : evening ? "#ffbc83" : "#fff4dd",
      });
      map.triggerRepaint();
    }
    update(state);
  }
  async function refresh() {
    const today = manilaDay();
    if (forecastDay !== today) {
      forecasts.clear();
      forecastDay = today;
      location = undefined;
    }
    const { lat, lng } = map.getCenter();
    const overview = map.getZoom() <= map.getMinZoom() + 0.5;
    const cell = overview
      ? `latitude=${stations.map(p => p.coords[1]).join(",")}&longitude=${stations.map(p => p.coords[0]).join(",")}`
      : `latitude=${lat.toFixed(2)}&longitude=${lng.toFixed(2)}`;
    if (cell === location) return;
    location = cell;
    request?.abort();
    request = null;
    if (forecasts.has(cell)) {
      report = forecasts.get(cell);
      paint();
      return;
    }
    const controller = new AbortController();
    request = controller;
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(`https://api.open-meteo.com/v1/forecast?${cell}&hourly=weather_code&daily=weather_code,sunrise,sunset,precipitation_probability_max&forecast_days=1&timezone=Asia%2FManila&timeformat=unixtime&cell_selection=land`, { signal: controller.signal });
      if (!response.ok) throw new Error("Weather unavailable");
      const data = await response.json();
      if (request === controller && today === manilaDay()) {
        const distance = p => Math.hypot((p.coords[0] - lng) * .98, p.coords[1] - lat);
        const nearest = towns.reduce((a,b) => distance(a) < distance(b) ? a : b);
        report = summarizeForecast(data, overview ? stations.map(p => p.name) : ["Near " + nearest.name]);
        forecasts.set(cell, report);
      }
    } catch {
      if (request === controller) {
        report = null;
        location = undefined;
      }
    } finally {
      clearTimeout(timeout);
      if (request === controller) paint();
    }
  }
  const moved = () => {
    clearTimeout(delay);
    delay = setTimeout(refresh, 800);
  };
  paint();
  refresh();
  map.on("moveend", moved);
  const clock = setInterval(() => {
    if (forecastDay !== manilaDay()) refresh();
    else paint();
  }, 60000);
  window.addEventListener("online", refresh);
  return () => {
    map.off("moveend", moved);
    request?.abort();
    request = null;
    clearTimeout(delay);
    clearInterval(clock);
    window.removeEventListener("online", refresh);
  };
}
