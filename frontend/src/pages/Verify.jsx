// pages/Verify.jsx — Instant public verification, OpenStreetMap preview, printable certificate & hash check
import { useState, useEffect, useCallback } from 'react';
import {
  getReadContract,
  shortAddr,
  formatDate,
  getExplorerUrl,
  getTargetNetwork,
  getContractAddress,
  parseTxError,
} from '../utils/contract';
import { getIPFSUrl } from '../utils/ipfs';
import { verifyDocumentIntegrity, inspectPDFAuthenticity } from '../utils/documentAnalyzer';
import MapPreview from '../components/MapPreview';
import PageGuide from '../components/PageGuide';
import QRVerifyBadge from '../components/QRVerifyBadge';

export default function Verify({ setPage, initialLandId }) {
  const [landId, setLandId] = useState(initialLandId || '');
  const [verifiedId, setVerifiedId] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [verifyResult, setVerifyResult] = useState(null);
  const [landDetails, setLandDetails] = useState(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Document integrity state
  const [integrityFile, setIntegrityFile] = useState(null);
  const [integrityLoading, setIntegrityLoading] = useState(false);
  const [integrityResult, setIntegrityResult] = useState(null);
  const [integrityPdfInfo, setIntegrityPdfInfo] = useState(null);
  const [dragOver, setDragOver] = useState(false);

  const [showTrust, setShowTrust] = useState(false);

  const network = getTargetNetwork();
  const contractAddr = getContractAddress();

  const handleVerify = useCallback(async (overrideId) => {
    const raw = overrideId !== undefined ? overrideId : landId;
    const id = parseInt(raw, 10);
    if (!id || id < 1) { setError('Enter a valid Land ID (positive number).'); return; }

    setLoading(true);
    setError('');
    setVerifyResult(null);
    setLandDetails(null);
    setIntegrityResult(null);
    setIntegrityPdfInfo(null);
    setIntegrityFile(null);

    try {
      const contract = getReadContract();
      const result = await contract.verifyLand(id);
      setVerifiedId(String(id));
      setVerifyResult({
        isRegistered: result.isRegistered,
        hasCleanTitle: result.hasCleanTitle,
        hasLien: result.hasLien,
        isDisputed: result.isDisputed,
        isForSale: result.isForSale,
        currentOwner: result.currentOwner,
        registeredAt: result.registeredAt,
        totalTransfers: Number(result.totalTransfers),
        status: result.status,
      });

      if (result.isRegistered) {
        const details = await contract.getLandDetails(id);
        setLandDetails({
          title: details.title,
          gps: details.gpsCoordinates,
          area: Number(details.areaSqMeters),
          documentHash: details.documentHash,
          owner: details.owner,
        });
      }
    } catch (err) {
      setError('Verification failed: ' + parseTxError(err));
    }
    setLoading(false);
  }, [landId]);

  useEffect(() => {
    if (initialLandId) {
      setLandId(initialLandId);
      handleVerify(initialLandId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialLandId]);

  const handleIntegrityCheck = async (file) => {
    if (!landDetails?.documentHash) return;
    setIntegrityFile(file);
    setIntegrityLoading(true);
    setIntegrityResult(null);
    setIntegrityPdfInfo(null);
    try {
      const [result, pdfInfo] = await Promise.all([
        verifyDocumentIntegrity(file, landDetails.documentHash),
        file.name.toLowerCase().endsWith('.pdf') ? inspectPDFAuthenticity(file) : Promise.resolve(null),
      ]);
      setIntegrityResult(result);
      setIntegrityPdfInfo(pdfInfo);
    } catch (err) {
      setIntegrityResult({ matches: false, message: 'Verification error: ' + err.message });
    }
    setIntegrityLoading(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files[0];
    if (f) handleIntegrityCheck(f);
  };

  const copyShareLink = () => {
    const url = `${window.location.origin}${window.location.pathname}#verify?id=${verifiedId}`;
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const copyToClipboard = (text) => navigator.clipboard.writeText(text);

  const StatusBadge = ({ active, label }) => {
    const isGood = !active;
    return (
      <span style={{
        display: 'inline-flex', alignItems: 'center', gap: 4,
        padding: '4px 10px', borderRadius: 20, fontSize: 11, fontWeight: 700,
        background: isGood ? 'var(--green-bg)' : 'var(--red-bg)',
        color: isGood ? 'var(--green)' : 'var(--red)',
      }}>
        {isGood ? '✓' : '✕'} {label}
      </span>
    );
  };

  const ownerExplorerUrl = verifyResult?.currentOwner ? getExplorerUrl(verifyResult.currentOwner, 'address') : null;

  return (
    <div style={{ maxWidth: 800, margin: '0 auto', padding: '48px 24px' }}>
      <div className="fade-up" style={{ marginBottom: 32 }}>
        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 32, marginBottom: 8 }}>🔍 Verify Land Title</h1>
        <p style={{ color: 'var(--text2)', lineHeight: 1.6 }}>
          Instant public verification — <strong>no wallet or login required</strong>. Built for buyers, banks, lawyers, and citizens to confirm clean titles and authentic deeds.
        </p>
      </div>

      <PageGuide
        storageKey="verify"
        title="How to Verify a Land Title & Deed"
        who="Open to Everyone"
        whoBadge="badge-green"
        walletNeeded={false}
        defaultOpen
        summary="Checks live blockchain records to confirm who legally owns a parcel, whether it has a bank mortgage or dispute, and whether a PDF/photo deed has been tampered with."
        steps={[
          { title: 'Enter Land ID', desc: 'Type a parcel number (e.g. 1) and click Verify — no MetaMask or signup required.' },
          { title: 'Read Title Status', desc: 'Green = Clean Title, Amber = Bank Mortgage Lien active, Red = Active Dispute (do not buy).' },
          { title: 'Inspect Map & Share', desc: 'Confirm the exact GPS location on OpenStreetMap, print a Title Certificate, or copy the shareable link.' },
          { title: 'Check Deed Integrity', desc: 'Drop a copy of the title deed below the results to verify its cryptographic hash matches the on-chain record.' },
        ]}
        tip="File tampering checks run 100% inside your browser — even changing a single letter or pixel causes a MISMATCH DETECTED warning."
      />

      {/* Search Card */}
      <div className="fade-up stagger-1" style={{
        background: 'var(--white)', border: '1px solid var(--border)',
        borderRadius: 14, padding: '28px', marginBottom: 24, boxShadow: 'var(--shadow)',
      }}>
        <div className="no-print" style={{ fontSize: 11, fontWeight: 700, color: 'var(--blue)', marginBottom: 14, letterSpacing: '1px' }}>
          ⛓️ ON-CHAIN TITLE VERIFICATION ({network.shortName.toUpperCase()})
        </div>

        <div className="no-print" style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
          <input
            type="number" min="1" placeholder="Enter Land ID (e.g. 1)"
            value={landId}
            onChange={e => setLandId(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleVerify()}
            style={{
              flex: 1, padding: '12px 14px', border: '1.5px solid var(--border)',
              borderRadius: 8, fontSize: 14, outline: 'none',
            }}
          />
          <button
            onClick={() => handleVerify()}
            disabled={loading}
            className="btn btn-primary"
            style={{ padding: '12px 24px' }}
          >
            {loading ? 'Verifying...' : 'Verify →'}
          </button>
        </div>

        {error && (
          <div style={{
            background: 'var(--red-bg)', border: '1px solid var(--red-border)',
            borderRadius: 10, padding: '12px 16px', fontSize: 13, color: 'var(--red)',
          }}>{error}</div>
        )}

        {verifyResult && (
          <div className="fade-scale" style={{ marginTop: 12 }}>
            {!verifyResult.isRegistered ? (
              <div style={{
                background: 'var(--gold-bg)', border: '1px solid var(--gold-border)',
                borderRadius: 12, padding: '24px', textAlign: 'center',
              }}>
                <div style={{ fontSize: 40, marginBottom: 8 }}>🚫</div>
                <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--gold)', marginBottom: 4 }}>NOT REGISTERED</div>
                <div style={{ fontSize: 13, color: 'var(--text2)' }}>
                  Land ID #{verifiedId} is not registered on {network.name}.
                </div>
              </div>
            ) : (
              <>
                {/* Printable Certificate Header with Scannable QR Code */}
                <div style={{
                  borderBottom: '1px solid var(--border)', paddingBottom: 14, marginBottom: 16,
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14,
                }}>
                  <div style={{ flex: 1, minWidth: 220 }}>
                    <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text3)', letterSpacing: '1px' }}>
                      LANDCHAIN VERIFICATION CERTIFICATE
                    </div>
                    <div style={{ fontSize: 20, fontFamily: 'var(--font-display)', color: 'var(--text)', marginBottom: 8 }}>
                      {landDetails?.title || `Land Parcel #${verifiedId}`}
                    </div>
                    <div className="no-print" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button onClick={copyShareLink} className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: 11.5 }}>
                        {copiedLink ? '✅ Copied!' : '🔗 Share'}
                      </button>
                      <button onClick={() => window.print()} className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: 11.5 }}>
                        🖨️ Print Certificate
                      </button>
                      {setPage && (
                        <button onClick={() => setPage('history', { id: verifiedId })} className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: 11.5 }}>
                          📜 History
                        </button>
                      )}
                      {setPage && (
                        <button onClick={() => setPage('dispute', { id: verifiedId })} className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: 11.5 }}>
                          ⚖️ Dispute
                        </button>
                      )}
                    </div>
                  </div>
                  <QRVerifyBadge
                    url={`${window.location.origin}${window.location.pathname}#verify?id=${verifiedId}`}
                    landId={verifiedId}
                    size={88}
                  />
                </div>

                {/* Status Banner */}
                <div style={{
                  background: verifyResult.isDisputed ? 'var(--red-bg)' : verifyResult.hasLien ? 'var(--gold-bg)' : 'var(--green-bg)',
                  border: `1.5px solid ${verifyResult.isDisputed ? 'var(--red-border)' : verifyResult.hasLien ? 'var(--gold-border)' : 'var(--green-border)'}`,
                  borderRadius: 12, padding: '18px 22px', marginBottom: 16,
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <span style={{ fontSize: 32 }}>
                      {verifyResult.isDisputed ? '⚠️' : verifyResult.hasLien ? '🔒' : '✅'}
                    </span>
                    <div>
                      <div style={{
                        fontSize: 16, fontWeight: 700, marginBottom: 2,
                        color: verifyResult.isDisputed ? 'var(--red)' : verifyResult.hasLien ? 'var(--gold)' : 'var(--green)',
                      }}>
                        {verifyResult.status}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text2)' }}>
                        Land ID #{verifiedId} · {verifyResult.totalTransfers} record{verifyResult.totalTransfers !== 1 ? 's' : ''} · Verified on {network.name}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Badges */}
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
                  <StatusBadge active={false} label="Registered" />
                  <StatusBadge active={!verifyResult.hasCleanTitle} label="Clean Title" />
                  <StatusBadge active={verifyResult.hasLien} label={verifyResult.hasLien ? 'Lien Active' : 'No Lien'} />
                  <StatusBadge active={verifyResult.isDisputed} label={verifyResult.isDisputed ? 'Disputed' : 'No Disputes'} />
                  {verifyResult.isForSale && (
                    <span className="badge badge-blue">🏷️ For Sale</span>
                  )}
                </div>

                {/* Details Grid */}
                <div style={{
                  background: 'var(--bg)', borderRadius: 10, padding: '16px 20px',
                  display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 16,
                }}>
                  <div>
                    <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text3)', letterSpacing: '0.5px', marginBottom: 4 }}>CURRENT OWNER</div>
                    <div style={{ fontSize: 12, fontFamily: 'var(--font-mono)', wordBreak: 'break-all' }}>
                      {ownerExplorerUrl ? (
                        <a href={ownerExplorerUrl} target="_blank" rel="noreferrer" style={{ color: 'var(--blue)' }}>
                          {shortAddr(verifyResult.currentOwner)} ↗
                        </a>
                      ) : shortAddr(verifyResult.currentOwner)}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text3)', letterSpacing: '0.5px', marginBottom: 4 }}>REGISTERED ON</div>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{formatDate(verifyResult.registeredAt)}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text3)', letterSpacing: '0.5px', marginBottom: 4 }}>TOTAL TRANSFERS</div>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{verifyResult.totalTransfers}</div>
                  </div>
                  {landDetails && (
                    <>
                      <div>
                        <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text3)', letterSpacing: '0.5px', marginBottom: 4 }}>AREA</div>
                        <div style={{ fontSize: 13, fontWeight: 600 }}>{landDetails.area.toLocaleString()} sq m</div>
                      </div>
                      <div>
                        <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text3)', letterSpacing: '0.5px', marginBottom: 4 }}>GPS COORDINATES</div>
                        <div style={{ fontSize: 13, fontWeight: 600 }}>{landDetails.gps}</div>
                      </div>
                    </>
                  )}
                  {contractAddr && (
                    <div>
                      <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text3)', letterSpacing: '0.5px', marginBottom: 4 }}>CONTRACT</div>
                      <div style={{ fontSize: 12, fontFamily: 'var(--font-mono)' }}>{shortAddr(contractAddr)}</div>
                    </div>
                  )}
                </div>

                {/* Live OpenStreetMap Preview */}
                {landDetails?.gps && <MapPreview gps={landDetails.gps} height={220} label="Verified Parcel Location" />}

                {/* Document Hash */}
                {landDetails?.documentHash && landDetails.documentHash !== 'no-document' && (
                  <div style={{
                    marginTop: 12, display: 'flex', alignItems: 'center', gap: 8,
                    background: 'var(--bg)', borderRadius: 8, padding: '10px 14px',
                  }}>
                    <span style={{ fontSize: 14 }}>📄</span>
                    <span style={{ fontSize: 12, color: 'var(--text2)' }}>Document:</span>
                    <code style={{ fontSize: 11, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', fontFamily: 'var(--font-mono)' }}>
                      {landDetails.documentHash}
                    </code>
                    {getIPFSUrl(landDetails.documentHash) ? (
                      <a href={getIPFSUrl(landDetails.documentHash)} target="_blank" rel="noreferrer" style={{ fontSize: 11, color: 'var(--blue)', fontWeight: 600, whiteSpace: 'nowrap' }}>
                        View on IPFS ↗
                      </a>
                    ) : (
                      <span style={{ fontSize: 11, color: 'var(--text2)', fontWeight: 600, whiteSpace: 'nowrap' }}>🔒 Hash Only</span>
                    )}
                  </div>
                )}

                <div style={{ marginTop: 12, fontSize: 11, color: 'var(--text3)', textAlign: 'right' }}>
                  Verified at {new Date().toLocaleString()}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Document Integrity Check */}
      {verifyResult?.isRegistered && landDetails?.documentHash && landDetails.documentHash !== 'no-document' && (
        <div className="fade-up no-print" style={{
          background: 'var(--white)', border: '1px solid var(--border)',
          borderRadius: 14, padding: '28px', marginBottom: 24, boxShadow: 'var(--shadow)',
        }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent)', marginBottom: 6, letterSpacing: '1px' }}>
            🔐 DOCUMENT INTEGRITY VERIFICATION
          </div>
          <p style={{ fontSize: 13, color: 'var(--text2)', margin: '0 0 16px', lineHeight: 1.6 }}>
            Upload a copy of the title deed to confirm it has NOT been forged or altered.
            Hash calculation happens locally in your browser — your file is never uploaded.
          </p>

          <div
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            onClick={() => document.getElementById('integrity-file-input')?.click()}
            style={{
              border: `2px dashed ${dragOver ? 'var(--accent)' : 'var(--border)'}`,
              borderRadius: 12, padding: integrityFile ? '14px 20px' : '26px 20px',
              textAlign: 'center', cursor: 'pointer',
              background: dragOver ? 'var(--accent-bg)' : 'var(--bg)',
            }}
          >
            <input id="integrity-file-input" type="file" accept=".txt,.pdf,.png,.jpg,.jpeg,.bmp,.tiff,.webp"
              onChange={e => e.target.files[0] && handleIntegrityCheck(e.target.files[0])} style={{ display: 'none' }} />
            {integrityFile ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span style={{ fontSize: 24 }}>📄</span>
                <div style={{ textAlign: 'left', flex: 1 }}>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>{integrityFile.name}</div>
                  <div style={{ fontSize: 11, color: 'var(--text2)' }}>{(integrityFile.size / 1024).toFixed(1)} KB</div>
                </div>
                {integrityLoading && <span className="spinner" />}
              </div>
            ) : (
              <>
                <div style={{ fontSize: 30, marginBottom: 6, opacity: 0.5 }}>🔍</div>
                <div style={{ fontSize: 13, fontWeight: 600 }}>Drop deed here or click to verify authenticity</div>
              </>
            )}
          </div>

          {integrityResult && (
            <div className="fade-scale" style={{ marginTop: 16 }}>
              <div style={{
                borderRadius: 12, padding: '18px 22px',
                background: integrityResult.matches ? 'var(--green-bg)' : 'var(--red-bg)',
                border: `1.5px solid ${integrityResult.matches ? 'var(--green-border)' : 'var(--red-border)'}`,
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                  <span style={{ fontSize: 28 }}>{integrityResult.matches ? '✅' : '❌'}</span>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: integrityResult.matches ? 'var(--green)' : 'var(--red)' }}>
                      {integrityResult.matches ? 'DOCUMENT AUTHENTIC — EXACT MATCH' : 'MISMATCH DETECTED — FILE DIFFERS'}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text2)' }}>{integrityResult.message}</div>
                  </div>
                </div>
                <div style={{ background: 'rgba(255,255,255,0.65)', borderRadius: 8, padding: 10, fontSize: 11 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                    <span style={{ color: 'var(--text2)', minWidth: 68 }}>Local:</span>
                    <code style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', fontFamily: 'var(--font-mono)', fontSize: 10 }}>{integrityResult.localHash || '—'}</code>
                    {integrityResult.localHash && <button onClick={() => copyToClipboard(integrityResult.localHash)} style={{ border: '1px solid var(--border)', background: '#fff', borderRadius: 4, padding: '2px 6px', fontSize: 10 }}>📋</button>}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ color: 'var(--text2)', minWidth: 68 }}>On-chain:</span>
                    <code style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', fontFamily: 'var(--font-mono)', fontSize: 10 }}>{integrityResult.onChainHash || '—'}</code>
                    {integrityResult.onChainHash && <button onClick={() => copyToClipboard(integrityResult.onChainHash)} style={{ border: '1px solid var(--border)', background: '#fff', borderRadius: 4, padding: '2px 6px', fontSize: 10 }}>📋</button>}
                  </div>
                </div>
                {integrityPdfInfo && (
                  <div style={{
                    marginTop: 10, fontSize: 11.5, color: 'var(--text2)',
                    background: 'rgba(255,255,255,0.65)', borderRadius: 8, padding: '8px 10px',
                  }}>
                    <strong>PDF Signature Check:</strong>{' '}
                    {integrityPdfInfo.hasDigitalSignature
                      ? `🔏 Embedded PKI signature found${integrityPdfInfo.signatureFormat ? ` (${integrityPdfInfo.signatureFormat})` : ''}.`
                      : 'No embedded PKI signature detected.'}
                    {integrityPdfInfo.suspiciousEditor && (
                      <span style={{ color: 'var(--red)', fontWeight: 600 }}> Editing tool metadata detected ({integrityPdfInfo.creator || integrityPdfInfo.producer}).</span>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Trust Explainer */}
      <div className="fade-up no-print" style={{
        background: 'var(--white)', border: '1px solid var(--border)',
        borderRadius: 14, overflow: 'hidden', boxShadow: 'var(--shadow)',
      }}>
        <button
          onClick={() => setShowTrust(!showTrust)}
          style={{
            width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: '18px 24px', background: 'none', border: 'none', fontSize: 14, fontWeight: 600,
          }}
        >
          <span>🛡️ How Trust & Verification Work (Zero Paid APIs)</span>
          <span style={{ transform: showTrust ? 'rotate(180deg)' : 'rotate(0)', transition: 'transform 0.2s' }}>▾</span>
        </button>

        {showTrust && (
          <div style={{ padding: '0 24px 24px', borderTop: '1px solid var(--border)' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14, marginTop: 18 }}>
              {[
                { icon: '🔐', title: 'Government Authority', desc: 'Only the designated government wallet (onlyGov) can register land or resolve disputes.' },
                { icon: '🏦', title: 'Bank Lien Protection', desc: 'Only the authorized bank wallet (onlyBank) can place or release mortgage liens, automatically blocking sale.' },
                { icon: '#️⃣', title: 'Cryptographic Integrity', desc: 'Every deed produces a deterministic CIDv0/SHA-256 fingerprint stored permanently on-chain.' },
                { icon: '🌐', title: 'Open Public Access', desc: 'Anyone can inspect records directly from the public blockchain RPC without creating an account.' },
              ].map((item, i) => (
                <div key={i} style={{ background: 'var(--bg)', borderRadius: 10, padding: 16 }}>
                  <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 6 }}>{item.icon} {item.title}</div>
                  <div style={{ fontSize: 12, color: 'var(--text2)', lineHeight: 1.6 }}>{item.desc}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
