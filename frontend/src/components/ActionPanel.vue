<template>
  <div class="panel box">
    <div class="row">
      <div>
        <div class="h">操作</div>
        <div class="small">占领/争夺需要发送 ETH 作为质押</div>
      </div>
    </div>

    <div class="row">
      <label class="small">发送质押（ETH）</label>
      <input class="input" v-model="stakeEth" placeholder="例如 0.01" />
      <div class="small">最低要求：{{ requiredStakeLabel }}</div>
    </div>

    <div class="actions">
      <button class="btn primary" @click="onOccupy" :disabled="busy || !props.canOccupy">占领 / 争夺</button>
      <button class="btn" @click="onClaim" :disabled="busy || !props.canClaim">领取</button>
      <button class="btn danger" @click="onWithdraw" :disabled="busy || !props.canWithdraw">撤出</button>
    </div>

    <div class="small" v-if="!props.canOccupy" style="margin-top: 8px;">
      你已经是该矿点的拥有者，无需占领/争夺
    </div>

    <div class="small" v-if="!props.canClaim || !props.canWithdraw" style="margin-top: 8px;">
      仅矿点拥有者可领取/撤出
    </div>

    <div class="small" v-if="err" style="color: rgba(255,107,107,0.9); margin-top: 8px;">
      {{ err }}
    </div>
  </div>
</template>

<script setup>
import { ref, computed } from "vue";
import { parseEther } from "ethers";
import { formatWeb3Error } from "../contracts/formatError";
import { setFxOrigin } from "../fx/bus";

const props = defineProps({
  requiredStakeWei: { type: [String, BigInt, Number], required: true },
  onOccupy: { type: Function, required: true },
  onClaim: { type: Function, required: true },
  onWithdraw: { type: Function, required: true },
  canOccupy: { type: Boolean, default: true },
  canClaim: { type: Boolean, default: true },
  canWithdraw: { type: Boolean, default: true }
});

const busy = ref(false);
const err = ref("");
const stakeEth = ref("");

const requiredStakeLabel = computed(() => {
  try {
    const v = BigInt(props.requiredStakeWei);
    return `${Number(v) / 1e18} ETH`;
  } catch {
    return "-";
  }
});

async function wrap(fn) {
  err.value = "";
  busy.value = true;
  try {
    await fn();
  } catch (e) {
    err.value = formatWeb3Error(e);
  } finally {
    busy.value = false;
  }
}

function recordOrigin(evt) {
  const x = evt?.clientX;
  const y = evt?.clientY;
  if (typeof x === "number" && typeof y === "number") setFxOrigin({ x, y });
}

async function onOccupy(evt) {
  await wrap(async () => {
    recordOrigin(evt);
    const v = parseEther(String(stakeEth.value || "0"));
    await props.onOccupy(v);
  });
}

async function onClaim(evt) {
  await wrap(async () => {
    recordOrigin(evt);
    await props.onClaim();
  });
}

async function onWithdraw(evt) {
  await wrap(async () => {
    recordOrigin(evt);
    await props.onWithdraw();
  });
}
</script>

<style scoped>
.box { padding: 14px; }
.h { font-weight: 700; margin-bottom: 4px; }
.row { margin-top: 10px; }
.actions { display: flex; gap: 10px; margin-top: 12px; flex-wrap: wrap; }
</style>
