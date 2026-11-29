import type { Evaluated, Settings } from "./status";
import { shortDate } from "./status";

const FILL = { watch: "FFFFE8BF", hold: "FFFBD0CC" };

export async function downloadXlsx(rows: Evaluated[], settings: Settings) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Chocolate weather");

  const header = [
    "Order", "Recipient", "Ship to", "City", "State", "ZIP", "Chocolate items", "Requested arrival",
    "Now °F", "Today high °F", "Day 1", "Day 2", "Day 3", "Day 4", "Day 5", "Status",
  ];
  ws.addRow(header).font = { bold: true };
  ws.views = [{ state: "frozen", ySplit: 1 }];

  for (const r of rows) {
    const s = r.shipment;
    const days = r.window.map((c) =>
      c.kind === "day"
        ? `${shortDate(c.date)}${c.isArrival ? " (arrival)" : ""}: ${c.day.hi}° / ${c.day.lo ?? "–"}°${c.day.pop ? `, ${c.day.pop}% precip` : ""}`
        : `${shortDate(c.date)}: ${c.reason === "past" ? "past" : "not forecast yet"}`,
    );
    const row = ws.addRow([
      s.order,
      s.recipientCount > 1 ? `${s.recipientIndex} of ${s.recipientCount}` : "",
      s.shipTo,
      s.city,
      s.state,
      s.zip,
      s.items.filter((i) => i.chocolate).map((i) => `${i.qty > 1 ? i.qty + " × " : ""}${i.name}`).join("; "),
      s.asap ? "ASAP" : s.arrival,
      r.weather?.nowTemp ?? "",
      r.weather?.todayHigh ?? "",
      ...days,
      r.status,
    ]);
    const paint = (col: number, level: number) => {
      if (level) row.getCell(col).fill = { type: "pattern", pattern: "solid", fgColor: { argb: level === 2 ? FILL.hold : FILL.watch } };
    };
    paint(10, r.todayLevel);
    r.window.forEach((c, i) => c.kind === "day" && paint(11 + i, c.level));
    paint(16, r.level);
  }

  ws.columns.forEach((c, i) => (c.width = [9, 10, 24, 18, 7, 8, 44, 16, 8, 12, 30, 30, 30, 30, 30, 11][i]));
  ws.addRow([]);
  ws.addRow([`Watch: high ${settings.watchAt}–${settings.holdAt - 1}°F. Hold: high ${settings.holdAt}°F and up. Weather: National Weather Service.`]);

  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `chocolate-weather-${new Date().toISOString().slice(0, 10)}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export async function readProductListXlsx(file: File): Promise<Record<string, string>> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await file.arrayBuffer());
  const ws = wb.worksheets[0];
  const out: Record<string, string> = {};
  let skuCol = 1;
  let nameCol = 2;
  ws.getRow(1).eachCell((cell, col) => {
    const v = String(cell.value ?? "").trim().toLowerCase();
    if (v === "sku") skuCol = col;
    if (v === "prodname" || v === "name" || v === "product") nameCol = col;
  });
  ws.eachRow((row, n) => {
    if (n === 1) return;
    const sku = String(row.getCell(skuCol).value ?? "").replace(/\s+/g, " ").trim().toUpperCase();
    if (!sku) return;
    out[sku] = String(row.getCell(nameCol).value ?? sku).replace(/&eacute;/g, "é").trim();
  });
  return out;
}
