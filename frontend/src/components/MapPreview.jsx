import { parseCoordinates, getMapEmbedUrl, getOpenStreetMapUrl } from '../utils/location';

export default function MapPreview({ gps, height = 220, label = 'Parcel Location Map' }) {
  const coords = parseCoordinates(gps);
  if (!coords) return null;

  const embedUrl = getMapEmbedUrl(coords.lat, coords.lon);
  const fullUrl = getOpenStreetMapUrl(coords.lat, coords.lon);

  return (
    <div style={{
      borderRadius: 12,
      overflow: 'hidden',
      border: '1px solid var(--border)',
      background: 'var(--bg)',
      marginTop: 14,
    }}>
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '8px 14px',
        background: 'var(--white)',
        borderBottom: '1px solid var(--border)',
        fontSize: 12,
      }}>
        <span style={{ fontWeight: 600, color: 'var(--text)' }}>
          🗺️ {label} <span style={{ color: 'var(--text3)', fontWeight: 400 }}>({coords.lat.toFixed(4)}, {coords.lon.toFixed(4)})</span>
        </span>
        <a
          href={fullUrl}
          target="_blank"
          rel="noreferrer"
          style={{ color: 'var(--blue)', fontWeight: 600, fontSize: 11, whiteSpace: 'nowrap' }}
        >
          Open in OpenStreetMap ↗
        </a>
      </div>
      <iframe
        title={label}
        src={embedUrl}
        style={{ width: '100%', height, border: 0, display: 'block' }}
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
      />
    </div>
  );
}
