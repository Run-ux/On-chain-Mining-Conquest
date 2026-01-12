import { BrowserProvider, Contract, formatEther, parseEther } from "ethers";
import { loadDeployed } from "./load.js";

export function hasInjectedProvider() {
  return typeof window !== "undefined" && !!window.ethereum;
}

export async function connectWallet() {
  if (!hasInjectedProvider()) throw new Error("未检测到 MetaMask");
  await window.ethereum.request({ method: "eth_requestAccounts" });
  const provider = new BrowserProvider(window.ethereum);
  const signer = await provider.getSigner();
  const address = await signer.getAddress();
  const network = await provider.getNetwork();
  return { provider, signer, address, chainId: Number(network.chainId) };
}

export async function getContracts(signerOrProvider) {
  const deployed = await loadDeployed();
  if (!deployed) throw new Error("未找到 deployed.json，请先在 contracts/ 部署合约");

  const { contracts, abis } = deployed;
  return {
    deployed,
    gold: new Contract(contracts.GoldToken.address, abis.GoldToken, signerOrProvider),
    mineNft: new Contract(contracts.MineNFT.address, abis.MineNFT, signerOrProvider),
    manager: new Contract(contracts.MineManager.address, abis.MineManager, signerOrProvider)
  };
}

export function fmtEth(v) {
  try { return `${Number(formatEther(v)).toFixed(4)} ETH`; } catch { return "-"; }
}

export function parseEth(input) {
  return parseEther(String(input || "0"));
}
