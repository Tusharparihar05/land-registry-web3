// scripts/seed.js
// Seeds sample Indian land parcels so the UI has realistic demo data immediately.
// Usage: npx hardhat run scripts/seed.js --network localhost

const { ethers, network } = require("hardhat");
const fs = require("fs");
const path = require("path");

const SAMPLE_LANDS = [
  {
    id: 1,
    title: "Plot 12 - Mansarovar, Jaipur",
    gps: "26.8548, 75.7623",
    area: 450,
    docHash: "no-document",
    listPriceEth: "1.2",
  },
  {
    id: 2,
    title: "Survey 405-B - Connaught Place, Delhi",
    gps: "28.6315, 77.2167",
    area: 620,
    docHash: "no-document",
    listPriceEth: "2.5",
  },
  {
    id: 3,
    title: "Khasra 78 - Baner, Pune",
    gps: "18.5590, 73.7868",
    area: 380,
    docHash: "no-document",
    listPriceEth: null,
  },
];

async function main() {
  const targetKey = network.name === "hardhat" ? "localhost" : network.name;
  const addressesPath = path.join(__dirname, "../frontend/src/utils/contractAddresses.json");
  const addresses = JSON.parse(fs.readFileSync(addressesPath, "utf8"));
  const contractAddress =
    process.env.REACT_APP_CONTRACT_ADDRESS || addresses[targetKey]?.LandRegistry;

  if (!contractAddress) {
    throw new Error(
      `No LandRegistry address found for "${targetKey}". Deploy first with:\n  npx hardhat run scripts/deploy.js --network ${targetKey}`
    );
  }

  const signers = await ethers.getSigners();
  const gov = signers[0];
  const owner = signers[2] || signers[0];

  console.log(`\n🌱 Seeding LandRegistry at ${contractAddress} on "${targetKey}"`);
  console.log("   Government wallet:", gov.address);
  console.log("   Initial owner:    ", owner.address);

  const contract = await ethers.getContractAt("LandRegistry", contractAddress, gov);

  for (const parcel of SAMPLE_LANDS) {
    const existing = await contract.verifyLand(parcel.id);
    if (existing.isRegistered) {
      console.log(`   ↷ Skipping Land #${parcel.id} (already registered)`);
      continue;
    }

    const tx = await contract.registerLandFull(
      parcel.id,
      owner.address,
      parcel.gps,
      parcel.area,
      parcel.docHash,
      parcel.title
    );
    await tx.wait();
    console.log(`   ✓ Registered Land #${parcel.id}: ${parcel.title}`);

    if (parcel.listPriceEth && owner.address !== gov.address) {
      const listTx = await contract
        .connect(owner)
        .listForSale(parcel.id, ethers.parseEther(parcel.listPriceEth));
      await listTx.wait();
      console.log(`     ↳ Listed for ${parcel.listPriceEth} native tokens`);
    } else if (parcel.listPriceEth) {
      const listTx = await contract.listForSale(
        parcel.id,
        ethers.parseEther(parcel.listPriceEth)
      );
      await listTx.wait();
      console.log(`     ↳ Listed for ${parcel.listPriceEth} native tokens`);
    }
  }

  console.log("\n✅ Done! Refresh the frontend to explore sample parcels.\n");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
