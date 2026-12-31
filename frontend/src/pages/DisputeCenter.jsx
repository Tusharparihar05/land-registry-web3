// pages/DisputeCenter.jsx — File disputes, verify evidence hashes & resolve as Government
import { useState, useRef, useCallback, useEffect } from 'react';
import {
  getContract,
  getReadContract,
  getCurrentWallet,
  getRoles,
  onAccountChange,
  shortAddr,
  formatDate,
  parseTxError,
} from '../utils/contract';
import { computeDocumentHash, verifyDocumentIntegrity } from '../utils/documentAnalyzer';
import { uploadToIPFS, getIPFSUrl, isIPFSConfigured } from '../utils/ipfs';
import PageGuide from '../components/PageGuide';

const ZERO_ADDR = '0x0000000000000000000000000000000000000000';

export default function DisputeCenter({ setPage, initialLandId }) {
  const [searchId,        setSearchId]        = useState(initialLandId || '');
  const [landDetails,     setLandDetails]     = useState(null);
  const [disputeDetails,  setDisputeDetails]  = useState(null);
  const [loading,         setLoading]         = useState(false);
  const [status,          setStatus]          = useState('');
  const [statusType,      setStatusType]      = useState('info');

  const [wallet, setWallet] = useState('');
  const [govAddress, setGovAddress] = useState('');

  const [resolutionNotes, setResolutionNotes] = useState('');
  const [newOwner,        setNewOwner]        = useState('');

  const [evidenceFile,    setEvidenceFile]    = useState(null);
  const [evidenceHash,    setEvidenceHash]    = useState('');
  const [filingDragOver,  setFilingDragOver]  = useState(false);
  const fileInputRef = useRef(null);

  const [verifyFile,      setVerifyFile]      = useState(null);
  const [verifyResult,    setVerifyResult]    = useState(null);
  const [verifyLoading,   setVerifyLoading]   = useState(false);
  const [verifyDragOver,  setVerifyDragOver]  = useState(false);
  const verifyInputRef = useRef(null);

  const isGov = Boolean(wallet && govAddress && wallet.toLowerCase() === govAddress.toLowerCase());
  const ipfsReady = isIPFSConfigured();

  const showStatus = (msg, type = 'info') => {
    setStatus(msg);
    setStatusType(type);
  };

  useEffect(() => {
    let mounted = true;
    (async () => {
      const [addr, roles] = await Promise.all([getCurrentWallet(), getRoles()]);
      if (!mounted) return;
      if (addr) setWallet(addr);
      if (roles.government) setGovAddress(roles.government);
    })();
    const off = onAccountChange((addr) => setWallet(addr || ''));
    return () => { mounted = false; off(); };
  }, []);

  const fetchLand = useCallback(async (overrideId) => {
    const raw = overrideId !== undefined ? overrideId : searchId;
    const id = parseInt(raw, 10);
    if (!id || id < 1) { showStatus('Enter a valid Land ID.', 'error'); return; }
    setLoading(true);
    setStatus('');
    setLandDetails(null);
    setDisputeDetails(null);
    setVerifyFile(null);
    setVerifyResult(null);
    setEvidenceFile(null);
    setEvidenceHash('');

    try {
      const contract = getReadContract();
      const land = await contract.getLandDetails(id);

      if (!land.isRegistered) {
        showStatus('❌ Land ID not found or not registered.', 'error');
      } else {
        setLandDetails({
          id,
          title:      land.title || `Land #${id}`,
          owner:      land.owner,
          gps:        land.gpsCoordinates,
          area:       Number(land.areaSqMeters),
          isDisputed: land.isDisputed,
          hasLien:    land.hasLien,
          isForSale:  land.isForSale,
        });
        setNewOwner(land.owner);

        const dispute = await contract.getDispute(id);
        if (dispute.filer !== ZERO_ADDR) {
          setDisputeDetails({
            filer:        dispute.filer,
            evidenceHash: dispute.evidenceHash,
            filedAt:      Number(dispute.filedAt),
            resolved:     dispute.resolved,
            resolution:   dispute.resolution,
          });
        }
      }
    } catch (err) {
      showStatus('❌ ' + parseTxError(err), 'error');
    }
    setLoading(false);
  }, [searchId]);

  useEffect(() => {
    if (initialLandId) {
      setSearchId(initialLandId);
      fetchLand(initialLandId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialLandId]);

  const computeEvidence = useCallback(async (f) => {
    setEvidenceFile(f);
    showStatus('⏳ Calculating cryptographic evidence hash locally...');
    try {
      const hash = await computeDocumentHash(f);
      setEvidenceHash(hash);
      showStatus('✨ Evidence fingerprint computed successfully!', 'success');
    } catch (err) {
      showStatus('❌ Hash calculation failed: ' + err.message, 'error');
    }
  }, []);

  const handleEvidenceDrop = useCallback(async (e) => {
    e.preventDefault();
    setFilingDragOver(false);
    const f = e.dataTransfer.files[0];
    if (f) await computeEvidence(f);
  }, [computeEvidence]);

  const handleFileDispute = async () => {
    if (!evidenceHash) {
      showStatus('❌ Please upload an evidence document first.', 'error');
      return;
    }
    setLoading(true);
    try {
      let finalHash = evidenceHash;
      if (evidenceFile && ipfsReady) {
        try {
          showStatus('📁 Pinning evidence document to IPFS...');
          finalHash = await uploadToIPFS(evidenceFile);
          setEvidenceHash(finalHash);
        } catch {
          showStatus('⚠️ Pinata upload failed — storing local CIDv0 fingerprint on-chain.', 'warning');
        }
      }

      const contract = await getContract();
      showStatus('⛓️ Submitting dispute & freezing parcel on blockchain...');
      const tx = await contract.fileDispute(landDetails.id, finalHash);
      await tx.wait();

      showStatus(`🚨 Dispute filed! Land #${landDetails.id} is now FROZEN.`, 'success');
      await fetchLand(String(landDetails.id));
    } catch (err) {
      showStatus('❌ ' + parseTxError(err), 'error');
    }
    setLoading(false);
  };

  const handleResolveDispute = async () => {
    if (!/^0x[a-fA-F0-9]{40}$/.test(newOwner.trim()) || !resolutionNotes.trim()) {
      showStatus('❌ Provide a valid rightful owner 0x address and resolution notes.', 'error');
      return;
    }
    setLoading(true);
    showStatus('⏳ Writing legal ruling to blockchain...');
    try {
      const contract = await getContract();
      const tx = await contract.resolveDispute(landDetails.id, newOwner.trim(), resolutionNotes.trim());
      await tx.wait();

      showStatus(`✅ Dispute resolved! Land #${landDetails.id} has been unfrozen.`, 'success');
      setResolutionNotes('');
      await fetchLand(String(landDetails.id));
    } catch (err) {
      showStatus('❌ ' + parseTxError(err), 'error');
    }
    setLoading(false);
  };

  const handleVerifyEvidence = async (file) => {
    if (!disputeDetails?.evidenceHash) return;
    setVerifyFile(file);
    setVerifyLoading(true);
    setVerifyResult(null);
    try {
      const result = await verifyDocumentIntegrity(file, disputeDetails.evidenceHash);
      setVerifyResult(result);
    } catch (err) {
      setVerifyResult({ matches: false, message: 'Verification error: ' + err.message });
    }
    setVerifyLoading(false);
  };

  const statusColors = {
    success: { bg: 'var(--green-bg)', border: 'var(--green-border)', text: 'var(--green)' },
    error:   { bg: 'var(--red-bg)',   border: 'var(--red-border)',   text: 'var(--red)' },
    warning: { bg: 'var(--gold-bg)',  border: 'var(--gold-border)',  text: 'var(--gold)' },
    info:    { bg: 'var(--blue-bg)',  border: 'var(--blue-border)',  text: 'var(--blue)' },
  }[statusType];

  return (
    <div style={{ maxWidth: 1000, margin: '0 auto', padding: '48px 24px' }}>
      <div className="fade-up" style={{ textAlign: 'center', marginBottom: 36 }}>
        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 36, fontWeight: 900, marginBottom: 10 }}>
          ⚖️ Legal Dispute Center
        </h1>
        <p style={{ color: 'var(--text2)', fontSize: 16, maxWidth: 620, margin: '0 auto', lineHeight: 1.6 }}>
          File disputes with tamper-proof evidence hashes, verify submitted case files, or resolve disputes as the authorized Government Registrar.
        </p>
      </div>

      <PageGuide
        storageKey="dispute"
        title="How the Dispute Center Works"
        who="Anyone Files · Gov Resolves"
        whoBadge="badge-red"
        walletNeeded
        summary="Protects rightful owners from fraud: filing a dispute attaches evidence and immediately freezes the parcel so it cannot be sold or mortgaged until the Government rules."
        steps={[
          { title: 'Investigate a Parcel', desc: 'Enter any Land ID (no wallet needed just to inspect active or resolved cases).' },
          { title: 'File a Dispute', desc: 'Connect MetaMask, upload proof (PDF/image/TXT) to record its hash, and freeze the parcel on-chain.' },
          { title: 'Verify Evidence', desc: 'Anyone can drop the evidence file later to confirm it matches the exact on-chain hash.' },
          { title: 'Resolve (Gov Only)', desc: 'The Government Registrar enters the rightful owner address + ruling notes to transfer ownership and unfreeze the land.' },
        ]}
      />

      {/* Search Bar */}
      <div className="fade-up stagger-1" style={{
        display: 'flex', gap: 10, marginBottom: 24, background: 'var(--white)',
        padding: 8, borderRadius: 16, border: '1px solid var(--border)', boxShadow: 'var(--shadow)',
      }}>
        <input
          placeholder="Enter Land ID to investigate legal status (e.g. 1)"
          value={searchId}
          onChange={e => setSearchId(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && fetchLand()}
          type="number" min="1"
          style={{ flex: 1, padding: '12px 18px', borderRadius: 12, border: 'none', fontSize: 15, outline: 'none', background: 'transparent' }}
        />
        <button onClick={() => fetchLand()} disabled={loading} className="btn btn-primary" style={{ padding: '12px 26px', borderRadius: 12 }}>
          {loading ? 'Investigating...' : 'Investigate →'}
        </button>
      </div>

      {status && (
        <div className="fade-scale" style={{
          padding: '14px 18px', borderRadius: 12, marginBottom: 24,
          background: statusColors.bg, border: `1.5px solid ${statusColors.border}`,
          color: statusColors.text, fontWeight: 600, fontSize: 14,
        }}>
          {status}
        </div>
      )}

      {landDetails && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 24 }} className="fade-up stagger-2">
          {/* Parcel Profile */}
          <div className="card" style={{ padding: 28, height: 'fit-content' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 18, gap: 8 }}>
              <div>
                <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: 24 }}>{landDetails.title}</h2>
                <p style={{ color: 'var(--text2)', fontSize: 13, marginTop: 4 }}>Parcel ID: <strong>#{landDetails.id}</strong></p>
              </div>
              <span style={{
                padding: '5px 12px', borderRadius: 50, fontSize: 11, fontWeight: 800,
                background: landDetails.isDisputed ? 'var(--red-bg)' : 'var(--green-bg)',
                color: landDetails.isDisputed ? 'var(--red)' : 'var(--green)',
              }}>
                {landDetails.isDisputed ? '🚨 FROZEN' : '✅ CLEAR'}
              </span>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 18 }}>
              {landDetails.hasLien && <span className="badge badge-amber">🏦 Lien Active</span>}
              {landDetails.isForSale && <span className="badge badge-blue">🏷️ Listed For Sale</span>}
            </div>

            <div style={{ background: 'var(--bg)', borderRadius: 12, padding: 16, marginBottom: 18, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
              <div>
                <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text3)' }}>GPS</div>
                <div style={{ fontSize: 13, fontWeight: 600 }}>{landDetails.gps}</div>
              </div>
              <div>
                <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text3)' }}>AREA</div>
                <div style={{ fontSize: 13, fontWeight: 600 }}>{landDetails.area.toLocaleString()} m²</div>
              </div>
            </div>

            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text3)', marginBottom: 4 }}>CURRENT OWNER</div>
              <code style={{ display: 'block', fontSize: 11.5, background: 'var(--bg)', padding: '10px 12px', borderRadius: 8, wordBreak: 'break-all', fontFamily: 'var(--font-mono)' }}>
                {landDetails.owner}
              </code>
            </div>

            {setPage && (
              <div style={{ display: 'flex', gap: 8 }}>
                <button onClick={() => setPage('verify', { id: String(landDetails.id) })} className="btn btn-secondary" style={{ flex: 1, padding: '8px 12px', fontSize: 12 }}>🔍 Verify</button>
                <button onClick={() => setPage('history', { id: String(landDetails.id) })} className="btn btn-secondary" style={{ flex: 1, padding: '8px 12px', fontSize: 12 }}>📜 History</button>
              </div>
            )}
          </div>

          {/* Dispute Case / Filing / Resolution */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
            {disputeDetails && (
              <div className="card" style={{ padding: 28 }}>
                <h3 style={{ margin: '0 0 16px', fontFamily: 'var(--font-display)', fontSize: 20, color: disputeDetails.resolved ? 'var(--green)' : 'var(--red)' }}>
                  {disputeDetails.resolved ? '✅ Resolved Case Record' : '⚠️ Active Case Record'}
                </h3>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #f3f4f6', paddingBottom: 8 }}>
                    <span style={{ color: 'var(--text2)' }}>Status:</span>
                    <strong style={{ color: disputeDetails.resolved ? 'var(--green)' : 'var(--red)' }}>
                      {disputeDetails.resolved ? 'RESOLVED' : 'ACTIVE (FROZEN)'}
                    </strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #f3f4f6', paddingBottom: 8 }}>
                    <span style={{ color: 'var(--text2)' }}>Filer:</span>
                    <code style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}>{shortAddr(disputeDetails.filer)}</code>
                  </div>
                  {disputeDetails.filedAt > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #f3f4f6', paddingBottom: 8 }}>
                      <span style={{ color: 'var(--text2)' }}>Filed Date:</span>
                      <strong>{formatDate(disputeDetails.filedAt)}</strong>
                    </div>
                  )}
                  <div>
                    <span style={{ color: 'var(--text2)', display: 'block', marginBottom: 4 }}>Evidence Hash:</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'var(--bg)', padding: 10, borderRadius: 8 }}>
                      <code style={{ fontFamily: 'var(--font-mono)', fontSize: 10, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {disputeDetails.evidenceHash}
                      </code>
                      {getIPFSUrl(disputeDetails.evidenceHash) && (
                        <a href={getIPFSUrl(disputeDetails.evidenceHash)} target="_blank" rel="noreferrer" style={{ fontSize: 10, color: 'var(--blue)', fontWeight: 700, whiteSpace: 'nowrap' }}>
                          View ↗
                        </a>
                      )}
                    </div>
                  </div>

                  {disputeDetails.resolved && (
                    <div style={{ background: 'var(--green-bg)', border: '1px solid var(--green-border)', borderRadius: 10, padding: 14, marginTop: 6 }}>
                      <strong style={{ display: 'block', fontSize: 11, color: 'var(--green)', marginBottom: 4 }}>🏛️ GOVERNMENT RULING:</strong>
                      <span style={{ color: '#065f46', fontStyle: 'italic' }}>"{disputeDetails.resolution}"</span>
                    </div>
                  )}
                </div>

                {!disputeDetails.resolved && (
                  <div style={{ borderTop: '1px solid var(--border)', marginTop: 20, paddingTop: 18 }}>
                    <h4 style={{ margin: '0 0 8px', fontSize: 14, fontWeight: 700 }}>🔍 Verify Evidence File</h4>
                    <div
                      onDragOver={(e) => { e.preventDefault(); setVerifyDragOver(true); }}
                      onDragLeave={() => setVerifyDragOver(false)}
                      onDrop={(e) => { e.preventDefault(); setVerifyDragOver(false); if (e.dataTransfer.files[0]) handleVerifyEvidence(e.dataTransfer.files[0]); }}
                      onClick={() => verifyInputRef.current?.click()}
                      style={{
                        border: `2px dashed ${verifyDragOver ? 'var(--accent)' : 'var(--border)'}`,
                        borderRadius: 10, padding: 18, textAlign: 'center', cursor: 'pointer', background: 'var(--bg)',
                      }}
                    >
                      <input ref={verifyInputRef} type="file" onChange={e => e.target.files[0] && handleVerifyEvidence(e.target.files[0])} style={{ display: 'none' }} />
                      {verifyLoading ? 'Checking...' : verifyFile ? `📄 ${verifyFile.name}` : 'Drop evidence file or click to check hash'}
                    </div>
                    {verifyResult && (
                      <div style={{
                        marginTop: 10, padding: 10, borderRadius: 8, fontSize: 12, fontWeight: 600,
                        background: verifyResult.matches ? 'var(--green-bg)' : 'var(--red-bg)',
                        color: verifyResult.matches ? 'var(--green)' : 'var(--red)',
                      }}>
                        {verifyResult.matches ? '✅ ' : '❌ '}{verifyResult.message}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* File New Dispute (when no active dispute) */}
            {!landDetails.isDisputed && (
              <div className="card" style={{ padding: 28 }}>
                <h3 style={{ margin: '0 0 8px', fontFamily: 'var(--font-display)', fontSize: 21, color: 'var(--red)' }}>
                  🚨 File a Legal Dispute
                </h3>
                <p style={{ fontSize: 13, color: 'var(--text2)', marginBottom: 16, lineHeight: 1.5 }}>
                  Upload proof of conflict to freeze this parcel on-chain and halt all sales until government resolution.
                  {!ipfsReady && ' (Runs in local CIDv0 hash mode — no API key needed.)'}
                </p>

                <div
                  onDragOver={(e) => { e.preventDefault(); setFilingDragOver(true); }}
                  onDragLeave={() => setFilingDragOver(false)}
                  onDrop={handleEvidenceDrop}
                  onClick={() => fileInputRef.current?.click()}
                  style={{
                    border: `2px dashed ${filingDragOver ? 'var(--accent)' : 'var(--border)'}`,
                    borderRadius: 12, padding: 22, textAlign: 'center', cursor: 'pointer',
                    background: 'var(--bg)', marginBottom: 14,
                  }}
                >
                  <input ref={fileInputRef} type="file" accept=".txt,.pdf,.png,.jpg,.jpeg,.bmp,.tiff,.webp"
                    onChange={e => e.target.files[0] && computeEvidence(e.target.files[0])} style={{ display: 'none' }} />
                  {evidenceFile ? `📄 ${evidenceFile.name} (${(evidenceFile.size / 1024).toFixed(1)} KB)` : '📂 Drop evidence PDF/Image/TXT or click to browse'}
                </div>

                {evidenceHash && (
                  <div style={{ background: 'var(--bg)', padding: '8px 12px', borderRadius: 8, marginBottom: 16 }}>
                    <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--text3)', display: 'block' }}>EVIDENCE CIDv0 HASH</span>
                    <code style={{ fontFamily: 'var(--font-mono)', fontSize: 11, wordBreak: 'break-all' }}>{evidenceHash}</code>
                  </div>
                )}

                <button
                  onClick={handleFileDispute}
                  disabled={loading || !evidenceHash}
                  style={{
                    width: '100%', padding: 14, background: '#ef4444', color: '#fff',
                    border: 'none', borderRadius: 10, fontWeight: 800, cursor: 'pointer',
                    opacity: (loading || !evidenceHash) ? 0.55 : 1,
                  }}
                >
                  {loading ? 'Submitting...' : '🚨 FILE DISPUTE & FREEZE PARCEL'}
                </button>
              </div>
            )}

            {/* Government Resolution Panel */}
            {landDetails.isDisputed && (
              <div className="card" style={{ padding: 28, background: '#f8fafc' }}>
                <h3 style={{ margin: '0 0 8px', fontFamily: 'var(--font-display)', fontSize: 20, color: 'var(--accent)' }}>
                  🏛️ Government Resolution Panel
                </h3>
                {!isGov && govAddress && (
                  <div style={{ background: 'var(--gold-bg)', border: '1px solid var(--gold-border)', borderRadius: 8, padding: '10px 12px', fontSize: 12, color: 'var(--gold)', marginBottom: 16 }}>
                    ⚠️ Only Government wallet (<code>{shortAddr(govAddress)}</code>) can execute a ruling.
                  </div>
                )}

                <div style={{ marginBottom: 14 }}>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 6 }}>Rightful Owner Address:</label>
                  <input type="text" value={newOwner} onChange={e => setNewOwner(e.target.value)} placeholder="0x..." className="input" style={{ fontFamily: 'var(--font-mono)' }} />
                </div>

                <div style={{ marginBottom: 18 }}>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 6 }}>Official Ruling / Resolution Notes:</label>
                  <textarea value={resolutionNotes} onChange={e => setResolutionNotes(e.target.value)} placeholder="e.g. Court order verified — rightful owner confirmed." className="input" style={{ minHeight: 90 }} />
                </div>

                <button
                  onClick={handleResolveDispute}
                  disabled={loading || (Boolean(govAddress) && !isGov)}
                  className="btn btn-primary"
                  style={{ width: '100%', padding: 14, opacity: (loading || (govAddress && !isGov)) ? 0.55 : 1 }}
                >
                  {loading ? 'Executing Ruling...' : '✅ Resolve Dispute & Unfreeze Parcel'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {!landDetails && !status && (
        <div style={{ textAlign: 'center', padding: '70px 20px', color: 'var(--text3)' }}>
          <div style={{ fontSize: 56, marginBottom: 14 }}>⚖️</div>
          <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 22, color: 'var(--text)', marginBottom: 8 }}>Awaiting Investigation</h3>
          <p style={{ fontSize: 14, maxWidth: 440, margin: '0 auto' }}>
            Enter a registered Land Parcel ID above to inspect dispute status, verify evidence hashes, file a dispute, or issue a ruling.
          </p>
        </div>
      )}
    </div>
  );
}
