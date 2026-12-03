import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatBhkLabel, formatINR, type PropertyItem } from '../api/properties';

export function buildGoogleMapsUrl(lat: number, lon: number, label?: string): string {
  const query = label ? `${lat},${lon} (${label})` : `${lat},${lon}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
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
  const delta = 0.008;
  const bbox = `${(longitude - delta).toFixed(5)},${(latitude - delta).toFixed(5)},${(longitude + delta).toFixed(5)},${(latitude + delta).toFixed(5)}`;
  const osmEmbedUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${latitude},${longitude}`;
  const gmapsUrl = buildGoogleMapsUrl(latitude, longitude, label);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div
        style={{
          borderRadius: 10,
          overflow: 'hidden',
          border: '1px solid var(--bhk-border)',
          background: 'var(--bhk-surface-muted)',
          height: 220,
        }}
      >
        <iframe
          title={`Map of ${label}`}
          src={osmEmbedUrl}
          style={{ width: '100%', height: '100%', border: 0 }}
          loading="lazy"
        />
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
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
  const [selectedId, setSelectedId] = useState<string>(properties[0]?.id ?? '');

  const positioned = useMemo(() => {
    if (properties.length === 0) return [];
    const lats = properties.map((p) => p.latitude);
    const lons = properties.map((p) => p.longitude);
    const minLat = Math.min(...lats, 19.01);
    const maxLat = Math.max(...lats, 19.085);
    const minLon = Math.min(...lons, 72.99);
    const maxLon = Math.max(...lons, 73.08);
    const latSpan = Math.max(maxLat - minLat, 0.02);
    const lonSpan = Math.max(maxLon - minLon, 0.02);

    return properties.map((prop) => {
      const leftPct = 10 + ((prop.longitude - minLon) / lonSpan) * 80;
      const topPct = 12 + (1 - (prop.latitude - minLat) / latSpan) * 76;
      return { prop, leftPct, topPct };
    });
  }, [properties]);

  const selected =
    properties.find((p) => p.id === selectedId) || properties[0] || null;

  return (
    <div className="bhk-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="bhk-list-header" style={{ marginBottom: 0 }}>
        <div>
          <strong style={{ fontSize: 16 }}>Navi Mumbai Map View</strong>
          <div style={{ fontSize: 12, color: 'var(--bhk-text-secondary)' }}>
            Select a pin to preview monthly rent and open directions
          </div>
        </div>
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

      <div
        style={{
          position: 'relative',
          height: 320,
          borderRadius: 12,
          border: '1px solid var(--bhk-border)',
          background:
            'radial-gradient(circle at 20% 20%, rgba(230,90,36,0.10), transparent 55%), linear-gradient(135deg, #F5F7FA 0%, #EDF1F7 100%)',
          overflow: 'hidden',
        }}
      >
        {/* Subtle Navi Mumbai Harbour Line reference */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            backgroundImage:
              'linear-gradient(to right, rgba(15,36,66,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(15,36,66,0.06) 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        />
        {positioned.map(({ prop, leftPct, topPct }) => {
          const isSelected = selected?.id === prop.id;
          return (
            <button
              key={prop.id}
              type="button"
              onClick={() => setSelectedId(prop.id)}
              style={{
                position: 'absolute',
                left: `${leftPct}%`,
                top: `${topPct}%`,
                transform: 'translate(-50%, -50%)',
                padding: '5px 10px',
                borderRadius: 6,
                border: `1.5px solid ${isSelected ? '#E65A24' : '#0F2442'}`,
                background: isSelected ? '#E65A24' : '#FFFFFF',
                color: isSelected ? '#FFFFFF' : '#0F2442',
                fontWeight: 700,
                fontSize: 12,
                cursor: 'pointer',
                boxShadow: '0 4px 12px rgba(37,35,38,0.14)',
                zIndex: isSelected ? 5 : 2,
                whiteSpace: 'nowrap',
              }}
            >
              {formatINR(prop.cost_summary.monthly_rent_share)} · {prop.locality.name}
            </button>
          );
        })}
      </div>

      {selected && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            flexWrap: 'wrap',
            padding: 12,
            borderRadius: 10,
            background: 'var(--bhk-surface-card)',
            border: '1px solid var(--bhk-border)',
          }}
        >
          <div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>
              {selected.title}
            </div>
            <div style={{ fontSize: 13, color: 'var(--bhk-text-secondary)', marginTop: 2 }}>
              {formatBhkLabel(selected.bhk_type)} · {selected.locality.name} ·{' '}
              {formatINR(selected.cost_summary.monthly_rent_share)}/person ·{' '}
              {selected.nearby_landmark || selected.display_address}
            </div>
          </div>
          <Link to={`/flats/${selected.id}`} className="bhk-btn-primary" style={{ textDecoration: 'none' }}>
            View listing →
          </Link>
        </div>
      )}
    </div>
  );
}
