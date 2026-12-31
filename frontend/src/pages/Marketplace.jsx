// pages/Marketplace.jsx — Escrow land marketplace with OpenStreetMap search & instant actions
import { useState, useEffect, useCallback } from 'react';
import { ethers } from 'ethers';
import {
  getContract,
  getReadContract,
  shortAddr,
  getNativeSymbol,
  getTargetNetwork,
  getExplorerUrl,
  parseTxError,
} from '../utils/contract';
import {
  geocodeAddress,
  calculateDistance,
  parseCoordinates,
  getUserLocation,
  getOpenStreetMapUrl,
} from '../utils/location';
import PageGuide from '../components/PageGuide';

export default function Marketplace({ setPage, initialTab, initialLandId }) {
  const [tab, setTab] = useState(initialTab || 'browse');
  const [allListings, setAllListings] = useState([]);
  const [displayListings, setDisplayListings] = useState([]);
  const [listForm, setListForm] = useState({ landId: initialLandId || '', price: '' });
  const [cancelId, setCancelId] = useState(initialLandId || '');
  const [status, setStatus] = useState('');
  const [lastTxHash, setLastTxHash] = useState('');
  const [loading, setLoading] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [userLocation, setUserLocation] = useState(null);
  const [locating, setLocating] = useState(false);

  const symbol = getNativeSymbol();
  const network = getTargetNetwork();

  useEffect(() => {
    if (initialTab) setTab(initialTab);
    if (initialLandId) {
      setListForm(f => ({ ...f, landId: initialLandId }));
      setCancelId(initialLandId);
    }
  }, [initialTab, initialLandId]);

  const loadListings = useCallback(async () => {
    try {
      const contract = getReadContract();
      const ids = await contract.getForSaleLands();
      const details = await Promise.all(
        ids.map(id => contract.getLandDetails(Number(id)).catch(() => null))
      );
      const listings = details.filter(Boolean).map(land => ({
        landId:   Number(land.landId),
        owner:    land.owner,
        gps:      land.gpsCoordinates,
        area:     Number(land.areaSqMeters),
        price:    ethers.formatEther(land.salePrice),
        priceWei: land.salePrice,
        title:    land.title || `Land #${Number(land.landId)}`,
        docHash:  land.documentHash,
        isForSale: land.isForSale,
      }));
      setAllListings(listings);
      setDisplayListings(listings);
    } catch (err) {
      setStatus('⚠️ Could not load listings: ' + parseTxError(err));
    }
  }, []);

  useEffect(() => { loadListings(); }, [loadListings]);

  const filterByDistance = (center, listings, radiusKm = 50) => {
    const filtered = listings
      .map(land => {
        const coords = parseCoordinates(land.gps);
        if (!coords) return null;
        const dist = calculateDistance(center.lat, center.lon, coords.lat, coords.lon);
        return dist <= radiusKm ? { ...land, _distance: Math.round(dist) } : null;
      })
      .filter(Boolean)
      .sort((a, b) => (a._distance || 0) - (b._distance || 0));
    setDisplayListings(filtered);
    return filtered.length;
  };

  const handleLocateMe = async () => {
    setLocating(true);
    setStatus('📡 Getting your location...');
    try {
      const loc = await getUserLocation();
      setUserLocation(loc);
      const count = filterByDistance(loc, allListings);
      setStatus(count > 0 ? '📍 Showing lands within 50km of your location.' : 'No listings found within 50km of your location.');
    } catch (err) {
      setStatus('❌ ' + err.message + '. Try searching by city name instead.');
    }
    setLocating(false);
  };

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) {
      setDisplayListings(allListings);
      setStatus('');
      return;
    }
    setIsSearching(true);
    setStatus(`🔍 Searching for "${searchQuery}"...`);
    try {
      const loc = await geocodeAddress(searchQuery);
      if (!loc) {
        setStatus('❌ Location not found. Try "Jaipur", "Delhi", or "Mumbai".');
        setIsSearching(false);
        return;
      }
      const place = loc.displayName.split(',')[0];
      const count = filterByDistance(loc, allListings, 50);
      setStatus(
        count > 0
          ? `📍 Showing ${count} land(s) within 50km of ${place} (OpenStreetMap)`
          : `No listings found within 50km of ${place}.`
      );
    } catch {
      setStatus('❌ Search failed. Check your internet connection.');
    }
    setIsSearching(false);
  };

  const resetSearch = () => {
    setSearchQuery('');
    setDisplayListings(allListings.map(({ _distance, ...rest }) => rest));
    setStatus('');
    setUserLocation(null);
  };

  const handleBuy = async (land) => {
    setLoading(land.landId);
    setStatus('');
    setLastTxHash('');
    try {
      const contract = await getContract();
      const tx = await contract.buyLand(land.landId, { value: land.priceWei });
      setStatus('⏳ Confirming purchase on blockchain...');
      await tx.wait();
      setLastTxHash(tx.hash);
      setStatus(`✅ You now own ${land.title}! View your parcel in Dashboard or check History.`);
      await loadListings();
    } catch (err) {
      setStatus('❌ ' + parseTxError(err));
    }
    setLoading(null);
  };

  const handleList = async (e) => {
    e.preventDefault();
    if (!listForm.landId || !listForm.price || parseFloat(listForm.price) <= 0) {
      setStatus('❌ Please provide a valid Land ID and price greater than 0.');
      return;
    }
    setLoading('list');
    setLastTxHash('');
    setStatus('⏳ Publishing listing on blockchain...');
    try {
      const contract = await getContract();
      const priceWei = ethers.parseEther(listForm.price);
      const tx = await contract.listForSale(parseInt(listForm.landId, 10), priceWei);
      await tx.wait();
      setLastTxHash(tx.hash);
      setStatus(`✅ Land #${listForm.landId} is now listed for ${listForm.price} ${symbol}!`);
      setListForm({ landId: '', price: '' });
      await loadListings();
    } catch (err) {
      setStatus('❌ ' + parseTxError(err));
    }
    setLoading(null);
  };

  const handleCancelSale = async (e) => {
    e.preventDefault();
    if (!cancelId) { setStatus('❌ Enter a Land ID to cancel.'); return; }
    setLoading('cancel');
    setLastTxHash('');
    setStatus('⏳ Cancelling sale listing...');
    try {
      const contract = await getContract();
      const tx = await contract.cancelSale(parseInt(cancelId, 10));
      await tx.wait();
      setLastTxHash(tx.hash);
      setStatus(`✅ Sale for Land #${cancelId} has been cancelled.`);
      setCancelId('');
      await loadListings();
    } catch (err) {
      setStatus('❌ ' + parseTxError(err));
    }
    setLoading(null);
  };

  const TabBtn = ({ id, label }) => (
    <button onClick={() => { setTab(id); setStatus(''); setLastTxHash(''); }} style={{
      padding: '10px 24px', borderRadius: 10, border: 'none', fontSize: 14, fontWeight: 700,
      background: tab === id ? 'var(--accent)' : 'transparent',
      color: tab === id ? '#fff' : 'var(--text2)',
      transition: '0.2s', cursor: 'pointer',
    }}>{label}</button>
  );

  const txExplorerUrl = lastTxHash ? getExplorerUrl(lastTxHash, 'tx') : null;

  return (
    <div style={{ maxWidth: 1050, margin: '0 auto', padding: '48px 24px' }}>
      <div style={{ textAlign: 'center', marginBottom: 32 }}>
        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 36, marginBottom: 8 }}>🤝 Marketplace</h1>
        <p style={{ color: 'var(--text2)', fontSize: 15 }}>
          Buy and sell verified land parcels directly on {network.name} — 100% of payment transfers atomically to the seller.
        </p>
      </div>

      {/* Tab switcher */}
      <div style={{ display: 'flex', gap: 6, background: '#f0f0f0', padding: 5, borderRadius: 12, width: 'fit-content', margin: '0 auto 24px', flexWrap: 'wrap' }}>
        <TabBtn id="browse" label="🔍 Browse Lands" />
        <TabBtn id="sell" label="🏷️ List My Land" />
        <TabBtn id="cancel" label="❌ Cancel Listing" />
      </div>

      <PageGuide
        storageKey="marketplace"
        title="How Buying & Selling Works"
        who="Public Browse · Owners Sell"
        whoBadge="badge-blue"
        walletNeeded
        summary="Lists clean, undisputed parcels for direct peer-to-peer purchase. When a buyer pays, ownership transfers atomically and 100% of payment goes straight to the seller."
        steps={[
          { title: 'Browse or Search Near You', desc: 'No wallet needed to browse! Search any city (e.g. Jaipur, Delhi) to filter parcels within 50 km via OpenStreetMap.' },
          { title: 'Verify Before Buying', desc: 'Click Verify, History, or Map on any card first to confirm clean title and past owners.' },
          { title: 'Buy with Escrow', desc: 'Connect MetaMask and click BUY NOW. The smart contract swaps ownership and payment in one transaction.' },
          { title: 'Sell or Cancel', desc: 'Switch to "List My Land" (or "Cancel Listing") as the parcel owner — mortgaged or disputed land cannot be listed.' },
        ]}
        tip="If you accidentally overpay during a purchase, the smart contract automatically refunds the excess amount in the same transaction."
      />

      {/* Status banner */}
      {status && (
        <div style={{
          padding: '14px 20px', borderRadius: 10, marginBottom: 24, fontSize: 14, fontWeight: 600,
          background: status.startsWith('❌') ? 'var(--red-bg)' : status.startsWith('✅') ? 'var(--green-bg)' : 'var(--blue-bg)',
          color: status.startsWith('❌') ? 'var(--red)' : status.startsWith('✅') ? 'var(--green)' : 'var(--blue)',
          border: `1px solid ${status.startsWith('❌') ? 'var(--red-border)' : status.startsWith('✅') ? 'var(--green-border)' : 'var(--blue-border)'}`,
          display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap',
        }}>
          <span>
            {status}{' '}
            {txExplorerUrl && (
              <a href={txExplorerUrl} target="_blank" rel="noreferrer" style={{ textDecoration: 'underline', marginLeft: 8, fontSize: 12 }}>
                View Tx ↗
              </a>
            )}
          </span>
          {(searchQuery || userLocation) && tab === 'browse' && (
            <button onClick={resetSearch} style={{ background: 'none', border: 'none', color: 'inherit', textDecoration: 'underline', cursor: 'pointer', fontSize: 12 }}>
              Reset
            </button>
          )}
        </div>
      )}

      {/* BROWSE TAB */}
      {tab === 'browse' && (
        <>
          <div style={{ marginBottom: 28 }}>
            <form onSubmit={handleSearch} style={{ display: 'flex', gap: 10, marginBottom: 12 }}>
              <input
                placeholder="Search by city or area — e.g. Jaipur, Mansarovar, Delhi..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                style={{ flex: 1, padding: '14px 18px', borderRadius: 10, border: '2px solid var(--border)', outline: 'none', fontSize: 15, background: 'var(--white)' }}
              />
              <button type="submit" disabled={isSearching} className="btn btn-primary" style={{ padding: '0 28px', borderRadius: 10 }}>
                {isSearching ? '...' : '🗺️ Search'}
              </button>
            </form>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <button onClick={handleLocateMe} disabled={locating} className="btn btn-secondary" style={{ padding: '8px 16px', fontSize: 13 }}>
                {locating ? '⏳ Locating...' : '📍 Use My Location'}
              </button>
              <span style={{ fontSize: 12, color: 'var(--text2)' }}>
                Free OpenStreetMap search · 50km radius · No API key required
              </span>
            </div>
          </div>

          <div style={{ fontSize: 13, color: 'var(--text2)', marginBottom: 20 }}>
            {displayListings.length === 0
              ? allListings.length === 0
                ? 'No lands listed for sale yet.'
                : 'No lands found in this area.'
              : `Showing ${displayListings.length} land${displayListings.length !== 1 ? 's' : ''} for sale`}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))', gap: 22 }}>
            {displayListings.map(land => {
              const coords = parseCoordinates(land.gps);
              const mapUrl = coords ? getOpenStreetMapUrl(coords.lat, coords.lon) : null;
              return (
                <div key={land.landId} className="card card-interactive" style={{ overflow: 'hidden' }}>
                  <div style={{ background: 'linear-gradient(135deg, #f0fdf4, #e0f2fe)', padding: 28, textAlign: 'center', fontSize: 44, position: 'relative' }}>
                    🏡
                    <span style={{ position: 'absolute', top: 12, left: 12, fontSize: 11, fontWeight: 700, background: 'rgba(255,255,255,0.9)', padding: '3px 8px', borderRadius: 6, color: 'var(--text)' }}>
                      #{land.landId}
                    </span>
                    <span style={{ position: 'absolute', top: 12, right: 12, fontSize: 10, fontWeight: 700, background: '#dcfce7', color: '#166534', padding: '3px 8px', borderRadius: 20 }}>
                      CLEAN TITLE ✓
                    </span>
                  </div>
                  <div style={{ padding: '18px 20px' }}>
                    <h3 style={{ margin: '0 0 8px', fontWeight: 800, fontSize: 17 }}>{land.title}</h3>
                    <p style={{ fontSize: 13, color: 'var(--text2)', marginBottom: 4 }}>
                      📍 {land.gps}{' '}
                      {mapUrl && (
                        <a href={mapUrl} target="_blank" rel="noreferrer" style={{ color: 'var(--blue)', fontSize: 11, fontWeight: 600 }}>Map ↗</a>
                      )}
                    </p>
                    {land._distance !== undefined && (
                      <p style={{ fontSize: 12, color: 'var(--accent)', marginBottom: 6, fontWeight: 600 }}>
                        🗺️ {land._distance} km away
                      </p>
                    )}
                    <p style={{ fontSize: 12, color: 'var(--text2)', marginBottom: 4 }}>📐 {land.area.toLocaleString()} m²</p>
                    <p style={{ fontSize: 12, color: 'var(--text2)', marginBottom: 12 }}>👤 {shortAddr(land.owner)}</p>

                    {setPage && (
                      <div style={{ display: 'flex', gap: 6, marginBottom: 14 }}>
                        <button onClick={() => setPage('verify', { id: String(land.landId) })} className="btn btn-secondary" style={{ flex: 1, padding: '6px 8px', fontSize: 11.5 }}>
                          🔍 Verify
                        </button>
                        <button onClick={() => setPage('history', { id: String(land.landId) })} className="btn btn-secondary" style={{ flex: 1, padding: '6px 8px', fontSize: 11.5 }}>
                          📜 History
                        </button>
                      </div>
                    )}

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 14, borderTop: '1px solid var(--border)' }}>
                      <div>
                        <div style={{ fontSize: 10, color: 'var(--text2)', fontWeight: 700 }}>PRICE</div>
                        <div style={{ fontSize: 20, fontWeight: 900, color: 'var(--accent)' }}>{land.price} {symbol}</div>
                      </div>
                      <button onClick={() => handleBuy(land)} disabled={loading === land.landId} style={{
                        background: '#111', color: '#fff', border: 'none',
                        padding: '10px 20px', borderRadius: 10, fontWeight: 700, fontSize: 13, cursor: 'pointer',
                      }}>
                        {loading === land.landId ? '⏳ Buying...' : 'BUY NOW'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {allListings.length === 0 && (
            <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text2)' }}>
              <div style={{ fontSize: 48, marginBottom: 16 }}>🏷️</div>
              <div>No lands listed for sale yet. Switch to "List My Land" to create a listing.</div>
            </div>
          )}
        </>
      )}

      {/* SELL TAB */}
      {tab === 'sell' && (
        <div className="card" style={{ padding: '36px 40px', maxWidth: 520, margin: '0 auto' }}>
          <h2 style={{ marginTop: 0, fontWeight: 800, fontSize: 24, marginBottom: 8 }}>List Property for Sale</h2>
          <p style={{ color: 'var(--text2)', fontSize: 14, marginBottom: 28 }}>
            Enter your Land ID and asking price in {symbol}. Ownership transfers atomically on purchase.
          </p>
          <form onSubmit={handleList}>
            <div style={{ marginBottom: 18 }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--text2)', marginBottom: 6, textTransform: 'uppercase' }}>Land ID *</label>
              <input type="number" min="1" placeholder="e.g. 1" value={listForm.landId}
                onChange={e => setListForm({ ...listForm, landId: e.target.value })}
                className="input" />
            </div>
            <div style={{ marginBottom: 24 }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--text2)', marginBottom: 6, textTransform: 'uppercase' }}>Asking Price ({symbol}) *</label>
              <input type="number" step="0.001" min="0.0001" placeholder="e.g. 1.5" value={listForm.price}
                onChange={e => setListForm({ ...listForm, price: e.target.value })}
                className="input" />
            </div>
            <div style={{ background: 'var(--gold-bg)', border: '1px solid var(--gold-border)', padding: '12px 16px', borderRadius: 10, fontSize: 13, color: 'var(--gold)', marginBottom: 24 }}>
              💡 Only clean, undisputed, mortgage-free parcels owned by your connected wallet can be listed.
            </div>
            <button type="submit" disabled={loading === 'list'} className="btn btn-primary" style={{ width: '100%', padding: 14, fontSize: 15 }}>
              {loading === 'list' ? '⏳ Publishing...' : '🏷️ Publish Listing'}
            </button>
          </form>
        </div>
      )}

      {/* CANCEL TAB */}
      {tab === 'cancel' && (
        <div className="card" style={{ padding: '36px 40px', maxWidth: 520, margin: '0 auto' }}>
          <h2 style={{ marginTop: 0, fontWeight: 800, fontSize: 24, marginBottom: 8 }}>Cancel Sale Listing</h2>
          <p style={{ color: 'var(--text2)', fontSize: 14, marginBottom: 28 }}>
            Remove an active listing you own from the Marketplace.
          </p>
          <form onSubmit={handleCancelSale}>
            <div style={{ marginBottom: 24 }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--text2)', marginBottom: 6, textTransform: 'uppercase' }}>Land ID *</label>
              <input type="number" min="1" placeholder="e.g. 1" value={cancelId}
                onChange={e => setCancelId(e.target.value)}
                className="input" />
            </div>
            <button type="submit" disabled={loading === 'cancel'} style={{
              width: '100%', padding: 14, borderRadius: 10, border: 'none',
              background: '#dc2626', color: '#fff', fontWeight: 700, fontSize: 15, cursor: 'pointer',
            }}>
              {loading === 'cancel' ? '⏳ Cancelling...' : '❌ Cancel Listing'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
