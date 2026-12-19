// ---------- 1. Fallback data ----------
// Shown only until live data loads (or if loading fails).
// Live data is converted into this same shape. Temperatures are always in °C.
const sampleWeather = {
  city: "Vadodara",
  current: {
    date: "2026-12-10",
    time: "2:00 pm",
    tempC: 32,
    feelsLikeC: 31,
    highC: 32,
    lowC: 17,
    condition: "sunny",
    windKmh: 10,
    windDirection: "NE",
    humidity: 17,
  },
  hourly: [
    { time: "Now",  tempC: 32, condition: "sunny",       rain: 0 },
    { time: "3 pm", tempC: 32, condition: "sunny",       rain: 0 },
    { time: "4 pm", tempC: 31, condition: "sunny",       rain: 0 },
    { time: "5 pm", tempC: 30, condition: "sunny",       rain: 0 },
    { time: "6 pm", tempC: 27, condition: "clear night", rain: 0 },
    { time: "7 pm", tempC: 25, condition: "clear night", rain: 0 },
  ],
  details: [
    { icon: "☀️", label: "UV index",   value: "5",        note: "Moderate",       tip: "Wear sunscreen if you’re outside in the afternoon." },
    { icon: "🌅", label: "Sunrise",    value: "7:03 am",  note: "Sunset 5:52 pm", tip: "Nearly 11 hours of daylight today." },
    { icon: "🧭", label: "Pressure",   value: "1013 hPa", note: "Normal",         tip: "Dry, settled weather is expected." },
    { icon: "👁️", label: "Visibility", value: "6 km",     note: "Light haze",     tip: "Distant views may look slightly hazy." },
  ],
  daily: [
    { date: "2026-12-10", condition: "sunny", maxC: 32, minC: 17, rain: 0 },
    { date: "2026-12-11", condition: "sunny", maxC: 31, minC: 18, rain: 0 },
    { date: "2026-12-12", condition: "sunny", maxC: 30, minC: 17, rain: 0 },
    { date: "2026-12-13", condition: "sunny", maxC: 29, minC: 15, rain: 0 },
    { date: "2026-12-14", condition: "sunny", maxC: 29, minC: 14, rain: 0 },
    { date: "2026-12-15", condition: "sunny", maxC: 30, minC: 13, rain: 0 },
    { date: "2026-12-16", condition: "sunny", maxC: 29, minC: 13, rain: 0 },
  ],
};

// ---------- 2. State ----------
let unit = "C";            // "C" or "F"
let weather = sampleWeather; // the data currently shown
let currentPlace = null;     // last city found, used for auto-refresh
let requestId = 0;           // ignores answers from outdated searches

const GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const DEFAULT_CITY = "Vadodara";
const REFRESH_MS = 10 * 60 * 1000; // refresh every 10 minutes

// ---------- 3. Helpers ----------
const $ = (selector) => document.querySelector(selector);

function toFahrenheit(c) {
  return (c * 9) / 5 + 32;
}

// Returns e.g. "32°" in the current unit.
function formatTemp(c) {
  const value = unit === "C" ? c : toFahrenheit(c);
  return `${Math.round(value)}°`;
}

function getWeatherEmoji(condition) {
  const emojis = {
    "sunny": "☀️",
    "clear night": "🌙",
    "partly cloudy": "⛅",
    "cloudy": "☁️",
    "rain": "🌧️",
    "storm": "⛈️",
    "snow": "❄️",
    "fog": "🌫️",
  };
  return emojis[condition.toLowerCase()] || "🌡️";
}

function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// timeZone "UTC" stops the weekday shifting by a day on some devices.
function getDayName(dateString, weekday = "short") {
  return new Date(dateString).toLocaleDateString("en-IN", { weekday, timeZone: "UTC" });
}

// "2026-12-19T14:15" -> "2:15 pm"
function formatClock(isoString) {
  const [hours, minutes] = isoString.slice(11, 16).split(":").map(Number);
  const period = hours >= 12 ? "pm" : "am";
  return `${hours % 12 || 12}:${String(minutes).padStart(2, "0")} ${period}`;
}

