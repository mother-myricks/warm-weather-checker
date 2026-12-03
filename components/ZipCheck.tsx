"use client";

import { useState } from "react";
import type { LocationWeather } from "@/lib/weather";
import { levelFor, shortDate, type Settings } from "@/lib/status";
import { WeatherIcon } from "./WeatherIcon";

// Look up the weather for any ZIP code typed in by hand.
export function ZipCheck({ settings }: { settings: Settings }) {
  const [zip, setZip] = useState("");
  const [result, setResult] = useState<LocationWeather | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function check(e: React.FormEvent) {
    e.preventDefault();
    const z = zip.trim();
    if (!/^\d{5}$/.test(z)) {
      setError("Enter a 5-digit US ZIP code.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/weather", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ zips: [z] }),
      });
      if (!res.ok) throw new Error();
      const data: { locations: LocationWeather[] } = await res.json();
      const loc = data.locations[0];
      if (!loc?.ok) {
        setResult(null);
        setError(loc?.error === "ZIP code not found" ? `ZIP code ${z} wasn't found.` : "Weather couldn't be loaded. Try again in a minute.");
      } else setResult(loc);
    } catch {
      setResult(null);
      setError("Weather couldn't be loaded. Try again in a minute.");
    } finally {
      setLoading(false);
    }
  }

  const days = (result?.days ?? []).filter((d) => d.hi !== null && (!result?.today || d.date >= result.today)).slice(0, 7);
  const warmest = days.reduce<number | null>((m, d) => (d.hi !== null && (m === null || d.hi > m) ? d.hi : m), result?.todayHigh ?? null);
  const level = levelFor(warmest, settings);
  const status = level === 2 ? "Hold" : level === 1 ? "Watch" : "OK";

  return (
    <section className="zipcard" aria-labelledby="zipcheck-title">
      <h2 id="zipcheck-title" style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>
        Check a ZIP code
      </h2>
      <form onSubmit={check} style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", marginTop: 12 }}>
        <label htmlFor="zipcheck" className="dim" style={{ fontSize: 13 }}>
          ZIP code
        </label>
        <input
          id="zipcheck"
          inputMode="numeric"
          autoComplete="postal-code"
          maxLength={5}
          value={zip}
          onChange={(e) => {
            setZip(e.target.value.replace(/\D/g, ""));
            setError(null);
          }}
          placeholder="05452"
          style={{ width: 110, height: 40, border: "1px solid var(--line-2)", borderRadius: 8, padding: "0 10px", font: "inherit" }}
        />
        <button type="submit" className="btn primary" disabled={loading}>
          {loading ? "Checking…" : "Check weather"}
        </button>
        {error && (
          <span className="err" role="alert">
            {error}
          </span>
        )}
      </form>

      {result && (
        <div style={{ marginTop: 16, display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
            <strong style={{ fontSize: 15 }}>
              {result.place} {result.zip}
            </strong>
            <span className={`pill ${status}`}>{status}</span>
            <span className="dim" style={{ fontSize: 13 }}>
              Now {result.nowTemp ?? "–"}° · today&apos;s high {result.todayHigh ?? "–"}°
            </span>
          </div>
          <div className="fclist">
            {days.map((d) => (
              <div className={`fcrow l${levelFor(d.hi, settings)}`} key={d.date}>
                <span style={{ width: 120, fontWeight: 500 }}>{d.date === result.today ? `Today · ${shortDate(d.date)}` : shortDate(d.date)}</span>
                <WeatherIcon icon={d.icon} />
                <span style={{ flex: 1, color: "var(--ink-2)" }}>{d.summary}</span>
                <span className="dim" style={{ width: 90 }}>
                  {d.pop ? `${d.pop}% precip` : "Dry"}
                </span>
                <span style={{ width: 80, textAlign: "right" }}>
                  <b>{d.hi ?? "–"}°</b> / {d.lo ?? "–"}°
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
