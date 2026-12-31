// utils/ipfs.js
// Uploads documents to IPFS via Pinata (supports BOTH Pinata V3 and legacy pinning keys)
// and works cleanly WITHOUT any Pinata API key via local cryptographic CIDv0 hashing.

const PINATA_JWT = process.env.REACT_APP_PINATA_JWT;

export const isIPFSConfigured = () => Boolean(PINATA_JWT && PINATA_JWT.trim().length > 0);

const parseErrorDetail = async (res) => {
  let detail = res.statusText;
  try {
    const errBody = await res.json();
    detail = errBody?.error?.details || errBody?.error?.reason || errBody?.error || errBody?.message || detail;
    if (typeof detail === 'object') detail = JSON.stringify(detail);
  } catch {
    // ignore JSON parse errors
  }
  return detail;
};

// Upload via Pinata V3 Files API (uses org:files:write resource permission)
const uploadViaV3 = async (file, jwt) => {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('network', 'public');
  formData.append('name', file.name);

  const res = await fetch('https://uploads.pinata.cloud/v3/files', {
    method: 'POST',
    headers: { Authorization: `Bearer ${jwt}` },
    body: formData,
  });

  if (!res.ok) {
    const detail = await parseErrorDetail(res);
    const err = new Error(`Pinata V3 upload failed (${res.status}): ${detail}`);
    err.status = res.status;
    throw err;
  }

  const data = await res.json();
  const cid = data?.data?.cid || data?.cid;
  if (!cid) throw new Error('Pinata V3 did not return a CID.');
  return cid;
};

// Upload via legacy Pinata Pinning API (uses pinFileToIPFS endpoint permission)
const uploadViaLegacy = async (file, jwt) => {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('pinataMetadata', JSON.stringify({ name: file.name }));

  const res = await fetch('https://api.pinata.cloud/pinning/pinFileToIPFS', {
    method: 'POST',
    headers: { Authorization: `Bearer ${jwt}` },
    body: formData,
  });

  if (!res.ok) {
    const detail = await parseErrorDetail(res);
    throw new Error(`Pinata upload failed (${res.status}): ${detail}`);
  }

  const data = await res.json();
  if (!data?.IpfsHash) throw new Error('Pinata did not return an IpfsHash.');
  return data.IpfsHash;
};

// Upload a file (PDF, image, text) to IPFS via Pinata (V3 first, automatic legacy fallback)
export const uploadToIPFS = async (file) => {
  if (!isIPFSConfigured()) {
    throw new Error('Pinata JWT not configured — using local cryptographic hash mode.');
  }

  const jwt = PINATA_JWT.trim();
  try {
    return await uploadViaV3(file, jwt);
  } catch (v3Err) {
    // If key only has legacy pinFileToIPFS permission, seamlessly fall back
    if (v3Err.status === 401 || v3Err.status === 403 || v3Err.status === 404) {
      return await uploadViaLegacy(file, jwt);
    }
    throw v3Err;
  }
};

// Upload JSON metadata to IPFS via Pinata (converts to File for V3, falls back to legacy)
export const uploadJSONToIPFS = async (jsonData, name = 'metadata.json') => {
  if (!isIPFSConfigured()) {
    throw new Error('Pinata JWT not configured — using local cryptographic hash mode.');
  }

  const jwt = PINATA_JWT.trim();
  const blob = new Blob([JSON.stringify(jsonData)], { type: 'application/json' });
  const file = new File([blob], name, { type: 'application/json' });

  try {
    return await uploadViaV3(file, jwt);
  } catch (v3Err) {
    if (v3Err.status === 401 || v3Err.status === 403 || v3Err.status === 404) {
      const res = await fetch('https://api.pinata.cloud/pinning/pinJSONToIPFS', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${jwt}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ pinataContent: jsonData }),
      });
      if (!res.ok) {
        const detail = await parseErrorDetail(res);
        throw new Error(`Pinata JSON upload failed (${res.status}): ${detail}`);
      }
      const data = await res.json();
      return data.IpfsHash;
    }
    throw v3Err;
  }
};

// Get public URL for any IPFS hash (supports optional Pinata dedicated gateway)
export const getIPFSUrl = (hash) => {
  if (!hash || hash === '' || hash === 'no-document') return null;
  const cleanHash = hash.replace(/^ipfs:\/\//i, '').trim();
  // Support CIDv0 (Qm...) and CIDv1 (bafy..., bafkrei..., etc.)
  if (cleanHash.startsWith('Qm') || cleanHash.startsWith('baf')) {
    const customGateway = process.env.REACT_APP_PINATA_GATEWAY;
    if (customGateway) {
      const cleanGateway = customGateway.replace(/^https?:\/\//i, '').replace(/\/$/, '');
      return `https://${cleanGateway}/ipfs/${cleanHash}`;
    }
    return `https://ipfs.io/ipfs/${cleanHash}`;
  }
  return null;
};
