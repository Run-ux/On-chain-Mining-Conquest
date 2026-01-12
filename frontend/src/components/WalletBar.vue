<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { formatUnits } from "ethers";

import { connectWallet, walletState } from "../contracts/wallet";
import { getContracts, hasDeployment } from "../contracts/contracts";

const busy = ref(false);
const goldBalance = ref(null);
let timer = null;

const connected = computed(() => !!walletState.address);
const shortAddr = computed(() => {
  if (!walletState.address) return "";
  return walletState.address.slice(0, 6) + "…" + walletState.address.slice(-4);
});

const goldText = computed(() => {
  if (goldBalance.value == null) return "-";
  try {
    return Number(formatUnits(goldBalance.value, 18)).toFixed(4);
  } catch {
    return "-";
  }
});

async function onConnect() {
  busy.value = true;
  try {
    await connectWallet();
  } finally {
    busy.value = false;
  }
}

async function refreshGoldBalance() {
  if (!walletState.address || !walletState.signer) {
    goldBalance.value = null;
    return;
  }
  if (walletState.txBusy) {
    // 避免交易估算/发送期间并发 eth_call 引发 ganache/metamask 的 internal-json-rpc-error
    return;
  }
  if (!hasDeployment()) {
    goldBalance.value = null;
    return;
  }

  try {
    const { gold } = getContracts();
    goldBalance.value = await gold.balanceOf(walletState.address);
  } catch {
    goldBalance.value = null;
  }
}

onMounted(() => {
  refreshGoldBalance();
  timer = setInterval(refreshGoldBalance, 5000);
});

onUnmounted(() => {
  if (timer) clearInterval(timer);
  timer = null;
});

watch(
  () => [walletState.address, walletState.chainId],
  () => {
    refreshGoldBalance();
  }
);
</script>

<template>
  <div class="row" style="align-items:center;">
    <div v-if="connected" class="badge">
      <span class="muted">钱包</span>
      <span class="owner">{{ shortAddr }}</span>
      <span v-if="walletState.chainId" class="muted">#{{ walletState.chainId }}</span>
      <span class="muted">| GOLD</span>
      <span style="font-weight: 700;">{{ goldText }}</span>
    </div>

    <button v-else class="btn" :disabled="busy" @click="onConnect">
      {{ busy ? "连接中…" : "连接 MetaMask" }}
    </button>
  </div>
</template>
