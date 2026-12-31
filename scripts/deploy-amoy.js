// scripts/deploy-amoy.js
// Resilient deployer for Polygon Amoy using ethers v6 + compiled artifact.
// Automatically tries multiple free public RPCs if one is down or rate-limited!
// Usage: npm run deploy:amoy:direct

require("dotenv").config();
const { ethers } = require("ethers");
const fs = require("fs");
const path = require("path");

const FALLBACK_RPCS = [
  process.env.AMOY_RPC_URL,
  "https://polygon-amoy-bor-rpc.publicnode.com",
  "https://polygon-amoy.drpc.org",
  "https://rpc-amoy.polygon.technology",
  "https://polygon-amoy.gateway.tenderly.co",
].filter(Boolean);

// Remove duplicates while preserving order
const UNIQUE_RPCS = [...new Set(FALLBACK_RPCS)];

async function connectWorkingProvider(chainId) {
  const network = new ethers.Network("polygon_amoy", chainId);
  const errors = [];

  for (const rpcUrl of UNIQUE_RPCS) {
    try {
      const provider = new ethers.JsonRpcProvider(rpcUrl, network, { staticNetwork: network });
      await Promise.race([
        provider.getBlockNumber(),
        new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 8000)),
      ]);
      return { provider, rpcUrl };
    } catch (err) {
      errors.push(`  - ${rpcUrl}: ${err.message.split("\n")[0]}`);
    }
  }

  throw new Error(
    `Could not reach any Polygon Amoy RPC endpoint:\n${errors.join("\n")}\n\nTip: Check your internet/DNS connection, or get a free RPC URL at https://dashboard.alchemy.com and put it in AMOY_RPC_URL inside .env.`
  );
}

async function main() {
  const privateKey = process.env.PRIVATE_KEY;
  if (!privateKey || !/^0x[0-9a-fA-F]{64}$/.test(privateKey.trim())) {
    throw new Error("Missing or invalid PRIVATE_KEY in root .env (expected 0x + 64 hex chars).");
  }

  const chainId = 80002;
  console.log("\n🔍 Connecting to Polygon Amoy (chainId: 80002)...");
  const { provider, rpcUrl } = await connectWorkingProvider(chainId);
  const wallet = new ethers.Wallet(privateKey.trim(), provider);

  const bankAddress =
    process.env.BANK_ADDRESS && /^0x[0-9a-fA-F]{40}$/.test(process.env.BANK_ADDRESS.trim())
      ? process.env.BANK_ADDRESS.trim()
      : wallet.address;

  console.log("   ✓ Connected RPC:    ", rpcUrl);
  console.log("   Government wallet:  ", wallet.address);
  console.log("   Bank wallet:        ", bankAddress);

  const balance = await provider.getBalance(wallet.address);
  console.log("   POL balance:        ", ethers.formatEther(balance), "POL");

  if (balance === 0n) {
    throw new Error(
      `\nWallet ${wallet.address} has 0 POL on Polygon Amoy.\nGet free test POL from:\n  - https://www.alchemy.com/faucets/polygon-amoy\n  - https://faucet.quicknode.com/polygon/amoy\n  - https://faucet.chainstack.com/amoy-testnet-faucet\n  - https://faucet.polygon.technology/`
    );
  }

  const artifactPath = path.join(
    __dirname,
    "../artifacts/contracts/LandRegistry.sol/LandRegistry.json"
  );
  const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8"));

  const factory = new ethers.ContractFactory(artifact.abi, artifact.bytecode, wallet);
  console.log("   Broadcasting deployment transaction...");
  const contract = await factory.deploy(wallet.address, bankAddress);
  await contract.waitForDeployment();
  const address = await contract.getAddress();

  console.log("\n✅ LandRegistry deployed to Polygon Amoy!");
  console.log("   Contract address: ", address);
  console.log(`   Explorer:          https://amoy.polygonscan.com/address/${address}`);

  // 1. Update frontend/src/utils/contractAddresses.json
  const addressesPath = path.join(__dirname, "../frontend/src/utils/contractAddresses.json");
  const config = fs.existsSync(addressesPath)
    ? JSON.parse(fs.readFileSync(addressesPath, "utf8"))
    : {};
  config.polygon_amoy = {
    LandRegistry: address,
    chainId,
    deployedAt: new Date().toISOString(),
  };
  fs.writeFileSync(addressesPath, JSON.stringify(config, null, 2) + "\n", "utf8");
  console.log("   ✓ Updated frontend/src/utils/contractAddresses.json");

  // 2. Update frontend/.env while preserving Pinata settings
  const fEnvPath = path.join(__dirname, "../frontend/.env");
  let fEnv = fs.existsSync(fEnvPath) ? fs.readFileSync(fEnvPath, "utf8") : "";
  const setEnvVar = (content, key, val) => {
    const regex = new RegExp(`^${key}=.*$`, "m");
    if (regex.test(content)) return content.replace(regex, `${key}=${val}`);
    return content.trimEnd() + `\n${key}=${val}\n`;
  };
  fEnv = setEnvVar(fEnv, "REACT_APP_CONTRACT_ADDRESS", address);
  fEnv = setEnvVar(fEnv, "REACT_APP_CHAIN_ID", String(chainId));
  fEnv = setEnvVar(fEnv, "REACT_APP_RPC_URL", rpcUrl);
  fs.writeFileSync(fEnvPath, fEnv, "utf8");
  console.log("   ✓ Updated frontend/.env");

  console.log("\n📋 Paste these exact values into Vercel Environment Variables:");
  console.log(`   REACT_APP_CONTRACT_ADDRESS=${address}`);
  console.log(`   REACT_APP_CHAIN_ID=${chainId}`);
  console.log(`   REACT_APP_RPC_URL=${rpcUrl}`);
  console.log("\n🎉 Next: run `npm run frontend:start` and test with MetaMask!\n");
}

main().catch((err) => {
  console.error("\n❌ Deployment failed:", err.message || err);
  process.exit(1);
});
