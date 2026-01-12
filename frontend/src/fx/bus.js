const FX_EVENT = "omc:fx";

let lastOrigin = null;

/**
 * Record last user interaction origin for FX spawn.
 * @param {{x?: number, y?: number}} origin
 */
export function setFxOrigin(origin) {
  if (!origin) return;
  const x = Number(origin.x);
  const y = Number(origin.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  lastOrigin = { x, y, ts: Date.now() };
}

export function getFxOrigin() {
  return lastOrigin;
}

/**
 * @param {{type: string, message?: string, mineId?: number, intensity?: number, x?: number, y?: number}} detail
 */
export function emitFx(detail) {
  if (typeof window === "undefined") return;
  const payload = { ...(detail || {}) };
  if ((payload.x == null || payload.y == null) && lastOrigin) {
    payload.x = lastOrigin.x;
    payload.y = lastOrigin.y;
  }
  window.dispatchEvent(new CustomEvent(FX_EVENT, { detail: payload }));
}

/**
 * @param {(detail: any) => void} handler
 * @returns {() => void}
 */
export function onFx(handler) {
  if (typeof window === "undefined") return () => {};
  const wrapped = (e) => handler(e.detail);
  window.addEventListener(FX_EVENT, wrapped);
  return () => window.removeEventListener(FX_EVENT, wrapped);
}
