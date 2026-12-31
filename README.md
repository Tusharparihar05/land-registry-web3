# 🏛️ LandChain — Decentralized Land Registry (Web3)

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Vercel-2D5F3F?style=for-the-badge&logo=vercel)](https://land-registry-web3.vercel.app)
[![Network](https://img.shields.io/badge/Network-Polygon%20Amoy%20(80002)-7C3AED?style=for-the-badge&logo=polygon)](https://amoy.polygonscan.com/address/0x624ce74E25514b40DB236f4e89d53DD53506eb26)
[![Solidity](https://img.shields.io/badge/Solidity-0.8.20-363636?style=for-the-badge&logo=solidity)](./contracts/LandRegistry.sol)
[![License: MIT](https://img.shields.io/badge/License-MIT-059669?style=for-the-badge)](./LICENSE)

> **Tamper-proof land ownership, instant wallet-less title verification, scannable QR certificates, OpenStreetMap parcel pins, duplicate-plot fraud guards, and client-side PDF digital-signature & OCR inspection — deployed live on Polygon Amoy.**

---

## 🌐 Live Deployment

| Resource | Link / Value |
|---|---|
| **Live Web App** | [https://land-registry-web3.vercel.app](https://land-registry-web3.vercel.app) |
| **Sample Verification Link** | `https://land-registry-web3.vercel.app/#verify?id=1` *(no wallet required)* |
| **Smart Contract** | [`0x624ce74E25514b40DB236f4e89d53DD53506eb26`](https://amoy.polygonscan.com/address/0x624ce74E25514b40DB236f4e89d53DD53506eb26) |
| **Blockchain Network** | Polygon Amoy Testnet (`Chain ID: 80002` · currency: free test `POL`) |
| **Default Public RPC** | `https://polygon-amoy-bor-rpc.publicnode.com` *(multi-RPC fallback built in)* |
| **GitHub Repository** | [Tusharparihar05/land-registry-web3](https://github.com/Tusharparihar05/land-registry-web3) |

> **Testnet Notice:** The live deployment runs on **Polygon Amoy Testnet** using **free test `POL` (`₹0` / `$0` real value)** so anyone can explore and test safely. All records persist permanently on-chain even after closing the browser.

---

## ✨ Key Features & Fraud Protection

### Built for Real-World Trust (Zero Paid API Keys)
- **🔓 Wallet-Less Public Verification:** Anyone on any phone or laptop can verify ownership, liens, disputes, history, and map locations without MetaMask or login.
- **📱 Scannable QR Title Certificates:** Every verified parcel generates a printable certificate with an offline QR code linking directly to its live on-chain verification page (`#verify?id=<ID>`).
- **🚨 Duplicate Land & Deed Fraud Guard:** Before registration, LandChain scans all existing on-chain parcels and:
  - **Blocks duplicate document hashes** (prevents registering the exact same deed twice).
  - **Detects overlapping GPS plots** (≤ 15 m triggers a red duplicate-plot block with explicit subdivision override; ≤ 100 m triggers a proximity warning).
- **🔏 Client-Side PDF Forensics & OCR:** Runs 100% locally in the browser (files never leave your device unless Pinata IPFS pinning is enabled):
  - Detects embedded **PKI digital signature dictionaries** (`/Type /Sig`, `/ByteRange`, `adbe.pkcs7`, `ETSI.CAdES`).
  - Flags suspicious **editing software metadata** (Photoshop, Canva, GIMP, ILovePDF, Sejda, etc.) and post-creation modification dates.
  - Parses digital PDFs (`pdf.js`), **scanned PDFs** (canvas rendering + Tesseract OCR), and photos (`eng+hin`) for English & Hindi Indian land records.
- **🗺️ OpenStreetMap Integration:** City search within 50 km radius, reverse GPS lookup, and embedded interactive parcel map previews — zero API key or billing card required.
- **📁 Dual-Mode IPFS Storage:** Supports **Pinata V3 (`uploads.pinata.cloud/v3/files`)** with automatic fallback to legacy Pinata API, **and** works completely key-free using local deterministic CIDv0 / SHA-256 hashing.
- **💡 Built-In First-Time User Guides:** Collapsible `PageGuide` on every page explains *what it does, who can use it, whether MetaMask is needed, and step-by-step instructions*.

---

## 🔄 Workflows & Architecture

### End-to-End Land Lifecycle

```mermaid
flowchart LR
    A["🏛️ Gov Registers Land\n(Fraud Guard + PDF Check + Map)"] --> B["✅ Clean Title On-Chain\n(QR Certificate + Public Verify)"]
    B --> C{"Owner Lists\nfor Sale?"}
    C -- Yes --> D["🤝 Atomic Escrow Purchase\n(100% to Seller · Excess Refunded)"]
    D --> E["📜 Immutable History\nUpdated Forever"]
    E --> B
    B --> F{"Bank Approves\nMortgage?"}
    F -- Yes --> G["🏦 Lien Applied\n(Auto-Freezes Marketplace Sale)"]
    G --> H["🔓 Loan Repaid\n(Lien Released)"]
    H --> B
    B --> I{"Fraud / Conflict\nReported?"}
    I -- Yes --> J["⚖️ Dispute Filed\n(Evidence Hash + Instant Freeze)"]
    J --> K["🏛️ Gov Ruling\n(Confirm or Transfer Ownership)"]
    K --> B
```

### Trust & Verification Layers

```mermaid
flowchart TD
    U["👤 Browser (React 18 + Ethers v6)"] --> R["Public RPC (Read-Only)\nNo Wallet Required"]
    U --> M["MetaMask Signer\n(Write Actions Only)"]
    U --> L["Local Browser Engine\nPDF.js · Tesseract OCR · PKI Forensics · QR · CIDv0"]
    U --> O["OpenStreetMap\nMaps & Nominatim Geocoding"]
    U --> P["Pinata V3 IPFS\n(Optional File Pinning)"]
    R --> SC["LandRegistry.sol\n(Polygon Amoy)"]
    M --> SC
    SC --> GOV["onlyGov: Register & Resolve Disputes"]
    SC --> BANK["onlyBank: Add & Remove Liens"]
    SC --> OWN["onlyOwner: List & Cancel Sales"]
```

---

## 🧭 First-Time User Guide (Every Page)

| Page | Who Can Use It | Wallet Needed? | What You Do |
|---|---|---|---|
| **🏠 Home** | Everyone | No | Quick-verify any Land ID, follow the **4-step beginner tour**, view live on-chain stats, and inspect the free-tier stack. |
| **✅ Verify** | Citizens, buyers, banks, lawyers | No | Check Clean Title / Lien / Dispute status, view the **OpenStreetMap pin**, print the **QR Title Certificate**, share `#verify?id=1`, and drop a deed file to verify hash + PDF signature metadata. |
| **📜 History** | Everyone | No | Trace every registration, sale (with price paid), and court ruling chronologically with Polygonscan address links. |
| **🤝 Buy / Sell** | Browse: Everyone · Trade: MetaMask | Only to Buy/Sell | Search plots within 50 km by city (`Jaipur`, `Delhi`, `Bengaluru`), verify before buying, purchase atomically, or list/cancel owned parcels. |
| **🏦 Dashboard** | Landowners & Authorized Bank | Yes | Auto-detects role (`Government`, `Bank`, `Citizen`), manages owned parcels with quick actions, and hosts the **Bank Lien Manager**. |
| **⚖️ Disputes** | Inspect: Everyone · File: Any Wallet · Resolve: Gov | Only to File/Resolve | Review active/resolved cases, upload conflict evidence to freeze parcels, verify evidence hashes, or issue rulings as Government. |
| **📋 Register** | Authorized Government Registrar | Yes (`onlyGov`) | Upload PDF/scanned PDF/image/TXT deeds for OCR auto-fill + PDF signature check, run duplicate GPS/hash fraud checks, confirm location on the map, and register on-chain. |

---

## 🔐 Honest Trust Model: What Blockchain Proves vs. Production Requirements

> Being transparent about limitations is critical for real-world land registries.

| Layer | Status in LandChain | Real-World Production Path |
|---|---|---|
| **Post-registration immutability** | ✅ **100% solved on-chain** — nobody can edit history, forge ownership, or alter a registered deed without causing a hash mismatch. | Ready on Polygon. |
| **Duplicate deed / overlapping plot** | ✅ **Client-side Fraud Guard** blocks duplicate hashes and flags GPS overlaps ≤ 15 m / ≤ 100 m. | Store full **GeoJSON boundary polygons** + enforce overlap/hash uniqueness directly in smart contract / backend. |
| **Authentic source deed (Oracle Problem)** | ✅ **Client-side PKI dictionary & editing-tool detector** flags unsigned or edited PDFs. | Verify **X.509 certificate chains** (eSign / CCA India) & cross-check **DigiLocker / State Bhulekh APIs** (Bhoomi, Apna Khata, AnyROR) via a trusted backend before registration. |
| **Single Government key risk** | ⚠️ Single `onlyGov` wallet (ideal for testnet demos). | Replace with **2-of-3 / 3-of-5 Multi-Sig (Safe)** — Surveyor + Sub-Registrar + District Collector — plus role rotation & pausable emergency stop. |
| **Citizen privacy & payments** | ⚠️ Testnet uses public IPFS/hashes & test `POL`. | Encrypt private deeds before pinning (owner/bank/gov decrypt keys only), keep Aadhaar/PAN off-chain (KYC flags only), and pair **₹/UPI escrow** with **gasless Account Abstraction** wallets. |
| **Mainnet contract hardening** | ⚠️ Before real-money Mainnet deploy: | Change `buyLand` from `.transfer()` → `.call{value: ...}("")`, record `salePrice` instead of `msg.value` in history, support multiple banks, recompile, re-test, and audit. |

---

## 🔑 API Keys & Zero-Cost Infrastructure

| Component | Service | Required? | Cost | Notes |
|---|---|---|---|---|
| **Read-Only RPC** | Public Polygon Amoy RPC | **No key** | Free | Auto-fallbacks across `publicnode`, `drpc`, `rpc-amoy.polygon.technology`, and `tenderly`. Optional free [Alchemy](https://www.alchemy.com) URL for heavy traffic. |
| **Maps & Geocoding** | OpenStreetMap + Nominatim | **No key** | Free | Interactive embeds, city search, and reverse GPS lookup. |
| **OCR & PDF Forensics** | `pdfjs-dist` + `tesseract.js` | **No key** | Free | Runs 100% in the browser (`eng+hin` with English fallback). |
| **Deed Hashing & QR** | Web Crypto API + `qrcode` | **No key** | Free | Works completely offline/without Pinata. |
| **IPFS File Pinning** | [Pinata](https://app.pinata.cloud) (`REACT_APP_PINATA_JWT`) | Optional | Free tier | Create a **V3 key** (`org:files:read` + `org:files:write`) and copy the long **`eyJ...` JWT** *(not the 64-char API Secret)*. Leave `REACT_APP_PINATA_GATEWAY` blank to use `ipfs.io`. |
| **Contract Deployment** | Test wallet `PRIVATE_KEY` | Deploy only | Free | Fund with free test `POL` from [Polygon Faucet](https://faucet.polygon.technology/) or [Alchemy Faucet](https://www.alchemy.com/faucets/polygon-amoy). |

---

## 🗂️ Project Structure

```text
land-registry-web3/
├── contracts/
│   └── LandRegistry.sol                # Solidity 0.8.20 (OpenZeppelin ReentrancyGuard)
├── scripts/
│   ├── deploy-amoy.js                  # Resilient Polygon Amoy deployer (multi-RPC fallback)
│   ├── deploy.js                       # Hardhat deployer (updates contractAddresses.json)
│   └── seed.js                         # Seeds 3 sample parcels (Jaipur, Delhi, Pune)
├── test/
│   └── LandRegistry.test.js            # Comprehensive Hardhat test suite
├── samples/                            # Sample deeds (PDF + TXT) for OCR & tampering tests
├── hardhat.config.js                   # Localhost, Polygon Amoy, Sepolia, Polygon Mainnet
├── .env.example                        # Root Hardhat env template
└── frontend/
    ├── .env.example                    # Frontend / Vercel env template
    ├── vercel.json / netlify.toml      # SPA deployment configs
    └── src/
        ├── components/
        │   ├── Navbar.jsx              # Wallet connect, balance & one-click network switcher
        │   ├── MapPreview.jsx          # Free OpenStreetMap interactive embed
        │   ├── PageGuide.jsx           # Collapsible beginner guide on every page
        │   └── QRVerifyBadge.jsx       # Offline QR code for printable certificates
        ├── pages/                      # Home, Register, Marketplace, History, Verify, Dashboard, DisputeCenter
        └── utils/                      # contract.js, ipfs.js (V3 + legacy), location.js, documentAnalyzer.js
```

---

## 🚀 Quick Start (Local Development)

### 1. Clone & Install
```bash
git clone https://github.com/Tusharparihar05/land-registry-web3.git
cd land-registry-web3
npm install
npm --prefix frontend install
```

### 2. Run Smart Contract Tests
```bash
npm test
```

### 3. Run Locally with Hardhat + MetaMask *(zero keys required)*
```bash
# Terminal 1 — Start local blockchain (20 accounts × 10,000 test ETH)
npm run node

# Terminal 2 — Deploy contract & seed 3 sample parcels
npm run deploy:local
npm run seed:local

# Terminal 3 — Start React frontend
cp frontend/.env.example frontend/.env  # set REACT_APP_CHAIN_ID=31337 & REACT_APP_RPC_URL=http://127.0.0.1:8545
npm run frontend:start
```
Open `http://localhost:3000`. In MetaMask, add `Hardhat Localhost` (`http://127.0.0.1:8545`, Chain ID `31337`, Currency `ETH`) and import Account #0 (Gov), #1 (Bank), #2 (Owner), and #3 (Buyer).

---

## 🌍 Deploy Your Own Instance (Free)

### 1. Deploy Smart Contract to Polygon Amoy
```bash
cp .env.example .env
# Add a dedicated test wallet PRIVATE_KEY funded with free Amoy POL
npm run deploy:amoy:direct
```
This automatically tries multiple public Amoy RPCs, updates `frontend/src/utils/contractAddresses.json`, and writes `frontend/.env`.

### 2. Deploy Frontend on Vercel
- Import your GitHub repo on [vercel.com](https://vercel.com) with **Root Directory = `frontend`**.
- Set Environment Variables:
  - `REACT_APP_CONTRACT_ADDRESS` = *(your deployed contract address)*
  - `REACT_APP_CHAIN_ID` = `80002`
  - `REACT_APP_RPC_URL` = `https://polygon-amoy-bor-rpc.publicnode.com`
  - `REACT_APP_PINATA_JWT` = *(optional scoped V3 JWT — `org:files:read` + `org:files:write`)*
- Click **Deploy**! *(Every future push to `main` auto-deploys.)*

---

## 🛠️ Troubleshooting

| Issue | Solution |
|---|---|
| `bad interpreter: Operation not permitted` (macOS) | Run `rm -rf frontend/node_modules && npm --prefix frontend install` (same for root `node_modules` for Hardhat). |
| Pinata `401 Unauthorized` | Ensure `REACT_APP_PINATA_JWT` is the long **`eyJ...` JWT** (2 dots), not the 64-character API Secret — then restart `npm run frontend:start`. Or leave it empty for local hashing. |
| `ENOTFOUND rpc-amoy.polygon.technology` | Run `npm run deploy:amoy:direct` — it automatically falls back to `https://polygon-amoy-bor-rpc.publicnode.com` and other live public RPCs. |
| MetaMask `could not coalesce error` / `4100` | In MetaMask → **Permissions / Connected sites** → disconnect the site, refresh, reconnect, and verify the network is **Polygon Amoy** (`https://polygon-amoy-bor-rpc.publicnode.com`). |
| `kCLErrorLocationUnknown` on "My GPS" | macOS indoor GPS limitation — type a city name (e.g. `Jaipur`, `Bengaluru`) and click **Find** instead. |
| `Only government can do this` | Switch MetaMask to the deployer wallet that created the contract. |

---

## 📄 License

MIT License — see [LICENSE](./LICENSE).
