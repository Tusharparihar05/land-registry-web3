// utils/documentAnalyzer.js
// ═══════════════════════════════════════════════════════════════════════════════
// FREE, CLIENT-SIDE document analysis — replaces IBM Watson NLU
// Uses: pdf.js (Mozilla) for PDFs, Tesseract.js for image OCR, FileReader for .txt
// No API keys. No server. No cost. Runs entirely in the browser.
// ═══════════════════════════════════════════════════════════════════════════════

import * as pdfjsLib from 'pdfjs-dist';

// ─── PDF.js worker setup (CDN — Mozilla official) ────────────────────────────
pdfjsLib.GlobalWorkerOptions.workerSrc =
  `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;

// ═══════════════════════════════════════════════════════════════════════════════
// TEXT EXTRACTORS — one per file type
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Extract text from a PDF file using Mozilla's pdf.js.
 * Reads all pages and returns both text and the loaded pdf doc (for scanned-PDF OCR fallback).
 */
const extractTextFromPDF = async (file, onProgress) => {
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const totalPages = pdf.numPages;
  let fullText = '';

  for (let i = 1; i <= totalPages; i++) {
    if (onProgress) onProgress({ stage: 'pdf', page: i, totalPages, message: `Parsing PDF page ${i}/${totalPages}...` });
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const pageText = content.items.map(item => item.str).join(' ');
    fullText += pageText + '\n';
  }

  return { text: fullText.trim(), pdf };
};

/**
 * Render a PDF's pages to canvas elements so Tesseract.js can OCR scanned PDFs.
 */
const extractTextFromScannedPDF = async (pdf, onProgress) => {
  const Tesseract = await import('tesseract.js');
  const maxPages = Math.min(pdf.numPages, 3); // Limit to first 3 pages for speed
  let combined = '';

  for (let i = 1; i <= maxPages; i++) {
    if (onProgress) onProgress({ stage: 'ocr', message: `Rendering scanned PDF page ${i}/${maxPages}...` });
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale: 1.75 });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext('2d');
    await page.render({ canvasContext: ctx, viewport }).promise;

    let result;
    try {
      result = await Tesseract.recognize(canvas, 'eng+hin', {
        logger: (m) => {
          if (onProgress && m.status === 'recognizing text') {
            onProgress({
              stage: 'ocr',
              message: `Running OCR on page ${i}/${maxPages}...`,
              progress: Math.round((m.progress || 0) * 100),
            });
          }
        },
      });
    } catch {
      // Fallback to English if Hindi language pack fails to load
      result = await Tesseract.recognize(canvas, 'eng', {
        logger: (m) => {
          if (onProgress && m.status === 'recognizing text') {
            onProgress({
              stage: 'ocr',
              message: `Running OCR (ENG) on page ${i}/${maxPages}...`,
              progress: Math.round((m.progress || 0) * 100),
            });
          }
        },
      });
    }
    combined += (result.data?.text || '') + '\n';
  }

  return combined.trim();
};

/**
 * Extract text from an image file using Tesseract.js OCR.
 * Supports English + Hindi (with automatic fallback to English).
 * Lazy-loads Tesseract to avoid bloating initial bundle.
 */
const extractTextFromImage = async (file, onProgress) => {
  const Tesseract = await import('tesseract.js');
  let result;
  try {
    result = await Tesseract.recognize(file, 'eng+hin', {
      logger: (m) => {
        if (onProgress && m.status === 'recognizing text') {
          onProgress({
            stage: 'ocr',
            message: 'Running OCR on image...',
            progress: Math.round((m.progress || 0) * 100),
          });
        }
      },
    });
  } catch {
    result = await Tesseract.recognize(file, 'eng', {
      logger: (m) => {
        if (onProgress && m.status === 'recognizing text') {
          onProgress({
            stage: 'ocr',
            message: 'Running OCR (English)...',
            progress: Math.round((m.progress || 0) * 100),
          });
        }
      },
    });
  }

  return (result.data?.text || '').trim();
};

/**
 * Extract text from a plain text file using FileReader.
 */
const extractTextFromTextFile = (file) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve(e.target.result);
    reader.onerror = () => reject(new Error('Failed to read text file'));
    reader.readAsText(file);
  });
};

// ═══════════════════════════════════════════════════════════════════════════════
// REGEX PARSER — extracts land details from raw text
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Smart regex extraction for Indian land documents.
 * Supports multiple formats: GPS coordinates, area units (sq m, hectares, bigha, acres),
 * survey/khasra numbers, owner names, and registration numbers.
 */
const parseLandDetails = (text) => {
  if (!text) return {};
  const extracted = {};
  const matchedFields = [];

  // ── GPS Coordinates ──────────────────────────────────────────────────────
  // Matches: "26.9124, 75.7873" or "26.9124°N, 75.7873°E" etc.
  const gpsPatterns = [
    /(-?\d{1,3}\.\d{2,})\s*[,°NS]\s*(-?\d{1,3}\.\d{2,})/i,
    /lat(?:itude)?[:\s]+(-?\d{1,3}\.\d{2,})[,\s]+lon(?:gitude)?[:\s]+(-?\d{1,3}\.\d{2,})/i,
    /coordinates?[:\s]+(-?\d{1,3}\.\d{2,})\s*[,\s]\s*(-?\d{1,3}\.\d{2,})/i,
  ];
  for (const pattern of gpsPatterns) {
    const match = text.match(pattern);
    if (match) {
      extracted.gps = `${match[1]}, ${match[2]}`;
      matchedFields.push('GPS Coordinates');
      break;
    }
  }

  // ── Area ─────────────────────────────────────────────────────────────────
  // Supports: sq meters, hectares, bigha, acres, sq feet, sq yards
  const areaPatterns = [
    { regex: /(\d[\d,.]*)[\s-]*(sq\.?\s*m(?:eters?|etres?)?|square\s*m(?:eters?|etres?)?)/i, multiplier: 1 },
    { regex: /(\d[\d,.]*)[\s-]*(hectares?|ha)\b/i, multiplier: 10000 },
    { regex: /(\d[\d,.]*)[\s-]*(bigha)\b/i, multiplier: 2529 },
    { regex: /(\d[\d,.]*)[\s-]*(acres?)\b/i, multiplier: 4047 },
    { regex: /(\d[\d,.]*)[\s-]*(sq\.?\s*(?:ft|feet))/i, multiplier: 0.0929 },
    { regex: /(\d[\d,.]*)[\s-]*(sq\.?\s*(?:yd|yards?))/i, multiplier: 0.8361 },
    { regex: /area[:\s]+(\d[\d,.]*)\s*(sq\.?\s*m|hectare|bigha|acre)/i, multiplier: 1 },
  ];
  for (const { regex, multiplier } of areaPatterns) {
    const match = text.match(regex);
    if (match) {
      let area = parseFloat(match[1].replace(/,/g, ''));
      area = Math.round(area * multiplier);
      if (area > 0) {
        extracted.area = String(area);
        matchedFields.push('Area');
        break;
      }
    }
  }

  // ── Title / Survey / Khasra Number ───────────────────────────────────────
  const titlePatterns = [
    /(?:title\/survey|survey|plot|khasra|khata|gat)\s*(?:no\.?|number)?\s*[:-]\s*([^\n(]+)/i,
    /(?:plot|survey|khasra|khata|gat)\s*(?:no\.?|number)?\s*[:-]?\s*([\w\s/-]+)/i,
    /(?:title|property)\s*(?:name|id)?[:\s]+([^\n,;(]{3,40})/i,
    /(?:land\s*(?:parcel|id))[:\s]+([^\n,;(]{3,30})/i,
  ];
  for (const pattern of titlePatterns) {
    const match = text.match(pattern);
    if (match) {
      extracted.title = (match[1] || match[0]).trim().substring(0, 60);
      matchedFields.push('Title/Survey No');
      break;
    }
  }

  // ── Owner Name ───────────────────────────────────────────────────────────
  const ownerPatterns = [
    /(?:owner|proprietor|holder|registered\s*to|name\s*of\s*owner)[:\s]+([A-Z][a-zA-Z\s.]{2,40})/i,
    /(?:shri|smt|mr\.?|mrs\.?|ms\.?)\s+([A-Z][a-zA-Z\s.]{2,40})/i,
    /(?:son|daughter|wife)\s+of\s+([A-Z][a-zA-Z\s.]{2,40})/i,
  ];
  for (const pattern of ownerPatterns) {
    const match = text.match(pattern);
    if (match) {
      extracted.ownerName = match[1]?.trim() || match[0]?.trim();
      matchedFields.push('Owner Name');
      break;
    }
  }

  // ── Registration Number ──────────────────────────────────────────────────
  const regMatch = text.match(/(?:registration|reg\.?)\s*(?:no\.?|number|#)[:\s]*([\w/-]+)/i);
  if (regMatch) {
    extracted.registrationNumber = regMatch[1].trim();
    matchedFields.push('Registration No');
  }

  // ── Date ─────────────────────────────────────────────────────────────────
  const dateMatch = text.match(/(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (dateMatch) {
    extracted.date = dateMatch[0];
    matchedFields.push('Date');
  }

  return { ...extracted, matchedFields };
};

// ═══════════════════════════════════════════════════════════════════════════════
// CONFIDENCE SCORING
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Computes a confidence score for the extraction.
 * Score is based on how many key fields were successfully extracted
 * and whether the document looks like a legitimate land document.
 */
const computeConfidence = (text, extracted) => {
  let score = 0;
  const maxScore = 100;
  const details = [];

  // Field extraction scoring (60 points max)
  const fieldScores = {
    gps: 15,
    area: 15,
    title: 10,
    ownerName: 10,
    registrationNumber: 5,
    date: 5,
  };

  for (const [field, points] of Object.entries(fieldScores)) {
    if (extracted[field]) {
      score += points;
      details.push({ field, status: 'found', points });
    } else {
      details.push({ field, status: 'missing', points: 0 });
    }
  }

  // Document keyword scoring (30 points max)
  // Does the text look like an official land document?
  const keywords = [
    { pattern: /(?:title\s*deed|deed\s*of\s*conveyance|sale\s*deed)/i, points: 10, label: 'Deed Type' },
    { pattern: /(?:registry|registrar|sub-?registrar|registration)/i, points: 5, label: 'Registry Reference' },
    { pattern: /(?:government|govt|revenue|municipal|panchayat)/i, points: 5, label: 'Government Reference' },
    { pattern: /(?:survey|khasra|khata|cadastral|mutation)/i, points: 5, label: 'Survey Reference' },
    { pattern: /(?:boundary|north|south|east|west|bounded)/i, points: 5, label: 'Boundary Info' },
  ];

  let keywordScore = 0;
  const foundKeywords = [];
  for (const kw of keywords) {
    if (kw.pattern.test(text)) {
      keywordScore += kw.points;
      foundKeywords.push(kw.label);
    }
  }
  score += Math.min(keywordScore, 30);

  // Text length scoring (10 points max)
  // A real land document should have reasonable length
  const textLength = text.length;
  if (textLength > 500) score += 10;
  else if (textLength > 200) score += 5;
  else if (textLength > 50) score += 2;

  const normalizedScore = Math.min(score, maxScore);

  let level, label, color;
  if (normalizedScore >= 70) {
    level = 'high';
    label = 'High Confidence';
    color = '#059669';
  } else if (normalizedScore >= 40) {
    level = 'medium';
    label = 'Medium Confidence';
    color = '#d97706';
  } else {
    level = 'low';
    label = 'Low Confidence';
    color = '#dc2626';
  }

  return {
    score: normalizedScore,
    level,
    label,
    color,
    details,
    foundKeywords,
    fieldsFound: extracted.matchedFields?.length || 0,
    totalPossibleFields: Object.keys(fieldScores).length,
  };
};

// ═══════════════════════════════════════════════════════════════════════════════
// IPFS CIDv0 HASH — for document integrity verification
// ═══════════════════════════════════════════════════════════════════════════════

// Base58 encoder (Bitcoin alphabet)
const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const encodeBase58 = (buffer) => {
  const digits = [0];
  for (let i = 0; i < buffer.length; i++) {
    let carry = buffer[i];
    for (let j = 0; j < digits.length; j++) {
      carry += digits[j] << 8;
      digits[j] = carry % 58;
      carry = Math.floor(carry / 58);
    }
    while (carry > 0) {
      digits.push(carry % 58);
      carry = Math.floor(carry / 58);
    }
  }
  let string = '';
  for (let i = 0; i < buffer.length && buffer[i] === 0; i++) {
    string += '1';
  }
  for (let i = digits.length - 1; i >= 0; i--) {
    string += BASE58_ALPHABET[digits[i]];
  }
  return string;
};

// Protobuf Varint encoder
const encodeVarint = (val) => {
  const res = [];
  let num = Number(val);
  while (num >= 0x80) {
    res.push((num & 0x7f) | 0x80);
    num = num >>> 7;
  }
  res.push(num & 0x7f);
  return new Uint8Array(res);
};

/**
 * Computes the exact IPFS CIDv0 (Qm... hash) of a file locally in the browser.
 * Replicates the IPFS UnixFS dag-pb serialization structure.
 */
export const computeDocumentHash = async (file) => {
  try {
    const arrayBuffer = await file.arrayBuffer();
    const fileBytes = new Uint8Array(arrayBuffer);

    // 1. Construct UnixFS Data Protobuf
    // Type = File (0x08 0x02)
    // Data = 0x12 + varint(len) + rawBytes
    // Filesize = 0x18 + varint(len)
    const typeBytes = new Uint8Array([0x08, 0x02]);
    const dataHeader = new Uint8Array([0x12]);
    const dataLenVarint = encodeVarint(fileBytes.length);
    const filesizeHeader = new Uint8Array([0x18]);
    const filesizeVarint = encodeVarint(fileBytes.length);

    const unixfsLength = typeBytes.length + dataHeader.length + dataLenVarint.length + fileBytes.length + filesizeHeader.length + filesizeVarint.length;
    const unixfsData = new Uint8Array(unixfsLength);
    let offset = 0;
    unixfsData.set(typeBytes, offset); offset += typeBytes.length;
    unixfsData.set(dataHeader, offset); offset += dataHeader.length;
    unixfsData.set(dataLenVarint, offset); offset += dataLenVarint.length;
    unixfsData.set(fileBytes, offset); offset += fileBytes.length;
    unixfsData.set(filesizeHeader, offset); offset += filesizeHeader.length;
    unixfsData.set(filesizeVarint, offset); offset += filesizeVarint.length;

    // 2. Construct Outer PBNode Protobuf
    // field 1 (Data): 0x0a + varint(unixfsData.length) + unixfsData
    const outerHeader = new Uint8Array([0x0a]);
    const outerLenVarint = encodeVarint(unixfsData.length);
    const outerNode = new Uint8Array(outerHeader.length + outerLenVarint.length + unixfsData.length);
    offset = 0;
    outerNode.set(outerHeader, offset); offset += outerHeader.length;
    outerNode.set(outerLenVarint, offset); offset += outerLenVarint.length;
    outerNode.set(unixfsData, offset); offset += unixfsData.length;

    // 3. Hash the outer node with SHA-256
    const hashBuffer = await crypto.subtle.digest('SHA-256', outerNode);
    const hashArray = new Uint8Array(hashBuffer);

    // 4. Create Multihash prefix: 0x12 (sha2-256), 0x20 (32 bytes length)
    const multihash = new Uint8Array(34);
    multihash[0] = 0x12;
    multihash[1] = 0x20;
    multihash.set(hashArray, 2);

    // 5. Encode multihash in Base58BTC to get Qm...
    return encodeBase58(multihash);
  } catch (err) {
    console.error('IPFS hash calculation failed, falling back to standard SHA-256:', err);
    // Fallback: raw SHA-256 if anything fails
    const arrayBuffer = await file.arrayBuffer();
    const hashBuffer = await crypto.subtle.digest('SHA-256', arrayBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return 'Qm' + hashArray.map(b => b.toString(16).padStart(2, '0')).join('').substring(0, 44);
  }
};

// ═══════════════════════════════════════════════════════════════════════════════
// PDF AUTHENTICITY FORENSICS — Digital signature & editing-tool inspection
// Runs 100% locally in the browser on raw PDF bytes (never leaves the device).
// ═══════════════════════════════════════════════════════════════════════════════

const EDITING_TOOLS = [
  /photoshop/i,
  /canva/i,
  /gimp/i,
  /illustrator/i,
  /coreldraw/i,
  /ilovepdf/i,
  /smallpdf/i,
  /sejda/i,
  /pdfescape/i,
  /foxit\s*phantom/i,
  /paint/i,
];

const parsePdfDate = (raw) => {
  if (!raw) return null;
  const m = raw.match(/D:(\d{4})(\d{2})(\d{2})(\d{2})?(\d{2})?/);
  if (!m) return null;
  return `${m[1]}-${m[2]}-${m[3]}${m[4] ? ` ${m[4]}:${m[5] || '00'}` : ''}`;
};

/**
 * Inspects a PDF file for embedded PKI digital signatures (/Type /Sig, /ByteRange),
 * creator/producer metadata, editing software warnings, and creation vs modification dates.
 * NOTE: Detects presence of signature dictionaries client-side; full X.509 certificate
 * chain validation against a trusted CA (e.g. CCA India) requires a backend verifier.
 */
export const inspectPDFAuthenticity = async (file) => {
  try {
    if (!file || !file.name.toLowerCase().endsWith('.pdf')) {
      return null;
    }

    const arrayBuffer = await file.arrayBuffer();
    // Inspect up to first 2 MB + last 512 KB (PDF signatures/metadata live in headers/trailers)
    const bytes = new Uint8Array(arrayBuffer);
    const decoder = new TextDecoder('latin1');
    let raw;
    if (bytes.length > 2_500_000) {
      raw =
        decoder.decode(bytes.subarray(0, 2_000_000)) +
        '\n' +
        decoder.decode(bytes.subarray(bytes.length - 500_000));
    } else {
      raw = decoder.decode(bytes);
    }

    const hasSigType = /\/Type\s*\/Sig\b/.test(raw);
    const hasByteRange = /\/ByteRange\s*\[\s*\d+\s+\d+\s+\d+\s+\d+\s*\]/.test(raw);
    const hasSubFilter = /\/SubFilter\s*\/(adbe\.pkcs7\.[a-z]+|ETSI\.CAdES\.detached|ETSI\.RFC3161)/i.exec(raw);
    const hasDigitalSignature = (hasSigType || Boolean(hasSubFilter)) && hasByteRange;

    const producerMatch = raw.match(/\/Producer\s*\(([^()\\]{1,120})/);
    const creatorMatch = raw.match(/\/Creator\s*\(([^()\\]{1,120})/);
    const createdMatch = raw.match(/\/CreationDate\s*\(([^()]{4,40})\)/);
    const modifiedMatch = raw.match(/\/ModDate\s*\(([^()]{4,40})\)/);

    const producer = producerMatch ? producerMatch[1].trim() : null;
    const creator = creatorMatch ? creatorMatch[1].trim() : null;
    const creationDate = createdMatch ? parsePdfDate(createdMatch[1]) : null;
    const modDate = modifiedMatch ? parsePdfDate(modifiedMatch[1]) : null;

    const combinedMeta = `${producer || ''} ${creator || ''}`;
    const editingToolMatch = EDITING_TOOLS.find((rx) => rx.test(combinedMeta));
    const suspiciousEditor = Boolean(editingToolMatch);
    const dateModifiedAfterCreation = Boolean(
      creationDate && modDate && creationDate !== modDate
    );

    const warnings = [];
    if (suspiciousEditor) {
      warnings.push(`Editing/design tool detected in metadata (${creator || producer}).`);
    }
    if (dateModifiedAfterCreation) {
      warnings.push(`PDF was modified after creation (created ${creationDate}, modified ${modDate}).`);
    }
    if (!hasDigitalSignature) {
      warnings.push('No embedded PKI digital signature found — manual government verification recommended.');
    }

    return {
      isPDF: true,
      hasDigitalSignature,
      signatureFormat: hasSubFilter ? hasSubFilter[1] : null,
      producer,
      creator,
      creationDate,
      modDate,
      suspiciousEditor,
      dateModifiedAfterCreation,
      warnings,
      verdict: hasDigitalSignature && !suspiciousEditor
        ? 'signed'
        : suspiciousEditor
        ? 'warning'
        : 'unsigned',
    };
  } catch (err) {
    console.warn('PDF authenticity check skipped:', err);
    return null;
  }
};

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN ANALYSIS FUNCTION — the single entry point
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Analyzes an uploaded document file and extracts land details.
 * Replaces IBM Watson NLU with free, client-side processing.
 *
 * @param {File} file — the uploaded file (PDF, image, or text)
 * @param {Function} onProgress — optional callback for progress updates
 * @returns {Object} { text, extracted, confidence, hash, fileType, error }
 */
export const analyzeDocument = async (file, onProgress) => {
  try {
    const fileName = file.name.toLowerCase();
    let text = '';
    let fileType = 'unknown';

    // Determine file type and extract text
    if (fileName.endsWith('.pdf')) {
      fileType = 'pdf';
      if (onProgress) onProgress({ stage: 'start', message: 'Parsing PDF document...' });
      const pdfResult = await extractTextFromPDF(file, onProgress);
      text = pdfResult.text;

      // If PDF extraction returned very little text, render pages to canvas and run OCR
      if (text.trim().length < 20) {
        if (onProgress) onProgress({ stage: 'fallback', message: 'Scanned PDF detected — running OCR...' });
        fileType = 'scanned-pdf';
        text = await extractTextFromScannedPDF(pdfResult.pdf, onProgress);
      }

    } else if (/\.(jpg|jpeg|png|bmp|tiff?|webp)$/.test(fileName)) {
      fileType = 'image';
      if (onProgress) onProgress({ stage: 'start', message: 'Running OCR on image...' });
      text = await extractTextFromImage(file, onProgress);

    } else if (/\.(txt|text|doc)$/.test(fileName)) {
      fileType = 'text';
      if (onProgress) onProgress({ stage: 'start', message: 'Reading text file...' });
      text = await extractTextFromTextFile(file);

    } else {
      return {
        text: '',
        extracted: {},
        confidence: { score: 0, level: 'low', label: 'Unsupported Format', color: '#dc2626' },
        hash: null,
        fileType: 'unsupported',
        error: `Unsupported file type: ${fileName.split('.').pop()}. Please upload a PDF, image (JPG/PNG), or text file.`,
      };
    }

    if (onProgress) onProgress({ stage: 'analyzing', message: 'Analyzing extracted text...' });

    // Parse land details from extracted text
    const extracted = parseLandDetails(text);

    // Compute confidence score
    const confidence = computeConfidence(text, extracted);

    // Compute document hash (IPFS CIDv0)
    if (onProgress) onProgress({ stage: 'hashing', message: 'Computing document fingerprint...' });
    const hash = await computeDocumentHash(file);

    // Inspect PDF digital signature & editing metadata (if PDF)
    const pdfForensics = fileName.endsWith('.pdf')
      ? await inspectPDFAuthenticity(file)
      : null;

    if (onProgress) onProgress({ stage: 'done', message: 'Analysis complete!' });

    return {
      text: text.substring(0, 2000), // Cap text preview to 2000 chars
      extracted,
      confidence,
      hash,
      fileType,
      pdfForensics,
      error: null,
    };

  } catch (err) {
    console.error('Document analysis error:', err);
    return {
      text: '',
      extracted: {},
      confidence: { score: 0, level: 'low', label: 'Analysis Failed', color: '#dc2626' },
      hash: null,
      fileType: 'error',
      error: `Analysis failed: ${err.message}`,
    };
  }
};

// ═══════════════════════════════════════════════════════════════════════════════
// DOCUMENT INTEGRITY VERIFICATION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Verifies a document's integrity by comparing its hash against an on-chain hash.
 * Used on the Verify page to let anyone check if a document is authentic.
 *
 * @param {File} file — the document to verify
 * @param {string} onChainHash — the hash stored on-chain (IPFS CID or SHA-256)
 * @returns {Object} { matches, localHash, onChainHash, message }
 */
export const verifyDocumentIntegrity = async (file, onChainHash) => {
  try {
    const localHash = await computeDocumentHash(file);

    // Check for direct match (e.g. both are Qm... CIDs or both are SHA-256 hex)
    if (localHash === onChainHash) {
      return {
        matches: true,
        localHash,
        onChainHash,
        message: 'Document integrity verified — this file exactly matches the on-chain record.',
      };
    }

    // Fallback: If on-chain hash is raw 64-character SHA-256 hex, compute raw SHA-256 locally to support legacy data
    if (onChainHash && onChainHash.length === 64 && !onChainHash.startsWith('Qm')) {
      const arrayBuffer = await file.arrayBuffer();
      const hashBuffer = await crypto.subtle.digest('SHA-256', arrayBuffer);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const rawHexHash = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
      
      if (rawHexHash === onChainHash) {
        return {
          matches: true,
          localHash: rawHexHash,
          onChainHash,
          message: 'Document integrity verified — this file exactly matches the legacy on-chain record.',
        };
      }
    }

    // If they both use CID format (Qm...) but still mismatch, it's modified or different
    return {
      matches: false,
      localHash,
      onChainHash,
      message: 'Document hash does NOT match the on-chain record. This file may have been tampered with or is a different document.',
    };

  } catch (err) {
    return {
      matches: false,
      localHash: null,
      onChainHash,
      message: `Verification failed: ${err.message}`,
    };
  }
};
