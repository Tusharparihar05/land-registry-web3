// pages/History.jsx — Immutable chain of title with shareable links
import { useState, useEffect, useCallback } from 'react';
import { getReadContract, formatDate, formatEth, shortAddr, getExplorerUrl, parseTxError } from '../utils/contract';
import PageGuide from '../components/PageGuide';

const ZERO_ADDR = '0x0000000000000000000000000000000000000000';

export default function History({ setPage, initialLandId }) {
  const [landId, setLandId]   = useState(initialLandId || '');
  const [history, setHistory] = useState(null);
  const [searchedId, setSearchedId] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState('');
  const [copied, setCopied]   = useState(false);

  const search = useCallback(async (overrideId) => {
    const raw = overrideId !== undefined ? overrideId : landId;
    const id = parseInt(raw, 10);
    if (!id || id < 1) { setError('Please enter a valid Land ID (positive number).'); return; }
    setLoading(true);
    setError('');
    setHistory(null);
    try {
      const contract = getReadContract();
      const result = await contract.getLandHistory(id);
      if (result.length === 0) {
        setError(`No history found for Land #${id}`);
      } else {
        setHistory(result);
        setSearchedId(String(id));
      }
    } catch (err) {
      setError('Could not fetch history: ' + parseTxError(err));
    }
    setLoading(false);
  }, [landId]);

  useEffect(() => {
    if (initialLandId) {
      setLandId(initialLandId);
      search(initialLandId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialLandId]);

  const copyShareLink = () => {
    const url = `${window.location.origin}${window.location.pathname}#history?id=${searchedId}`;
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const getTransferLabel = (rec, index) => {
    if (rec.transferType === 'REGISTRATION' || rec.previousOwner === ZERO_ADDR) {
      return 'INITIAL REGISTRATION';
    }
    if (rec.transferType === 'DISPUTE_RESOLUTION') {
      return 'DISPUTE RESOLUTION / GOV RULING';
    }
    if (rec.price && Number(rec.price) > 0) {
      return `SALE TRANSFER #${index}`;
    }
    return 'OWNERSHIP TRANSFER';
  };

  const getDotIcon = (rec, index, total) => {
    if (index === 0) return '🏛️';
    if (rec.transferType === 'DISPUTE_RESOLUTION') return '⚖️';
    if (index === total - 1) return '👤';
    if (Number(rec.price) > 0) return '💰';
    return '🔄';
  };

  return (
    <div style={{ maxWidth: 760, margin: '0 auto', padding: '48px 24px' }}>
      <div className="fade-up">
        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 32, marginBottom: 8 }}>📜 Ownership History</h1>
        <p style={{ color: 'var(--text2)', marginBottom: 24 }}>
          View the complete tamper-proof chain of ownership for any land parcel — no wallet required.
          Every registration, sale, and government dispute ruling is recorded forever.
        </p>

        <PageGuide
          storageKey="history"
          title="How to Read Ownership History"
          who="Open to Everyone"
          whoBadge="badge-green"
          walletNeeded={false}
          summary="Displays the permanent chronological chain of title stored on the blockchain — nobody (not even admins) can delete or rewrite past records."
          steps={[
            { title: 'Enter Land ID', desc: 'Type any registered parcel ID and click Search — no wallet needed.' },
            { title: 'Trace Every Transfer', desc: 'See INITIAL REGISTRATION, each SALE TRANSFER (with price paid), and any DISPUTE RESOLUTION rulings.' },
            { title: 'Audit or Share', desc: 'Click any wallet address to open it on the block explorer, or click Share Link to send this exact timeline.' },
          ]}
        />

        {/* Search */}
        <div style={{ display: 'flex', gap: 12, marginBottom: 28 }}>
          <input
            value={landId}
            onChange={e => setLandId(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && search()}
            placeholder="Enter Land ID (e.g. 1)"
            type="number"
            min="1"
            style={{
              flex: 1, padding: '12px 16px', border: '1.5px solid var(--border)',
              borderRadius: 10, fontSize: 15, background: 'var(--white)', outline: 'none',
            }}
          />
          <button
            onClick={() => search()}
            disabled={loading}
            className="btn btn-primary"
            style={{ padding: '12px 28px', borderRadius: 10, fontSize: 15 }}
          >
            {loading ? '...' : 'Search'}
          </button>
        </div>

        {error && (
          <div style={{
            background: 'var(--red-bg)', border: '1px solid var(--red-border)', borderRadius: 10,
            padding: '12px 16px', color: 'var(--red)', fontSize: 14, marginBottom: 24,
          }}>{error}</div>
        )}

        {/* Timeline */}
        {history && (
          <div className="fade-in">
            <div style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              flexWrap: 'wrap', gap: 10, marginBottom: 24,
            }}>
              <div style={{ fontSize: 13, color: 'var(--text2)' }}>
                <strong>{history.length}</strong> ownership record{history.length !== 1 ? 's' : ''} found for Land #{searchedId}
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button onClick={copyShareLink} className="btn btn-secondary" style={{ padding: '7px 12px', fontSize: 12 }}>
                  {copied ? '✅ Link Copied!' : '🔗 Share Link'}
                </button>
                {setPage && (
                  <button
                    onClick={() => setPage('verify', { id: searchedId })}
                    className="btn btn-secondary"
                    style={{ padding: '7px 12px', fontSize: 12 }}
                  >
                    🔍 Verify Title
                  </button>
                )}
              </div>
            </div>

            <div style={{ position: 'relative' }}>
              <div style={{
                position: 'absolute', left: 19, top: 0, bottom: 0,
                width: 2, background: 'var(--border)',
              }} />

              {history.map((rec, i) => {
                const hasPrice = rec.price && Number(rec.price) > 0;
                const label = getTransferLabel(rec, i);
                const prevLink = rec.previousOwner !== ZERO_ADDR ? getExplorerUrl(rec.previousOwner, 'address') : null;
                const nextLink = getExplorerUrl(rec.newOwner, 'address');

                return (
                  <div key={i} className="fade-up" style={{
                    display: 'flex', gap: 20, marginBottom: 20,
                    animationDelay: `${i * 0.08}s`,
                  }}>
                    <div style={{
                      width: 40, height: 40, borderRadius: '50%', flexShrink: 0,
                      background: i === 0 ? 'var(--accent)' : i === history.length - 1 ? '#2563eb' : 'var(--white)',
                      border: `2px solid ${i === 0 ? 'var(--accent)' : '#e5e7eb'}`,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: 16, zIndex: 1, position: 'relative',
                    }}>
                      {getDotIcon(rec, i, history.length)}
                    </div>

                    <div style={{
                      flex: 1, background: 'var(--white)', border: '1px solid var(--border)',
                      borderRadius: 'var(--radius)', padding: '16px 20px', boxShadow: 'var(--shadow)',
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10, gap: 8, flexWrap: 'wrap' }}>
                        <span style={{
                          background: i === 0 ? 'var(--accent-bg)' : hasPrice ? 'var(--green-bg)' : 'var(--bg)',
                          color: i === 0 ? 'var(--accent)' : hasPrice ? 'var(--green)' : 'var(--text2)',
                          fontSize: 11, fontWeight: 700, padding: '3px 10px',
                          borderRadius: 20, letterSpacing: 0.4,
                        }}>
                          {label}
                        </span>
                        <div style={{ fontSize: 12, color: 'var(--text2)' }}>
                          {formatDate(rec.timestamp)}
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, marginBottom: hasPrice ? 10 : 0 }}>
                        <div>
                          <div style={{ fontSize: 11, color: 'var(--text2)', marginBottom: 2, fontWeight: 600 }}>FROM</div>
                          <div style={{ fontSize: 13, fontWeight: 600 }}>
                            {rec.previousOwner === ZERO_ADDR ? '🏛️ Government (Initial Registration)' : (
                              prevLink ? (
                                <a href={prevLink} target="_blank" rel="noreferrer" style={{ color: 'var(--blue)' }}>
                                  {shortAddr(rec.previousOwner)} ↗
                                </a>
                              ) : shortAddr(rec.previousOwner)
                            )}
                          </div>
                          {rec.previousOwner !== ZERO_ADDR && (
                            <div style={{ fontSize: 10, color: 'var(--text3)', wordBreak: 'break-all', marginTop: 2, fontFamily: 'var(--font-mono)' }}>
                              {rec.previousOwner}
                            </div>
                          )}
                        </div>
                        <div>
                          <div style={{ fontSize: 11, color: 'var(--text2)', marginBottom: 2, fontWeight: 600 }}>TO</div>
                          <div style={{ fontSize: 13, fontWeight: 600 }}>
                            {nextLink ? (
                              <a href={nextLink} target="_blank" rel="noreferrer" style={{ color: 'var(--blue)' }}>
                                {i === history.length - 1 ? `👤 ${shortAddr(rec.newOwner)} (Current)` : shortAddr(rec.newOwner)} ↗
                              </a>
                            ) : (
                              i === history.length - 1 ? `👤 ${shortAddr(rec.newOwner)} (Current Owner)` : shortAddr(rec.newOwner)
                            )}
                          </div>
                          <div style={{ fontSize: 10, color: 'var(--text3)', wordBreak: 'break-all', marginTop: 2, fontFamily: 'var(--font-mono)' }}>
                            {rec.newOwner}
                          </div>
                        </div>
                      </div>

                      {hasPrice && (
                        <div style={{
                          background: 'var(--gold-bg)', border: '1px solid var(--gold-border)',
                          borderRadius: 6, padding: '6px 12px', fontSize: 13, fontWeight: 600,
                          display: 'inline-block', marginTop: 6, color: 'var(--gold)',
                        }}>
                          💰 Paid {formatEth(rec.price)}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              <div style={{ display: 'flex', gap: 20 }}>
                <div style={{ width: 40, flexShrink: 0 }} />
                <div style={{
                  background: 'var(--accent-bg)', border: '1px solid var(--accent)',
                  borderRadius: 'var(--radius)', padding: '12px 20px',
                  fontSize: 13, color: 'var(--accent)', fontWeight: 600,
                }}>
                  ✅ Current owner: {shortAddr(history[history.length - 1]?.newOwner)}
                  <span style={{ fontSize: 11, marginLeft: 8, opacity: 0.8, wordBreak: 'break-all', fontFamily: 'var(--font-mono)' }}>
                    ({history[history.length - 1]?.newOwner})
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {!history && !loading && !error && (
          <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text2)', fontSize: 14 }}>
            <div style={{ fontSize: 48, marginBottom: 16 }}>📜</div>
            Enter a Land ID above and click Search to view its complete ownership history.
          </div>
        )}
      </div>
    </div>
  );
}
