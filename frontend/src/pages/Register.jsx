// pages/Register.jsx — Government registration with GPS map preview & client-side PDF/OCR analysis
import { useState, useRef, useCallback, useEffect } from 'react';
import {
  getContract,
  getReadContract,
  getCurrentWallet,
  getRoles,
  onAccountChange,
  getExplorerUrl,
  shortAddr,
  parseTxError,
} from '../utils/contract';
import { uploadToIPFS, isIPFSConfigured } from '../utils/ipfs';
import { analyzeDocument } from '../utils/documentAnalyzer';
import { geocodeAddress, getUserLocation, reverseGeocode, parseCoordinates, calculateDistance } from '../utils/location';
import MapPreview from '../components/MapPreview';
import PageGuide from '../components/PageGuide';

const Field = ({ label, hint, children, autoFilled }) => (
  <div style={{ marginBottom: 22 }}>
    <label style={{
      display: 'flex', alignItems: 'center', gap: 6,
      fontSize: 13, fontWeight: 600, marginBottom: 6, color: 'var(--text)',
    }}>
      {label}
      {autoFilled && (
        <span style={{
          fontSize: 10, fontWeight: 700, background: 'var(--green-bg)',
          color: 'var(--green)', padding: '2px 8px', borderRadius: 10,
        }}>✨ Auto-filled</span>
      )}
    </label>
    {hint && <p style={{ fontSize: 12, color: 'var(--text2)', margin: '0 0 8px', lineHeight: 1.5 }}>{hint}</p>}
    {children}
  </div>
);

const inputStyle = {
  width: '100%', padding: '11px 14px', boxSizing: 'border-box',
  border: '1.5px solid var(--border)', borderRadius: 8,
  fontSize: 14, background: 'var(--white)', outline: 'none',
  transition: 'border-color 0.2s, box-shadow 0.2s',
  fontFamily: 'var(--font-body)',
};

const ConfidenceBadge = ({ confidence }) => {
  if (!confidence) return null;
  const icons = { high: '🟢', medium: '🟡', low: '🔴' };
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 10,
      background: confidence.color + '10', border: `1.5px solid ${confidence.color}30`,
      borderRadius: 12, padding: '14px 18px',
    }}>
      <div style={{ fontSize: 28 }}>{icons[confidence.level]}</div>
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: confidence.color, marginBottom: 2 }}>
          {confidence.label} — {confidence.score}/100
        </div>
        <div style={{ fontSize: 12, color: 'var(--text2)' }}>
          {confidence.fieldsFound}/{confidence.totalPossibleFields} fields extracted
          {confidence.foundKeywords?.length > 0 && (
            <span> · Keywords: {confidence.foundKeywords.join(', ')}</span>
          )}
        </div>
      </div>
    </div>
  );
};

