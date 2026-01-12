// 由 contracts/scripts/deploy.js 生成：src/contracts/deployed.json
// 如果未部署，前端会提示先部署。

export async function loadDeployed() {
  try {
    const mod = await import("./deployed.json", { assert: { type: "json" } });
    return mod.default;
  } catch {
    return null;
  }
}
