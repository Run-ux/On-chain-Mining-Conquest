<template>
  <div class="fxRoot" aria-hidden="true">
    <canvas ref="canvasEl" class="fxCanvas" />
    <div v-if="toast.show" class="fxToast" :class="toast.kind">
      <div class="fxToastTitle">{{ toast.title }}</div>
      <div v-if="toast.sub" class="fxToastSub">{{ toast.sub }}</div>
    </div>
  </div>
</template>

<script setup>
import { onMounted, onUnmounted, ref } from "vue";
import { onFx } from "../fx/bus";

const canvasEl = ref(null);
const toast = ref({ show: false, title: "", sub: "", kind: "ok" });

let ctx = null;
let raf = 0;
let particles = [];
let stopListen = null;
let hideToastTimer = 0;

function resizeCanvas() {
  const c = canvasEl.value;
  if (!c) return;
  const dpr = Math.max(1, Math.floor(window.devicePixelRatio || 1));
  const w = window.innerWidth;
  const h = window.innerHeight;
  c.width = Math.floor(w * dpr);
  c.height = Math.floor(h * dpr);
  c.style.width = w + "px";
  c.style.height = h + "px";
  ctx = c.getContext("2d");
  if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function starPath(context, x, y, rOuter, rInner, points, rotation) {
  const step = Math.PI / points;
  context.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? rOuter : rInner;
    const a = rotation + i * step;
    context.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  context.closePath();
}

function spawnBurst({ x, y, intensity = 1, palette = ["#ffcc4d", "#6a5cff", "#3de1ff", "#18c37e", "#ff4d6d"] }) {
  const count = Math.floor(70 * intensity);
  for (let i = 0; i < count; i++) {
    const angle = rand(-Math.PI, Math.PI);
    const speed = rand(220, 760) * (0.7 + intensity * 0.4);
    const vx = Math.cos(angle) * speed;
    const vy = Math.sin(angle) * speed - rand(120, 340);

    const isStar = Math.random() < 0.38;
    particles.push({
      x,
      y,
      vx,
      vy,
      g: rand(1100, 1700),
      rot: rand(0, Math.PI * 2),
      rotV: rand(-8, 8),
      size: isStar ? rand(6, 12) : rand(4, 10),
      life: rand(0.75, 1.25),
      age: 0,
      color: palette[Math.floor(Math.random() * palette.length)],
      kind: isStar ? "star" : "dot"
    });
  }
}

function draw(dt) {
  if (!ctx) return;
  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

  const next = [];
  for (const p of particles) {
    p.age += dt;
    if (p.age >= p.life) continue;

    p.vy += p.g * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.rotV * dt;

    const t = p.age / p.life;
    const alpha = Math.max(0, 1 - t);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;

    if (p.kind === "star") {
      starPath(ctx, p.x, p.y, p.size, p.size * 0.45, 5, p.rot);
      ctx.fill();
      ctx.globalAlpha = alpha * 0.35;
      ctx.strokeStyle = "rgba(31,27,46,0.9)";
      ctx.lineWidth = 2;
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = alpha * 0.25;
      ctx.strokeStyle = "rgba(31,27,46,0.9)";
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.restore();
    next.push(p);
  }
  particles = next;
}

let lastTs = 0;
function loop(ts) {
  const t = ts / 1000;
  const dt = Math.min(0.033, Math.max(0.001, t - lastTs || 0.016));
  lastTs = t;
  draw(dt);
  if (particles.length > 0) {
    raf = requestAnimationFrame(loop);
  } else {
    raf = 0;
    lastTs = 0;
    if (ctx) ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  }
}

function play(detail) {
  const x = typeof detail?.x === "number" ? detail.x : window.innerWidth * 0.5;
  const y = typeof detail?.y === "number" ? detail.y : window.innerHeight * 0.35;

  const type = String(detail?.type || "");
  const mineId = typeof detail?.mineId === "number" ? detail.mineId : null;

  const intensity = Math.max(0.6, Math.min(1.6, Number(detail?.intensity ?? 1)));

  let title = detail?.message || "成功！";
  let sub = mineId != null ? `矿点 #${mineId}` : "";
  let kind = "ok";
  let palette = ["#ffcc4d", "#6a5cff", "#3de1ff", "#18c37e", "#ff4d6d"];

  if (type === "occupy-success" || type === "capture-success") {
    title = detail?.message || (type === "capture-success" ? "争夺成功！" : "占领成功！");
    kind = "ok";
    palette = ["#ffcc4d", "#6a5cff", "#3de1ff", "#18c37e", "#ffffff"];
  }
  if (type === "claim-success") {
    title = detail?.message || "领取成功！";
    kind = "ok";
    palette = ["#ffcc4d", "#ffde7a", "#ffffff", "#3de1ff"];
  }

  toast.value = { show: true, title, sub, kind };
  if (hideToastTimer) window.clearTimeout(hideToastTimer);
  hideToastTimer = window.setTimeout(() => {
    toast.value = { show: false, title: "", sub: "", kind: "ok" };
  }, 1200);

  spawnBurst({ x, y, intensity, palette });
  spawnBurst({ x: x + rand(-120, 120), y: y + rand(-80, 80), intensity: intensity * 0.8, palette });

  if (!raf) {
    raf = requestAnimationFrame(loop);
  }
}

onMounted(() => {
  resizeCanvas();
  window.addEventListener("resize", resizeCanvas);
  stopListen = onFx((detail) => play(detail));
});

onUnmounted(() => {
  if (stopListen) stopListen();
  stopListen = null;
  window.removeEventListener("resize", resizeCanvas);
  if (raf) cancelAnimationFrame(raf);
  raf = 0;
  particles = [];
  if (hideToastTimer) window.clearTimeout(hideToastTimer);
  hideToastTimer = 0;
});
</script>

<style scoped>
.fxRoot {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 9999;
}

.fxCanvas {
  position: absolute;
  inset: 0;
}

.fxToast {
  position: absolute;
  left: 50%;
  top: 18px;
  transform: translateX(-50%);
  background: rgba(255,255,255,0.92);
  border: 2px solid rgba(31,27,46,0.9);
  border-radius: 999px;
  padding: 10px 16px;
  box-shadow: 0 10px 0 rgba(31,27,46,0.22);
  color: rgba(31,27,46,1);
  min-width: 220px;
  text-align: center;
  animation: toastPop 260ms ease both;
}

.fxToastTitle { font-weight: 900; letter-spacing: 0.2px; }
.fxToastSub { font-size: 12px; opacity: 0.75; margin-top: 2px; }

@keyframes toastPop {
  from { opacity: 0; transform: translateX(-50%) translateY(-8px) scale(0.96); }
  to { opacity: 1; transform: translateX(-50%) translateY(0) scale(1); }
}

@media (prefers-reduced-motion: reduce) {
  .fxToast { animation: none; }
}
</style>
