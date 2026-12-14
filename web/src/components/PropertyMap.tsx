import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatBhkLabel, formatINR, type PropertyItem } from '../api/properties';
import { buildGoogleMapsUrl, computeListingMapBounds } from './mapUtils';

export { buildGoogleMapsUrl, computeListingMapBounds };

const NAVI_MUMBAI_CENTER: [number, number] = [19.036, 73.038];

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function attachStreetTiles(map: L.Map): void {
  L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
    attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
    subdomains: 'abcd',
    maxZoom: 19,
  }).addTo(map);
}

export function PropertyLocationMap({
  latitude,
  longitude,
  label,
}: {
  latitude: number;
  longitude: number;
  label: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const gmapsUrl = buildGoogleMapsUrl(latitude, longitude, label);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const map = L.map(el, {
      center: [latitude, longitude],
      zoom: 15,
      zoomControl: true,
      scrollWheelZoom: false,
    });
    attachStreetTiles(map);

    const pinIcon = L.divIcon({
      className: 'bhk-map-pin-wrap',
      html: `<span class="bhk-map-pin selected">${escapeHtml(label)}</span>`,
      iconSize: [0, 0],
      iconAnchor: [0, 14],
    });

    L.marker([latitude, longitude], { icon: pinIcon }).addTo(map);

    const frame = requestAnimationFrame(() => map.invalidateSize());
    return () => {
      cancelAnimationFrame(frame);
      map.remove();
    };
  }, [latitude, longitude, label]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div
        ref={containerRef}
        aria-label={`Interactive map of ${label}`}
        className="bhk-leaflet-canvas bhk-leaflet-detail"
      />
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 8,
          flexWrap: 'wrap',
        }}
      >
        <span style={{ fontSize: 12, color: 'var(--bhk-text-secondary)' }}>
          Coordinates: {latitude.toFixed(4)}, {longitude.toFixed(4)}
        </span>
        <a
          href={gmapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="bhk-chip"
          style={{ textDecoration: 'none' }}
        >
          Open in Google Maps ↗
        </a>
      </div>
    </div>
  );
}

