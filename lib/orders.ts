import Papa from "papaparse";

// Column positions in the web orders export (it has no header row).
// If the export layout ever changes, these are the only numbers to update.
export const COLUMNS = {
  buyerLast: 0,
  buyerFirst: 3,
  orderNumber: 25,
  orderDate: 30, // like 11/28/26
  firstItem: 32, // item code, then quantity, repeated
  itemSlots: 5,
  shipLast: 42,
  shipFirst: 43,
  shipCity: 47,
  shipState: 48,
  shipZip: 49,
  requestedArrival: 50, // like 2026-12-18 (called "Ship on" in the export)
} as const;

export type Item = { sku: string; qty: number; name: string | null; chocolate: boolean };

// Only what the tracker needs. Card numbers, emails, phones and gift notes are never kept.
export type Shipment = {
  id: string;
  order: string;
  recipientIndex: number;
  recipientCount: number;
  buyer: string;
  shipTo: string;
  city: string;
  state: string;
  zip: string;
  items: Item[];
  orderDate: string; // yyyy-mm-dd
  arrival: string; // yyyy-mm-dd
  asap: boolean;
};

export type ProductList = Record<string, string>; // normalized SKU -> product name

export function normalizeSku(s: string) {
  return s.replace(/\s+/g, " ").trim().toUpperCase();
}

function clean(s: string | undefined) {
  return (s ?? "").replace(/\s+/g, " ").trim();
}

function titleIfShouting(s: string) {
  if (s && s === s.toUpperCase() && /[A-Z]/.test(s)) {
    return s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
  }
  if (s && s === s.toLowerCase()) return s.replace(/\b\w/g, (c) => c.toUpperCase());
  return s;
}

function toIsoDate(s: string): string {
  const t = clean(s);
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (m) {
    const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    return `${y}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
  }
  return "";
}

export function parseOrdersCsv(text: string, products: ProductList): { shipments: Shipment[]; skipped: number } {
  const parsed = Papa.parse<string[]>(text, { skipEmptyLines: true });
  const rows = parsed.data.filter((r) => Array.isArray(r) && r.length > COLUMNS.requestedArrival);
  const skipped = parsed.data.length - rows.length;

  const counts = new Map<string, number>();
  for (const r of rows) {
    const o = clean(r[COLUMNS.orderNumber]);
    counts.set(o, (counts.get(o) ?? 0) + 1);
  }
  const seen = new Map<string, number>();

  const shipments = rows.map((r): Shipment => {
    const order = clean(r[COLUMNS.orderNumber]);
    const idx = (seen.get(order) ?? 0) + 1;
    seen.set(order, idx);

    const items: Item[] = [];
    for (let i = 0; i < COLUMNS.itemSlots; i++) {
      const sku = normalizeSku(r[COLUMNS.firstItem + i * 2] ?? "");
      if (!sku) continue;
      const qty = Number(clean(r[COLUMNS.firstItem + i * 2 + 1])) || 1;
      const name = products[sku] ?? null;
      items.push({ sku, qty, name, chocolate: name !== null });
    }

    const orderDate = toIsoDate(r[COLUMNS.orderDate]);
    const arrival = toIsoDate(r[COLUMNS.requestedArrival]);
    return {
      id: `${order}-${idx}`,
      order,
      recipientIndex: idx,
      recipientCount: counts.get(order) ?? 1,
      buyer: titleIfShouting(`${clean(r[COLUMNS.buyerFirst])} ${clean(r[COLUMNS.buyerLast])}`.trim()),
      shipTo: titleIfShouting(`${clean(r[COLUMNS.shipFirst])} ${clean(r[COLUMNS.shipLast])}`.trim()),
      city: titleIfShouting(clean(r[COLUMNS.shipCity])),
      state: clean(r[COLUMNS.shipState]).toUpperCase(),
      zip: clean(r[COLUMNS.shipZip]).slice(0, 5),
      items,
      orderDate,
      arrival: arrival || orderDate,
      // The shop's form puts the order date in the arrival field when the customer picks "as soon as possible".
      asap: !arrival || arrival <= orderDate,
    };
  });

  return { shipments, skipped };
}

export function hasChocolate(s: Shipment) {
  return s.items.some((i) => i.chocolate);
}
