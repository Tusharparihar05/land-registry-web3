import { ethers } from "ethers";
import contractAddresses from "./contractAddresses.json";

// ─────────────────────────────────────────────────────────────────────────────
// SUPPORTED NETWORKS (free public RPCs built in — zero API key required!)
// ─────────────────────────────────────────────────────────────────────────────
export const NETWORK_CONFIGS = {
  31337: {
    key: "localhost",
    name: "Localhost (Hardhat)",
    shortName: "Localhost",
    symbol: "ETH",
    decimals: 18,
    rpcUrl: "http://127.0.0.1:8545",
    explorerUrl: "",
    faucetUrl: "",
    isTestnet: true,
  },
  80002: {
    key: "polygon_amoy",
    name: "Polygon Amoy Testnet",
    shortName: "Polygon Amoy",
    symbol: "POL",
    decimals: 18,
    rpcUrl: "https://polygon-amoy-bor-rpc.publicnode.com",
    explorerUrl: "https://amoy.polygonscan.com",
    faucetUrl: "https://faucet.polygon.technology/",
    isTestnet: true,
  },
  11155111: {
    key: "sepolia",
    name: "Ethereum Sepolia Testnet",
    shortName: "Sepolia",
    symbol: "ETH",
    decimals: 18,
    rpcUrl: "https://ethereum-sepolia-rpc.publicnode.com",
    explorerUrl: "https://sepolia.etherscan.io",
    faucetUrl: "https://cloud.google.com/application/web3/faucet/ethereum/sepolia",
    isTestnet: true,
  },
  137: {
    key: "polygon_mainnet",
    name: "Polygon Mainnet",
    shortName: "Polygon",
    symbol: "POL",
    decimals: 18,
    rpcUrl: "https://polygon-rpc.com",
    explorerUrl: "https://polygonscan.com",
    faucetUrl: "",
    isTestnet: false,
  },
};

export const TARGET_CHAIN_ID = parseInt(process.env.REACT_APP_CHAIN_ID || "31337", 10);

export const getNetworkInfo = (chainId = TARGET_CHAIN_ID) =>
  NETWORK_CONFIGS[chainId] || {
    key: "custom",
    name: `Chain #${chainId}`,
    shortName: `Chain ${chainId}`,
    symbol: "ETH",
    decimals: 18,
    rpcUrl: process.env.REACT_APP_RPC_URL || "http://127.0.0.1:8545",
    explorerUrl: "",
    faucetUrl: "",
    isTestnet: true,
  };

export const getTargetNetwork = () => getNetworkInfo(TARGET_CHAIN_ID);

export const getNativeSymbol = (chainId = TARGET_CHAIN_ID) =>
  getNetworkInfo(chainId).symbol;

export const getExplorerUrl = (value, type = "address", chainId = TARGET_CHAIN_ID) => {
  const base = getNetworkInfo(chainId).explorerUrl;
  if (!base || !value) return null;
  return `${base}/${type}/${value}`;
};

export const getRpcUrl = (chainId = TARGET_CHAIN_ID) => {
  if (chainId === TARGET_CHAIN_ID && process.env.REACT_APP_RPC_URL) {
    return process.env.REACT_APP_RPC_URL;
  }
  return getNetworkInfo(chainId).rpcUrl;
};

