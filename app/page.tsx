"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import defaultProducts from "@/data/chocolate-products.json";
import { hasChocolate, parseOrdersCsv, type ProductList, type Shipment } from "@/lib/orders";
import { DEFAULT_SETTINGS, evaluate, localToday, longDate, shortDate, type Evaluated, type Settings } from "@/lib/status";
import type { LocationWeather } from "@/lib/weather";
import { downloadXlsx } from "@/lib/export";
import { Upload } from "@/components/Upload";
import { OrderDialog } from "@/components/OrderDialog";
import { WeatherIcon } from "@/components/WeatherIcon";

const KEY = {
  shipments: "cw.shipments",
  fileName: "cw.fileName",
  products: "cw.products",
  productSource: "cw.productSource",
  settings: "cw.settings",
};
const REFRESH_MS = 30 * 60 * 1000;

function load<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage full or blocked: the page still works for this visit
  }
}

type Filter = "all" | "watch" | "hold";

export default function Home() {
  const [ready, setReady] = useState(false);
  const [rawShipments, setRawShipments] = useState<Shipment[]>([]);
  const [fileName, setFileName] = useState<string | null>(null);
  const [products, setProducts] = useState<ProductList>(defaultProducts as ProductList);
  const [productSource, setProductSource] = useState("chocolate_products.xlsx (built in)");
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [weather, setWeather] = useState<Record<string, LocationWeather>>({});
  const [loading, setLoading] = useState(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [showUpload, setShowUpload] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [today, setToday] = useState("");

  useEffect(() => {
    setRawShipments(load(KEY.shipments, []));
    setFileName(load(KEY.fileName, null));
    setProducts(load(KEY.products, defaultProducts as ProductList));
    setProductSource(load(KEY.productSource, "chocolate_products.xlsx (built in)"));
    setSettings({ ...DEFAULT_SETTINGS, ...load(KEY.settings, {}) });
    setToday(localToday());
    setReady(true);
  }, []);

  // Chocolate flags always follow the current product list.
  const shipments = useMemo(
    () =>
      rawShipments.map((s) => ({
        ...s,
        items: s.items.map((i) => ({ ...i, name: products[i.sku] ?? null, chocolate: i.sku in products })),
      })),
    [rawShipments, products],
  );
  const chocolate = useMemo(() => shipments.filter(hasChocolate), [shipments]);
  const zips = useMemo(() => [...new Set(chocolate.map((s) => s.zip))].sort(), [chocolate]);

  const refresh = useCallback(async () => {
    if (!zips.length) return;
    setLoading(true);
    setWeatherError(null);
    try {
      const res = await fetch("/api/weather", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ zips }),
      });
      if (!res.ok) throw new Error(`The weather lookup failed (${res.status}).`);
      const data: { locations: LocationWeather[] } = await res.json();
      setWeather(Object.fromEntries(data.locations.map((l) => [l.zip, l])));
      setUpdatedAt(new Date());
      setToday(localToday());
      const failed = data.locations.filter((l) => !l.ok).length;
      if (failed) setWeatherError(`Weather couldn't be loaded for ${failed} address${failed > 1 ? "es" : ""}. Try Refresh in a minute.`);
    } catch (e) {
      setWeatherError(e instanceof Error ? e.message : "The weather lookup failed.");
    } finally {
      setLoading(false);
    }
  }, [zips]);

  useEffect(() => {
    if (!ready) return;
    refresh();
    const t = setInterval(refresh, REFRESH_MS);
    return () => clearInterval(t);
  }, [ready, refresh]);

  const rows: Evaluated[] = useMemo(
    () => chocolate.map((s) => evaluate(s, weather[s.zip], settings, today || localToday())),
    [chocolate, weather, settings, today],
  );
  const asapRows = rows.filter((r) => r.shipment.asap);
  const datedRows = rows
    .filter((r) => !r.shipment.asap)
    .sort((a, b) => a.shipment.arrival.localeCompare(b.shipment.arrival) || a.shipment.order.localeCompare(b.shipment.order));
  const keep = (r: Evaluated) => filter === "all" || (filter === "watch" ? r.level > 0 : r.level === 2);
  const nWatch = rows.filter((r) => r.level === 1).length;
  const nHold = rows.filter((r) => r.level === 2).length;
  const nWaiting = rows.filter((r) => r.status === "Waiting").length;
  const noChoc = useMemo(() => {
    const byOrder = new Map<string, { total: number; without: number }>();
    for (const s of shipments) {
      const e = byOrder.get(s.order) ?? { total: 0, without: 0 };
      e.total++;
      if (!hasChocolate(s)) e.without++;
      byOrder.set(s.order, e);
    }
    return [...byOrder.entries()]
      .filter(([, e]) => e.without > 0)
      .map(([o, e]) => (e.without === e.total ? o : `${o} (${e.without} of ${e.total} recipients)`));
  }, [shipments]);
  const openRow = rows.find((r) => r.shipment.id === openId) ?? null;

  function onOrders(text: string, name: string) {
    const { shipments: parsed } = parseOrdersCsv(text, products);
    if (!parsed.length) return "No orders found in that file. Is it the web orders export?";
    setRawShipments(parsed);
    setFileName(`${name} · ${parsed.length} shipments · uploaded ${new Date().toLocaleString()}`);
    save(KEY.shipments, parsed);
    save(KEY.fileName, `${name} · ${parsed.length} shipments · uploaded ${new Date().toLocaleString()}`);
    setWeather({});
    setShowUpload(false);
    return null;
  }
  function onProducts(list: ProductList, name: string) {
    setProducts(list);
    setProductSource(name);
    save(KEY.products, list);
    save(KEY.productSource, name);
  }
  function setThreshold(k: keyof Settings, v: string) {
    const n = Number(v);
    if (!Number.isFinite(n)) return;
    const next = { ...settings, [k]: n };
    setSettings(next);
    save(KEY.settings, next);
  }
  function clearAll() {
    if (!confirm("Remove the uploaded orders from this browser?")) return;
    localStorage.removeItem(KEY.shipments);
    localStorage.removeItem(KEY.fileName);
    setRawShipments([]);
    setFileName(null);
    setWeather({});
  }

  if (!ready) return null;

  if (!rawShipments.length || showUpload) {
    return (
      <Upload
        products={products}
        productSource={productSource}
        currentFile={rawShipments.length ? fileName : null}
        onOrders={onOrders}
        onProducts={onProducts}
        onCancel={rawShipments.length ? () => setShowUpload(false) : undefined}
      />
    );
  }

  const groups = [
    { title: "ASAP", note: "ship as soon as possible, so today and the next 4 days", rows: asapRows.filter(keep) },
    { title: "Requested arrival date", note: "the 5 days up to the date the customer asked for", rows: datedRows.filter(keep) },
  ].filter((g) => g.rows.length);

  return (
    <main className="wrap">
      <div className="top">
        <div>
          <h1>Chocolate order weather</h1>
          <p className="sub">
            Today&apos;s weather and the 5 days up to each requested arrival date, at the ship-to address.{" "}
            {loading ? "Updating…" : updatedAt ? `Updated ${updatedAt.toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" })}.` : ""}
          </p>
        </div>
        <div className="actions">
          <button type="button" className="btn primary" onClick={() => setShowUpload(true)}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 16V4M7 9l5-5 5 5M5 20h14" />
            </svg>
            Upload orders
          </button>
          <button type="button" className="btn" onClick={refresh} disabled={loading}>
            {loading ? "Refreshing…" : "Refresh weather"}
          </button>
          <button type="button" className="btn" onClick={() => downloadXlsx([...asapRows, ...datedRows], settings)}>
            Download .xlsx
          </button>
        </div>
      </div>

      {weatherError && (
        <p className="err" role="alert">
          {weatherError}
        </p>
      )}

      <div className="metrics">
        <div className="metric">
          <div className="k">Chocolate shipments</div>
          <div className="v">{rows.length}</div>
          <div className="n">
            {asapRows.length} ASAP · {datedRows.length} with a date
          </div>
        </div>
        <div className="metric">
          <div className="k">Waiting for forecast</div>
          <div className="v">{nWaiting}</div>
          <div className="n">Today&apos;s weather still checked</div>
        </div>
        <div className="metric watch">
          <div className="k">
            Watch ({settings.watchAt}–{settings.holdAt - 1}°F)
          </div>
          <div className="v">{nWatch}</div>
        </div>
        <div className="metric hold">
          <div className="k">Hold ({settings.holdAt}°F and up)</div>
          <div className="v">{nHold}</div>
        </div>
      </div>

      <div className="bar">
        <div className="chips" role="group" aria-label="Filter orders">
          {(
            [
              ["all", `All ${rows.length}`],
              ["watch", "Watch or hold"],
              ["hold", "Hold only"],
            ] as const
          ).map(([id, label]) => (
            <button key={id} type="button" className="chip" aria-pressed={filter === id} onClick={() => setFilter(id)}>
              {label}
            </button>
          ))}
        </div>
        <div className="legend">
          <span className="thresholds">
            <label>
              Watch from{" "}
              <input type="number" value={settings.watchAt} onChange={(e) => setThreshold("watchAt", e.target.value)} aria-label="Watch threshold °F" />
              °F
            </label>
            <label>
              Hold from{" "}
              <input type="number" value={settings.holdAt} onChange={(e) => setThreshold("holdAt", e.target.value)} aria-label="Hold threshold °F" />
              °F
            </label>
          </span>
          <span>
            <i className="sw" style={{ background: "var(--watch-bg)" }} />
            Watch
          </span>
          <span>
            <i className="sw" style={{ background: "var(--hold-bg)" }} />
            Hold
          </span>
          <span>
            <i className="sw" style={{ border: "2px solid var(--teal)" }} />
            Requested arrival
          </span>
        </div>
      </div>

      <div className="tablebox">
        <table>
          <thead>
            <tr>
              <th style={{ width: 84, paddingLeft: 14 }}>Order</th>
              <th style={{ width: 160 }}>Ship to</th>
              <th style={{ width: 190 }}>Chocolate items</th>
              <th style={{ width: 92 }}>Requested arrival</th>
              <th className="today" style={{ width: 100 }}>
                Today
              </th>
              <th className="fc" colSpan={5}>
                5-day forecast
              </th>
              <th style={{ width: 84 }}>Status</th>
            </tr>
          </thead>
          {groups.length === 0 && (
            <tbody>
              <tr>
                <td colSpan={11} className="first dim">
                  Nothing matches this filter.
                </td>
              </tr>
            </tbody>
          )}
          {groups.map((g) => (
            <tbody key={g.title}>
              <tr className="group">
                <td colSpan={11}>
                  {g.title} <span>· {g.note}</span>
                </td>
              </tr>
              {g.rows.map((r) => (
                <Row key={r.shipment.id} r={r} onOpen={() => setOpenId(r.shipment.id)} />
              ))}
            </tbody>
          ))}
        </table>
      </div>

      {noChoc.length > 0 && (
        <details className="card">
          <summary>No chocolate, no weather check: {noChoc.length} orders</summary>
          <p>{noChoc.join(" · ")}</p>
        </details>
      )}

      <p className="foot">
        Orders: {fileName}.{" "}
        <button type="button" className="orderlink" style={{ fontWeight: 400, fontSize: 12 }} onClick={clearAll}>
          Remove from this browser
        </button>
        <br />
        Weather: National Weather Service (api.weather.gov), about 7 days ahead. Refreshes every 30 minutes while this page is open.
      </p>

      <OrderDialog row={openRow} settings={settings} onClose={() => setOpenId(null)} />
    </main>
  );
}