export default function Register({ setPage }) {
  const [form, setForm] = useState({ landId: '', ownerAddress: '', gps: '', area: '', title: '', docHash: '' });
  const [landExistsWarning, setLandExistsWarning] = useState(false);
  const [file, setFile] = useState(null);
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(null);
  const [autoFilled, setAutoFilled] = useState([]);
  const [analyzing, setAnalyzing] = useState(false);
  const [progress, setProgress] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [wallet, setWallet] = useState('');
  const [govAddress, setGovAddress] = useState('');
  const [gpsLookupQuery, setGpsLookupQuery] = useState('');
  const [locatingGps, setLocatingGps] = useState(false);
  const [existingLands, setExistingLands] = useState([]);
  const [subdivisionConfirmed, setSubdivisionConfirmed] = useState(false);
  const fileInputRef = useRef(null);

  const ipfsReady = isIPFSConfigured();
  const isGov = Boolean(wallet && govAddress && wallet.toLowerCase() === govAddress.toLowerCase());

  useEffect(() => {
    let mounted = true;
    (async () => {
      const [addr, roles] = await Promise.all([getCurrentWallet(), getRoles()]);
      if (!mounted) return;
      if (addr) setWallet(addr);
      if (roles.government) setGovAddress(roles.government);
      // Load existing parcels in background for duplicate GPS & deed hash fraud detection
      try {
        const contract = getReadContract();
        const ids = await contract.getAllLands();
        const rows = await Promise.all(
          ids.map((id) => contract.getLandDetails(Number(id)).catch(() => null))
        );
        if (mounted) {
          setExistingLands(
            rows.filter(Boolean).map((l) => ({
              landId: Number(l.landId),
              title: l.title || `Land #${Number(l.landId)}`,
              gps: l.gpsCoordinates,
              docHash: l.documentHash,
            }))
          );
        }
      } catch {
        // contract not reachable yet
      }
    })();
    const off = onAccountChange((addr) => setWallet(addr || ''));
    return () => { mounted = false; off(); };
  }, []);

  // Compute live fraud-guard checks (duplicate deed hash + duplicate/nearby GPS)
  const duplicateDocMatch = form.docHash && form.docHash !== 'no-document'
    ? existingLands.find((l) => l.docHash && l.docHash.toLowerCase() === form.docHash.trim().toLowerCase())
    : null;

  const newCoords = parseCoordinates(form.gps);
  const nearbyGpsMatches = newCoords
    ? existingLands
        .map((l) => {
          const c = parseCoordinates(l.gps);
          if (!c) return null;
          const distMeters = Math.round(calculateDistance(newCoords.lat, newCoords.lon, c.lat, c.lon) * 1000);
          return distMeters <= 100 ? { ...l, distMeters } : null;
        })
        .filter(Boolean)
        .sort((a, b) => a.distMeters - b.distMeters)
    : [];
  const exactPlotOverlap = nearbyGpsMatches.find((m) => m.distMeters <= 15) || null;

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const handleLandIdChange = async (val) => {
    set('landId', val);
    const id = parseInt(val, 10);
    if (!id || id < 1) {
      setLandExistsWarning(false);
      return;
    }
    try {
      const contract = getReadContract();
      const result = await contract.verifyLand(id);
      setLandExistsWarning(Boolean(result.isRegistered));
    } catch {
      setLandExistsWarning(false);
    }
  };

  const fetchNextId = async () => {
    try {
      const contract = getReadContract();
      const allIds = await contract.getAllLands();
      const maxId = allIds.reduce((m, id) => Math.max(m, Number(id)), 0);
      set('landId', String(maxId + 1));
      setLandExistsWarning(false);
    } catch {
      set('landId', '1');
    }
  };

  const handleUseMyGPS = async () => {
    setLocatingGps(true);
    try {
      const loc = await getUserLocation();
      const coordStr = `${loc.lat.toFixed(6)}, ${loc.lon.toFixed(6)}`;
      set('gps', coordStr);
      const place = await reverseGeocode(loc.lat, loc.lon);
      if (place) {
        setStatus(`📍 GPS filled: ${place.split(',').slice(0, 3).join(', ')}`);
      }
    } catch (err) {
      setStatus('❌ ' + err.message);
    }
    setLocatingGps(false);
  };

  const handleLookupAddress = async () => {
    if (!gpsLookupQuery.trim()) return;
    setLocatingGps(true);
    const loc = await geocodeAddress(gpsLookupQuery.trim());
    if (loc) {
      set('gps', `${loc.lat.toFixed(6)}, ${loc.lon.toFixed(6)}`);
      setStatus(`📍 Located: ${loc.displayName.split(',').slice(0, 3).join(', ')}`);
    } else {
      setStatus('❌ Address not found on OpenStreetMap. Try a city or locality name.');
    }
    setLocatingGps(false);
  };

  const processFile = useCallback(async (f) => {
    setFile(f);
    setAutoFilled([]);
    setAnalysis(null);
    setAnalyzing(true);
    setProgress({ stage: 'start', message: 'Starting analysis...' });

    try {
      const result = await analyzeDocument(f, (p) => setProgress(p));
      setAnalysis(result);

      if (result.error) {
        setStatus(`❌ ${result.error}`);
        setAnalyzing(false);
        return;
      }

      const filled = [];
      const ext = result.extracted;
      if (ext.gps && !form.gps)         { set('gps',   ext.gps);   filled.push('GPS'); }
      if (ext.area && !form.area)       { set('area',  ext.area);  filled.push('Area'); }
      if (ext.title && !form.title)     { set('title', ext.title); filled.push('Title'); }
      if (result.hash && !form.docHash) { set('docHash', result.hash); filled.push('Document Hash'); }
      setAutoFilled(filled);

      if (filled.length > 0) {
        setStatus(`✨ Auto-filled: ${filled.join(', ')} from ${result.fileType.toUpperCase()}. Please review before submitting.`);
      } else {
        setStatus('📄 Document analyzed. Fill any remaining fields manually.');
      }
    } catch (err) {
      setStatus(`❌ Analysis failed: ${err.message}`);
    }
    setAnalyzing(false);
    setProgress(null);
  }, [form.gps, form.area, form.title, form.docHash]);

  const handleFileChange = (e) => {
    const f = e.target.files[0];
    if (f) processFile(f);
  };

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files[0];
    if (f) processFile(f);
  }, [processFile]);

  const handleSubmit = async () => {
    if (landExistsWarning) {
      setStatus('❌ This Land ID is already registered on-chain. Choose another ID.'); return;
    }
    if (duplicateDocMatch) {
      setStatus(`❌ Fraud Guard: This exact document hash is already registered under Land #${duplicateDocMatch.landId} (${duplicateDocMatch.title}). Duplicate deeds are blocked.`); return;
    }
    if (exactPlotOverlap && !subdivisionConfirmed) {
      setStatus(`❌ Fraud Guard: GPS coordinates are only ${exactPlotOverlap.distMeters}m from Land #${exactPlotOverlap.landId}. Confirm subdivision below or correct the coordinates.`); return;
    }
    if (!form.landId || !form.ownerAddress || !form.gps || !form.area || !form.title) {
      setStatus('❌ Please fill in all required fields.'); return;
    }
    const idNum = parseInt(form.landId, 10);
    if (!idNum || idNum < 1) {
      setStatus('❌ Land ID must be a positive integer.'); return;
    }
    if (!/^0x[a-fA-F0-9]{40}$/.test(form.ownerAddress.trim())) {
      setStatus('❌ Owner address must be a valid 42-character 0x wallet address.'); return;
    }

    setLoading(true);
    try {
      let docHash = form.docHash.trim() || 'no-document';
      if (file) {
        if (ipfsReady) {
          try {
            setStatus('📁 Pinning document to IPFS via Pinata...');
            docHash = await uploadToIPFS(file);
            set('docHash', docHash);
          } catch (ipfsError) {
            if (analysis?.hash) {
              docHash = analysis.hash;
              set('docHash', docHash);
              setStatus(`⚠️ Pinata upload failed (${ipfsError.message}). Using local CIDv0 hash instead.`);
            } else {
              throw ipfsError;
            }
          }
        } else if (analysis?.hash) {
          docHash = analysis.hash;
          set('docHash', docHash);
        }
      }

      setStatus('⛓️ Sending registration transaction to MetaMask...');
      const contract = await getContract();
      const tx = await contract.registerLandFull(
        idNum,
        form.ownerAddress.trim(),
        form.gps.trim(),
        parseInt(form.area, 10),
        docHash,
        form.title.trim()
      );

      setStatus('⏳ Waiting for blockchain confirmation...');
      await tx.wait();

      setSuccess({ ...form, docHash, landId: idNum, txHash: tx.hash, analysis });
      setStatus('');
    } catch (err) {
      setStatus('❌ ' + parseTxError(err));
    }
    setLoading(false);
  };

  const reset = () => {
    setSuccess(null);
    setForm({ landId: '', ownerAddress: '', gps: '', area: '', title: '', docHash: '' });
    setFile(null);
    setStatus('');
    setAutoFilled([]);
    setAnalysis(null);
    setLandExistsWarning(false);
  };

  const copyHash = (hash) => {
    navigator.clipboard.writeText(hash);
    setStatus('📋 Hash copied to clipboard!');
    setTimeout(() => setStatus(''), 2000);
  };

  if (success) {
    const txUrl = getExplorerUrl(success.txHash, 'tx');
    return (
      <div className="fade-up" style={{ maxWidth: 600, margin: '64px auto', padding: '0 24px', textAlign: 'center' }}>
        <div style={{ fontSize: 72, marginBottom: 16 }}>🎉</div>
        <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 30, marginBottom: 12 }}>Land Registered!</h2>
        <p style={{ color: 'var(--text2)', marginBottom: 28 }}>Permanently recorded on the blockchain.</p>

        <div style={{
          background: 'var(--white)', border: '1px solid var(--border)',
          borderRadius: 14, padding: '24px', marginBottom: 20, textAlign: 'left',
          boxShadow: 'var(--shadow)',
        }}>
          <div style={{ fontWeight: 700, marginBottom: 14, color: 'var(--accent)', fontSize: 11, letterSpacing: '1px' }}>
            REGISTRATION SUMMARY
          </div>
          {[
            ['Land ID', `#${success.landId}`],
            ['Title', success.title],
            ['Owner', success.ownerAddress],
            ['Area', `${success.area} sq. meters`],
            ['GPS', success.gps],
          ].map(([label, value]) => (
            <div key={label} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--bg2)', fontSize: 13 }}>
              <span style={{ color: 'var(--text2)' }}>{label}</span>
              <strong style={{ wordBreak: 'break-all', textAlign: 'right', maxWidth: '60%', fontSize: 12 }}>{value}</strong>
            </div>
          ))}
          {success.docHash !== 'no-document' && (
            <div style={{ marginTop: 12, fontSize: 12, color: 'var(--text2)', wordBreak: 'break-all' }}>
              Document Hash: <strong style={{ color: 'var(--blue)' }}>{success.docHash}</strong>
            </div>
          )}
          {txUrl && (
            <div style={{ marginTop: 10 }}>
              <a href={txUrl} target="_blank" rel="noreferrer" style={{ fontSize: 12, color: 'var(--blue)', fontWeight: 600 }}>
                View Transaction on Explorer ↗
              </a>
            </div>
          )}
        </div>

        {success.analysis?.confidence && (
          <div style={{ marginBottom: 20 }}>
            <ConfidenceBadge confidence={success.analysis.confidence} />
          </div>
        )}

        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
          {setPage && (
            <button onClick={() => setPage('verify', { id: String(success.landId) })} className="btn btn-primary" style={{ padding: '12px 24px' }}>
              🔍 Verify Land #{success.landId}
            </button>
          )}
          {setPage && (
            <button onClick={() => setPage('history', { id: String(success.landId) })} className="btn btn-secondary" style={{ padding: '12px 24px' }}>
              📜 View History
            </button>
          )}
          <button onClick={reset} className="btn btn-secondary" style={{ padding: '12px 24px' }}>
            + Register Another
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 740, margin: '0 auto', padding: '48px 24px' }}>
      <div className="fade-up" style={{ marginBottom: 24 }}>
        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 32, marginBottom: 8, letterSpacing: '-0.3px' }}>
          📋 Register Land
        </h1>
        <p style={{ color: 'var(--text2)', lineHeight: 1.6 }}>
          Government registrar only. Permanently records a land parcel on-chain with GPS map preview and client-side PDF/OCR deed extraction.
        </p>
      </div>

      <PageGuide
        storageKey="register"
        title="How to Register a Land Parcel"
        who="Government Only"
        whoBadge="badge-purple"
        walletNeeded
        defaultOpen
        summary="Creates the permanent genesis record for a land parcel on-chain, optionally pinning its title deed to IPFS and hashing it for future tamper checks."
        steps={[
          { title: 'Connect Gov Wallet', desc: 'Connect the authorized Government Registrar wallet in MetaMask on the target network.' },
          { title: 'Upload Title Deed', desc: 'Drop a PDF, scanned PDF, photo, or TXT deed to auto-fill Title, GPS, Area & compute its IPFS/SHA-256 hash.' },
          { title: 'Confirm GPS & Owner', desc: 'Verify the pin on the OpenStreetMap preview, paste the owner’s 0x wallet address, and pick the next Land ID.' },
          { title: 'Register On-Chain', desc: 'Click "Register on Blockchain" and confirm in MetaMask. Once mined, share the Verify link with anyone.' },
        ]}
        tip="If your Mac can’t detect indoor GPS when clicking 'My GPS', type a city/locality name (like Jaipur or Bengaluru) and click 'Find'."
      />

      {/* Role & Storage Status Indicators */}
      <div className="fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 24 }}>
        {govAddress && (
          <div style={{
            padding: '12px 16px', borderRadius: 10, fontSize: 13,
            background: isGov ? 'var(--green-bg)' : 'var(--gold-bg)',
            border: `1px solid ${isGov ? 'var(--green-border)' : 'var(--gold-border)'}`,
            color: isGov ? 'var(--green)' : 'var(--gold)',
            display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap',
          }}>
            <span>{isGov ? '✅' : '⚠️'}</span>
            {isGov ? (
              <span>Connected as <strong>Authorized Government Registrar</strong> ({shortAddr(wallet)}).</span>
            ) : (
              <span>
                Only the Government Registrar wallet (<code>{shortAddr(govAddress)}</code>) can submit registrations.
                {wallet ? ' Switch accounts in MetaMask to register.' : ' Connect that wallet to register.'}
              </span>
            )}
          </div>
        )}

        <div style={{
          padding: '10px 14px', borderRadius: 10, fontSize: 12,
          background: ipfsReady ? 'var(--blue-bg)' : 'var(--bg2)',
          border: `1px solid ${ipfsReady ? 'var(--blue-border)' : 'var(--border)'}`,
          color: ipfsReady ? 'var(--blue)' : 'var(--text2)',
        }}>
          {ipfsReady
            ? '📁 Storage Mode: Pinata IPFS active — uploaded deeds are pinned to IPFS automatically.'
            : '🔒 Storage Mode: Local CIDv0/SHA-256 Hash (No API Key Required). Deeds stay 100% private in your browser and can be verified anytime. Add a free REACT_APP_PINATA_JWT to also pin files online.'}
        </div>
      </div>

      {/* Upload Section */}
      <div className="fade-up stagger-1" style={{
        background: 'var(--white)', border: '1px solid var(--border)',
        borderRadius: 14, padding: '24px', marginBottom: 24, boxShadow: 'var(--shadow)',
      }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--blue)', marginBottom: 6, letterSpacing: '1px' }}>
          📁 UPLOAD TITLE DEED <span style={{ fontWeight: 500, color: 'var(--text3)', letterSpacing: 0 }}>(Optional — auto-fills form)</span>
        </div>
        <p style={{ fontSize: 13, color: 'var(--text2)', margin: '0 0 16px', lineHeight: 1.6 }}>
          Upload a PDF (digital or scanned), image (JPG/PNG), or text file. Extraction runs <strong>locally in your browser</strong> with PDF.js & Tesseract OCR (English + Hindi).
        </p>

        <div
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          style={{
            border: `2px dashed ${dragOver ? 'var(--accent)' : 'var(--border)'}`,
            borderRadius: 12, padding: file ? '16px 20px' : '30px 20px',
            textAlign: 'center', cursor: 'pointer',
            background: dragOver ? 'var(--accent-bg)' : 'var(--bg)',
            transition: 'all 0.2s',
          }}
        >
          <input ref={fileInputRef} type="file" accept=".txt,.pdf,.png,.jpg,.jpeg,.bmp,.tiff,.webp" onChange={handleFileChange} style={{ display: 'none' }} />
          {file ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span style={{ fontSize: 28 }}>
                {file.name.endsWith('.pdf') ? '📄' : file.name.match(/\.(jpg|jpeg|png|bmp|tiff|webp)$/i) ? '🖼️' : '📝'}
              </span>
              <div style={{ textAlign: 'left', flex: 1 }}>
                <div style={{ fontSize: 14, fontWeight: 600 }}>{file.name}</div>
                <div style={{ fontSize: 12, color: 'var(--text2)' }}>{(file.size / 1024).toFixed(1)} KB · Click to change</div>
              </div>
              {analysis && !analyzing && (
                <span style={{ fontSize: 10, fontWeight: 700, padding: '4px 10px', borderRadius: 8, background: analysis.confidence.color + '15', color: analysis.confidence.color }}>
                  {analysis.confidence.label}
                </span>
              )}
            </div>
          ) : (
            <>
              <div style={{ fontSize: 34, marginBottom: 8, opacity: 0.5 }}>📂</div>
              <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>Drop deed here or click to browse</div>
              <div style={{ fontSize: 12, color: 'var(--text3)' }}>Supports PDF, Scanned PDF, JPG, PNG, TXT</div>
            </>
          )}
        </div>

        {analyzing && progress && (
          <div style={{ marginTop: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--accent)' }}>{progress.message || 'Processing...'}</span>
              {progress.progress != null && <span style={{ fontSize: 12, color: 'var(--text2)' }}>{progress.progress}%</span>}
            </div>
            <div className="progress-bar">
              {progress.progress != null
                ? <div className="progress-bar-fill" style={{ width: `${progress.progress}%` }} />
                : <div className="progress-bar-fill progress-bar-indeterminate" style={{ width: '100%', opacity: 0.4 }} />}
            </div>
          </div>
        )}

        {analysis && !analyzing && !analysis.error && (
          <div style={{ marginTop: 16 }}>
            <ConfidenceBadge confidence={analysis.confidence} />

            {/* PDF Digital Signature & Metadata Forensics */}
            {analysis.pdfForensics && (
              <div style={{
                marginTop: 12,
                borderRadius: 10,
                padding: '12px 16px',
                fontSize: 12.5,
                background: analysis.pdfForensics.verdict === 'signed'
                  ? 'var(--green-bg)'
                  : analysis.pdfForensics.verdict === 'warning'
                  ? 'var(--red-bg)'
                  : 'var(--gold-bg)',
                border: `1px solid ${analysis.pdfForensics.verdict === 'signed'
                  ? 'var(--green-border)'
                  : analysis.pdfForensics.verdict === 'warning'
                  ? 'var(--red-border)'
                  : 'var(--gold-border)'}`,
                color: analysis.pdfForensics.verdict === 'signed'
                  ? 'var(--green)'
                  : analysis.pdfForensics.verdict === 'warning'
                  ? 'var(--red)'
                  : 'var(--gold)',
              }}>
                <div style={{ fontWeight: 700, marginBottom: 4 }}>
                  {analysis.pdfForensics.verdict === 'signed'
                    ? `🔏 Embedded PKI Digital Signature Detected${analysis.pdfForensics.signatureFormat ? ` (${analysis.pdfForensics.signatureFormat})` : ''}`
                    : analysis.pdfForensics.verdict === 'warning'
                    ? '🚨 PDF Metadata Warning — Inspect Carefully!'
                    : '⚠️ Unsigned PDF — Manual Government Verification Required'}
                </div>
                {analysis.pdfForensics.warnings.length > 0 && (
                  <ul style={{ margin: '4px 0 0 18px', fontSize: 11.5, color: 'var(--text2)', lineHeight: 1.5 }}>
                    {analysis.pdfForensics.warnings.map((w, i) => <li key={i}>{w}</li>)}
                  </ul>
                )}
                {(analysis.pdfForensics.creator || analysis.pdfForensics.producer) && (
                  <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 6 }}>
                    Metadata: {[analysis.pdfForensics.creator, analysis.pdfForensics.producer].filter(Boolean).join(' · ')}
                  </div>
                )}
              </div>
            )}
            {analysis.hash && (
              <div style={{ marginTop: 12, background: 'var(--bg)', borderRadius: 8, padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 12, color: 'var(--text2)', whiteSpace: 'nowrap' }}>CIDv0 Hash:</span>
                <code style={{ fontSize: 11, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', fontFamily: 'var(--font-mono)' }}>{analysis.hash}</code>
                <button onClick={(e) => { e.stopPropagation(); copyHash(analysis.hash); }} style={{ background: 'var(--white)', border: '1px solid var(--border)', borderRadius: 6, padding: '4px 8px', fontSize: 11 }}>📋 Copy</button>
              </div>
            )}
            {analysis.extracted?.matchedFields?.length > 0 && (
              <button onClick={() => setShowDetails(!showDetails)} style={{ marginTop: 10, background: 'none', border: 'none', fontSize: 12, color: 'var(--accent)', fontWeight: 600, padding: '4px 0' }}>
                {showDetails ? '▾ Hide extraction details' : '▸ Show extraction details'}
              </button>
            )}
            {showDetails && analysis.extracted?.matchedFields && (
              <div style={{ marginTop: 8, background: 'var(--bg)', borderRadius: 8, padding: '12px 14px', fontSize: 12 }}>
                {analysis.extracted.matchedFields.map((field, i) => (
                  <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0' }}>
                    <span style={{ color: 'var(--text2)' }}>{field}</span>
                    <span style={{ color: 'var(--green)', fontWeight: 600 }}>✓ Found</span>
                  </div>
                ))}
                {analysis.text && (
                  <details style={{ marginTop: 8 }}>
                    <summary style={{ cursor: 'pointer', color: 'var(--text2)', fontSize: 11 }}>Raw extracted text ({analysis.text.length} chars)</summary>
                    <pre style={{ marginTop: 6, fontSize: 11, color: 'var(--text2)', whiteSpace: 'pre-wrap', maxHeight: 150, overflow: 'auto', background: 'var(--white)', padding: 10, borderRadius: 6 }}>{analysis.text}</pre>
                  </details>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Registration Form */}
      <div className="fade-up stagger-2" style={{
        background: 'var(--white)', border: '1px solid var(--border)',
        borderRadius: 14, padding: '28px', boxShadow: 'var(--shadow)',
      }}>
        <Field label="Land ID *" hint="Unique numeric ID for this parcel.">
          <div style={{ display: 'flex', gap: 8 }}>
            <input style={{ ...inputStyle, flex: 1, borderColor: landExistsWarning ? 'var(--red)' : 'var(--border)' }} type="number" min="1" placeholder="e.g. 1"
              value={form.landId} onChange={e => handleLandIdChange(e.target.value)} />
            <button type="button" onClick={fetchNextId} className="btn btn-secondary" style={{ padding: '10px 14px', fontSize: 12 }}>
              Next Available →
            </button>
          </div>
          {landExistsWarning && (
            <div style={{ color: 'var(--red)', fontSize: 12, marginTop: 8, fontWeight: 600 }}>
              ⚠️ This Land ID is already registered on-chain. Choose a different ID.
            </div>
          )}
        </Field>

        <Field label="Land Title *" hint="Short name (e.g. 'Plot 12 - Mansarovar, Jaipur')" autoFilled={autoFilled.includes('Title')}>
          <input style={inputStyle} type="text" placeholder="e.g. Plot 12 - Mansarovar, Jaipur"
            value={form.title} onChange={e => set('title', e.target.value)} />
        </Field>

        <Field label="Owner Wallet Address *" hint="Ethereum/Polygon wallet address of the rightful owner (starts with 0x)">
          <input style={inputStyle} type="text" placeholder="0x..."
            value={form.ownerAddress} onChange={e => set('ownerAddress', e.target.value)} />
        </Field>

        <Field label="GPS Coordinates *" hint="Enter lat, lon manually, search an address on OpenStreetMap, or use your current GPS." autoFilled={autoFilled.includes('GPS')}>
          <div style={{ display: 'flex', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
            <input style={{ ...inputStyle, flex: 1, minWidth: 180 }} type="text" placeholder="Search city/locality (e.g. Mansarovar, Jaipur)"
              value={gpsLookupQuery} onChange={e => setGpsLookupQuery(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), handleLookupAddress())} />
            <button type="button" onClick={handleLookupAddress} disabled={locatingGps} className="btn btn-secondary" style={{ padding: '10px 14px', fontSize: 12 }}>
              {locatingGps ? '...' : '🗺️ Find'}
            </button>
            <button type="button" onClick={handleUseMyGPS} disabled={locatingGps} className="btn btn-secondary" style={{ padding: '10px 14px', fontSize: 12 }}>
              📍 My GPS
            </button>
          </div>
          <input style={inputStyle} type="text" placeholder="26.9124, 75.7873"
            value={form.gps} onChange={e => { set('gps', e.target.value); setSubdivisionConfirmed(false); }} />
          {exactPlotOverlap && (
            <div style={{
              marginTop: 10, padding: '12px 14px', borderRadius: 10, fontSize: 12.5,
              background: 'var(--red-bg)', border: '1px solid var(--red-border)', color: 'var(--red)',
            }}>
              <div style={{ fontWeight: 700, marginBottom: 4 }}>
                🚨 Fraud Guard: Only {exactPlotOverlap.distMeters}m from Land #{exactPlotOverlap.landId} ({exactPlotOverlap.title})
              </div>
              <div style={{ color: 'var(--text2)', fontSize: 12, marginBottom: 8 }}>
                This may be a duplicate registration of the same plot.{' '}
                {setPage && (
                  <button type="button" onClick={() => setPage('verify', { id: String(exactPlotOverlap.landId) })}
                    style={{ background: 'none', border: 'none', color: 'var(--blue)', fontWeight: 700, textDecoration: 'underline', cursor: 'pointer', padding: 0 }}>
                    Inspect Land #{exactPlotOverlap.landId} ↗
                  </button>
                )}
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text)', cursor: 'pointer' }}>
                <input type="checkbox" checked={subdivisionConfirmed} onChange={(e) => setSubdivisionConfirmed(e.target.checked)} />
                I confirm this is a legitimate separate plot / subdivision.
              </label>
            </div>
          )}
          {!exactPlotOverlap && nearbyGpsMatches.length > 0 && (
            <div style={{
              marginTop: 10, padding: '10px 14px', borderRadius: 10, fontSize: 12,
              background: 'var(--gold-bg)', border: '1px solid var(--gold-border)', color: 'var(--gold)',
            }}>
              ⚠️ Proximity notice: {nearbyGpsMatches[0].distMeters}m from existing Land #{nearbyGpsMatches[0].landId} ({nearbyGpsMatches[0].title}). Double-check boundaries.
            </div>
          )}
          <MapPreview gps={form.gps} height={200} label="Confirm Plot Location" />
        </Field>

        <Field label="Area (sq. meters) *" autoFilled={autoFilled.includes('Area')}>
          <input style={inputStyle} type="number" min="1" placeholder="e.g. 500"
            value={form.area} onChange={e => set('area', e.target.value)} />
        </Field>

        <Field label="Document Hash (IPFS / CIDv0)" hint="Auto-filled on upload above, or paste an existing IPFS CID manually.">
          <input style={{ ...inputStyle, borderColor: duplicateDocMatch ? 'var(--red)' : 'var(--border)' }} type="text" placeholder="Qm... / baf... (auto-filled on upload)"
            value={form.docHash} onChange={e => set('docHash', e.target.value)} />
          {duplicateDocMatch && (
            <div style={{
              marginTop: 8, padding: '10px 14px', borderRadius: 10, fontSize: 12.5,
              background: 'var(--red-bg)', border: '1px solid var(--red-border)', color: 'var(--red)', fontWeight: 600,
            }}>
              🚨 Fraud Guard: This exact document is already registered under Land #{duplicateDocMatch.landId} ({duplicateDocMatch.title}). Registration blocked.
            </div>
          )}
        </Field>

        {status && (
          <div style={{
            background: status.startsWith('❌') ? 'var(--red-bg)' : status.startsWith('✨') ? 'var(--green-bg)' : 'var(--accent-bg)',
            border: `1px solid ${status.startsWith('❌') ? 'var(--red-border)' : status.startsWith('✨') ? 'var(--green-border)' : 'var(--accent)'}`,
            borderRadius: 10, padding: '12px 16px', marginBottom: 20, fontSize: 13,
            color: status.startsWith('❌') ? 'var(--red)' : status.startsWith('✨') ? '#166534' : 'var(--accent)',
          }}>{status}</div>
        )}

        <button onClick={handleSubmit} disabled={loading || analyzing} className="btn btn-primary" style={{
          width: '100%', padding: '15px', fontSize: 15, borderRadius: 10,
          opacity: (loading || analyzing) ? 0.65 : 1,
        }}>
          {loading ? (
            <><span className="spinner" style={{ width: 16, height: 16, borderWidth: 2, borderTopColor: '#fff', borderColor: 'rgba(255,255,255,0.3)' }} /> Processing...</>
          ) : '⛓️ Register on Blockchain'}
        </button>
      </div>
    </div>
  );
}
