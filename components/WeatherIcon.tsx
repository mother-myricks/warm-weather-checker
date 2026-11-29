import type { Icon } from "@/lib/weather";

export function WeatherIcon({ icon, size = 18 }: { icon: Icon; size?: number }) {
  const common = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, role: "img" };
  if (icon === "sun")
    return (
      <svg {...common} stroke="#C27803" aria-label="Sunny">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </svg>
    );
  if (icon === "rain")
    return (
      <svg {...common} stroke="#2563EB" aria-label="Rain">
        <path d="M7 14h10a4 4 0 0 0 .5-8 6 6 0 0 0-11.3 1.5A3.3 3.3 0 0 0 7 14zM9 17l-1 3M13 17l-1 3M17 17l-1 3" />
      </svg>
    );
  if (icon === "snow")
    return (
      <svg {...common} stroke="#4F7CAC" aria-label="Snow">
        <path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9" />
      </svg>
    );
  return (
    <svg {...common} stroke="#6B7685" aria-label="Cloudy">
      <path d="M7 18h10a4 4 0 0 0 .5-8 6 6 0 0 0-11.3 1.5A3.3 3.3 0 0 0 7 18z" />
    </svg>
  );
}
