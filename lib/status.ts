import type { Shipment } from "./orders";
import type { DayForecast, LocationWeather } from "./weather";

export type Settings = { watchAt: number; holdAt: number };
export const DEFAULT_SETTINGS: Settings = { watchAt: 69, holdAt: 73 };

export type Level = 0 | 1 | 2; // ok, watch, hold
export type Status = "Hold" | "Watch" | "OK" | "Waiting" | "Past" | "No weather";

export type WindowCell =
  | { kind: "day"; date: string; isArrival: boolean; day: DayForecast; level: Level }
  | { kind: "missing"; date: string; isArrival: boolean; reason: "past" | "later" };

export type Evaluated = {
  shipment: Shipment;
  weather?: LocationWeather;
  window: WindowCell[];
  hasForecast: boolean;
  forecastStarts: string | null;
  todayLevel: Level;
  level: Level;
  status: Status;
  warmest: { date: string; hi: number } | null;
};

const DAY_MS = 86400000;

export function addDays(iso: string, n: number) {
  const d = new Date(iso + "T12:00:00Z");
  return new Date(d.getTime() + n * DAY_MS).toISOString().slice(0, 10);
}

export function localToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function shortDate(iso: string) {
  const d = new Date(iso + "T12:00:00Z");
  const dow = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getUTCDay()];
  return `${dow} ${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
}

export function longDate(iso: string) {
  const d = new Date(iso + "T12:00:00Z");
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
}

export function levelFor(temp: number | null | undefined, s: Settings): Level {
  if (temp === null || temp === undefined) return 0;
  if (temp >= s.holdAt) return 2;
  if (temp >= s.watchAt) return 1;
  return 0;
}

export function evaluate(shipment: Shipment, weather: LocationWeather | undefined, s: Settings, browserToday: string): Evaluated {
  const today = weather?.today ?? browserToday;
  const start = shipment.asap ? today : addDays(shipment.arrival, -4);
  const byDate = new Map((weather?.days ?? []).map((d) => [d.date, d]));

  const window: WindowCell[] = Array.from({ length: 5 }, (_, i) => {
    const date = addDays(start, i);
    const isArrival = !shipment.asap && i === 4;
    const day = byDate.get(date);
    if (day && date >= today && day.hi !== null) return { kind: "day", date, isArrival, day, level: levelFor(day.hi, s) };
    return { kind: "missing", date, isArrival, reason: date < today ? "past" : "later" };
  });

  const days = window.filter((c): c is Extract<WindowCell, { kind: "day" }> => c.kind === "day");
  const hasForecast = days.length > 0;
  const todayLevel = levelFor(weather?.todayHigh, s);
  const level = Math.max(todayLevel, ...days.map((d) => d.level)) as Level;

  let warmest: Evaluated["warmest"] = null;
  for (const d of days) if (!warmest || (d.day.hi ?? -999) > warmest.hi) warmest = { date: d.date, hi: d.day.hi! };

  const past = !shipment.asap && shipment.arrival < today;
  let status: Status;
  if (!weather || !weather.ok) status = "No weather";
  else if (level === 2) status = "Hold";
  else if (level === 1) status = "Watch";
  else if (past) status = "Past";
  else if (!hasForecast) status = "Waiting";
  else status = "OK";

  const firstLater = window.find((c) => c.kind === "missing" && c.reason === "later");
  const lastForecastDay = weather?.days.length ? weather.days[weather.days.length - 1].date : addDays(today, 6);
  const horizon = Math.max(0, Math.round((Date.parse(lastForecastDay) - Date.parse(today)) / DAY_MS));
  const forecastStarts = !hasForecast && firstLater ? addDays(firstLater.date, -horizon) : null;

  return { shipment, weather, window, hasForecast, forecastStarts, todayLevel, level, status, warmest };
}