// ─────────────────────────────────────────────────────────────────────────────
// ABI — matches LandRegistry.sol exactly
// ─────────────────────────────────────────────────────────────────────────────
export const CONTRACT_ABI = [
  // Module 1: Registration
  "function registerLand(uint256 _landId, address _owner, string _gps, uint256 _area, string _docHash)",
  "function registerLandFull(uint256 _landId, address _owner, string _gps, uint256 _area, string _docHash, string _title)",
  "function updateDocument(uint256 _id, string _newHash)",

  // Module 2: Marketplace
  "function listForSale(uint256 _id, uint256 _price)",
  "function cancelListing(uint256 _id)",
  "function cancelSale(uint256 _id)",
  "function buyLand(uint256 _id) payable",

  // Module 3: Read / History
  "function getLandHistory(uint256 _id) view returns (tuple(address previousOwner, address newOwner, uint256 price, uint256 timestamp, string transferType)[])",
  "function getLandsByOwner(address _owner) view returns (uint256[])",
  "function getAllLands() view returns (uint256[])",
  "function getTotalLands() view returns (uint256)",
  "function getForSaleLands() view returns (uint256[])",

  // Module 4: Verify
  "function getLandDetails(uint256 _id) view returns (tuple(uint256 landId, address owner, string gpsCoordinates, uint256 areaSqMeters, string documentHash, string title, bool isRegistered, bool isForSale, uint256 salePrice, bool hasLien, bool isDisputed, uint256 registeredAt, uint256 updatedAt))",
  "function verifyLand(uint256 _id) view returns (tuple(bool isRegistered, bool hasCleanTitle, bool hasLien, bool isDisputed, bool isForSale, address currentOwner, uint256 registeredAt, uint256 totalTransfers, string status))",

  // Module 5: Lien
  "function addLien(uint256 _id)",
  "function removeLien(uint256 _id)",
  "function lienHolder(uint256) view returns (address)",

  // Module 6: Dispute
  "function fileDispute(uint256 _id, string _evidenceHash)",
  "function resolveDispute(uint256 _id, address _rightfulOwner, string _resolution)",
  "function getDispute(uint256 _id) view returns (tuple(address filer, string evidenceHash, uint256 filedAt, bool resolved, string resolution))",

  // Governance
  "function government() view returns (address)",
  "function bank() view returns (address)",
  "function platformFeePercent() view returns (uint256)",

  // Events
  "event LandRegistered(uint256 indexed landId, address indexed owner)",
  "event OwnershipTransferred(uint256 indexed landId, address indexed from, address indexed to, uint256 price)",
  "event ListedForSale(uint256 indexed landId, uint256 price)",
  "event SaleCancelled(uint256 indexed landId)",
  "event LandBought(uint256 indexed landId, address indexed buyer, uint256 price)",
  "event LienAdded(uint256 indexed landId, address indexed bankAddr)",
  "event LienRemoved(uint256 indexed landId)",
  "event DisputeFiled(uint256 indexed landId, address indexed claimant)",
  "event DisputeResolved(uint256 indexed landId, address indexed rightfulOwner)",
];

// ─────────────────────────────────────────────────────────────────────────────
// Contract address resolution
// Priority: explicit REACT_APP_CONTRACT_ADDRESS (if valid) > contractAddresses.json
// ─────────────────────────────────────────────────────────────────────────────
const isValidAddress = (addr) =>
  typeof addr === "string" && /^0x[a-fA-F0-9]{40}$/.test(addr);

export const getContractAddress = (chainId = TARGET_CHAIN_ID) => {
  const envAddr = process.env.REACT_APP_CONTRACT_ADDRESS;
  if (chainId === TARGET_CHAIN_ID && isValidAddress(envAddr)) {
    return envAddr;
  }
  const netKey = getNetworkInfo(chainId).key;
  const jsonAddr = contractAddresses?.[netKey]?.LandRegistry;
  if (isValidAddress(jsonAddr)) return jsonAddr;
  return "";
};

export const isContractConfigured = (chainId = TARGET_CHAIN_ID) =>
  Boolean(getContractAddress(chainId));

// ─────────────────────────────────────────────────────────────────────────────
// READ-ONLY provider — ALWAYS targets the configured network RPC so anyone
// can verify titles even without MetaMask or when MetaMask is on another chain!
// ─────────────────────────────────────────────────────────────────────────────
const STATIC_NETWORK = new ethers.Network(
  getNetworkInfo(TARGET_CHAIN_ID).key,
  TARGET_CHAIN_ID
);

