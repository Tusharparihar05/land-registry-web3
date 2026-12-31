// components/QRVerifyBadge.jsx — Offline QR code generator for printable Title Verification Certificates
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export default function QRVerifyBadge({ url, landId, size = 104 }) {
  const [dataUrl, setDataUrl] = useState('');

  useEffect(() => {
    let active = true;
    if (!url) return;
    QRCode.toDataURL(url, {
      width: size * 2,
      margin: 1,
      color: { dark: '#1C1A16', light: '#FFFFFF' },
      errorCorrectionLevel: 'M',
    })
      .then((src) => { if (active) setDataUrl(src); })
      .catch(() => { if (active) setDataUrl(''); });
    return () => { active = false; };
  }, [url, size]);

  if (!dataUrl) return null;

  return (
    <div style={{
      display: 'inline-flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: 4,
      background: '#fff',
      border: '1px solid var(--border)',
      borderRadius: 10,
      padding: 8,
      flexShrink: 0,
    }}>
      <img
        src={dataUrl}
        alt={`QR code to verify Land #${landId}`}
        width={size}
        height={size}
        style={{ display: 'block', borderRadius: 4 }}
      />
      <span style={{ fontSize: 9.5, fontWeight: 700, color: 'var(--text2)', letterSpacing: '0.3px' }}>
        SCAN TO VERIFY #{landId}
      </span>
    </div>
  );
}
