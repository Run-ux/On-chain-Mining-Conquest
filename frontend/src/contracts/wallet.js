import { markRaw, reactive } from "vue";
import { BrowserProvider } from "ethers";

export const walletState = reactive({
  provider: null,
  signer: null,
  address: "",
  chainId: null,
  // 发送交易期间置为 true，避免各处轮询与 MetaMask 估算/发送并发触发 RPC -32603
  txBusy: false
});

export async function connectWallet() {
  if (!window.ethereum) {
    throw new Error("未检测到 MetaMask（window.ethereum）");
  }

  const provider = new BrowserProvider(window.ethereum);
  await provider.send("eth_requestAccounts", []);

  const signer = await provider.getSigner();
  const address = await signer.getAddress();
  const network = await provider.getNetwork();

  // ethers v6 使用私有字段；若被 Vue 深度 reactive 代理成 Proxy，会触发
  // "Cannot access private method" 之类的运行时错误。
  walletState.provider = markRaw(provider);
  walletState.signer = markRaw(signer);
  walletState.address = address;
  walletState.chainId = Number(network.chainId);

  window.ethereum.on?.("chainChanged", () => window.location.reload());
  window.ethereum.on?.("accountsChanged", () => window.location.reload());
}
