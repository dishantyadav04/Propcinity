/** "700m" / "1.2 km" / "2.4Km" -> metres, or null when unparseable. */
export function parseDistanceM(distance: string): number | null {
  const m = distance.trim().toLowerCase().match(/^([\d.]+)\s*(km|m)\b/);
  if (!m) return null;
  const n = parseFloat(m[1]);
  if (Number.isNaN(n)) return null;
  return Math.round(m[2] === 'km' ? n * 1000 : n);
}

/** Consistent display: "800 m", "1 km", "1.06 km". */
export function formatDistance(meters: number): string {
  if (meters < 1000) return `${meters} m`;
  return `${parseFloat((meters / 1000).toFixed(2))} km`;
}
