// components/PageGuide.jsx — Friendly collapsible "What · Who · How" guide for first-time visitors
import { useState } from 'react';

export default function PageGuide({
  storageKey,
  title = 'New here? How this page works',
  who,
  whoBadge = 'badge-green',
  walletNeeded = false,
  summary,
  steps = [],
  tip,
  defaultOpen = false,
}) {
  const key = storageKey ? `landchain_guide_${storageKey}` : null;
  const [open, setOpen] = useState(() => {
    if (!key) return defaultOpen;
    try {
      const saved = localStorage.getItem(key);
      if (saved === 'open') return true;
      if (saved === 'closed') return false;
    } catch {
      // ignore storage errors
    }
    return defaultOpen;
  });

  const toggle = () => {
    setOpen((prev) => {
      const next = !prev;
      if (key) {
        try {
          localStorage.setItem(key, next ? 'open' : 'closed');
        } catch {
          // ignore
        }
      }
      return next;
    });
  };

  return (
    <div
      className="no-print fade-up"
      style={{
        background: 'var(--white)',
        border: '1px solid var(--blue-border)',
        borderRadius: 12,
        marginBottom: 24,
        overflow: 'hidden',
        boxShadow: '0 1px 4px rgba(26,74,122,0.06)',
      }}
    >
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          padding: '12px 16px',
          background: open ? 'var(--blue-bg)' : 'var(--white)',
          border: 'none',
          cursor: 'pointer',
          textAlign: 'left',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 16 }}>💡</span>
          <span style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--blue)' }}>{title}</span>
          {who && <span className={`badge ${whoBadge}`}>{who}</span>}
          <span className={`badge ${walletNeeded ? 'badge-amber' : 'badge-green'}`}>
            {walletNeeded ? '🦊 MetaMask Needed' : '🔓 No Wallet Needed'}
          </span>
        </div>
        <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--blue)', whiteSpace: 'nowrap' }}>
          {open ? 'Hide Guide ▴' : 'Show Guide ▾'}
        </span>
      </button>

      {open && (
        <div style={{ padding: '16px 18px', borderTop: '1px solid var(--blue-border)', background: '#fafcff' }}>
          {summary && (
            <p style={{ fontSize: 13, color: 'var(--text2)', lineHeight: 1.6, marginBottom: 14 }}>
              <strong style={{ color: 'var(--text)' }}>What this does:</strong> {summary}
            </p>
          )}

          {steps.length > 0 && (
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: 10,
            }}>
              {steps.map((s, idx) => (
                <div
                  key={idx}
                  style={{
                    background: 'var(--white)',
                    border: '1px solid var(--border)',
                    borderRadius: 10,
                    padding: '12px 14px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                    <span style={{
                      width: 22,
                      height: 22,
                      borderRadius: '50%',
                      background: 'var(--accent)',
                      color: '#fff',
                      fontSize: 11,
                      fontWeight: 800,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}>
                      {idx + 1}
                    </span>
                    <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)' }}>{s.title}</span>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text2)', lineHeight: 1.5 }}>{s.desc}</div>
                </div>
              ))}
            </div>
          )}

          {tip && (
            <div style={{
              marginTop: 12,
              fontSize: 12,
              color: 'var(--text2)',
              background: 'var(--accent-bg)',
              border: '1px solid rgba(45,95,63,0.2)',
              borderRadius: 8,
              padding: '8px 12px',
              lineHeight: 1.5,
            }}>
              <strong style={{ color: 'var(--accent)' }}>Tip:</strong> {tip}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