export function NaviMumbaiListingsMap({ properties }: { properties: PropertyItem[] }) {
  const validProperties = useMemo(
    () =>
      properties.filter(
        (p) => Number.isFinite(p.latitude) && Number.isFinite(p.longitude)
      ),
    [properties]
  );

  const [selectedId, setSelectedId] = useState<string>(validProperties[0]?.id ?? '');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (validProperties.length === 0) {
      setSelectedId('');
      return;
    }
    if (!validProperties.some((p) => p.id === selectedId)) {
      setSelectedId(validProperties[0].id);
    }
  }, [validProperties, selectedId]);

  const selected =
    validProperties.find((p) => p.id === selectedId) || validProperties[0] || null;

  const fitAllListings = (map: L.Map, items: PropertyItem[]) => {
    const bounds = computeListingMapBounds(items);
    if (!bounds) {
      map.setView(NAVI_MUMBAI_CENTER, 12);
      return;
    }
    if (items.length === 1) {
      map.setView([items[0].latitude, items[0].longitude], 15, { animate: false });
      return;
    }
    map.fitBounds(bounds, { padding: [56, 56], maxZoom: 15, animate: false });
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const map = L.map(el, {
      center: NAVI_MUMBAI_CENTER,
      zoom: 12,
      zoomControl: true,
      scrollWheelZoom: true,
    });
    attachStreetTiles(map);
    const layer = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerRef.current = layer;

    const frame = requestAnimationFrame(() => map.invalidateSize());
    const timer = window.setTimeout(() => map.invalidateSize(), 180);

    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      layer.clearLayers();
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  // Re-fit bounds whenever the filtered listing set changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    fitAllListings(map, validProperties);
  }, [validProperties]);

  // Render interactive pill markers
  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    validProperties.forEach((prop) => {
      const isSelected = selected?.id === prop.id;
      const pinText = `${formatINR(prop.cost_summary.monthly_rent_share)} · ${prop.locality.name}`;
      const icon = L.divIcon({
        className: 'bhk-map-pin-wrap',
        html: `<button type="button" class="bhk-map-pin ${isSelected ? 'selected' : ''}">${escapeHtml(pinText)}</button>`,
        iconSize: [0, 0],
        iconAnchor: [0, 14],
      });

      const marker = L.marker([prop.latitude, prop.longitude], {
        icon,
        zIndexOffset: isSelected ? 600 : 100,
      });
      marker.on('click', () => {
        setSelectedId(prop.id);
        map.panInside([prop.latitude, prop.longitude], { padding: [48, 48] });
      });
      marker.addTo(layer);
    });
  }, [validProperties, selected?.id]);

  const selectedImg =
    selected?.images.find((i) => i.is_primary)?.image_url || selected?.images[0]?.image_url;

  return (
    <div className="bhk-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="bhk-list-header" style={{ marginBottom: 0 }}>
        <div>
          <strong style={{ fontSize: 16 }}>Navi Mumbai Map View</strong>
          <div style={{ fontSize: 12, color: 'var(--bhk-text-secondary)' }}>
            Zoom, pan, and click any rent pin to preview the flat
          </div>
        </div>
        <div className="bhk-inline-badges">
          <button
            type="button"
            className="bhk-chip"
            onClick={() => {
              if (mapRef.current) {
                fitAllListings(mapRef.current, validProperties);
              }
            }}
          >
            Reset zoom
          </button>
          {selected && (
            <a
              href={buildGoogleMapsUrl(selected.latitude, selected.longitude, selected.title)}
              target="_blank"
              rel="noopener noreferrer"
              className="bhk-chip"
              style={{ textDecoration: 'none' }}
            >
              Google Maps ↗
            </a>
          )}
        </div>
      </div>

      <div
        ref={containerRef}
        aria-label="Interactive map of active Navi Mumbai properties"
        className="bhk-leaflet-canvas"
      />

      {validProperties.length > 1 && (
        <div className="bhk-map-pin-list" role="tablist" aria-label="Jump to listing pin">
          {validProperties.map((prop) => {
            const isSelected = selected?.id === prop.id;
            return (
              <button
                key={prop.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={`bhk-chip ${isSelected ? 'selected' : ''}`}
                onClick={() => {
                  setSelectedId(prop.id);
                  mapRef.current?.setView([prop.latitude, prop.longitude], 15, { animate: true });
                }}
              >
                {formatINR(prop.cost_summary.monthly_rent_share)} · {prop.approximate_location_label || prop.locality.name}
              </button>
            );
          })}
        </div>
      )}

      {selected && (
        <div className="bhk-map-preview-card">
          {selectedImg && (
            <img src={selectedImg} alt={selected.title} className="bhk-map-preview-thumb" />
          )}
          <div style={{ flex: 1, minWidth: 200 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div style={{ fontWeight: 700, fontSize: 15 }}>{selected.title}</div>
              {(selected.preferred_gender === 'female' || selected.preferred_gender === 'male') && (
                <strong className="bhk-tag-gender">
                  {selected.preferred_gender === 'female' ? 'For Females' : 'For Males'}
                </strong>
              )}
            </div>
            <div style={{ fontSize: 13, color: 'var(--bhk-text-secondary)', marginTop: 4 }}>
              {formatBhkLabel(selected.bhk_type)} · {selected.locality.name} ·{' '}
              <strong>{formatINR(selected.cost_summary.monthly_rent_share)}</strong>/person ·{' '}
              {selected.nearby_landmark || selected.display_address}
            </div>
          </div>
          <Link
            to={`/flats/${selected.id}`}
            className="bhk-btn-primary"
            style={{ textDecoration: 'none' }}
          >
            View listing →
          </Link>
        </div>
      )}
    </div>
  );
}
