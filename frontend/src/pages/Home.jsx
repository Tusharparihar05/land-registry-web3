// pages/Home.jsx — Public-ready landing page with live stats & instant title check
import { useState, useEffect } from 'react';
import {
  getReadContract,
  isContractConfigured,
  getTargetNetwork,
  getContractAddress,
  getExplorerUrl,
  shortAddr,
} from '../utils/contract';
import { isIPFSConfigured } from '../utils/ipfs';

export default function Home({ setPage }) {
  const [quickId, setQuickId] = useState('');
  const [stats, setStats] = useState({
    total: '—',
    forSale: '—',
    connected: false,
  });

  const network = getTargetNetwork();
  const configured = isContractConfigured();
  const contractAddr = getContractAddress();
  const explorerUrl = contractAddr ? getExplorerUrl(contractAddr, 'address') : null;

  useEffect(() => {
    let active = true;
    const loadStats = async () => {
      if (!configured) return;
      try {
        const contract = getReadContract();
        const [total, forSaleIds] = await Promise.all([
          contract.getTotalLands(),
          contract.getForSaleLands(),
        ]);
        if (!active) return;
        setStats({
          total: Number(total).toString(),
          forSale: String(forSaleIds.length),
          connected: true,
        });
      } catch {
        // node offline or unreachable — keep dashes
      }
    };
    loadStats();
    return () => { active = false; };
  }, [configured]);

  const handleQuickVerify = (e) => {
    e.preventDefault();
    const id = parseInt(quickId, 10);
    if (id && id >= 1) {
      setPage('verify', { id: String(id) });
    } else {
      setPage('verify');
    }
  };

  const statCards = [
    { label: 'Lands Registered', value: stats.total, icon: '🏠', color: 'var(--accent)' },
    { label: 'Listed For Sale', value: stats.forSale, icon: '🏷️', color: 'var(--blue)' },
    { label: 'Active Network', value: network.shortName, icon: '🔗', color: 'var(--purple)' },
    { label: 'API Keys Required', value: 'Zero*', icon: '🆓', color: 'var(--green)' },
  ];

  const modules = [
    { id: 'register',    icon: '📋', title: 'Register Land',      desc: 'Register a parcel on-chain with GPS map preview, document upload, and local PDF/OCR auto-fill.', color: '#2D5F3F', tag: 'GOV ONLY' },
    { id: 'marketplace', icon: '🤝', title: 'Buy / Sell',         desc: 'List your land or purchase parcels with instant atomic smart contract transfer. Search nearby plots on OpenStreetMap.', color: '#1A4A7A', tag: 'ESCROW' },
    { id: 'history',     icon: '📜', title: 'Ownership History',  desc: 'View the complete tamper-proof chain of title — every registration, sale, and court ruling forever.', color: '#7A3A1A', tag: 'IMMUTABLE' },
    { id: 'verify',      icon: '🔍', title: 'Verify & Trust',     desc: 'Instantly check ownership, lien status, map location, and cryptographic deed hash — print a verification certificate.', color: '#4A1A7A', tag: 'PUBLIC' },
    { id: 'dashboard',   icon: '🏦', title: 'My Dashboard',       desc: 'Manage owned parcels, quick-list for sale, and let authorized banks apply or release mortgage liens.', color: '#1A6A6A', tag: 'OWNER & BANK' },
    { id: 'dispute',     icon: '⚖️', title: 'Dispute Center',     desc: 'File disputes with cryptographic evidence to freeze parcels, or resolve rulings as government authority.', color: '#7A1A1A', tag: 'ON-CHAIN' },
  ];

  const freeStack = [
    { icon: '⛓️', name: 'Blockchain RPC', cost: 'FREE', note: `Built-in public ${network.shortName} RPC (no key needed). Optional free Alchemy key for heavy traffic.` },
    { icon: '🗺️', name: 'Maps & Geocoding', cost: 'FREE', note: 'OpenStreetMap Nominatim + embedded interactive maps — zero API key or billing card.' },
    { icon: '🧠', name: 'PDF / Image OCR', cost: 'FREE', note: 'Runs 100% in your browser via PDF.js & Tesseract.js (English + Hindi). Documents stay private.' },
    { icon: '📁', name: 'Document Storage', cost: 'FREE', note: isIPFSConfigured() ? 'Pinata IPFS pinning is active for permanent decentralized deed links.' : 'Works without a key via local CIDv0/SHA-256 hashing. Add a free Pinata JWT to pin files on IPFS.' },
  ];

  return (
    <div style={{ maxWidth: 1100, margin: '0 auto', padding: '48px 24px' }}>
      {/* Setup status banner only when contract isn't deployed/configured yet */}
      {!configured && (
        <div className="fade-up" style={{
          background: 'var(--gold-bg)',
          border: '1px solid var(--gold-border)',
          borderRadius: 12,
          padding: '14px 20px',
          marginBottom: 28,
          fontSize: 13,
          color: 'var(--gold)',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          flexWrap: 'wrap',
        }}>
          <span>⚠️</span>
          <span>
            <strong>Contract not yet deployed on {network.name}.</strong> Run{' '}
            <code style={{ background: 'rgba(0,0,0,0.06)', padding: '2px 6px', borderRadius: 4 }}>
              npm run deploy:amoy
            </code>{' '}
            and set <code>REACT_APP_CONTRACT_ADDRESS</code> to connect live records.
          </span>
        </div>
      )}

      {/* Hero */}
      <div className="fade-up" style={{ textAlign: 'center', marginBottom: 56 }}>
        <div style={{
          display: 'inline-flex', alignItems: 'center', gap: 8,
          background: 'var(--accent-bg)', color: 'var(--accent)',
          padding: '6px 16px', borderRadius: 24,
          fontSize: 11, fontWeight: 700, letterSpacing: '0.8px', marginBottom: 24,
          border: '1px solid var(--accent)',
        }}>
          <span style={{
            width: 6, height: 6, borderRadius: '50%',
            background: stats.connected ? '#059669' : '#d97706',
            boxShadow: stats.connected ? '0 0 6px rgba(5,150,105,0.5)' : 'none',
          }} />
          {stats.connected ? `LIVE ON ${network.name.toUpperCase()}` : `${network.name.toUpperCase()} · OPEN-SOURCE REGISTRY`}
        </div>

        <h1 style={{
          fontFamily: 'var(--font-display)',
          fontSize: 'clamp(36px, 5vw, 62px)',
          lineHeight: 1.1,
          marginBottom: 20,
          color: 'var(--text)',
          letterSpacing: '-0.5px',
        }}>
          Land Registry,<br />
          <span style={{
            color: 'var(--accent)',
            background: 'linear-gradient(135deg, var(--accent), var(--accent2))',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
          }}>Reimagined on Web3</span>
        </h1>

        <p style={{
          fontSize: 18, color: 'var(--text2)', maxWidth: 600,
          margin: '0 auto 32px', lineHeight: 1.75,
        }}>
          Verify any land title in seconds — no wallet required. Immutable ownership history,
          fraud-proof deed hashing, map location proof, and instant smart-contract transfers.
        </p>

        {/* Instant Public Title Check Bar */}
        <form
          onSubmit={handleQuickVerify}
          style={{
            display: 'flex',
            gap: 8,
            maxWidth: 480,
            margin: '0 auto 24px',
            background: 'var(--white)',
            border: '1.5px solid var(--border)',
            borderRadius: 12,
            padding: 6,
            boxShadow: 'var(--shadow)',
          }}
        >
          <input
            type="number"
            min="1"
            value={quickId}
            onChange={(e) => setQuickId(e.target.value)}
            placeholder="Enter Land ID to verify instantly (e.g. 1)"
            style={{
              flex: 1,
              border: 'none',
              outline: 'none',
              padding: '10px 14px',
              fontSize: 14,
              background: 'transparent',
            }}
          />
          <button
            type="submit"
            className="btn btn-primary"
            style={{ padding: '10px 20px', borderRadius: 8, fontSize: 14 }}
          >
            🔍 Verify
          </button>
        </form>

        <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
          <button
            onClick={() => setPage('marketplace')}
            className="btn btn-secondary"
            style={{ padding: '12px 26px', fontSize: 14, borderRadius: 10 }}
          >
            🤝 Browse Marketplace
          </button>
          <button
            onClick={() => setPage('register')}
            className="btn btn-ghost"
            style={{ padding: '12px 26px', fontSize: 14, borderRadius: 10, border: '1px solid var(--border)' }}
          >
            📋 Register Land (Gov)
          </button>
        </div>

        {contractAddr && (
          <div style={{ marginTop: 16, fontSize: 12, color: 'var(--text3)' }}>
            Smart contract:{' '}
            {explorerUrl ? (
              <a href={explorerUrl} target="_blank" rel="noreferrer" style={{ color: 'var(--blue)', fontFamily: 'var(--font-mono)' }}>
                {shortAddr(contractAddr)} ↗
              </a>
            ) : (
              <code style={{ fontFamily: 'var(--font-mono)' }}>{shortAddr(contractAddr)}</code>
            )}
          </div>
        )}
      </div>

      {/* First-Time Visitor Journey */}
      <div className="fade-up stagger-1" style={{ marginBottom: 56 }}>
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent)', letterSpacing: '1px', marginBottom: 6 }}>
            FIRST TIME HERE?
          </div>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 28, marginBottom: 6 }}>
            How LandChain Works in 4 Steps
          </h2>
          <p style={{ color: 'var(--text2)', fontSize: 14, maxWidth: 520, margin: '0 auto' }}>
            New visitors can verify any parcel immediately — connect MetaMask only when registering, buying, selling, or managing liens.
          </p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 14 }}>
          {[
            { num: '1', icon: '🔍', title: 'Verify a Land Title', desc: 'Type any Land ID to check clean title, liens, disputes, and the exact map pin. No wallet needed.', action: 'Try Verify →', page: 'verify', badge: 'NO WALLET' },
            { num: '2', icon: '📜', title: 'Check Ownership Trail', desc: 'See every owner, sale price, and court ruling since initial registration — permanently recorded on-chain.', action: 'View History →', page: 'history', badge: 'NO WALLET' },
            { num: '3', icon: '🤝', title: 'Buy or Sell Directly', desc: 'Connect MetaMask to browse nearby plots on OpenStreetMap, list your parcel, or buy with instant escrow.', action: 'Open Marketplace →', page: 'marketplace', badge: 'METAMASK' },
            { num: '4', icon: '🏛️', title: 'Gov · Bank · Disputes', desc: 'Government registers parcels & resolves disputes; banks place/release liens; anyone can file conflict evidence.', action: 'Open Dashboard →', page: 'dashboard', badge: 'ROLE-BASED' },
          ].map((step) => (
            <div key={step.num} className="card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{
                  width: 28, height: 28, borderRadius: '50%',
                  background: 'var(--accent)', color: '#fff',
                  fontSize: 13, fontWeight: 800,
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                }}>{step.num}</span>
                <span className={step.badge === 'NO WALLET' ? 'badge badge-green' : 'badge badge-blue'} style={{ fontSize: 10 }}>
                  {step.badge}
                </span>
              </div>
              <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text)' }}>
                {step.icon} {step.title}
              </div>
              <p style={{ fontSize: 12.5, color: 'var(--text2)', lineHeight: 1.55, flex: 1 }}>
                {step.desc}
              </p>
              <button
                onClick={() => setPage(step.page)}
                style={{
                  background: 'none', border: 'none', padding: 0, textAlign: 'left',
                  fontSize: 12.5, fontWeight: 700, color: 'var(--accent)', cursor: 'pointer',
                }}
              >
                {step.action}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Stats */}
      <div className="fade-up stagger-1" style={{
        display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: 16, marginBottom: 64,
      }}>
        {statCards.map((s, i) => (
          <div key={i} className="card" style={{ padding: '24px 20px', textAlign: 'center' }}>
            <div style={{ fontSize: 30, marginBottom: 8 }}>{s.icon}</div>
            <div style={{
              fontSize: s.value.length > 8 ? 22 : 28,
              fontFamily: 'var(--font-display)',
              color: s.color,
              marginBottom: 4,
              letterSpacing: '-0.5px',
            }}>
              {s.value}
            </div>
            <div style={{ fontSize: 13, color: 'var(--text2)', fontWeight: 500 }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Modules grid */}
      <div className="fade-up stagger-2" style={{ marginBottom: 64 }}>
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 32, marginBottom: 8 }}>
            Complete Land Lifecycle
          </h2>
          <p style={{ color: 'var(--text2)', maxWidth: 500, margin: '0 auto' }}>
            Six built-in modules for citizens, homebuyers, landowners, banks, lawyers, and government registrars.
          </p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))', gap: 16 }}>
          {modules.map((m, i) => (
            <button
              key={i}
              onClick={() => setPage(m.id)}
              className="card card-interactive"
              style={{
                padding: '26px 22px', textAlign: 'left',
                cursor: 'pointer', width: '100%',
                border: '1px solid var(--border)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
                <div style={{
                  width: 46, height: 46, borderRadius: 12,
                  background: m.color + '12',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 22,
                }}>{m.icon}</div>
                <span style={{
                  fontSize: 9, fontWeight: 800, letterSpacing: '0.8px',
                  color: m.color, background: m.color + '10',
                  padding: '3px 8px', borderRadius: 4,
                }}>{m.tag}</span>
              </div>
              <div style={{ fontSize: 17, fontWeight: 700, marginBottom: 8, color: 'var(--text)' }}>
                {m.title}
              </div>
              <div style={{ fontSize: 13, color: 'var(--text2)', lineHeight: 1.6 }}>{m.desc}</div>
              <div style={{ marginTop: 14, fontSize: 13, color: m.color, fontWeight: 600 }}>
                Open →
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Free Stack / API Keys Clarity Section */}
      <div className="fade-up stagger-3" style={{
        background: 'linear-gradient(135deg, var(--blue-bg), var(--accent-bg))',
        border: '1px solid var(--blue-border)',
        borderRadius: 'var(--radius-lg)',
        padding: '32px',
      }}>
        <div style={{ marginBottom: 20 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--blue)', letterSpacing: '1px', marginBottom: 6 }}>
            BUILT FOR EVERYONE · ZERO PAID API KEYS
          </div>
          <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 24, marginBottom: 6 }}>
            100% Free-Tier Infrastructure
          </h3>
          <p style={{ fontSize: 13.5, color: 'var(--text2)', lineHeight: 1.6 }}>
            *Public verification, ownership history, maps, and PDF/OCR deed analysis require zero API keys.
            Optional free keys (Pinata IPFS, Alchemy RPC) enhance uptime and decentralized file pinning.
          </p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
          {freeStack.map((item, i) => (
            <div key={i} style={{ background: 'rgba(255,255,255,0.85)', borderRadius: 12, padding: '16px 18px', border: '1px solid rgba(255,255,255,0.9)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span style={{ fontSize: 20 }}>{item.icon}</span>
                <span className="badge badge-green">{item.cost}</span>
              </div>
              <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 4 }}>{item.name}</div>
              <div style={{ fontSize: 12, color: 'var(--text2)', lineHeight: 1.5 }}>{item.note}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
