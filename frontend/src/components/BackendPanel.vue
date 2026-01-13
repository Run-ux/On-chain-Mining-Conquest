<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { formatUnits } from "ethers";

import { walletState } from "../contracts/wallet";
import { getLeaderboard, getMinesHistory, getPlayerStats } from "../api/backend";

const leaderboard = ref([]);
const history = ref([]);
const myStats = ref(null);

const showHistoryModal = ref(false);
const showLeaderboardModal = ref(false);
const HISTORY_PREVIEW_COUNT = 3;
const historyPreview = computed(() => (Array.isArray(history.value) ? history.value.slice(0, HISTORY_PREVIEW_COUNT) : []));

const LEADERBOARD_PREVIEW_COUNT = 3;
const leaderboardPreview = computed(() =>
  Array.isArray(leaderboard.value) ? leaderboard.value.slice(0, LEADERBOARD_PREVIEW_COUNT) : []
);

const mineIdFilter = ref("");
const busy = ref(false);
const error = ref("");

const isModalListHover = ref(false);
const canHover = ref(true);
const prevBodyOverflow = ref("");
const prevHtmlOverflow = ref("");

const isAnyModalOpen = computed(() => showHistoryModal.value || showLeaderboardModal.value);
const shouldEnableModalListScroll = computed(() => isAnyModalOpen.value && (!canHover.value || isModalListHover.value));

function setPageScrollLocked(locked) {
  if (typeof document === "undefined") return;
  const body = document.body;
  const html = document.documentElement;
  if (!body || !html) return;

  if (locked) {
    if (body.dataset.scrollLock === "1") return;
    prevBodyOverflow.value = body.style.overflow || "";
    prevHtmlOverflow.value = html.style.overflow || "";
    body.style.overflow = "hidden";
    html.style.overflow = "hidden";
    body.dataset.scrollLock = "1";
  } else {
    if (body.dataset.scrollLock !== "1") return;
    body.style.overflow = prevBodyOverflow.value;
    html.style.overflow = prevHtmlOverflow.value;
    delete body.dataset.scrollLock;
  }
}

function fmtGold(wei) {
  if (wei === undefined || wei === null) return "-";
  try {
    return Number(formatUnits(BigInt(wei), 18)).toFixed(6);
  } catch {
    return "-";
  }
}

function fmtTime(ts) {
  if (!ts) return "-";
  try {
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return "-";
    const pad = (n) => String(n).padStart(2, "0");
    return (
      `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
      `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
    );
  } catch {
    return "-";
  }
}

function fmtAgo(ts) {
  if (!ts) return "";
  const d = new Date(ts);
  const t = d.getTime();
  if (Number.isNaN(t)) return "";
  const deltaSec = Math.floor((Date.now() - t) / 1000);
  if (deltaSec < 0) return "";
  if (deltaSec < 10) return "刚刚";
  if (deltaSec < 60) return `${deltaSec} 秒前`;
  const min = Math.floor(deltaSec / 60);
  if (min < 60) return `${min} 分钟前`;
  const hr = Math.floor(min / 60);
  if (hr < 48) return `${hr} 小时前`;
  const day = Math.floor(hr / 24);
  return `${day} 天前`;
}

function eventTagClass(eventType) {
  const t = String(eventType || "").trim();
  if (!t) return "";
  if (t === "Claimed") return "tag-claimed";
  if (t === "Withdrawn") return "tag-withdrawn";
  if (t === "MineOccupied") return "tag-occupied";
  if (t === "MineContested") return "tag-contested";
  if (t === "MineContestedReward") return "tag-reward";
  return "tag-default";
}

const connectedAddress = computed(() => walletState.address || "");

async function refreshAll() {
  busy.value = true;
  error.value = "";
  try {
    const [lb, hist] = await Promise.all([
      getLeaderboard(),
      getMinesHistory({ mineId: mineIdFilter.value || undefined, limit: 50 })
    ]);
    leaderboard.value = Array.isArray(lb) ? lb : [];
    history.value = Array.isArray(hist) ? hist : [];

    if (connectedAddress.value) {
      myStats.value = await getPlayerStats(connectedAddress.value, { hours: 24, limit: 30 });
    } else {
      myStats.value = null;
    }
  } catch (e) {
    error.value = e?.message || String(e);
  } finally {
    busy.value = false;
  }
}