let _cachedReadProvider = null;

const _makeReadProvider = () => {
  if (!_cachedReadProvider) {
    _cachedReadProvider = new ethers.JsonRpcProvider(
      getRpcUrl(TARGET_CHAIN_ID),
      STATIC_NETWORK,
      { staticNetwork: STATIC_NETWORK }
    );
  }
  return _cachedReadProvider;
};

export const getReadContract = () => {
  const address = getContractAddress(TARGET_CHAIN_ID);
  if (!address) {
    throw new Error(
      `Contract address not set for ${getTargetNetwork().name}. Deploy first or set REACT_APP_CONTRACT_ADDRESS.`
    );
  }
  return new ethers.Contract(address, CONTRACT_ABI, _makeReadProvider());
};

// ─────────────────────────────────────────────────────────────────────────────
// Network switching helper (MetaMask one-click switch / add network)
// ─────────────────────────────────────────────────────────────────────────────
export const getWalletChainId = async () => {
  if (!window.ethereum) return null;
  try {
    const raw = await window.ethereum.request({ method: "eth_chainId" });
    return parseInt(raw, 16);
  } catch {
    return null;
  }
};

export const switchToTargetNetwork = async () => {
  if (!window.ethereum) {
    throw new Error("MetaMask is not installed. Get it free at metamask.io");
  }
  const target = getTargetNetwork();
  const hexChainId = "0x" + TARGET_CHAIN_ID.toString(16);

  try {
    await window.ethereum.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: hexChainId }],
    });
  } catch (err) {
    // 4902 = chain not added to MetaMask yet
    if (err.code === 4902 || (err.data && err.data.originalError?.code === 4902)) {
      await window.ethereum.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: hexChainId,
            chainName: target.name,
            rpcUrls: [getRpcUrl(TARGET_CHAIN_ID)],
            nativeCurrency: {
              name: target.symbol,
              symbol: target.symbol,
              decimals: target.decimals,
            },
            blockExplorerUrls: target.explorerUrl ? [target.explorerUrl] : undefined,
          },
        ],
      });
    } else {
      throw err;
    }
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// WRITE provider — BrowserProvider (MetaMask) enforced to target network
// ─────────────────────────────────────────────────────────────────────────────
export const getContract = async () => {
  if (!window.ethereum) {
    throw new Error("MetaMask is not installed — install it free at metamask.io");
  }

  let accounts = [];
  try {
    accounts = await window.ethereum.request({ method: "eth_accounts" });
  } catch {
    accounts = [];
  }
  if (!accounts || accounts.length === 0) {
    accounts = await window.ethereum.request({ method: "eth_requestAccounts" });
  }

  const currentChainId = await getWalletChainId();
  if (currentChainId !== TARGET_CHAIN_ID) {
    await switchToTargetNetwork();
  }

  const net = new ethers.Network(getTargetNetwork().key, TARGET_CHAIN_ID);
  const provider = new ethers.BrowserProvider(window.ethereum, net, {
    staticNetwork: net,
  });

  const signer = await provider.getSigner(accounts[0]);
  const address = getContractAddress(TARGET_CHAIN_ID);

  if (!address) {
    throw new Error(
      `Contract address not configured for ${getTargetNetwork().name}. Check contractAddresses.json or REACT_APP_CONTRACT_ADDRESS.`
    );
  }

  return new ethers.Contract(address, CONTRACT_ABI, signer);
};

// ─────────────────────────────────────────────────────────────────────────────
// Wallet helpers
// ─────────────────────────────────────────────────────────────────────────────
export const getCurrentWallet = async () => {
  if (!window.ethereum) return null;
  try {
    const accounts = await window.ethereum.request({ method: "eth_accounts" });
    return accounts[0] || null;
  } catch {
    return null;
  }
};

export const connectWallet = async () => {
  if (!window.ethereum) {
    throw new Error("MetaMask not found. Install it free at metamask.io");
  }
  const accounts = await window.ethereum.request({ method: "eth_requestAccounts" });
  return accounts[0];
};

