export type Icon = "sun" | "cloud" | "rain" | "snow";

export type DayForecast = {
  date: string; // yyyy-mm-dd, local to the address
  hi: number | null;
  lo: number | null;
  pop: number; // chance of precipitation, %
  summary: string;
  icon: Icon;
};

export type LocationWeather = {
  zip: string;
  ok: boolean;
  error?: string;
  place?: string;
  today?: string; // yyyy-mm-dd at the address
  nowTemp?: number | null;
  todayHigh?: number | null;
  todaySummary?: string;
  days: DayForecast[];
  fetchedAt: string;
};

export function iconFor(summary: string): Icon {
  const s = summary.toLowerCase();
  if (/snow|sleet|flurr|ice|wintry/.test(s)) return "snow";
  if (/rain|shower|thunder|drizzle|storm/.test(s)) return "rain";
  if (/sunny|clear/.test(s) && !/mostly cloudy/.test(s)) return "sun";
  return "cloud";
}
