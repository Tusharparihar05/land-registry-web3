const { ethers, network } = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  const signers = await ethers.getSigners();
  const gov = signers[0];

  if (!gov) {
    throw new Error(
      "No deployer account found. Add PRIVATE_KEY to the root .env file before deploying to a live network."
    );
  }

  let bankAddress = process.env.BANK_ADDRESS;
  if (!bankAddress && signers.length > 1) {
    bankAddress = signers[1].address;
  } else if (!bankAddress) {
    bankAddress = gov.address;
    console.log(
      "⚠️  BANK_ADDRESS not set and only one signer available. Defaulting bank address to deployer wallet."
    );
  }

  const net = await ethers.provider.getNetwork();
  const chainId = Number(net.chainId);
  const targetKey = network.name === "hardhat" ? "localhost" : network.name;

  console.log(`\n🚀 Deploying LandRegistry to "${targetKey}" (chainId: ${chainId})`);
  console.log("   Government wallet:", gov.address);
  console.log("   Bank wallet:      ", bankAddress);

  const balance = await ethers.provider.getBalance(gov.address);
  console.log("   Deployer balance: ", ethers.formatEther(balance));

  const LandRegistry = await ethers.getContractFactory("LandRegistry");
  const contract = await LandRegistry.deploy(gov.address, bankAddress);
  await contract.waitForDeployment();
  const address = await contract.getAddress();

  console.log("\n✅ LandRegistry deployed successfully!");
  console.log("   Contract address: ", address);

  // Automatically update frontend/src/utils/contractAddresses.json for this network
  const addressesPath = path.join(__dirname, "../frontend/src/utils/contractAddresses.json");
  try {
    const config = fs.existsSync(addressesPath)
      ? JSON.parse(fs.readFileSync(addressesPath, "utf8"))
      : {};

    config[targetKey] = {
      ...(config[targetKey] || {}),
      LandRegistry: address,
      chainId,
      deployedAt: new Date().toISOString(),
    };

    fs.writeFileSync(addressesPath, JSON.stringify(config, null, 2) + "\n", "utf8");
    console.log(`   Updated contractAddresses.json ["${targetKey}"]`);
  } catch (error) {
    console.error("   Warning: Could not update contractAddresses.json:", error.message);
  }

  // Print deployment env snippet for Vercel / Netlify / frontend/.env
  const rpcHints = {
    localhost: "http://127.0.0.1:8545",
    polygon_amoy: process.env.AMOY_RPC_URL || "https://rpc-amoy.polygon.technology",
    sepolia: process.env.SEPOLIA_RPC_URL || "https://ethereum-sepolia-rpc.publicnode.com",
    polygon_mainnet: process.env.POLYGON_MAINNET_RPC_URL || process.env.ALCHEMY_MAINNET_URL || "https://polygon-rpc.com",
  };

  console.log("\n📋 Frontend environment variables (for frontend/.env or Vercel/Netlify):");
  console.log(`   REACT_APP_CONTRACT_ADDRESS=${address}`);
  console.log(`   REACT_APP_CHAIN_ID=${chainId}`);
  console.log(`   REACT_APP_RPC_URL=${rpcHints[targetKey] || ""}`);
  if (targetKey === "polygon_amoy") {
    console.log(`\n🔍 Verify on Polygonscan Amoy:\n   npx hardhat verify --network polygon_amoy ${address} ${gov.address} ${bankAddress}`);
  } else if (targetKey === "sepolia") {
    console.log(`\n🔍 Verify on Sepolia Etherscan:\n   npx hardhat verify --network sepolia ${address} ${gov.address} ${bankAddress}`);
  }
  console.log("");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