function Row({ r, onOpen }: { r: Evaluated; onOpen: () => void }) {
  const s = r.shipment;
  const w = r.weather;
  const choc = s.items.filter((i) => i.chocolate);
  const others = s.items.length - choc.length;
  return (
    <tr>
      <td className="first">
        <button type="button" className="orderlink" onClick={onOpen}>
          {s.order}
        </button>
        {s.recipientCount > 1 && (
          <div className="dim">
            {s.recipientIndex} of {s.recipientCount}
          </div>
        )}
      </td>
      <td>
        <div style={{ fontWeight: 500 }}>{s.shipTo}</div>
        <div className="dim" style={{ fontSize: 13 }}>
          {s.city}, {s.state}
        </div>
      </td>
      <td style={{ color: "var(--ink-2)", lineHeight: 1.45 }}>
        {choc.map((i) => `${i.qty > 1 ? i.qty + " × " : ""}${i.name}`).join(", ")}
        {others > 0 && <div className="dim">+ {others} other item{others > 1 ? "s" : ""}</div>}
      </td>
      <td>{s.asap ? <span className="asap">ASAP</span> : <span style={{ fontWeight: 500 }}>{shortDate(s.arrival)}</span>}</td>
      <td className="today">
        {w?.ok ? (
          <div className={`box todaybox l${r.todayLevel}`}>
            <span className="lbl">Now {w.nowTemp ?? "–"}°</span>
            <span className="temps">
              <b>High {w.todayHigh ?? "–"}°</b>
            </span>
          </div>
        ) : (
          <div className="box todaybox">
            <span className="lbl">{w ? "Unavailable" : "Loading…"}</span>
          </div>
        )}
      </td>
      {r.hasForecast ? (
        r.window.map((c) => (
          <td className="cell" key={c.date}>
            {c.kind === "day" ? (
              <div className={`box l${c.level}${c.isArrival ? " arrival" : ""}`}>
                <span className="lbl">
                  {c.isArrival ? "Arrival · " : ""}
                  {shortDate(c.date)}
                </span>
                <span className="temps">
                  <WeatherIcon icon={c.day.icon} />
                  <b>{c.day.hi}°</b>
                  <span className="dim" style={{ fontSize: 13 }}>
                    {c.day.lo ?? "–"}°
                  </span>
                </span>
                <span className="lbl">{c.day.pop ? `${c.day.pop}% precip` : "Dry"}</span>
              </div>
            ) : (
              <div className={`box empty${c.isArrival ? " arrival" : ""}`}>
                <span className="lbl">
                  {c.isArrival ? "Arrival · " : ""}
                  {shortDate(c.date)}
                </span>
                <span style={{ fontSize: 12 }}>{c.reason === "past" ? "Past" : "Not yet"}</span>
              </div>
            )}
          </td>
        ))
      ) : (
        <td colSpan={5} className="cell" style={{ width: "auto" }}>
          <div className="wait">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l3 2" />
            </svg>
            <span>
              {r.status === "Past" || (!s.asap && r.window.every((c) => c.kind === "missing" && c.reason === "past"))
                ? `Requested arrival ${longDate(s.arrival)} has passed.`
                : !w
                  ? "Loading forecast…"
                  : !w.ok
                    ? "Weather unavailable for this ZIP code."
                    : `Too far out to forecast. Forecast starts ${r.forecastStarts ? longDate(r.forecastStarts) : "soon"}.`}
            </span>
          </div>
        </td>
      )}
      <td>
        <span className={`pill ${r.status.split(" ")[0]}`}>{r.status}</span>
      </td>
    </tr>
  );
}
