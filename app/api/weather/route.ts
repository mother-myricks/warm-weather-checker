import { lookup } from "zipcodes";
import { iconFor, type DayForecast, type LocationWeather } from "@/lib/weather";

// Weather comes from the US National Weather Service (api.weather.gov):
// free, no key, fine for business use, US addresses only, about 7 days ahead.
export const maxDuration = 60;

const NWS = "https://api.weather.gov";

function userAgent() {
  const contact = process.env.NWS_CONTACT_EMAIL || "contact-not-set";
  return `chocolate-weather-tracker (${contact})`;
}

async function getJson(url: string, revalidate: number, tries = 3): Promise<any> {
  let last: unknown;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": userAgent(), Accept: "application/geo+json" },
        next: { revalidate },
      });
      if (res.ok) return await res.json();
      last = new Error(`Weather service answered ${res.status}`);
      if (res.status === 404) break;
    } catch (e) {
      last = e;
    }
    await new Promise((r) => setTimeout(r, 400 * (i + 1)));
  }
  throw last;
}

type Period = {
  startTime: string;
  isDaytime: boolean;
  temperature: number;
  probabilityOfPrecipitation?: { value: number | null };
  shortForecast: string;
};

async function forZip(zip: string): Promise<LocationWeather> {
  const fetchedAt = new Date().toISOString();
  const info = lookup(zip);
  if (!info) return { zip, ok: false, error: "ZIP code not found", days: [], fetchedAt };
  try {
    const point = await getJson(`${NWS}/points/${info.latitude.toFixed(4)},${info.longitude.toFixed(4)}`, 86400);
    const [daily, hourly] = await Promise.all([
      getJson(point.properties.forecast, 1800),
      getJson(point.properties.forecastHourly, 1800),
    ]);
    const periods: Period[] = daily.properties.periods ?? [];
    const hours: Period[] = hourly.properties.periods ?? [];

    const byDate = new Map<string, DayForecast>();
    for (const p of periods) {
      const date = p.startTime.slice(0, 10);
      const pop = p.probabilityOfPrecipitation?.value ?? 0;
      const d = byDate.get(date) ?? { date, hi: null, lo: null, pop: 0, summary: "", icon: "cloud" as const };
      if (p.isDaytime) {
        d.hi = p.temperature;
        d.summary = p.shortForecast;
        d.icon = iconFor(p.shortForecast);
      } else {
        d.lo = p.temperature;
        if (!d.summary) {
          d.summary = p.shortForecast;
          d.icon = iconFor(p.shortForecast);
        }
      }
      d.pop = Math.max(d.pop, pop);
      byDate.set(date, d);
    }

    const today = (hours[0]?.startTime ?? periods[0]?.startTime ?? fetchedAt).slice(0, 10);
    const todayHours = hours.filter((h) => h.startTime.slice(0, 10) === today);
    const hourlyMax = todayHours.length ? Math.max(...todayHours.map((h) => h.temperature)) : null;
    const todayDay = byDate.get(today);
    const todayHigh = Math.max(todayDay?.hi ?? -999, hourlyMax ?? -999);
    if (todayDay && todayDay.hi === null && hourlyMax !== null) todayDay.hi = hourlyMax;

    return {
      zip,
      ok: true,
      place: `${info.city}, ${info.state}`,
      today,
      nowTemp: hours[0]?.temperature ?? null,
      todayHigh: todayHigh === -999 ? null : todayHigh,
      todaySummary: hours[0]?.shortForecast ?? todayDay?.summary ?? "",
      days: [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)),
      fetchedAt,
    };
  } catch (e) {
    return { zip, ok: false, error: e instanceof Error ? e.message : "Weather lookup failed", days: [], fetchedAt };
  }
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Send JSON like {\"zips\": [\"05452\"]}" }, { status: 400 });
  }
  const raw = (body as { zips?: unknown })?.zips;
  if (!Array.isArray(raw)) return Response.json({ error: "zips must be a list" }, { status: 400 });
  const zips = [...new Set(raw.map((z) => String(z).trim().slice(0, 5)).filter((z) => /^\d{5}$/.test(z)))];
  if (zips.length > 150) return Response.json({ error: "At most 150 ZIP codes at a time" }, { status: 400 });

  // A few at a time, to stay polite with the weather service.
  const results: LocationWeather[] = [];
  const queue = [...zips];
  await Promise.all(
    Array.from({ length: Math.min(5, queue.length) }, async () => {
      while (queue.length) {
        const z = queue.shift()!;
        results.push(await forZip(z));
      }
    }),
  );
  return Response.json({ locations: results });
}
