<template>
  <div class="grid">
    <div class="panel box">
      <div class="top">
        <div>
          <div class="h">矿点 #{{ mineId }}</div>
          <div class="small">owner: {{ mine.currentOwner ? mine.currentOwner : "空闲" }}</div>
        </div>
        <a class="btn" href="#/">返回地图</a>
      </div>

      <div class="stats">
        <div class="stat">
          <div class="small">当前质押</div>
          <div class="v">{{ stakeLabel }}</div>
        </div>
        <div class="stat">
          <div class="small">基础产出</div>
          <div class="v">{{ yieldLabel }}</div>
        </div>
        <div class="stat">
          <div class="small">难度 difficulty</div>
          <div class="v">{{ difficultyLabel }}</div>
        </div>
        <div class="stat">
          <div class="small">待领取</div>
          <div class="v">{{ pendingLabel }}</div>
        </div>
      </div>

      <div class="small" v-if="warn" style="margin-top: 10px;">{{ warn }}</div>
    </div>

    <ActionPanel
      :requiredStakeWei="requiredStakeWei"
      :onOccupy="occupy"
      :onClaim="claim"
      :onWithdraw="withdraw"
      :canOccupy="canOccupy"
      :canClaim="isOwner"
      :canWithdraw="isOwner"
    />
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { formatEther, formatUnits } from "ethers";
import ActionPanel from "../components/ActionPanel.vue";
import { connectWallet, walletState } from "../contracts/wallet";
import { getContracts, getDeployment, hasDeployment } from "../contracts/contracts";
import { formatWeb3Error } from "../contracts/formatError";
import { emitFx } from "../fx/bus";
import { syncEvent } from "../api/backend";

const props = defineProps({
  id: { type: [String, Number], required: true }
});

const mineId = Number(props.id);

const warn = ref("");
const mine = ref({
  baseYield: 0n,
  difficulty: 0n,
  currentOwner: "",
  currentStake: 0n,
  lastUpdateTime: 0n
});

const requiredStakeWei = ref(0n);
const ratePerSec = ref(0n);
const snapshotMs = ref(0);
const nowMs = ref(Date.now());
const chainNowSecSnapshot = ref(0n);

const ZERO_ADDR = "0x0000000000000000000000000000000000000000";

async function syncEventsToBackend(payloads) {
  if (!payloads?.length) return;
  const results = await Promise.allSettled(payloads.map((p) => syncEvent(p)));
  const rejected = results.filter((r) => r.status === "rejected");
  if (rejected.length) {
    // 不影响链上交易，但至少让开发者能看到失败原因
    console.warn("[syncEventsToBackend] failed:", rejected[0]?.reason);
  }
}

function extractMineManagerEvents(mineManager, receipt) {
  const events = [];
  if (!mineManager || !receipt?.logs) return events;

  const mmAddr = String(mineManager.target || "").toLowerCase();
  for (const log of receipt.logs) {
    try {
      if (mmAddr && String(log.address || "").toLowerCase() !== mmAddr) continue;
      const parsed = mineManager.interface.parseLog(log);
      events.push({ name: parsed.name, args: parsed.args });
    } catch {
      // ignore non-matching logs
    }
  }
  return events;
}

let timer = null;
let tickTimer = null;
const actionInFlight = ref(false);
// 不缓存合约实例：切换账户后 signer 会变化

let refreshInFlightPromise = null;

function ensureCorrectNetwork() {
  const dep = getDeployment?.();
  const expected = Number(dep?.chainId);
  const current = Number(walletState.chainId);
  if (expected && current && expected !== current) {
    throw new Error(`当前链 #${current} 与部署链 #${expected} 不一致（请在 MetaMask 切换到正确网络）`);
  }
}

