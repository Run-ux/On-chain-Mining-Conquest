<script setup>
import { computed } from "vue";
import { setFxOrigin } from "../fx/bus";

const props = defineProps({
  mines: { type: Array, required: true }
});

const mineById = computed(() => {
  const m = new Map();
  for (const row of props.mines) m.set(row.id, row);
  return m;
});

function shortAddr(addr) {
  if (!addr || addr === "0x0000000000000000000000000000000000000000") return "空闲";
  return addr.slice(0, 6) + "…" + addr.slice(-4);
}

function onMineClick(evt) {
  const x = evt?.clientX;
  const y = evt?.clientY;
  if (typeof x === "number" && typeof y === "number") setFxOrigin({ x, y });
}
</script>

<template>
  <div class="mapGrid">
    <router-link
      v-for="i in 16"
      :key="i"
      class="tile"
      :class="
        !mineById.get(i - 1)?.owner || mineById.get(i - 1)?.owner === '0x0000000000000000000000000000000000000000'
          ? 'idle'
          : 'occupied'
      "
      :to="`/mine/${i - 1}`"
      @click="onMineClick"
    >
      <div class="tileTop">
        <div style="font-weight: 800;">矿点 #{{ i - 1 }}</div>
        <div class="muted" style="font-size: 12px;">质押 {{ mineById.get(i - 1)?.stakeEth ?? "-" }} ETH</div>
      </div>
      <div class="owner">{{ shortAddr(mineById.get(i - 1)?.owner) }}</div>
      <div class="muted" style="font-size: 12px;">需要 {{ mineById.get(i - 1)?.requiredEth ?? "-" }} ETH 才能占领</div>
    </router-link>
  </div>
</template>
