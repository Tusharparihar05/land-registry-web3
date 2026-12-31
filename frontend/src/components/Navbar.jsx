// components/Navbar.jsx — Production-ready navigation with wallet & network status
import { useState, useEffect, useCallback } from 'react';
import {
  connectWallet,
  getCurrentWallet,
  getBalance,
  onAccountChange,
  onNetworkChange,
  shortAddr,
  TARGET_CHAIN_ID,
  getTargetNetwork,
  getNativeSymbol,
  getWalletChainId,
  switchToTargetNetwork,
} from '../utils/contract';

export default function Navbar({ page, setPage }) {
  const [wallet, setWallet] = useState(null);
  const [balance, setBalance] = useState('0');
  const [walletChainId, setWalletChainId] = useState(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [switching, setSwitching] = useState(false);

  const targetNetwork = getTargetNetwork();
  const nativeSymbol = getNativeSymbol();
  const wrongNetwork = Boolean(wallet && walletChainId && walletChainId !== TARGET_CHAIN_ID);

  const refreshBalance = useCallback(async (addr) => {
    if (!addr) {
      setBalance('0');
      return;
    }
    const bal = await getBalance(addr);
    setBalance(parseFloat(bal || '0').toFixed(3));
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const [addr, cid] = await Promise.all([getCurrentWallet(), getWalletChainId()]);
      if (!mounted) return;
      setWallet(addr);
      setWalletChainId(cid);
      if (addr) await refreshBalance(addr);
    })();

    const offAccount = onAccountChange(async (addr) => {
      setWallet(addr);
      await refreshBalance(addr);
    });
    const offNetwork = onNetworkChange(async (cid) => {
      setWalletChainId(cid);
      const addr = await getCurrentWallet();
      if (addr) await refreshBalance(addr);
    });

    return () => {
      mounted = false;
      offAccount();
      offNetwork();
    };
  }, [refreshBalance]);

  const connect = async () => {
    setConnecting(true);
    try {
      const addr = await connectWallet();
      setWallet(addr);
      const cid = await getWalletChainId();
      setWalletChainId(cid);
      await refreshBalance(addr);
    } catch (e) {
      alert(e.message);
    }
    setConnecting(false);
  };

  const handleSwitchNetwork = async () => {
    setSwitching(true);
    try {
      await switchToTargetNetwork();
      const cid = await getWalletChainId();
      setWalletChainId(cid);
      if (wallet) await refreshBalance(wallet);
    } catch (e) {
      alert(e.message || 'Could not switch network in MetaMask.');
    }
    setSwitching(false);
  };

  const navLinks = [
    { id: 'home',        label: 'Home',       icon: '🏠' },
    { id: 'register',    label: 'Register',   icon: '📋' },
    { id: 'marketplace', label: 'Buy/Sell',   icon: '🤝' },
    { id: 'history',     label: 'History',    icon: '📜' },
    { id: 'verify',      label: 'Verify',     icon: '✅' },
    { id: 'dashboard',   label: 'Dashboard',  icon: '🏦' },
    { id: 'dispute',     label: 'Disputes',   icon: '⚖️' },
  ];

  const isActive = (id) => page === id;

  return (
    <nav style={{
      background: 'rgba(255, 255, 255, 0.92)',
      backdropFilter: 'blur(16px)',
      WebkitBackdropFilter: 'blur(16px)',
      borderBottom: '1px solid var(--border)',
      padding: '0 24px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      height: 64,
      position: 'sticky',
      top: 0,
      zIndex: 100,
      boxShadow: '0 1px 3px rgba(0,0,0,0.04), 0 4px 12px rgba(0,0,0,0.03)',
    }}>
      {/* Logo */}
      <div
        onClick={() => setPage('home')}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          cursor: 'pointer',
          userSelect: 'none',
          transition: 'opacity 0.2s',
        }}
        onMouseOver={e => { e.currentTarget.style.opacity = '0.8'; }}
        onMouseOut={e => { e.currentTarget.style.opacity = '1'; }}
      >
        <span style={{ fontSize: 24 }}>🏛️</span>
        <span style={{
          fontFamily: 'var(--font-display)',
          fontWeight: 800,
          fontSize: 20,
          color: 'var(--accent)',
          letterSpacing: '-0.3px',
        }}>
          LandChain
        </span>
        <span style={{
          fontSize: 9,
          fontWeight: 700,
          background: 'var(--accent)',
          color: '#fff',
          padding: '2px 6px',
          borderRadius: 4,
          letterSpacing: '0.5px',
          marginTop: -8,
        }}>
          {targetNetwork.shortName.toUpperCase()}
        </span>
      </div>

      {/* Desktop navigation links */}
      <div className="desktop-only" style={{
        display: 'flex',
        gap: 1,
        alignItems: 'center',
        background: 'var(--bg)',
        borderRadius: 10,
        padding: 3,
      }}>
        {navLinks.map(l => (
          <button
            key={l.id}
            onClick={() => setPage(l.id)}
            style={{
              background: isActive(l.id) ? 'var(--white)' : 'transparent',
              color: isActive(l.id) ? 'var(--accent)' : 'var(--text2)',
              border: 'none',
              padding: '7px 12px',
              borderRadius: 8,
              fontSize: 12.5,
              fontWeight: isActive(l.id) ? 700 : 500,
              cursor: 'pointer',
              transition: 'all 0.2s var(--ease)',
              whiteSpace: 'nowrap',
              boxShadow: isActive(l.id) ? 'var(--shadow)' : 'none',
              display: 'flex',
              alignItems: 'center',
              gap: 4,
            }}
            onMouseOver={e => {
              if (!isActive(l.id)) {
                e.currentTarget.style.background = 'rgba(255,255,255,0.6)';
                e.currentTarget.style.color = 'var(--text)';
              }
            }}
            onMouseOut={e => {
              if (!isActive(l.id)) {
                e.currentTarget.style.background = 'transparent';
                e.currentTarget.style.color = 'var(--text2)';
              }
            }}
          >
            <span style={{ fontSize: 13 }}>{l.icon}</span>
            {l.label}
          </button>
        ))}
      </div>

      {/* Wallet + network status + mobile hamburger */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        {wrongNetwork && (
          <button
            onClick={handleSwitchNetwork}
            disabled={switching}
            style={{
              background: 'var(--gold-bg)',
              color: 'var(--gold)',
              border: '1px solid var(--gold-border)',
              padding: '6px 12px',
              borderRadius: 8,
              fontSize: 11.5,
              fontWeight: 700,
              cursor: switching ? 'wait' : 'pointer',
              whiteSpace: 'nowrap',
            }}
            title={`Switch MetaMask to ${targetNetwork.name}`}
          >
            {switching ? 'Switching…' : `⚠️ Switch to ${targetNetwork.shortName}`}
          </button>
        )}

        {wallet ? (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            background: 'var(--accent-bg)',
            border: '1px solid var(--accent)',
            borderRadius: 24,
            padding: '6px 14px 6px 10px',
            fontSize: 13,
            fontWeight: 600,
            color: 'var(--accent)',
          }}>
            <span style={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              background: wrongNetwork ? '#d97706' : '#059669',
              boxShadow: wrongNetwork ? '0 0 6px rgba(217,119,6,0.5)' : '0 0 6px rgba(5,150,105,0.5)',
              flexShrink: 0,
            }} />
            <span className="desktop-only" style={{ fontSize: 12 }}>{balance} {nativeSymbol}</span>
            <span className="desktop-only" style={{ width: 1, height: 16, background: 'var(--accent)', opacity: 0.25 }} />
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, letterSpacing: '0.2px' }}>
              {shortAddr(wallet)}
            </span>
          </div>
        ) : (
          <button
            onClick={connect}
            disabled={connecting}
            style={{
              background: connecting ? 'var(--text3)' : 'var(--accent)',
              color: '#fff',
              border: 'none',
              padding: '9px 18px',
              borderRadius: 8,
              fontSize: 13,
              fontWeight: 600,
              cursor: connecting ? 'wait' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              transition: 'all 0.2s',
              boxShadow: connecting ? 'none' : '0 2px 8px rgba(45, 95, 63, 0.2)',
            }}
          >
            {connecting ? (
              <>
                <span className="spinner" style={{ width: 14, height: 14, borderWidth: 2, borderTopColor: '#fff', borderColor: 'rgba(255,255,255,0.3)' }} />
                Connecting...
              </>
            ) : (
              <>🦊 Connect Wallet</>
            )}
          </button>
        )}

        {/* Mobile hamburger */}
        <button
          onClick={() => setMobileOpen(o => !o)}
          className="mobile-menu-btn"
          aria-label="Toggle navigation menu"
          style={{
            background: mobileOpen ? 'var(--bg2)' : 'none',
            border: 'none',
            fontSize: 22,
            cursor: 'pointer',
            padding: '6px 8px',
            borderRadius: 8,
            lineHeight: 1,
          }}
        >
          {mobileOpen ? '✕' : '☰'}
        </button>
      </div>

      {/* Mobile dropdown menu */}
      {mobileOpen && (
        <div
          className="slide-down"
          style={{
            position: 'absolute',
            top: 64,
            left: 0,
            right: 0,
            background: 'rgba(255, 255, 255, 0.97)',
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
            borderBottom: '1px solid var(--border)',
            padding: '12px 16px 16px',
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
            zIndex: 200,
            boxShadow: '0 8px 24px rgba(0,0,0,0.08)',
          }}
        >
          {navLinks.map((l, i) => (
            <button
              key={l.id}
              onClick={() => { setPage(l.id); setMobileOpen(false); }}
              className="slide-down"
              style={{
                background: isActive(l.id) ? 'var(--accent-bg)' : 'transparent',
                color: isActive(l.id) ? 'var(--accent)' : 'var(--text)',
                border: isActive(l.id) ? '1px solid var(--accent)' : '1px solid transparent',
                padding: '12px 16px',
                borderRadius: 10,
                fontSize: 14,
                fontWeight: isActive(l.id) ? 700 : 500,
                cursor: 'pointer',
                textAlign: 'left',
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                animationDelay: `${i * 0.03}s`,
              }}
            >
              <span style={{ fontSize: 18 }}>{l.icon}</span>
              {l.label}
            </button>
          ))}
        </div>
      )}
    </nav>
  );
}
