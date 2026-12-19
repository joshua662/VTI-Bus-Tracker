// Panay uses UTC+8 year-round. Fall back to 6 am / 6 pm without solar data.
export function conditions(now, report) {
  const hour = ((now / 3600000) + 8) % 24;
  const sunrise = report?.daily?.sunrise?.[0];
  const sunset = report?.daily?.sunset?.[0];
  const night = sunrise && sunset
    ? now < sunrise * 1000 || now >= sunset * 1000
    : hour < 6 || hour >= 18;
  const evening = !night && (sunset ? now >= sunset * 1000 - 3600000 : hour >= 17);
  const code = report?.daily?.weather_code?.[0];
  const rain = code >= 51;
  const cloudy = code >= 2 && !rain;
  const label = code == null ? "Weather offline" : code >= 95 ? "Storm" : rain ? "Rain"
    : code >= 45 ? "Fog" : cloudy ? "Cloudy" : night ? "Clear" : "Sunny";
  return { night, evening, rain, cloudy, label, hour };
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
      save("fill-color", water ? "#0b2036" : /park|wood|grass/.test(id) ? "#193937" : "#233447");
      save("fill-outline-color", "#31485c");
    }
    if (type === "line" && paint?.["line-color"] === "#fffdf9") save("line-color", "#64778b");
    if (type === "line" && paint?.["line-color"] === "#b4b1ac") save("line-color", "#344a60");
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

export function watchWeather(map, update) {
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
    const angle = Math.round(hour * 15);
    const light = mood + angle;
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
    // Only request a coarse weather grid cell, never individual bus locations.
    const cell = `latitude=${lat.toFixed(1)}&longitude=${lng.toFixed(1)}`;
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
      const response = await fetch(`https://api.open-meteo.com/v1/forecast?${cell}&daily=weather_code,sunrise,sunset&forecast_days=1&timezone=Asia%2FManila&timeformat=unixtime`, { signal: controller.signal });
      if (!response.ok) throw new Error("Weather unavailable");
      const data = await response.json();
      if (request === controller && today === manilaDay()) {
        report = data;
        forecasts.set(cell, data);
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