watch(
  () => connectedAddress.value,
  () => {
    refreshAll();
  }
);

watch(
  () => [isAnyModalOpen.value, shouldEnableModalListScroll.value],
  () => {
    setPageScrollLocked(shouldEnableModalListScroll.value);
    if (!isAnyModalOpen.value) isModalListHover.value = false;
  }
);

onMounted(refreshAll);

onMounted(() => {
  try {
    canHover.value = window?.matchMedia?.("(hover: hover)")?.matches ?? true;
  } catch {
    canHover.value = true;
  }
});

onBeforeUnmount(() => {
  setPageScrollLocked(false);
});
</script>

<template>
  <div>
    <div class="row" style="justify-content: space-between; align-items: center; margin-top: 12px;">
      <h3 class="cardTitle" style="margin: 0;">后端数据</h3>
      <button class="btn" :disabled="busy" @click="refreshAll">{{ busy ? "刷新中…" : "刷新" }}</button>
    </div>

    <div v-if="error" class="muted" style="margin-top: 8px; white-space: pre-wrap;">{{ error }}</div>

    <div class="kv" style="margin-top: 10px;">
      <div class="muted">筛选矿点 ID</div>
      <input v-model="mineIdFilter" class="input" placeholder="留空=全部" style="width: 140px;" />
    </div>

    <div class="section">
      <div class="sectionTitle">我的收益统计（来自后端聚合）</div>
      <div v-if="!connectedAddress" class="muted">未连接钱包</div>
      <div v-else-if="!myStats" class="muted">加载中…</div>
      <div v-else class="kv">
        <div class="muted">累计铸造</div>
        <div style="font-weight: 800;">{{ fmtGold(myStats.total_minted) }} GOLD</div>
        <div class="muted">近 {{ myStats.hours }} 小时</div>
        <div style="font-weight: 800;">{{ fmtGold(myStats.minted_recent) }} GOLD</div>
      </div>
    </div>

    <div class="section">
      <div class="sectionHeaderRow">
        <div class="sectionTitle">排行榜（默认展示前 3）</div>
        <button
          v-if="leaderboard.length"
          class="btn btnSmall"
          type="button"
          @click="showLeaderboardModal = true"
        >
          查看全部（{{ leaderboard.length }}）
        </button>
      </div>

      <div v-if="!leaderboard.length" class="muted">暂无数据（需要前端把事件同步到后端）</div>
      <div v-else class="list">
        <div v-for="(r, idx) in leaderboardPreview" :key="r.address" class="listRow">
          <div class="muted" style="width: 22px;">{{ idx + 1 }}</div>
          <div class="owner" style="flex: 1; min-width: 0;">
            <div class="lbAddrValue" :title="r.address || ''">{{ r.address || "-" }}</div>
          </div>
          <div style="font-weight: 800;">{{ fmtGold(r.total_minted) }}</div>
        </div>
      </div>
    </div>

    <div class="section">
      <div class="sectionHeaderRow">
        <div class="sectionTitle">历史占领/收益记录（默认展示最近 3 条）</div>
        <button
          v-if="history.length > HISTORY_PREVIEW_COUNT"
          class="btn btnSmall"
          type="button"
          @click="showHistoryModal = true"
        >
          查看全部（{{ history.length }}）
        </button>
      </div>

      <div v-if="!history.length" class="muted">暂无记录</div>
      <div v-else class="list">
        <div v-for="e in historyPreview" :key="e.id" class="listRow historyRow">
          <div class="mineBadge">#{{ e.mine_id }}</div>

          <div class="head">
            <div class="titleLine">
              <span class="eventTag" :class="eventTagClass(e.event_type)">{{ e.event_type }}</span>
              <span class="timeText">{{ fmtTime(e.created_at) }}</span>
              <span v-if="fmtAgo(e.created_at)" class="agoText">（{{ fmtAgo(e.created_at) }}）</span>
            </div>
          </div>

          <div class="right amountCell">
            <div class="amountText" v-if="e.amount_wei != null">{{ fmtGold(e.amount_wei) }}</div>
            <div class="amountText" v-else>-</div>
          </div>

          <div class="metaLine">
            <div class="addrBlock">
              <div class="addrHeader">
                <span class="addrLabel">actor</span>
                <span class="addrValue" :title="e.actor || ''">{{ e.actor || "-" }}</span>
              </div>
            </div>

            <div class="addrBlock">
              <div class="addrHeader">
                <span class="addrLabel">owner</span>
                <span class="addrValue" :title="e.owner || ''">{{ e.owner || "-" }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 全量历史记录弹窗 -->
    <div v-if="showHistoryModal" class="modalOverlay" @click.self="showHistoryModal = false">
      <div class="modalCard">
        <div class="modalHeader">
          <div class="modalTitle">历史记录（最近 50 条）</div>
          <button class="btn btnSmall" type="button" @click="showHistoryModal = false">关闭</button>
        </div>
        <div
          class="modalBody"
          :class="{ scrollEnabled: shouldEnableModalListScroll }"
          @mouseenter="isModalListHover = true"
          @mouseleave="isModalListHover = false"
        >
          <div v-if="!history.length" class="muted">暂无记录</div>
          <div v-else class="list">
            <div v-for="e in history" :key="e.id" class="listRow historyRow">
              <div class="mineBadge">#{{ e.mine_id }}</div>

              <div class="head">
                <div class="titleLine">
                  <span class="eventTag" :class="eventTagClass(e.event_type)">{{ e.event_type }}</span>
                  <span class="timeText">{{ fmtTime(e.created_at) }}</span>
                  <span v-if="fmtAgo(e.created_at)" class="agoText">（{{ fmtAgo(e.created_at) }}）</span>
                </div>
              </div>

              <div class="right amountCell">
                <div class="amountText" v-if="e.amount_wei != null">{{ fmtGold(e.amount_wei) }}</div>
                <div class="amountText" v-else>-</div>
              </div>

              <div class="metaLine">
                <div class="addrBlock">
                  <div class="addrHeader">
                    <span class="addrLabel">actor</span>
                    <span class="addrValue" :title="e.actor || ''">{{ e.actor || "-" }}</span>
                  </div>
                </div>

                <div class="addrBlock">
                  <div class="addrHeader">
                    <span class="addrLabel">owner</span>
                    <span class="addrValue" :title="e.owner || ''">{{ e.owner || "-" }}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 全量排行榜弹窗 -->
    <div v-if="showLeaderboardModal" class="modalOverlay" @click.self="showLeaderboardModal = false">
      <div class="modalCard">
        <div class="modalHeader">
          <div class="modalTitle">排行榜（最多 50 条）</div>
          <button class="btn btnSmall" type="button" @click="showLeaderboardModal = false">关闭</button>
        </div>
        <div
          class="modalBody"
          :class="{ scrollEnabled: shouldEnableModalListScroll }"
          @mouseenter="isModalListHover = true"
          @mouseleave="isModalListHover = false"
        >
          <div v-if="!leaderboard.length" class="muted">暂无数据</div>
          <div v-else class="list">
            <div v-for="(r, idx) in leaderboard" :key="r.address" class="listRow">
              <div class="muted" style="width: 22px;">{{ idx + 1 }}</div>
              <div class="owner" style="flex: 1; min-width: 0;">
                <div class="lbAddrValue" :title="r.address || ''">{{ r.address || "-" }}</div>
              </div>
              <div style="font-weight: 800;">{{ fmtGold(r.total_minted) }}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.section { margin-top: 12px; }
.sectionTitle {
  font-size: 12px;
  font-weight: 800;
  opacity: 0.9;
  margin-bottom: 6px;
}

.sectionHeaderRow {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
}

.btnSmall {
  padding: 6px 10px;
  border-radius: 10px;
  font-size: 12px;
}
.list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
  align-items: center;
}
.listRow {
  display: flex;
  gap: 8px;
  padding: 8px;
  border-radius: 12px;
  background: rgba(255,255,255,0.72);
  border: 2px solid rgba(31,27,46,0.7);
  width: min(920px, 100%);
}