async function ensureContractsHaveCode() {
  const provider = walletState.provider;
  if (!provider) return;
  const dep = getDeployment?.();
  const entries = [
    ["GoldToken", dep?.contracts?.GoldToken?.address],
    ["MineNFT", dep?.contracts?.MineNFT?.address],
    ["MineManager", dep?.contracts?.MineManager?.address]
  ];

  for (const [name, addr] of entries) {
    if (!addr) continue;
    const code = await provider.getCode(addr);
    if (!code || code === "0x") {
      throw new Error(`${name} 地址 ${addr} 上无合约代码（可能连错网络/端口，或需要重新部署并更新 deployed.json）`);
    }
  }
}

function pickGasLimit(estimated, minGas) {
  try {
    const est = BigInt(estimated);
    const min = BigInt(minGas);
    // +35% buffer，避免 ganache/metamask 低估导致 out of gas -> -32603
    const buffered = (est * 135n) / 100n;
    return buffered > min ? buffered : min;
  } catch {
    return BigInt(minGas);
  }
}

const stakeLabel = computed(() => {
  try {
    return `${Number(formatEther(mine.value.currentStake)).toFixed(4)} ETH`;
  } catch {
    return "-";
  }
});

const yieldLabel = computed(() => {
  try {
    return `${Number(formatUnits(mine.value.baseYield, 18)).toFixed(6)} GOLD/s`;
  } catch {
    return "-";
  }
});

const difficultyLabel = computed(() => {
  try {
    return `${(Number(formatUnits(mine.value.difficulty, 18)) * 100).toFixed(2)}%`;
  } catch {
    return "-";
  }
});

const pendingDisplay = computed(() => {
  if (!isOwner.value) return 0n;
  if (!snapshotMs.value) return 0n;
  if (ratePerSec.value <= 0n) return 0n;

  const last = BigInt(mine.value.lastUpdateTime || 0n);
  if (last === 0n) return 0n;

  // Ganache 常见“无交易不出块”，block.timestamp 不变。
  // 为了让 UI 能在真实时间上连续增长：把最新区块时间戳作为链上时间锚点，
  // 再用 wall clock（nowMs - snapshotMs）去外推“假想的链上时间推进”。
  const elapsedSec = BigInt(Math.max(0, Math.floor((nowMs.value - snapshotMs.value) / 1000)));
  const approxNow = chainNowSecSnapshot.value + elapsedSec;
  if (approxNow <= last) return 0n;
  return ratePerSec.value * (approxNow - last);
});

const isOwner = computed(() => {
  const owner = mine.value.currentOwner;
  const viewer = walletState.address;
  if (!owner || !viewer) return false;
  return owner.toLowerCase() === viewer.toLowerCase();
});

const canOccupy = computed(() => !isOwner.value);

const pendingLabel = computed(() => {
  if (!isOwner.value) return "仅矿点拥有者可见";
  try {
    return `${Number(formatUnits(pendingDisplay.value, 18)).toFixed(6)} GOLD`;
  } catch {
    return "-";
  }
});

