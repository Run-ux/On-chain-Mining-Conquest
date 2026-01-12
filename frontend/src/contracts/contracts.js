import deployed from "./deployed.json";
import { Contract } from "ethers";
import { walletState } from "./wallet";

export function hasDeployment() {
  return !!deployed?.contracts?.MineManager?.address;
}

export function getDeployment() {
  return deployed;
}

export function getContracts() {
  if (!walletState.signer) throw new Error("钱包未连接");
  if (!hasDeployment()) throw new Error("缺少部署信息：src/contracts/deployed.json");

  const { contracts, abis } = deployed;
  const gold = new Contract(contracts.GoldToken.address, abis.GoldToken, walletState.signer);
  const mineManager = new Contract(contracts.MineManager.address, abis.MineManager, walletState.signer);
  const mineNft = new Contract(contracts.MineNFT.address, abis.MineNFT, walletState.signer);

  return { gold, mineManager, mineNft };
}