/* 历史记录：头部三列（矿点/内容/金额），地址区独占下一行并跨整卡宽度 */
.historyRow {
  display: grid;
  grid-template-columns: 64px minmax(0, 1fr) 110px;
  grid-template-areas:
    "badge head amount"
    "meta  meta meta";
  column-gap: 8px;
  row-gap: 6px;
  align-items: start;
}

.mineBadge {
  width: 64px;
  flex: 0 0 64px;
  font-weight: 900;
  color: #1f1b2e;
  background: rgba(31,27,46,0.07);
  border: 1px solid rgba(31,27,46,0.25);
  border-radius: 10px;
  text-align: center;
  padding: 6px 0;
}

.historyRow .mineBadge {
  grid-area: badge;
}

.head {
  grid-area: head;
  min-width: 0;
}

.amountCell {
  grid-area: amount;
  justify-self: end;
}

.historyRow .right {
  width: auto;
  flex: none;
}


.historyRow .metaLine {
  grid-area: meta;
  width: 100%;
  min-width: 0;
}

.titleLine {
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
  min-width: 0;
}

.eventTag {
  display: inline-block;
  font-weight: 900;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(31,27,46,0.1);
  border: 1px solid rgba(31,27,46,0.25);
  color: #1f1b2e;
  max-width: 100%;
  white-space: normal;
  overflow: visible;
  text-overflow: clip;
  line-height: 1.2;
  overflow-wrap: anywhere;
}