async function refresh() {
  if (refreshInFlightPromise) return refreshInFlightPromise;
  warn.value = "";
  refreshInFlightPromise = (async () => {
    try {
      if (actionInFlight.value) {
        // 避免与 MetaMask/ganache 的估算/发送并发导致 internal-json-rpc-error
        return;
      }
      if (!walletState.signer) {
        warn.value = "请先在右上角连接 MetaMask";
        return;
      }
      if (!hasDeployment()) {
        warn.value = "还未部署合约：请先运行 contracts/scripts/deploy.js";
        return;
      }

      // 链不一致时提前提示，避免后续各种 eth_call/estimateGas 变成 -32603
      try {
        const dep = getDeployment();
        const expected = Number(dep?.chainId);
        const current = Number(walletState.chainId);
        if (expected && current && expected !== current) {
          warn.value = `当前链 #${current} 与部署链 #${expected} 不一致（请在 MetaMask 切换到正确网络）`;
          return;
        }
      } catch {
        // ignore
      }

      const { mineManager, gold } = getContracts();

      mine.value = await mineManager.mines(mineId);
      requiredStakeWei.value = await mineManager.requiredStake(mineId);

      const owner = mine.value.currentOwner;
      const viewer = walletState.address;
      const viewerIsOwner = !!owner && !!viewer && owner.toLowerCase() === viewer.toLowerCase();

      if (viewerIsOwner) {
        const provider = walletState.provider;
        if (!provider) {
          warn.value = "请先在右上角连接 MetaMask";
          return;
        }

        const [factor, blk] = await Promise.all([
          gold.globalYieldFactor(),
          provider.getBlock("latest")
        ]);

        // ratePerSec = baseYield * globalYieldFactor / 1e18
        ratePerSec.value = (mine.value.baseYield * factor) / 1000000000000000000n;

        const latestTs = BigInt(blk?.timestamp ?? 0);
        chainNowSecSnapshot.value = latestTs;

        // 关键：用 localStorage 记住“同一个 lastUpdateTime + 同一个 latestTs”的首次观测 wall clock，
        // 让用户离开页面再回来时，待领取不会从 0 重新开始。
        const lastUpdate = BigInt(mine.value.lastUpdateTime || 0n);
        const key = `omc.minePendingAnchor.${walletState.chainId ?? 0}.${mineId}.${lastUpdate.toString()}.${latestTs.toString()}`;

        let anchorWallMs = 0;
        try {
          const raw = window.localStorage.getItem(key);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (typeof parsed?.wallMs === "number") anchorWallMs = parsed.wallMs;
          }
          if (!anchorWallMs) {
            anchorWallMs = Date.now();
            window.localStorage.setItem(key, JSON.stringify({ wallMs: anchorWallMs }));
          }
        } catch {
          // localStorage 不可用时退化为本次进入页面的时间
          anchorWallMs = Date.now();
        }

        snapshotMs.value = anchorWallMs;
        nowMs.value = Date.now();
      } else {
        // 非拥有者不展示/不推导待领取
        snapshotMs.value = 0;
        nowMs.value = Date.now();
        ratePerSec.value = 0n;
        chainNowSecSnapshot.value = 0n;
      }
    } catch (e) {
      warn.value = formatWeb3Error(e);
    }
  })();

  try {
    return await refreshInFlightPromise;
  } finally {
    refreshInFlightPromise = null;
  }
}

