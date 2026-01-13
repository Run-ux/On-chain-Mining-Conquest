<script setup>
import { onMounted, ref } from "vue";
import { formatEther } from "ethers";

import MineMap from "../components/MineMap.vue";
import BackendPanel from "../components/BackendPanel.vue";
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
  <div>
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
          <div>1) 先连接钱包，并切到本地测试链</div>
          <div>2) 点击任意矿点进入详情页进行操作</div>
          <div>3) 空闲矿点：押一点以太币就能占领（数量要达到页面提示的最低要求）</div>
          <div>4) 已被占领的矿点：想抢走需要押得比当前占领者更多；难度越高，需要押得越多</div>
          <div>5) 你被抢走时不会吃亏：系统会把你没领的收益结算给你，并把押的以太币原路退回</div>
          <div>6) 领取：只拿走累计收益，不会退押金，也不会失去矿点；撤出：结算收益并退回押金，矿点变为空闲</div>
        </div>
        <div style="margin-top: 12px;" class="kv">
          <div class="muted">连接地址</div>
          <div class="owner">{{ walletState.address || "-" }}</div>
        </div>
      </div>
    </div>

    <!-- 后端数据：单独居中展示，不受右侧窄栏宽度影响 -->
    <div class="card" style="max-width: 980px; margin: 12px auto 0;">
      <BackendPanel />
    </div>
  </div>
</template>