.eventTag.tag-default {
  background: rgba(31, 27, 46, 0.10);
  border-color: rgba(31, 27, 46, 0.25);
  color: #1f1b2e;
}

.eventTag.tag-claimed {
  background: rgba(46, 204, 113, 0.16);
  border-color: rgba(46, 204, 113, 0.40);
  color: #0f5132;
}

.eventTag.tag-withdrawn {
  background: rgba(52, 152, 219, 0.16);
  border-color: rgba(52, 152, 219, 0.40);
  color: #0b3d63;
}

.eventTag.tag-occupied {
  background: rgba(155, 89, 182, 0.16);
  border-color: rgba(155, 89, 182, 0.40);
  color: #3c1f4b;
}

.eventTag.tag-contested {
  background: rgba(230, 126, 34, 0.16);
  border-color: rgba(230, 126, 34, 0.42);
  color: #5a2f08;
}

.eventTag.tag-reward {
  background: rgba(241, 196, 15, 0.18);
  border-color: rgba(241, 196, 15, 0.50);
  color: #5c4a00;
}

.timeText {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
  font-size: 12px;
  opacity: 0.75;
}

.agoText {
  font-size: 12px;
  opacity: 0.65;
}

.metaLine {
  margin-top: 6px;
  font-size: 12px;
  opacity: 0.8;
}

.addrBlock {
  margin-top: 6px;
}

.addrHeader {
  display: flex;
  align-items: baseline;
  gap: 10px;
}

.addrLabel {
  flex: 0 0 auto;
  opacity: 0.75;
}


.addrValue {
  flex: 1;
  min-width: 0;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
  line-height: 1.3;
  opacity: 0.95;
  word-break: normal;
  overflow-wrap: anywhere;
}

.lbAddrValue {
  display: block;
  max-width: 100%;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
  line-height: 1.3;
  overflow-wrap: anywhere;
  word-break: normal;
}

.right {
  width: 110px;
  flex: 0 0 110px;
  text-align: right;
}

.amountText {
  font-weight: 900;
  color: #1f1b2e;
}

.modalOverlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.45);
  z-index: 999;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 14px;
}

.modalCard {
  width: min(980px, 96vw);
  max-height: 90vh;
  background: rgba(255, 255, 255, 0.96);
  border: 2px solid rgba(31, 27, 46, 0.7);
  border-radius: 16px;
  box-shadow: 0 18px 60px rgba(0,0,0,0.25);
  overflow: hidden;
}

.modalHeader {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 12px;
  border-bottom: 1px solid rgba(31, 27, 46, 0.18);
}

.modalTitle {
  font-weight: 900;
  color: #1f1b2e;
}

.modalBody {
  padding: 12px;
  max-height: calc(90vh - 54px);
  overflow-y: hidden;
  -webkit-overflow-scrolling: touch;
}

.modalBody.scrollEnabled {
  overflow-y: auto;
  overscroll-behavior: contain;
}
.input {
  padding: 8px 10px;
  border-radius: 10px;
  border: 2px solid rgba(31,27,46,0.85);
  outline: none;
  background: rgba(255,255,255,0.9);
  color: #1f1b2e;
}
</style>