async function occupy(valueWei) {
  actionInFlight.value = true;
  walletState.txBusy = true;
  try {
    if (refreshInFlightPromise) {
      try { await refreshInFlightPromise; } catch { /* ignore */ }
    }
    if (!walletState.signer) await connectWallet();
    if (!hasDeployment()) throw new Error("还未部署合约：请先运行 contracts/scripts/deploy.js");

    ensureCorrectNetwork();
    await ensureContractsHaveCode();

    const { mineManager } = getContracts();

    // 预检查：拿到明确 revert 原因（例如 StakeTooLow）
    try {
      await mineManager.occupyMine.staticCall(mineId, { value: valueWei });
    } catch (e) {
      // 若是明确的合约回退（CALL_EXCEPTION），直接抛出
      if (e?.code === "CALL_EXCEPTION") throw e;
      // ethers v6 / MetaMask: could not coalesce error 需要直接抛出便于定位
      if (e?.code === "UNKNOWN_ERROR" || String(e?.message || "").includes("could not coalesce error")) throw e;
      // Ganache/MetaMask 偶发 internal-json-rpc-error：其余情况不阻断发送交易
    }

    const prevOwner = mine.value.currentOwner;
    const hadPrevOwner = !!prevOwner && String(prevOwner).toLowerCase() !== ZERO_ADDR;

    let contestedRewardWei = 0n;
    if (hadPrevOwner) {
      try {
        // 争夺会先给 prevOwner 结算并铸造奖励；这里用 view 函数预估本次 reward
        contestedRewardWei = BigInt(await mineManager.pendingReward(mineId));
      } catch {
        contestedRewardWei = 0n;
      }
    }

    let gasLimit = 450000n;
    try {
      const est = await mineManager.occupyMine.estimateGas(mineId, { value: valueWei });
      gasLimit = pickGasLimit(est, 450000n);
    } catch {
      // fallback to conservative gasLimit
    }

    const tx = await mineManager.occupyMine(mineId, { value: valueWei, gasLimit });
    const receipt = await tx.wait();

    try {
      const txHash = receipt?.hash || receipt?.transactionHash || tx?.hash;
      const mmEvents = extractMineManagerEvents(mineManager, receipt);
      const payloads = [];

      for (const ev of mmEvents) {
        if (ev.name === "MineOccupied") {
          const owner = String(ev.args?.owner || walletState.address || "");
          const stake = ev.args?.stake ?? valueWei;
          payloads.push({
            tx_hash: txHash,
            event_type: "MineOccupied",
            mine_id: mineId,
            actor: owner,
            owner,
            amount_wei: stake != null ? stake.toString() : null
          });
        }

        if (ev.name === "MineContested") {
          const prev = String(ev.args?.prevOwner || prevOwner || "");
          const next = String(ev.args?.newOwner || walletState.address || "");
          const newStake = ev.args?.newStake ?? valueWei;
          payloads.push({
            tx_hash: txHash,
            event_type: "MineContested",
            mine_id: mineId,
            actor: prev,
            owner: next,
            amount_wei: newStake != null ? newStake.toString() : null
          });

          // 单独记录争夺时给 prevOwner 铸造的收益，用于排行榜/收益统计
          if (contestedRewardWei > 0n && prev && String(prev).toLowerCase() !== ZERO_ADDR) {
            payloads.push({
              tx_hash: txHash,
              event_type: "MineContestedReward",
              mine_id: mineId,
              actor: next,
              owner: prev,
              amount_wei: contestedRewardWei.toString()
            });
          }
        }
      }

      await syncEventsToBackend(payloads);
    } catch {
      // 同步失败不影响链上交易；前端稍后仍可继续游戏
    }

    const viewer = walletState.address;
    const prev = prevOwner ? String(prevOwner).toLowerCase() : "";
    const me = viewer ? String(viewer).toLowerCase() : "";
    const wasOwnedByOther = !!prev && prev !== "0x0000000000000000000000000000000000000000" && !!me && prev !== me;

    emitFx({
      type: wasOwnedByOther ? "capture-success" : "occupy-success",
      mineId,
      intensity: wasOwnedByOther ? 1.25 : 1.0
    });
  } finally {
    actionInFlight.value = false;
    walletState.txBusy = false;
    await refresh();
  }
}

async function claim() {
  actionInFlight.value = true;
  walletState.txBusy = true;
  try {
    if (refreshInFlightPromise) {
      try { await refreshInFlightPromise; } catch { /* ignore */ }
    }
    if (!isOwner.value) throw new Error("仅矿点拥有者可领取");
    if (!walletState.signer) await connectWallet();
    if (!hasDeployment()) throw new Error("还未部署合约：请先运行 contracts/scripts/deploy.js");

    ensureCorrectNetwork();
    await ensureContractsHaveCode();

    const { mineManager } = getContracts();

    try {
      await mineManager.claim.staticCall(mineId);
    } catch (e) {
      if (e?.code === "CALL_EXCEPTION") throw e;
      if (e?.code === "UNKNOWN_ERROR" || String(e?.message || "").includes("could not coalesce error")) throw e;
    }

    let gasLimit = 200000n;
    try {
      const est = await mineManager.claim.estimateGas(mineId);
      gasLimit = pickGasLimit(est, 200000n);
    } catch {
      // fallback
    }

    const tx = await mineManager.claim(mineId, { gasLimit });
    const receipt = await tx.wait();

    try {
      const txHash = receipt?.hash || receipt?.transactionHash || tx?.hash;
      const mmEvents = extractMineManagerEvents(mineManager, receipt);
      const payloads = [];
      for (const ev of mmEvents) {
        if (ev.name === "Claimed") {
          const owner = String(ev.args?.owner || walletState.address || "");
          const amount = ev.args?.amount ?? 0n;
          payloads.push({
            tx_hash: txHash,
            event_type: "Claimed",
            mine_id: mineId,
            actor: owner,
            owner,
            amount_wei: amount != null ? amount.toString() : null
          });
        }
      }
      await syncEventsToBackend(payloads);
    } catch {
      // ignore
    }

    emitFx({ type: "claim-success", mineId, intensity: 0.85 });
  } finally {
    actionInFlight.value = false;
    walletState.txBusy = false;
    await refresh();
  }
}

