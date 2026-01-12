<script setup>
import { onMounted, ref } from "vue";
import { formatEther } from "ethers";

import MineMap from "../components/MineMap.vue";
import { hasDeployment, getContracts } from "../contracts/contracts";
import { walletState } from "../contracts/wallet";

const mines = ref([]);
const loading = ref(false);
const error = ref("");

async function loadMines() {
  error.value = "";
  mines.value = [];

  if (!walletState.signer) {
    error.value = "请先连接 MetaMask";
    return;
  }
  if (!hasDeployment()) {
    error.value = "还未部署合约：请先运行 contracts/scripts/deploy.js";
    return;
  }

  loading.value = true;
  try {
    const { mineManager } = getContracts();
    const count = Number(await mineManager.mineCount());

    const rows = [];
    for (let i = 0; i < count; i++) {
      const m = await mineManager.mines(i);
      const req = await mineManager.requiredStake(i);

      rows.push({
        id: i,
        baseYield: m.baseYield,
        difficulty: m.difficulty,
        owner: m.currentOwner,
        stake: m.currentStake,
        lastUpdateTime: m.lastUpdateTime,
        requiredStake: req,
        stakeEth: formatEther(m.currentStake),
        requiredEth: formatEther(req)
      });
    }

    mines.value = rows;
  } catch (e) {
    error.value = e?.message || String(e);
  } finally {
    loading.value = false;
  }
}

onMounted(loadMines);
</script>

<template>
  <div class="row">
    <div class="card" style="flex: 1; min-width: 320px;">
      <div class="row" style="justify-content: space-between; align-items: center;">
        <h3 class="cardTitle">矿点地图</h3>
        <button class="btn" :disabled="loading" @click="loadMines">{{ loading ? "刷新中…" : "刷新" }}</button>
      </div>

      <div v-if="error" class="muted">{{ error }}</div>
      <div v-else>
        <MineMap :mines="mines" />
      </div>
    </div>

    <div class="card" style="width: 320px;">
      <h3 class="cardTitle">操作提示</h3>
      <div class="muted" style="font-size: 13px; line-height: 1.6;">
        <div>1) 连接 MetaMask 到 Ganache 网络</div>
        <div>2) 点击矿点进入详情页进行占领/争夺/领取/撤出</div>
      </div>
      <div style="margin-top: 12px;" class="kv">
        <div class="muted">连接地址</div>
        <div class="owner">{{ walletState.address || "-" }}</div>
      </div>
    </div>
  </div>
</template>
