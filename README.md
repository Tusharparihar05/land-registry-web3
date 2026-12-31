# 🏛️ LandChain — Decentralized Land Registry (Web3)

> **Tamper-proof land ownership, instant title verification, interactive OpenStreetMap pins, and browser-based PDF/OCR deed checks — deployed on Polygon Amoy.**

Anyone can verify a land title, view its complete ownership history, inspect its map location, and cryptographically check whether a deed has been forged — **no wallet, login, or paid API keys required.**

---

## 🌐 Live Deployment

| Item | Details |
|---|---|
| **Live App** | [https://land-registry-web3.vercel.app](https://land-registry-web3.vercel.app) |
| **Network** | Polygon Amoy Testnet (`Chain ID: 80002`, currency: `POL`) |
| **Smart Contract** | [`0x624ce74E25514b40DB236f4e89d53DD53506eb26`](https://amoy.polygonscan.com/address/0x624ce74E25514b40DB236f4e89d53DD53506eb26) |
| **Public RPC** | `https://polygon-amoy-bor-rpc.publicnode.com` *(fallback RPCs built in)* |
| **Frontend Host** | Vercel *(auto-deploys on push to `main`, Root Directory: `frontend`)* |

---

## 🤔 Why LandChain?

Traditional land registries suffer from paper forgery, siloed offices, weeks-long title searches, and accidental double-selling of mortgaged land. LandChain replaces that with transparent, role-enforced smart contracts:

- **Citizens & Buyers** verify titles in seconds with zero account needed — and print a **Title Verification Certificate** or share a direct link (`#verify?id=1`).
- **Landowners** sell directly on-chain with instant atomic ownership + payment transfer (100% to seller, excess refunded).
- **Banks** lock/unlock mortgage liens (`onlyBank`) to prevent illegal sales of mortgaged property.
- **Lawyers & Auditors** drop any PDF/photo/text deed to verify its hash locally — the file never leaves their browser.
- **Government Registrars** register parcels (`onlyGov`) with OCR auto-fill and issue permanent dispute rulings.

---

## 🔄 Complete Workflow

### End-to-End Land Lifecycle

```mermaid
flowchart LR
    A["🏛️ Gov Registers Land\n(Title, GPS, Area, Deed Hash)"] --> B["✅ Clean Title On-Chain\n(Verifiable by Anyone)"]
    B --> C{"Owner Lists\nfor Sale?"}
    C -- Yes --> D["🤝 Marketplace Escrow\n(Buyer Pays → Atomic Transfer)"]
    D --> E["📜 Ownership History\nUpdated Forever"]
    E --> B
    B --> F{"Bank Approves\nMortgage?"}
    F -- Yes --> G["🏦 Lien Applied\n(Sales Frozen Automatically)"]
    G --> H["🔓 Loan Repaid\n(Lien Released)"]
    H --> B
    B --> I{"Dispute / Fraud\nReported?"}
    I -- Yes --> J["⚖️ Dispute Filed\n(Parcel Frozen Immediately)"]
    J --> K["🏛️ Gov Ruling\n(Confirm or Transfer Owner)"]
    K --> B
```

### Multi-Layer Trust Model

```mermaid
flowchart TD
    U["👤 User Browser (React + Ethers.js)"] --> R["Public RPC (Read-Only)\nNo Wallet Required"]
    U --> M["MetaMask Signer\n(Writes Only)"]
    U --> O["OpenStreetMap\n(Maps & Geocoding)"]
    U --> L["PDF.js + Tesseract.js\n(Local OCR & Hash)"]
    U --> P["Pinata V3 IPFS\n(Optional File Pinning)"]
    R --> SC["LandRegistry.sol\n(Polygon Amoy)"]
    M --> SC
    SC --> GOV["onlyGov: Register & Resolve Disputes"]
    SC --> BANK["onlyBank: Add & Remove Liens"]
    SC --> OWN["onlyOwner: List & Cancel Sales"]
```

---

## 🧭 First-Time User Guide (Every Page Explained)

Every page in the app also includes a built-in **💡 How this page works** guide bar right at the top.

| Page | Who Can Use It | Wallet Needed? | What You Do There |
|---|---|---|---|
| **🏠 Home** | Everyone | No | Enter any Land ID for instant verification, see live on-chain stats, and follow the 4-step beginner tour. |
| **✅ Verify** | Everyone (buyers, banks, lawyers) | No | Check Clean Title / Lien / Dispute status, view the **OpenStreetMap pin**, **Print a Certificate**, **Share link** (`#verify?id=1`), or drop a deed file to detect tampering. |
| **📜 History** | Everyone | No | Trace every registration, sale (with price paid), and court ruling chronologically. Click any address to open it on Polygonscan. |
| **🤝 Buy / Sell** | Browse: Everyone · Trade: MetaMask | Only to Buy/Sell | Search plots within 50 km by city (e.g. `Jaipur`, `Delhi`), inspect **Verify/History/Map**, buy atomically, or list/cancel parcels you own. |
| **🏦 Dashboard** | Owners & Authorized Bank | Yes | Auto-detects your role (`Gov`, `Bank`, `Citizen`), displays all parcels you own with quick action buttons, and provides the **Bank Lien Manager**. |
| **⚖️ Disputes** | Inspect: Everyone · File: Any Wallet · Resolve: Gov | Only to File/Resolve | View active/resolved cases, upload conflict evidence to freeze a parcel, verify evidence hashes, or resolve rulings as Government. |
| **📋 Register** | Authorized Government Registrar | Yes (`onlyGov`) | Drop a PDF/scanned PDF/image/TXT deed to auto-fill details (English + Hindi OCR), confirm GPS on the map, and record the parcel on-chain. |

---

## 🔑 API Keys & Free-Tier Setup

| Feature | Service | Required? | Cost | Notes |
|---|---|---|---|---|
| **Public Read / Verification** | Public Polygon Amoy RPC | **No key** | Free | Built-in fallback across 4 public RPCs (`publicnode`, `drpc`, `polygon`, `tenderly`). Optional free [Alchemy](https://www.alchemy.com) key for heavy traffic. |
| **Maps & Geocoding** | OpenStreetMap + Nominatim | **No key** | Free | Embedded interactive maps, city search, and reverse GPS lookup. |
| **PDF / Image OCR** | `pdfjs-dist` + `tesseract.js` | **No key** | Free | Runs 100% client-side in the browser (English + Hindi). |
| **Deed Hash Verification** | Web Crypto API (CIDv0 / SHA-256) | **No key** | Free | Works completely offline/without Pinata. |
| **IPFS Deed Pinning** | [Pinata](https://app.pinata.cloud) (`REACT_APP_PINATA_JWT`) | Optional | Free tier | Create a **V3 key** with **`org:files:read` + `org:files:write`** and copy the long **`eyJ...` JWT** *(not the 64-char API Secret)*. Leave `REACT_APP_PINATA_GATEWAY` blank to use `ipfs.io`. |
| **Contract Deployment** | Dedicated test wallet `PRIVATE_KEY` | Deploy only | Free | Get test `POL` at [faucet.polygon.technology](https://faucet.polygon.technology/) or [Alchemy Faucet](https://www.alchemy.com/faucets/polygon-amoy). |

---

## 🚀 Quick Start (Local Development)

### 1. Install dependencies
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

### 3. Run Locally with Hardhat + MetaMask *(zero keys needed)*
Terminal 1 — start local blockchain (prints 20 free accounts with `10,000 ETH` each):
```bash
npm run node
```
Terminal 2 — deploy & seed 3 sample Indian parcels (Jaipur, Delhi, Pune):
```bash
npm run deploy:local
npm run seed:local
```
Terminal 3 — start frontend:
```bash
cp frontend/.env.example frontend/.env   # set REACT_APP_CHAIN_ID=31337 & REACT_APP_RPC_URL=http://127.0.0.1:8545
npm run frontend:start
```
Open `http://localhost:3000`. In MetaMask, add `Hardhat Localhost` (`http://127.0.0.1:8545`, Chain ID `31337`, Currency `ETH`) and import Account #0 (Gov), #1 (Bank), #2 (Owner), #3 (Buyer).

---

## 🌍 Deploy Live for Free (Polygon Amoy + Vercel)

### Step A — Deploy Smart Contract
1. Copy `.env.example` → `.env` and add a **dedicated test wallet** `PRIVATE_KEY=` funded with free Amoy **POL**.
2. Run the resilient deployer (auto-tries multiple public RPCs and updates `contractAddresses.json` + `frontend/.env` automatically):
   ```bash
   npm run deploy:amoy:direct
   ```

### Step B — Deploy Frontend on Vercel
1. Push your code to GitHub (`.env` and `frontend/.env` are safely gitignored).
2. Import the repo at [vercel.com](https://vercel.com) with **Root Directory = `frontend`**.
3. Add these **Environment Variables**:
   ```env
   REACT_APP_CONTRACT_ADDRESS=0x624ce74E25514b40DB236f4e89d53DD53506eb26
   REACT_APP_CHAIN_ID=80002
   REACT_APP_RPC_URL=https://polygon-amoy-bor-rpc.publicnode.com
   REACT_APP_PINATA_JWT=   # optional: scoped eyJ... V3 JWT (org:files:read + org:files:write)
   ```
4. Click **Deploy**! *(Netlify is also supported out of the box via `frontend/netlify.toml`.)*

---

## 🗂️ Project Structure

```text
land-registry-web3/
├── contracts/LandRegistry.sol          # Solidity 0.8.20 smart contract (ReentrancyGuard)
├── scripts/
│   ├── deploy-amoy.js                  # Resilient Polygon Amoy deployer (multi-RPC fallback)
│   ├── deploy.js                       # Hardhat deployer for any configured network
│   └── seed.js                         # Seeds 3 sample parcels (Jaipur, Delhi, Pune)
├── test/LandRegistry.test.js           # Automated smart contract test suite
├── samples/                            # Sample title deeds (PDF + TXT) to try OCR & tampering checks
├── hardhat.config.js                   # Localhost, Polygon Amoy, Sepolia, Mainnet
├── .env.example                        # Root env template (Hardhat/deploy)
└── frontend/
    ├── .env.example                    # Frontend env template (React/Vercel)
    ├── vercel.json / netlify.toml      # SPA deployment configs
    └── src/
        ├── components/
        │   ├── Navbar.jsx              # Wallet connect, role balance & network switcher
        │   ├── MapPreview.jsx          # Free OpenStreetMap interactive embed
        │   └── PageGuide.jsx           # Collapsible beginner guide on every page
        ├── pages/                      # Home, Register, Marketplace, History, Verify, Dashboard, DisputeCenter
        └── utils/                      # contract.js, ipfs.js (V3 + legacy), location.js, documentAnalyzer.js
```

---

## 🛠️ Troubleshooting FAQ

| Issue | Fix |
|---|---|
| `bad interpreter: Operation not permitted` on macOS | Run `rm -rf frontend/node_modules && npm --prefix frontend install` (and same for root `node_modules` if running Hardhat). |
| Pinata `401 Unauthorized` | Make sure `REACT_APP_PINATA_JWT` is the **long `eyJ...` JWT** (with 2 dots), not the 64-character API Secret — then restart `npm run frontend:start`. Or leave it blank to use local hashing! |
| `ENOTFOUND rpc-amoy.polygon.technology` | Use `npm run deploy:amoy:direct` — it automatically switches to `https://polygon-amoy-bor-rpc.publicnode.com` or other live public RPCs. |
| MetaMask `could not coalesce error` / `4100` | Click the 🦊 MetaMask icon → **Permissions / Connected sites** → disconnect `localhost:3000`, refresh, reconnect, and verify you’re on **Polygon Amoy** (`https://polygon-amoy-bor-rpc.publicnode.com`). |
| `kCLErrorLocationUnknown` when clicking "My GPS" | macOS indoor GPS limitation — type a city name (e.g. `Jaipur`, `Bengaluru`) and click **Find** instead. |
| `Only government can do this` | Switch MetaMask to the deployer wallet that deployed the contract (shown in the warning banner on Register & Dispute Center). |

---

## 🔒 Security Notes

- **Never commit `.env` files** or share private keys / JWTs.
- **Public frontend env vars:** Anything prefixed `REACT_APP_` is bundled into browser JS — keep any Pinata JWT on a public Vercel site strictly scoped (`org:files:read` + `org:files:write`), or leave it unset for zero-key local hashing.
- **Before Mainnet launch:** Upgrade `buyLand` in `LandRegistry.sol` from `.transfer()` to `.call{value: ...}("")` (for smart-contract wallets), record `salePrice` instead of `msg.value` in history, recompile, re-test, and run a security audit.

---

## 📄 License

MIT License
