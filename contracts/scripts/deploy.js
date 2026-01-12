import hre from "hardhat";
import fs from "node:fs";
import path from "node:path";

function writeFrontendContracts(payload) {
  const outDir = path.resolve("..", "frontend", "src", "contracts");
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "deployed.json"), JSON.stringify(payload, null, 2));
}

async function main() {
  const [deployer] = await hre.ethers.getSigners();

  const mineCount = 16;
  const minStake = hre.ethers.parseEther("0.01");

  // baseYield: 1 GOLD / minute => 1e18 / 60 per second
  const baseYieldPerSecond = hre.ethers.parseUnits("1", 18) / 60n;

  const baseYields = Array.from({ length: mineCount }, (_, i) => baseYieldPerSecond + BigInt(i) * (baseYieldPerSecond / 10n));
  // difficulty: 20% .. 50%
  const difficulties = Array.from({ length: mineCount }, (_, i) => hre.ethers.parseUnits((0.2 + (i % 4) * 0.1).toFixed(1), 18));

  const GoldToken = await hre.ethers.getContractFactory("GoldToken");
  const gold = await GoldToken.deploy(deployer.address, hre.ethers.parseUnits("1", 18));
  await gold.waitForDeployment();

  const MineNFT = await hre.ethers.getContractFactory("MineNFT");
  const mineNft = await MineNFT.deploy(deployer.address, mineCount, "ipfs://mine/{id}.json");
  await mineNft.waitForDeployment();

  const MineManager = await hre.ethers.getContractFactory("MineManager");
  const manager = await MineManager.deploy(
    deployer.address,
    gold.target,
    mineNft.target,
    mineCount,
    minStake,
    baseYields,
    difficulties
  );
  await manager.waitForDeployment();

  // wire minter & mint all mine NFTs to manager
  await (await gold.setMinter(manager.target)).wait();
  await (await mineNft.mintAll(manager.target)).wait();

  // optional yield schedule
  const thresholds = [hre.ethers.parseUnits("1000", 18), hre.ethers.parseUnits("3000", 18)];
  const factors = [hre.ethers.parseUnits("0.7", 18), hre.ethers.parseUnits("0.5", 18)];
  await (await gold.setYieldSchedule(thresholds, factors)).wait();

  const payload = {
    network: hre.network.name,
    chainId: hre.network.config.chainId,
    deployer: deployer.address,
    contracts: {
      GoldToken: { address: gold.target },
      MineNFT: { address: mineNft.target },
      MineManager: { address: manager.target }
    }
  };

  const goldArtifact = await hre.artifacts.readArtifact("GoldToken");
  const mineNftArtifact = await hre.artifacts.readArtifact("MineNFT");
  const managerArtifact = await hre.artifacts.readArtifact("MineManager");

  writeFrontendContracts({
    ...payload,
    abis: {
      GoldToken: goldArtifact.abi,
      MineNFT: mineNftArtifact.abi,
      MineManager: managerArtifact.abi
    }
  });

  console.log("Deployed:");
  console.log(payload);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
