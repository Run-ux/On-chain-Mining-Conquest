<script setup>
import WalletBar from "./components/WalletBar.vue";
import FxLayer from "./components/FxLayer.vue";
</script>

<template>
  <FxLayer />
  <div class="container">
    <div class="row" style="justify-content: space-between; align-items: center; margin-bottom: 14px;">
      <div>
        <div style="font-size: 18px; font-weight: 800;">链上矿点争夺</div>
        <div class="muted" style="font-size: 13px;">Ganache + MetaMask（质押ETH，产出GOLD）</div>
      </div>
      <WalletBar />
    </div>

    <router-view />
  </div>
</template>
