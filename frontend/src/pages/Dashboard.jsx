// pages/Dashboard.jsx — Owner portfolio, quick actions, and Bank Mortgage Lien Manager
import { useState, useEffect, useCallback } from 'react';
import {
  getReadContract,
  getContract,
  getCurrentWallet,
  onAccountChange,
  formatDate,
  formatEth,
  shortAddr,
  parseTxError,
} from '../utils/contract';
import { getIPFSUrl } from '../utils/ipfs';
import PageGuide from '../components/PageGuide';

export default function Dashboard({ setPage }) {
  const [wallet, setWallet] = useState('');
  const [lands, setLands] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [viewMode, setViewMode] = useState('my-lands');
  const [bankAddress, setBankAddress] = useState('');
  const [govAddress, setGovAddress] = useState('');

  const [lienSearchId, setLienSearchId] = useState('');
  const [lienLand, setLienLand] = useState(null);
  const [lienLoading, setLienLoading] = useState(false);
  const [lienActionLoading, setLienActionLoading] = useState(false);
  const [lienStatus, setLienStatus] = useState('');
  const [lienStatusType, setLienStatusType] = useState('info');

  const isBank = Boolean(wallet && bankAddress && wallet.toLowerCase() === bankAddress.toLowerCase());
  const isGov = Boolean(wallet && govAddress && wallet.toLowerCase() === govAddress.toLowerCase());

  const loadMyLands = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const address = await getCurrentWallet();
      if (!address) {
        setWallet('');
        setLands([]);
        setError('No wallet connected. Click "Connect Wallet" in the top bar.');
        setLoading(false);
        return;
      }
      setWallet(address);
      const contract = getReadContract();

      const [bankAddr, govAddr, landIds] = await Promise.all([
        contract.bank().catch(() => ''),
        contract.government().catch(() => ''),
        contract.getLandsByOwner(address),
      ]);
      setBankAddress(bankAddr);
      setGovAddress(govAddr);

      if (landIds.length === 0) {
        setLands([]);
        setLoading(false);
        return;
      }
      const details = await Promise.all(
        landIds.map(id => contract.getLandDetails(Number(id)).catch(() => null))
      );
      setLands(details.filter(Boolean));
    } catch (err) {
      setError('Could not load lands: ' + parseTxError(err));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadMyLands();
    const off = onAccountChange(() => loadMyLands());
    return () => off();
  }, [loadMyLands]);

  const searchLienLand = async () => {
    if (!lienSearchId) return;
    setLienLoading(true);
    setLienStatus('');
    setLienLand(null);
    try {
      const contract = getReadContract();
      const land = await contract.getLandDetails(Number(lienSearchId));
      if (!land.isRegistered) {
        setLienStatus('❌ Land ID not found or not registered.');
        setLienStatusType('error');
      } else {
        setLienLand({
          landId: Number(land.landId),
          owner: land.owner,
          gpsCoordinates: land.gpsCoordinates,
          areaSqMeters: Number(land.areaSqMeters),
          title: land.title,
          isRegistered: land.isRegistered,
          isForSale: land.isForSale,
          hasLien: land.hasLien,
          isDisputed: land.isDisputed,
          salePrice: land.salePrice,
          registeredAt: land.registeredAt,
          documentHash: land.documentHash,
        });
      }
    } catch (err) {
      setLienStatus('❌ ' + parseTxError(err));
      setLienStatusType('error');
    }
    setLienLoading(false);
  };

  const handleLienAction = async (actionType) => {
    if (!lienLand) return;
    setLienActionLoading(true);
    setLienStatus('⏳ Sending transaction to MetaMask...');
    setLienStatusType('info');
    try {
      const contract = await getContract();
      const tx = actionType === 'add'
        ? await contract.addLien(lienLand.landId)
        : await contract.removeLien(lienLand.landId);
      setLienStatus('⏳ Waiting for block confirmation...');
      await tx.wait();
      setLienStatus(actionType === 'add' ? '✅ Mortgage lien applied! Active listing frozen.' : '✅ Mortgage lien released!');
      setLienStatusType('success');

      const updated = await getReadContract().getLandDetails(lienLand.landId);
      setLienLand({
        landId: Number(updated.landId),
        owner: updated.owner,
        gpsCoordinates: updated.gpsCoordinates,
        areaSqMeters: Number(updated.areaSqMeters),
        title: updated.title,
        isRegistered: updated.isRegistered,
        isForSale: updated.isForSale,
        hasLien: updated.hasLien,
        isDisputed: updated.isDisputed,
        salePrice: updated.salePrice,
        registeredAt: updated.registeredAt,
        documentHash: updated.documentHash,
      });
      loadMyLands();
    } catch (err) {
      setLienStatus('❌ ' + parseTxError(err));
      setLienStatusType('error');
    }
    setLienActionLoading(false);
  };

  const badge = (land) => {
    if (land.isDisputed) return { label: 'DISPUTED',    bg: 'var(--red-bg)',   color: 'var(--red)' };
    if (land.hasLien)    return { label: 'LIEN ACTIVE', bg: 'var(--gold-bg)',  color: 'var(--gold)' };
    if (land.isForSale)  return { label: 'FOR SALE',    bg: 'var(--blue-bg)',  color: 'var(--blue)' };
    return                      { label: 'CLEAN TITLE', bg: 'var(--green-bg)', color: 'var(--green)' };
  };

  return (
    <div style={{ maxWidth: 920, margin: '0 auto', padding: '48px 24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 32 }}>🏦 Dashboard</h1>
        <button onClick={loadMyLands} className="btn btn-primary" style={{ padding: '10px 20px' }}>↻ Refresh</button>
      </div>

      {wallet && (
        <p style={{ color: 'var(--text2)', marginBottom: 14, fontSize: 13 }}>
          Connected Wallet: <code style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>{wallet}</code>
        </p>
      )}

      {/* Role badges */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 22 }}>
        {isGov && (
          <span className="badge badge-green">🏛️ Authorized Government Registrar</span>
        )}
        {isBank && (
          <span className="badge badge-blue">🏦 Authorized Bank (Lien Authority)</span>
        )}
        {wallet && !isGov && !isBank && (
          <span className="badge badge-purple">👤 Citizen / Land Owner</span>
        )}
      </div>

      {/* Tab Switcher */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 20, borderBottom: '1px solid var(--border)', paddingBottom: 14 }}>
        <button
          onClick={() => setViewMode('my-lands')}
          className={viewMode === 'my-lands' ? 'btn btn-primary' : 'btn btn-secondary'}
          style={{ padding: '10px 20px' }}
        >
          🏠 My Lands ({lands.length})
        </button>
        <button
          onClick={() => setViewMode('lien-manager')}
          className={viewMode === 'lien-manager' ? 'btn btn-primary' : 'btn btn-secondary'}
          style={{ padding: '10px 20px' }}
        >
          🏦 Bank Lien Manager
        </button>
      </div>

      <PageGuide
        storageKey="dashboard"
        title="How to Use Your Dashboard & Bank Lien Manager"
        who="Owners & Banks"
        whoBadge="badge-blue"
        walletNeeded
        summary="Shows your role automatically (Government, Bank, or Landowner), lists every parcel owned by your wallet, and lets authorized banks lock/unlock mortgage liens."
        steps={[
          { title: 'Connect Your Wallet', desc: 'Your role badge updates automatically whenever you switch accounts in MetaMask.' },
          { title: 'Manage My Lands', desc: 'View deeds, list clean parcels for sale, cancel listings, or jump straight to Verify/History/Disputes.' },
          { title: 'Bank Lien Manager', desc: 'Authorized banks search any Land ID to apply a mortgage lien (auto-freezes sales) or release it once repaid.' },
        ]}
      />

      {/* VIEW 1: MY LANDS */}
      {viewMode === 'my-lands' && (
        <div className="fade-up">
          {error && (
            <div style={{ color: 'var(--red)', background: 'var(--red-bg)', border: '1px solid var(--red-border)', borderRadius: 8, padding: '12px 16px', marginBottom: 20, fontSize: 13 }}>
              {error}
            </div>
          )}
          {loading && <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text2)' }}>Loading parcels from blockchain...</div>}

          {!loading && lands.length === 0 && !error && (
            <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text2)' }}>
              <div style={{ fontSize: 48, marginBottom: 16 }}>🏠</div>
              <div style={{ marginBottom: 20 }}>No land parcels owned by this wallet yet.</div>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
                {setPage && (
                  <button onClick={() => setPage('marketplace')} className="btn btn-primary">🤝 Browse Marketplace</button>
                )}
                {setPage && isGov && (
                  <button onClick={() => setPage('register')} className="btn btn-secondary">📋 Register a Land</button>
                )}
              </div>
            </div>
          )}

          {lands.map((land, i) => {
            const b = badge(land);
            const idStr = String(Number(land.landId));
            return (
              <div key={i} className="card" style={{ padding: 24, marginBottom: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14, gap: 10, flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 4 }}>
                      #{idStr} — {land.title || `Land #${idStr}`}
                    </div>
                    <div style={{ fontSize: 13, color: 'var(--text2)' }}>📍 {land.gpsCoordinates}</div>
                  </div>
                  <span style={{ background: b.bg, color: b.color, fontSize: 11, fontWeight: 700, padding: '4px 10px', borderRadius: 20 }}>{b.label}</span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 14, marginBottom: 14 }}>
                  <div>
                    <div style={{ fontSize: 10, color: 'var(--text3)', fontWeight: 700, marginBottom: 2 }}>AREA</div>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>{Number(land.areaSqMeters).toLocaleString()} m²</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 10, color: 'var(--text3)', fontWeight: 700, marginBottom: 2 }}>REGISTERED</div>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>{formatDate(land.registeredAt)}</div>
                  </div>
                  {land.isForSale && (
                    <div>
                      <div style={{ fontSize: 10, color: 'var(--text3)', fontWeight: 700, marginBottom: 2 }}>ASKING PRICE</div>
                      <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--accent)' }}>{formatEth(land.salePrice)}</div>
                    </div>
                  )}
                  <div>
                    <div style={{ fontSize: 10, color: 'var(--text3)', fontWeight: 700, marginBottom: 2 }}>TITLE DEED</div>
                    <div style={{ fontSize: 13 }}>
                      {land.documentHash && land.documentHash !== 'no-document' ? (
                        getIPFSUrl(land.documentHash)
                          ? <a href={getIPFSUrl(land.documentHash)} target="_blank" rel="noreferrer" style={{ color: 'var(--blue)', fontWeight: 600 }}>View on IPFS ↗</a>
                          : <span style={{ color: 'var(--text2)' }}>🔒 Hash Stored</span>
                      ) : '—'}
                    </div>
                  </div>
                </div>

                {/* Quick actions */}
                {setPage && (
                  <div style={{ display: 'flex', gap: 8, paddingTop: 14, borderTop: '1px solid var(--border)', flexWrap: 'wrap' }}>
                    {!land.isForSale && !land.hasLien && !land.isDisputed && (
                      <button onClick={() => setPage('marketplace', { tab: 'sell', id: idStr })} className="btn btn-primary" style={{ padding: '7px 14px', fontSize: 12 }}>
                        🏷️ List for Sale
                      </button>
                    )}
                    {land.isForSale && (
                      <button onClick={() => setPage('marketplace', { tab: 'cancel', id: idStr })} className="btn btn-secondary" style={{ padding: '7px 14px', fontSize: 12, color: 'var(--red)' }}>
                        ❌ Cancel Listing
                      </button>
                    )}
                    <button onClick={() => setPage('verify', { id: idStr })} className="btn btn-secondary" style={{ padding: '7px 14px', fontSize: 12 }}>
                      🔍 Verify Title
                    </button>
                    <button onClick={() => setPage('history', { id: idStr })} className="btn btn-secondary" style={{ padding: '7px 14px', fontSize: 12 }}>
                      📜 History
                    </button>
                    <button onClick={() => setPage('dispute', { id: idStr })} className="btn btn-secondary" style={{ padding: '7px 14px', fontSize: 12 }}>
                      ⚖️ Disputes
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* VIEW 2: LIEN MANAGER */}
      {viewMode === 'lien-manager' && (
        <div className="fade-up">
          <div className="card" style={{ padding: 24, marginBottom: 24 }}>
            <h3 style={{ margin: '0 0 8px', fontFamily: 'var(--font-display)', fontSize: 20 }}>🏦 Mortgage Lien Management</h3>
            <p style={{ color: 'var(--text2)', fontSize: 13, marginBottom: 18, lineHeight: 1.5 }}>
              Only the authorized Bank wallet can place or release mortgage liens. Adding a lien freezes active marketplace listings automatically to prevent illegal double-selling.
            </p>

            {bankAddress && (
              <div style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 8, padding: '10px 14px', marginBottom: 18, fontSize: 12.5 }}>
                Authorized Bank Wallet: <code style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}>{shortAddr(bankAddress)} ({bankAddress})</code>
                {!isBank && (
                  <div style={{ color: 'var(--gold)', fontWeight: 600, marginTop: 6 }}>
                    ⚠️ Switch to the authorized Bank account in MetaMask to apply or release liens.
                  </div>
                )}
              </div>
            )}

            <div style={{ display: 'flex', gap: 10, marginBottom: 20 }}>
              <input
                type="number" min="1"
                placeholder="Enter Land ID to manage lien (e.g. 1)"
                value={lienSearchId}
                onChange={e => setLienSearchId(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && searchLienLand()}
                className="input"
              />
              <button onClick={searchLienLand} disabled={lienLoading} className="btn btn-primary" style={{ padding: '12px 24px' }}>
                {lienLoading ? '...' : 'Search'}
              </button>
            </div>

            {lienStatus && (
              <div style={{
                padding: '12px 14px', borderRadius: 8, fontSize: 13, fontWeight: 600, marginBottom: 18,
                background: lienStatusType === 'success' ? 'var(--green-bg)' : lienStatusType === 'error' ? 'var(--red-bg)' : 'var(--blue-bg)',
                border: `1px solid ${lienStatusType === 'success' ? 'var(--green-border)' : lienStatusType === 'error' ? 'var(--red-border)' : 'var(--blue-border)'}`,
                color: lienStatusType === 'success' ? 'var(--green)' : lienStatusType === 'error' ? 'var(--red)' : 'var(--blue)',
              }}>
                {lienStatus}
              </div>
            )}

            {lienLand && (
              <div style={{ borderTop: '1px solid var(--border)', paddingTop: 20 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16, flexWrap: 'wrap', gap: 8 }}>
                  <div>
                    <h4 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>#{lienLand.landId} — {lienLand.title || `Land #${lienLand.landId}`}</h4>
                    <span style={{ fontSize: 12, color: 'var(--text2)' }}>GPS: {lienLand.gpsCoordinates}</span>
                  </div>
                  <span style={{
                    background: lienLand.isDisputed ? 'var(--red-bg)' : lienLand.hasLien ? 'var(--gold-bg)' : 'var(--green-bg)',
                    color: lienLand.isDisputed ? 'var(--red)' : lienLand.hasLien ? 'var(--gold)' : 'var(--green)',
                    fontSize: 11, fontWeight: 800, padding: '4px 10px', borderRadius: 20,
                  }}>
                    {lienLand.isDisputed ? 'DISPUTED / FROZEN' : lienLand.hasLien ? 'LIEN ACTIVE' : 'CLEAN TITLE'}
                  </span>
                </div>

                <div style={{ background: 'var(--bg)', padding: 14, borderRadius: 10, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 18, fontSize: 13 }}>
                  <div>
                    <span style={{ color: 'var(--text3)', fontSize: 10, fontWeight: 700, display: 'block' }}>AREA</span>
                    <strong>{lienLand.areaSqMeters.toLocaleString()} m²</strong>
                  </div>
                  <div>
                    <span style={{ color: 'var(--text3)', fontSize: 10, fontWeight: 700, display: 'block' }}>CURRENT OWNER</span>
                    <code style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}>{shortAddr(lienLand.owner)}</code>
                  </div>
                </div>

                {!lienLand.hasLien ? (
                  <button
                    onClick={() => handleLienAction('add')}
                    disabled={lienActionLoading || lienLand.isDisputed || !isBank}
                    className="btn btn-primary"
                    style={{ width: '100%', padding: 14, opacity: (lienActionLoading || lienLand.isDisputed || !isBank) ? 0.55 : 1 }}
                  >
                    {lienActionLoading ? 'Placing Lien...' : '🏦 Apply Mortgage Lien'}
                  </button>
                ) : (
                  <button
                    onClick={() => handleLienAction('remove')}
                    disabled={lienActionLoading || !isBank}
                    style={{
                      width: '100%', padding: 14, borderRadius: 8, fontWeight: 700, border: 'none',
                      background: '#059669', color: '#fff', cursor: isBank ? 'pointer' : 'not-allowed',
                      opacity: (lienActionLoading || !isBank) ? 0.55 : 1,
                    }}
                  >
                    {lienActionLoading ? 'Releasing Lien...' : '🔓 Release Mortgage Lien'}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
