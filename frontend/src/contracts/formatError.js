export function formatWeb3Error(err) {
  if (!err) return "未知错误";

  // ethers v6: shortMessage/info/error
  const candidates = [
    err.shortMessage,
    err.reason,
    // MetaMask / provider 直出
    err?.data?.message,
    err?.data?.originalError?.message,
    err?.data?.originalError?.data?.message,
    // ethers v6 有时把 RPC body/response 放在这些字段
    err?.info?.response,
    err?.info?.body,
    err?.info?.payload,
    // ethers v6: could not coalesce error 通常是顶层 payload/error
    err?.error?.message,
    err?.error?.data?.message,
    err?.error?.data,
    err?.payload,
    err?.info?.error?.message,
    err?.info?.error?.data,
    err?.info?.error?.data?.message,
    err?.error?.message,
    err?.cause?.message,
    err.message
  ].filter(Boolean);

  let msg = candidates[0] || String(err);

  // 追加 code 方便定位
  const code = err.code || err?.info?.error?.code;
  if (code && !String(msg).includes(String(code))) {
    msg = `${msg} (code: ${code})`;
  }

  // 处理常见“聚合错误”场景
  if (String(msg).includes("could not coalesce error")) {
    const parts = [];
    try {
      if (err?.payload) parts.push(`payload: ${JSON.stringify(err.payload)}`);
    } catch {
      // ignore
    }
    try {
      if (err?.error) parts.push(`error: ${JSON.stringify(err.error)}`);
    } catch {
      // ignore
    }
    try {
      if (err?.info?.payload) parts.push(`info.payload: ${JSON.stringify(err.info.payload)}`);
    } catch {
      // ignore
    }

    if (parts.length) {
      msg = `${msg}\nRPC detail: ${parts.join(" | ")}`;
    }
  }

  return msg;
}
