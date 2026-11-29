"use client";

import { useEffect, useRef } from "react";
import type { Evaluated, Settings } from "@/lib/status";
import { levelFor, longDate, shortDate } from "@/lib/status";
import { WeatherIcon } from "./WeatherIcon";

export function OrderDialog({ row, settings, onClose }: { row: Evaluated | null; settings: Settings; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (row && !d.open) d.showModal();
    if (!row && d.open) d.close();
  }, [row]);

  const s = row?.shipment;
  const w = row?.weather;
  const days = (w?.days ?? []).slice(0, 7);

  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="dlg-title">
      {row && s && (
        <div className="dlg">
          <div className="top">
            <div>
              <h2 id="dlg-title">
                Order {s.order}
                {s.recipientCount > 1 ? ` · recipient ${s.recipientIndex} of ${s.recipientCount}` : ""}
              </h2>
              <p className="sub">
                Ordered {longDate(s.orderDate)} by {s.buyer}
              </p>
            </div>
            <span className={`pill ${row.status.split(" ")[0]}`}>{row.status}</span>
          </div>

          <div className="facts">
            <div className="fact">
              <div className="k">Ship to</div>
              <div style={{ fontWeight: 500 }}>{s.shipTo}</div>
              <div>
                {s.city}, {s.state} {s.zip}
              </div>
            </div>
            <div className="fact">
              <div className="k">Requested arrival</div>
              {s.asap ? <span className="asap">ASAP</span> : <div style={{ fontWeight: 500 }}>{longDate(s.arrival)}</div>}
            </div>
            <div className="fact">
              <div className="k">Today at the address</div>
              {w?.ok ? (
                <>
                  <div style={{ fontWeight: 500 }}>{w.nowTemp ?? "–"}° now</div>
                  <div>
                    High {w.todayHigh ?? "–"}°, {w.todaySummary?.toLowerCase()}
                  </div>
                </>
              ) : (
                <div>{w?.error ?? "Not loaded yet"}</div>
              )}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <strong style={{ fontSize: 15 }}>Items</strong>
            {s.items.map((i) => (
              <div className="itemrow" key={i.sku}>
                <span>
                  {i.qty > 1 ? `${i.qty} × ` : ""}
                  {i.name ?? i.sku}
                </span>
                {i.chocolate ? <span className="tag">Chocolate</span> : <span className="dim">Not checked</span>}
              </div>
            ))}
          </div>

          {w?.ok && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <strong style={{ fontSize: 15 }}>Forecast in {s.city}, {s.state}</strong>
              <div className="fclist">
                {days.map((d) => {
                  const l = levelFor(d.hi, settings);
                  const isArrival = !s.asap && d.date === s.arrival;
                  return (
                    <div className={`fcrow l${l}`} key={d.date}>
                      <span style={{ width: 140, fontWeight: 500 }}>
                        {isArrival ? "Arrival · " : ""}
                        {shortDate(d.date)}
                      </span>
                      <WeatherIcon icon={d.icon} />
                      <span style={{ flex: 1, color: "var(--ink-2)" }}>{d.summary}</span>
                      <span className="dim" style={{ width: 90 }}>
                        {d.pop ? `${d.pop}% precip` : "Dry"}
                      </span>
                      <span style={{ width: 80, textAlign: "right" }}>
                        <b>{d.hi ?? "–"}°</b> / {d.lo ?? "–"}°
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {row.level > 0 && (
            <div className={`alert l${row.level}`}>
              <strong>
                {row.warmest && row.warmest.hi >= (w?.todayHigh ?? -999)
                  ? `High of ${row.warmest.hi}°F on ${shortDate(row.warmest.date)}`
                  : `High of ${w?.todayHigh}°F there today`}
              </strong>
              <div>
                Warm enough to soften chocolate in transit. Think about a cold pack, or timing the shipment around the warm
                days.
              </div>
            </div>
          )}

          <div className="actions">
            <button type="button" className="btn primary" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