export const getBalance = async (address) => {
  if (!address) return "0";
  try {
    const provider = _makeReadProvider();
    const balance = await provider.getBalance(address);
    return ethers.formatEther(balance);
  } catch {
    return "0";
  }
};

// Fetch governance & bank addresses safely
export const getRoles = async () => {
  try {
    const contract = getReadContract();
    const [government, bank] = await Promise.all([
      contract.government().catch(() => ""),
      contract.bank().catch(() => ""),
    ]);
    return { government, bank };
  } catch {
    return { government: "", bank: "" };
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// Event listeners (with cleanup return)
// ─────────────────────────────────────────────────────────────────────────────
export const onAccountChange = (cb) => {
  if (!window.ethereum) return () => {};
  const handler = (accs) => cb(accs[0] || null);
  window.ethereum.on("accountsChanged", handler);
  return () => window.ethereum?.removeListener?.("accountsChanged", handler);
};

export const onNetworkChange = (cb) => {
  if (!window.ethereum) return () => {};
  const handler = (id) => cb(parseInt(id, 16));
  window.ethereum.on("chainChanged", handler);
  return () => window.ethereum?.removeListener?.("chainChanged", handler);
};

// ─────────────────────────────────────────────────────────────────────────────
// Friendly blockchain error parser
// ─────────────────────────────────────────────────────────────────────────────
export const parseTxError = (err) => {
  if (!err) return "Transaction failed.";

  // Unwrap ethers v6 "could not coalesce error" wrappers to find real MetaMask/RPC error
  const inner = err.error || err.info?.error || err;
  const code = inner?.code ?? err?.code;
  const rawMsg = inner?.message || err?.reason || err?.shortMessage || err?.message || "";

  if (code === 4001 || code === "ACTION_REJECTED") {
    return "Transaction rejected in MetaMask.";
  }
  if (code === 4100 || rawMsg.includes("not been authorized")) {
    return "MetaMask hasn't authorized this site/account yet. Open MetaMask, disconnect & reconnect localhost:3000 (approve the popup), then try again.";
  }
  if (code === -32002) {
    return "A MetaMask popup is already waiting for your approval. Click the 🦊 MetaMask icon in your browser toolbar.";
  }
  if (err.reason) return err.reason;
  if (inner?.data?.message) return inner.data.message;
  if (typeof rawMsg === "string" && rawMsg.length > 0) {
    if (rawMsg.includes("insufficient funds")) {
      const faucet = getTargetNetwork().faucetUrl;
      return `Insufficient ${getNativeSymbol()} balance for this transaction + gas.${
        faucet ? " Get free testnet tokens from the faucet." : ""
      }`;
    }
    if (rawMsg.includes("could not coalesce error")) {
      return "MetaMask returned an RPC error. Open MetaMask to approve any pending popup, confirm you're on Polygon Amoy with the connected account, and retry.";
    }
    return rawMsg.split("\n")[0];
  }
  return "Transaction failed.";
};

// ─────────────────────────────────────────────────────────────────────────────
// Formatting helpers
// ─────────────────────────────────────────────────────────────────────────────
export const shortAddr = (addr) =>
  addr ? `${addr.slice(0, 6)}…${addr.slice(-4)}` : "—";

export const formatDate = (timestamp) => {
  if (!timestamp) return "—";
  const ms = Number(timestamp) * 1000;
  if (!ms || isNaN(ms)) return "—";
  return new Date(ms).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

export const formatEth = (wei, chainId = TARGET_CHAIN_ID) => {
  if (wei === undefined || wei === null || wei === "" || wei === 0n || wei === "0") {
    return "—";
  }
  try {
    return `${ethers.formatEther(wei.toString())} ${getNativeSymbol(chainId)}`;
  } catch {
    return `${String(wei)} wei`;
  }
};
