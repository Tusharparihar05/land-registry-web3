// App.jsx — Main app with shareable hash routing & cross-page navigation
import './index.css';
import { useState, useEffect, useCallback } from 'react';
import Navbar        from './components/Navbar';
import Home          from './pages/Home';
import Register      from './pages/Register';
import Marketplace   from './pages/Marketplace';
import History       from './pages/History';
import Verify        from './pages/Verify';
import Dashboard     from './pages/Dashboard';
import DisputeCenter from './pages/DisputeCenter';
import { getTargetNetwork, getContractAddress, getExplorerUrl, shortAddr } from './utils/contract';
import { isIPFSConfigured } from './utils/ipfs';

const VALID_PAGES = new Set(['home', 'register', 'marketplace', 'history', 'verify', 'dashboard', 'dispute']);

const parseHash = () => {
  const raw = (window.location.hash || '').replace(/^#\/?/, '');
  if (!raw) return { page: 'home', params: {} };
  const [pagePart, queryPart] = raw.split('?');
  const page = VALID_PAGES.has(pagePart) ? pagePart : 'home';
  const params = {};
  if (queryPart) {
    const sp = new URLSearchParams(queryPart);
    sp.forEach((v, k) => { params[k] = v; });
  }
  return { page, params };
};

const buildHash = (page, params = {}) => {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '');
  if (entries.length === 0) return page === 'home' ? '' : `#${page}`;
  return `#${page}?${new URLSearchParams(entries).toString()}`;
};

export default function App() {
  const initial = parseHash();
  const [page, setPageState] = useState(initial.page);
  const [routeParams, setRouteParams] = useState(initial.params);

  const navigate = useCallback((nextPage, params = {}) => {
    const target = VALID_PAGES.has(nextPage) ? nextPage : 'home';
    setPageState(target);
    setRouteParams(params);
    const hash = buildHash(target, params);
    if (window.location.hash !== hash) {
      window.history.pushState(null, '', hash || window.location.pathname + window.location.search);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseHash();
      setPageState(parsed.page);
      setRouteParams(parsed.params);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const network = getTargetNetwork();
  const contractAddr = getContractAddress();
  const contractExplorer = contractAddr ? getExplorerUrl(contractAddr, 'address') : null;

  const renderPage = () => {
    switch (page) {
      case 'home':        return <Home          setPage={navigate} />;
      case 'register':    return <Register      setPage={navigate} />;
      case 'marketplace': return <Marketplace   setPage={navigate} initialTab={routeParams.tab} initialLandId={routeParams.id} />;
      case 'history':     return <History       setPage={navigate} initialLandId={routeParams.id} />;
      case 'verify':      return <Verify        setPage={navigate} initialLandId={routeParams.id} />;
      case 'dashboard':   return <Dashboard     setPage={navigate} />;
      case 'dispute':     return <DisputeCenter setPage={navigate} initialLandId={routeParams.id} />;
      default:            return <Home          setPage={navigate} />;
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--bg)' }}>
      <Navbar page={page} setPage={navigate} />
      <main style={{ flex: 1 }}>{renderPage()}</main>
      <footer style={{
        borderTop: '1px solid var(--border)',
        padding: '20px 32px',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 12,
        background: 'var(--white)',
        marginTop: 'auto',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 18 }}>🏛️</span>
          <span style={{ fontFamily: 'var(--font-display)', fontSize: 16, color: 'var(--accent)' }}>LandChain</span>
          {contractAddr && (
            contractExplorer ? (
              <a
                href={contractExplorer}
                target="_blank"
                rel="noreferrer"
                style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--blue)', background: 'var(--blue-bg)', padding: '2px 8px', borderRadius: 4 }}
              >
                {shortAddr(contractAddr)} ↗
              </a>
            ) : (
              <span style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--text2)', background: 'var(--bg)', padding: '2px 8px', borderRadius: 4 }}>
                {shortAddr(contractAddr)}
              </span>
            )
          )}
        </div>
        <div style={{ fontSize: 12, color: 'var(--text2)', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <span style={{
            background: 'var(--accent-bg)', color: 'var(--accent)',
            padding: '2px 8px', borderRadius: 4, fontWeight: 600, fontSize: 10, letterSpacing: '0.5px',
          }}>{network.shortName.toUpperCase()}</span>
          {network.isTestnet && (
            <span style={{
              background: 'var(--gold-bg)', color: 'var(--gold)',
              padding: '2px 8px', borderRadius: 4, fontWeight: 700, fontSize: 10, letterSpacing: '0.4px',
            }}>TESTNET · FREE TEST {network.symbol}</span>
          )}
          <span>·</span>
          <span>Solidity</span>
          <span>·</span>
          <span>{isIPFSConfigured() ? 'IPFS (Pinata)' : 'Local SHA-256/CIDv0'}</span>
          <span>·</span>
          <span>OpenStreetMap</span>
          <span>·</span>
          <span>Browser PDF/OCR</span>
        </div>
        <div style={{ fontSize: 12, color: 'var(--text3)' }}>
          Open-source · Free public verification · Zero middlemen
        </div>
      </footer>
    </div>
  );
}
