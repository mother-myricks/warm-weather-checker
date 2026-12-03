"use client";

import { useRef, useState } from "react";
import { readProductListXlsx } from "@/lib/export";
import type { ProductList } from "@/lib/orders";
import type { Settings } from "@/lib/status";
import { ZipCheck } from "./ZipCheck";

type Props = {
  products: ProductList;
  settings: Settings;
  productSource: string;
  currentFile: string | null;
  onOrders: (text: string, fileName: string) => string | null;
  onProducts: (list: ProductList, fileName: string) => void;
  onCancel?: () => void;
};

export function Upload({ products, settings, productSource, currentFile, onOrders, onProducts, onCancel }: Props) {
  const [over, setOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const productInput = useRef<HTMLInputElement>(null);

  async function takeOrders(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (!/\.(csv|txt)$/i.test(file.name)) {
      setError("That isn't a .csv file. Export the web orders as CSV and try again.");
      return;
    }
    const problem = onOrders(await file.text(), file.name);
    if (problem) setError(problem);
  }

  async function takeProducts(file: File | undefined) {
    if (!file) return;
    setError(null);
    try {
      const list = await readProductListXlsx(file);
      if (!Object.keys(list).length) throw new Error("empty");
      onProducts(list, file.name);
    } catch {
      setError("Couldn't read that product list. It needs a SKU column, like chocolate_products.xlsx.");
    }
  }

  return (
    <div className="upload">
      {onCancel && (
        <button type="button" className="orderlink" style={{ alignSelf: "flex-start" }} onClick={onCancel}>
          ‹ Back to orders
        </button>
      )}
      <div>
        <h1 style={{ fontSize: 24 }}>Upload new orders</h1>
        <p className="sub" style={{ lineHeight: 1.5 }}>
          Drop in the web orders export. The file is read in your browser. Only the order number, ship-to name and address,
          items and dates are kept. Card details, emails, phone numbers and gift notes are skipped, and only ZIP codes go to
          the weather service.
        </p>
      </div>

      <label
        className={`drop${over ? " over" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          takeOrders(e.dataTransfer.files[0]);
        }}
      >
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#0F5F59" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 16V4M7 9l5-5 5 5M5 20h14" />
        </svg>
        <span style={{ fontSize: 15, fontWeight: 500 }}>Drop a .csv file here, or browse</span>
        <span className="dim">An arrival date that matches the order date counts as ASAP.</span>
        <input className="sr" type="file" accept=".csv,text/csv" onChange={(e) => takeOrders(e.target.files?.[0])} />
      </label>

      {currentFile && (
        <div className="filerow">
          <span className="grow">
            <span style={{ fontWeight: 500 }}>Current orders</span>
            <span className="dim">{currentFile}</span>
          </span>
        </div>
      )}

      <div className="filerow">
        <span className="grow">
          <span style={{ fontWeight: 500 }}>Chocolate product list</span>
          <span className="dim">
            {productSource} · {Object.keys(products).length} products · these SKUs get the weather check
          </span>
        </span>
        <button type="button" className="btn" style={{ height: 36 }} onClick={() => productInput.current?.click()}>
          Update
        </button>
        <input ref={productInput} className="sr" type="file" accept=".xlsx" onChange={(e) => takeProducts(e.target.files?.[0])} />
      </div>

      {error && (
        <p className="err" role="alert">
          {error}
        </p>
      )}

      <ZipCheck settings={settings} />
    </div>
  );
}