// "2026-12-19T15:00" -> "3 pm"
function formatHour(isoString) {
  const hours = Number(isoString.slice(11, 13));
  return `${hours % 12 || 12} ${hours >= 12 ? "pm" : "am"}`;
}

function windDirection(degrees) {
  const points = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return points[Math.round(degrees / 45) % 8];
}

// Turns the weather code from the API (WMO code) into a condition and a label.
function describeWeather(code, isDay = true) {
  if (code === 0) return isDay ? { condition: "sunny", label: "Sunny" } : { condition: "clear night", label: "Clear night" };
  if (code === 1) return isDay ? { condition: "sunny", label: "Mainly sunny" } : { condition: "clear night", label: "Mainly clear" };
  if (code === 2) return { condition: "partly cloudy", label: "Partly cloudy" };
  if (code === 3) return { condition: "cloudy", label: "Overcast" };
  if (code === 45 || code === 48) return { condition: "fog", label: "Foggy" };
  if (code >= 51 && code <= 57) return { condition: "rain", label: "Drizzle" };
  if (code >= 61 && code <= 67) return { condition: "rain", label: "Rain" };
  if (code >= 71 && code <= 77) return { condition: "snow", label: "Snow" };
  if (code >= 80 && code <= 82) return { condition: "rain", label: "Rain showers" };
  if (code === 85 || code === 86) return { condition: "snow", label: "Snow showers" };
  if (code >= 95) return { condition: "storm", label: "Thunderstorm" };
  return { condition: "cloudy", label: "Cloudy" };
}

function describeUv(uv) {
  if (uv < 3) return { note: "Low", tip: "No sun protection needed for most people." };
  if (uv < 6) return { note: "Moderate", tip: "Wear sunscreen if you’re outside around midday." };
  if (uv < 8) return { note: "High", tip: "Use sunscreen and look for shade at midday." };
  if (uv < 11) return { note: "Very high", tip: "Cover up and avoid the midday sun." };
  return { note: "Extreme", tip: "Stay out of the sun around midday if you can." };
}

function describePressure(hpa) {
  if (hpa < 1005) return { note: "Low", tip: "Low pressure often brings clouds or rain." };
  if (hpa > 1020) return { note: "High", tip: "High pressure usually means calm, dry weather." };
  return { note: "Normal", tip: "No big pressure change is expected." };
}

function describeVisibility(km) {
  if (km >= 10) return { note: "Clear view", tip: "Good for driving and outdoor plans." };
  if (km >= 5) return { note: "Good", tip: "Distant views may look slightly hazy." };
  if (km >= 2) return { note: "Hazy", tip: "Take extra care when driving." };
  return { note: "Poor", tip: "Fog or heavy haze: drive carefully." };
}

