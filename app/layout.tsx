import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Chocolate order weather",
  description: "Weather at each ship-to address for chocolate orders",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
