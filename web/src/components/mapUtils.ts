export function buildGoogleMapsUrl(lat: number, lon: number, label?: string): string {
  const query = label ? `${lat},${lon} (${label})` : `${lat},${lon}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function computeListingMapBounds(
  properties: Array<{ latitude: number; longitude: number }>
): [[number, number], [number, number]] | null {
  const valid = properties.filter(
    (p) => Number.isFinite(p.latitude) && Number.isFinite(p.longitude)
  );
  if (valid.length === 0) return null;
  const lats = valid.map((p) => p.latitude);
  const lons = valid.map((p) => p.longitude);
  return [
    [Math.min(...lats), Math.min(...lons)],
    [Math.max(...lats), Math.max(...lons)],
  ];
}
