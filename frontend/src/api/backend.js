function getBaseUrl() {
  const raw = import.meta?.env?.VITE_BACKEND_URL;
  return (raw && String(raw).trim()) || "http://127.0.0.1:8000";
}

function buildUrl(path, params) {
  const base = getBaseUrl().replace(/\/$/, "");
  const p = path.startsWith("/") ? path : `/${path}`;
  const url = new URL(base + p);
  if (params && typeof params === "object") {
    for (const [k, v] of Object.entries(params)) {
      if (v === undefined || v === null || v === "") continue;
      url.searchParams.set(k, String(v));
    }
  }
  return url.toString();
}

async function apiGet(path, params) {
  const url = buildUrl(path, params);
  const res = await fetch(url, {
    method: "GET",
    headers: { Accept: "application/json" }
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`HTTP ${res.status}: ${text || res.statusText}`);
  }
  return res.json();
}

async function apiPost(path, body) {
  const url = buildUrl(path);
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body ?? {})
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`HTTP ${res.status}: ${text || res.statusText}`);
  }
  return res.json();
}

export function getLeaderboard() {
  return apiGet("/leaderboard");
}

export function getMinesHistory({ mineId, limit } = {}) {
  return apiGet("/mines/history", { mine_id: mineId, limit });
}

export function syncEvent(payload) {
  return apiPost("/sync/event", payload);
}

export function getPlayerStats(address, { hours = 24, limit = 50 } = {}) {
  return apiGet(`/players/${address}/stats`, { hours, limit });
}