// ---------- 4. Live data (Open-Meteo, no API key needed) ----------
async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Request failed (${response.status})`);
  return response.json();
}

// City name -> { name, country, latitude, longitude } or null
async function findCity(query) {
  const url = `${GEOCODING_URL}?name=${encodeURIComponent(query)}&count=1&language=en&format=json`;
  const data = await fetchJson(url);
  return data.results && data.results.length > 0 ? data.results[0] : null;
}

function fetchForecast(place) {
  const params = new URLSearchParams({
    latitude: place.latitude,
    longitude: place.longitude,
    current: "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,pressure_msl,wind_speed_10m,wind_direction_10m",
    hourly: "temperature_2m,weather_code,precipitation_probability,visibility,uv_index,is_day",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset",
    timezone: "auto",
    forecast_days: 7,
  });
  return fetchJson(`${FORECAST_URL}?${params}`);
}

// Converts the API answer into the same shape as sampleWeather.
function parseWeather(api, place) {
  const c = api.current;
  const h = api.hourly;
  const d = api.daily;
  const now = describeWeather(c.weather_code, c.is_day === 1);

  // Find "this hour" in the hourly list, then take the next 6 hours.
  let start = h.time.findIndex((t) => t.startsWith(c.time.slice(0, 13)));
  if (start === -1) start = 0;

  const hourly = [];
  for (let i = start; i < Math.min(start + 6, h.time.length); i++) {
    const w = describeWeather(h.weather_code[i], h.is_day[i] === 1);
    hourly.push({
      time: i === start ? "Now" : formatHour(h.time[i]),
      tempC: h.temperature_2m[i],
      condition: w.condition,
      label: w.label,
      rain: h.precipitation_probability[i] ?? 0,
    });
  }

  const uv = describeUv(h.uv_index[start] ?? 0);
  const pressure = describePressure(c.pressure_msl);
  const visibilityKm = (h.visibility[start] ?? 10000) / 1000;
  const visibility = describeVisibility(visibilityKm);
  const daylightMin = Math.round((new Date(d.sunset[0]) - new Date(d.sunrise[0])) / 60000);

  return {
    city: place.country ? `${place.name}, ${place.country}` : place.name,
    current: {
      date: c.time.slice(0, 10),
      time: formatClock(c.time),
      tempC: c.temperature_2m,
      feelsLikeC: c.apparent_temperature,
      highC: d.temperature_2m_max[0],
      lowC: d.temperature_2m_min[0],
      condition: now.condition,
      label: now.label,
      windKmh: Math.round(c.wind_speed_10m),
      windDirection: windDirection(c.wind_direction_10m),
      humidity: Math.round(c.relative_humidity_2m),
    },
    hourly,
    details: [
      { icon: "☀️", label: "UV index", value: (h.uv_index[start] ?? 0).toFixed(1), ...uv },
      { icon: "🌅", label: "Sunrise", value: formatClock(d.sunrise[0]), note: `Sunset ${formatClock(d.sunset[0])}`,
        tip: `About ${Math.floor(daylightMin / 60)} h ${daylightMin % 60} min of daylight today.` },
      { icon: "🧭", label: "Pressure", value: `${Math.round(c.pressure_msl)} hPa`, ...pressure },
      { icon: "👁️", label: "Visibility", value: `${visibilityKm >= 10 ? Math.round(visibilityKm) : visibilityKm.toFixed(1)} km`, ...visibility },
    ],
    daily: d.time.map((date, i) => {
      const w = describeWeather(d.weather_code[i], true);
      return {
        date,
        condition: w.condition,
        label: w.label,
        maxC: d.temperature_2m_max[i],
        minC: d.temperature_2m_min[i],
        rain: d.precipitation_probability_max[i] ?? 0,
      };
    }),
  };
}

async function loadWeather(query) {
  const thisRequest = ++requestId;
  setLoading(true);
  showMessage(`Loading weather for ${query}…`);
  try {
    const place = await findCity(query);
    if (thisRequest !== requestId) return;
    if (!place) {
      showMessage(`No city found for “${query}”. Check the spelling and try again.`, true);
      return;
    }
    const forecast = await fetchForecast(place);
    if (thisRequest !== requestId) return;
    weather = parseWeather(forecast, place);
    currentPlace = place;
    render();
    showMessage(`Live weather for ${weather.city}. Updates every 10 minutes.`);
  } catch (error) {
    if (thisRequest !== requestId) return;
    console.error(error);
    const extra = weather === sampleWeather ? " Showing sample data instead." : "";
    showMessage(`Couldn’t load live weather. Check your internet connection and try again.${extra}`, true);
  } finally {
    if (thisRequest === requestId) setLoading(false);
  }
}

// Quietly re-fetch the same city so the page stays current.
async function refreshWeather() {
  if (!currentPlace) return;
  try {
    weather = parseWeather(await fetchForecast(currentPlace), currentPlace);
    render();
  } catch (error) {
    console.error("Auto-refresh failed", error);
  }
}

// ---------- 5. Render functions ----------
function renderCurrent(data) {
  $(".current-city").textContent = weather.city;
  $(".current-date").textContent = `${getDayName(data.date, "long")}, ${data.time}`;
  $(".current-temp").textContent = `${formatTemp(data.tempC)}${unit}`;
  const label = data.label || capitalize(data.condition);
  $(".current-condition").textContent = label;
  $(".current-range").textContent =
    `High ${formatTemp(data.highC)}, low ${formatTemp(data.lowC)}. Feels like ${formatTemp(data.feelsLikeC)}.`;
  const icon = $(".current-icon");
  icon.textContent = getWeatherEmoji(data.condition);
  icon.setAttribute("aria-label", label);
  $(".current-wind").textContent = `${data.windKmh} km/h ${data.windDirection}`;
  $(".current-humidity").textContent = `${data.humidity}%`;
}

function renderHourly(hours) {
  $(".hourly-row").innerHTML = hours
    .map(
      (hour) => `
        <li class="hour">
          <span>${hour.time}</span>
          <span class="hour-icon" role="img" aria-label="${hour.label || capitalize(hour.condition)}">${getWeatherEmoji(hour.condition)}</span>
          <strong>${formatTemp(hour.tempC)}</strong>
          <span class="hour-rain">💧 ${hour.rain}%</span>
        </li>`
    )
    .join("");
}

function renderDetails(items) {
  $(".stats").innerHTML = items
    .map(
      (item) => `
        <article class="stat-card">
          <h3><span aria-hidden="true">${item.icon}</span> ${item.label}</h3>
          <p class="stat-value">${item.value}</p>
          <p class="stat-note">${item.note}</p>
          <p class="stat-tip">${item.tip}</p>
        </article>`
    )
    .join("");
}

function renderForecast(days) {
  const weekMin = Math.min(...days.map((d) => d.minC));
  const weekMax = Math.max(...days.map((d) => d.maxC));
  const span = weekMax - weekMin || 1;

  $(".forecast-row").innerHTML = days
    .map((day) => {
      const x = (((day.minC - weekMin) / span) * 100).toFixed(1);
      const width = Math.max(((day.maxC - day.minC) / span) * 100, 4).toFixed(1);
      return `
        <li class="forecast-card">
          <span class="forecast-day">${getDayName(day.date)}</span>
          <span class="forecast-icon" role="img" aria-label="${day.label || capitalize(day.condition)}">${getWeatherEmoji(day.condition)}</span>
          <span class="forecast-max">${formatTemp(day.maxC)}</span>
          <span class="forecast-min">${formatTemp(day.minC)}</span>
          <svg class="range-bar" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true">
            <rect class="range-track" width="100" height="8" rx="4"/>
            <rect class="range-fill" x="${x}" width="${width}" height="8" rx="4"/>
          </svg>
          <span class="forecast-rain">💧 ${day.rain}%</span>
        </li>`;
    })
    .join("");
}

// Page colours follow the current condition.
function applyTheme(condition) {
  const themes = {
    "sunny": "sunny", "clear night": "night",
    "partly cloudy": "cloudy", "cloudy": "cloudy", "fog": "cloudy",
    "rain": "rain", "storm": "rain", "snow": "rain",
  };
  document.body.className = `theme-${themes[condition.toLowerCase()] || "sunny"}`;
}

function updateToggleButton() {
  const button = $(".unit-toggle");
  button.textContent = unit === "C" ? "Switch to °F" : "Switch to °C";
  button.setAttribute("aria-pressed", String(unit === "F"));
}

function render() {
  renderCurrent(weather.current);
  renderHourly(weather.hourly);
  renderDetails(weather.details);
  renderForecast(weather.daily);
  applyTheme(weather.current.condition);
  updateToggleButton();
}

// ---------- 6. Events ----------
const searchForm = $(".search-form");
const cityInput = $(".search-input");
const message = $(".search-message");

function showMessage(text, isError = false) {
  message.textContent = text;
  message.classList.toggle("is-error", isError);
}

function setLoading(isLoading) {
  $(".search-button").disabled = isLoading;
}

$(".unit-toggle").addEventListener("click", () => {
  unit = unit === "C" ? "F" : "C";
  render();
});

searchForm.addEventListener("submit", (event) => {
  event.preventDefault(); // stop the page reloading
  const city = cityInput.value.trim();

  if (!city) {
    showMessage("Please enter a city name.", true);
    cityInput.focus();
    return;
  }
  loadWeather(city);
});

// ---------- 7. Start ----------
render();                          // show sample data instantly
loadWeather(DEFAULT_CITY);         // then replace it with live data
setInterval(refreshWeather, REFRESH_MS);
