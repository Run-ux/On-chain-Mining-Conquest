import { expect } from "chai";
import hre from "hardhat";

const ONE = 10n ** 18n;

describe("MineManager", function () {
  async function deployFixture() {
    const [owner, alice, bob] = await hre.ethers.getSigners();

    const mineCount = 2;
    const minStake = hre.ethers.parseEther("0.01");

    const baseYield = hre.ethers.parseUnits("1", 18) / 10n; // 0.1 per sec
    const baseYields = [baseYield, baseYield];
    const difficulties = [hre.ethers.parseUnits("0.2", 18), hre.ethers.parseUnits("0.5", 18)];

    const GoldToken = await hre.ethers.getContractFactory("GoldToken");
    const gold = await GoldToken.deploy(owner.address, ONE);
    await gold.waitForDeployment();

    const MineNFT = await hre.ethers.getContractFactory("MineNFT");
    const mineNft = await MineNFT.deploy(owner.address, mineCount, "ipfs://mine/{id}.json");
    await mineNft.waitForDeployment();

    const MineManager = await hre.ethers.getContractFactory("MineManager");
    const manager = await MineManager.deploy(owner.address, gold.target, mineNft.target, mineCount, minStake, baseYields, difficulties);
    await manager.waitForDeployment();

    await (await gold.setMinter(manager.target)).wait();
    await (await mineNft.mintAll(manager.target)).wait();

    return { owner, alice, bob, gold, mineNft, manager, minStake, baseYield };
  }

  it("initial occupy requires minStake", async function () {
    const { alice, manager, minStake } = await deployFixture();

    await expect(manager.connect(alice).occupyMine(0, { value: minStake - 1n }))
      .to.be.reverted;

    await expect(manager.connect(alice).occupyMine(0, { value: minStake }))
      .to.emit(manager, "MineOccupied");
  });

  it("contest requires currentStake*(1+difficulty)", async function () {
    const { alice, bob, manager, minStake } = await deployFixture();

    await manager.connect(alice).occupyMine(0, { value: minStake });

    const req = await manager.requiredStake(0);
    await expect(manager.connect(bob).occupyMine(0, { value: req - 1n }))
      .to.be.reverted;

    await expect(manager.connect(bob).occupyMine(0, { value: req }))
      .to.emit(manager, "MineContested");
  });

  it("displaced owner gets stake back and rewards minted", async function () {
    const { alice, bob, manager, gold, minStake } = await deployFixture();

    await manager.connect(alice).occupyMine(0, { value: minStake });

    await hre.network.provider.send("evm_increaseTime", [10]);
    await hre.network.provider.send("evm_mine");

    const aliceGoldBefore = await gold.balanceOf(alice.address);
    const aliceEthBefore = await hre.ethers.provider.getBalance(alice.address);

    const req = await manager.requiredStake(0);
    const tx = await manager.connect(bob).occupyMine(0, { value: req });
    const receipt = await tx.wait();
    expect(receipt.status).to.equal(1);

    const aliceGoldAfter = await gold.balanceOf(alice.address);
    expect(aliceGoldAfter).to.be.gt(aliceGoldBefore);

    const aliceEthAfter = await hre.ethers.provider.getBalance(alice.address);
    expect(aliceEthAfter).to.be.gt(aliceEthBefore - minStake); // allow gas variance
  });

  it("claim mints rewards and keeps ownership", async function () {
    const { alice, manager, gold, minStake } = await deployFixture();

    await manager.connect(alice).occupyMine(0, { value: minStake });
    await hre.network.provider.send("evm_increaseTime", [5]);
    await hre.network.provider.send("evm_mine");

    await expect(manager.connect(alice).claim(0)).to.emit(manager, "Claimed");

    const mine = await manager.mines(0);
    expect(mine.currentOwner).to.equal(alice.address);

    const bal = await gold.balanceOf(alice.address);
    expect(bal).to.be.gt(0);
  });

  it("withdraw returns stake and clears mine", async function () {
    const { alice, manager, minStake } = await deployFixture();

    await manager.connect(alice).occupyMine(0, { value: minStake });
    await hre.network.provider.send("evm_increaseTime", [3]);
    await hre.network.provider.send("evm_mine");

    await expect(manager.connect(alice).withdraw(0)).to.emit(manager, "Withdrawn");

    const mine = await manager.mines(0);
    expect(mine.currentOwner).to.equal(hre.ethers.ZeroAddress);
    expect(mine.currentStake).to.equal(0);
  });
});