async function withdraw() {
  actionInFlight.value = true;
  walletState.txBusy = true;
  try {
    if (refreshInFlightPromise) {
      try { await refreshInFlightPromise; } catch { /* ignore */ }
    }
    if (!isOwner.value) throw new Error("仅矿点拥有者可撤出");
    if (!walletState.signer) await connectWallet();
    if (!hasDeployment()) throw new Error("还未部署合约：请先运行 contracts/scripts/deploy.js");

    ensureCorrectNetwork();
    await ensureContractsHaveCode();

    const { mineManager } = getContracts();

    try {
      await mineManager.withdraw.staticCall(mineId);
    } catch (e) {
      if (e?.code === "CALL_EXCEPTION") throw e;
      if (e?.code === "UNKNOWN_ERROR" || String(e?.message || "").includes("could not coalesce error")) throw e;
    }

    let gasLimit = 300000n;
    try {
      const est = await mineManager.withdraw.estimateGas(mineId);
      gasLimit = pickGasLimit(est, 300000n);
    } catch {
      // fallback
    }

    const tx = await mineManager.withdraw(mineId, { gasLimit });
    const receipt = await tx.wait();

    try {
      const txHash = receipt?.hash || receipt?.transactionHash || tx?.hash;
      const mmEvents = extractMineManagerEvents(mineManager, receipt);
      const payloads = [];
      for (const ev of mmEvents) {
        if (ev.name === "Withdrawn") {
          const owner = String(ev.args?.owner || walletState.address || "");
          const rewardMinted = ev.args?.rewardMinted ?? 0n;
          payloads.push({
            tx_hash: txHash,
            event_type: "Withdrawn",
            mine_id: mineId,
            actor: owner,
            owner,
            amount_wei: rewardMinted != null ? rewardMinted.toString() : null
          });
        }
      }
      await syncEventsToBackend(payloads);
    } catch {
      // ignore
    }
  } finally {
    actionInFlight.value = false;
    walletState.txBusy = false;
    await refresh();
  }
}

onMounted(async () => {
  await refresh();
  // 本地 UI tick：每秒推动 pendingDisplay
  tickTimer = setInterval(() => {
    nowMs.value = Date.now();
  }, 1000);

  // 低频链上刷新（争夺/claim/withdraw 后也会 refresh）
  timer = setInterval(() => {
    refresh();
  }, 15000);
});

watch(
  () => walletState.address,
  () => {
    // 切换账户后刷新显示（requiredStake/pending/owner）
    refresh();
  }
);

onUnmounted(() => {
  if (timer) clearInterval(timer);
  timer = null;
  if (tickTimer) clearInterval(tickTimer);
  tickTimer = null;
});
</script>

<style scoped>
.grid {
  display: grid;
  grid-template-columns: 1.2fr 0.8fr;
  gap: 14px;
}

@media (max-width: 900px) {
  .grid { grid-template-columns: 1fr; }
}

.box { padding: 14px; }
.top { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.h { font-weight: 800; }
.stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin-top: 12px;
}

.stat {
  padding: 10px;
  border-radius: 12px;
  background: rgba(255,255,255,0.78);
  border: 2px solid rgba(31,27,46,0.9);
  box-shadow: 0 6px 0 rgba(31, 27, 46, 0.18);
}

.v { font-weight: 700; margin-top: 4px; }
</style>
