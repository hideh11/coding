// Toss Open API v1. Use the existing GET transport and its unwrapped result.
function tossDate156(value) {
  return typeof value === "string" && /^\d{4}-\d\d-\d\d$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}

function tossTime156(value) {
  if (typeof value !== "string" ||
      !/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,9})?)?(?:Z|[+-]\d\d:\d\d)$/.test(value) ||
      !tossDate156(value.slice(0, 10))) return NaN;
  return Date.parse(value);
}

async function tossRead156(params, get) {
  const symbol = Yu(params.instrument);
  const us = params.instrument.kind === "stock-us";
  const {interval, count = 200, before} = params;
  const upper = before == null ? Infinity : tossTime156(before);
  if (params.chart156 !== true || !["1m", "1d"].includes(interval) ||
      !Number.isInteger(count) || count < 1 || count > 200 || Number.isNaN(upper)) {
    throw new Error("토스증권 주식 차트 조회 조건이 잘못되었습니다.");
  }
  const query = {symbol, interval, count: String(count), adjusted: "true"};
  // Keep the original offset. The GET transport applies URLSearchParams once.
  if (before != null) query.before = before;
  const result = await get("/api/v1/candles", query);
  const rowsByTime = new Map();
  for (const bar of pt(result?.candles, "차트")) {
    const stamp = tossTime156(bar?.timestamp);
    if (!Number.isFinite(stamp) || stamp > upper || rowsByTime.has(stamp) ||
        bar.currency !== (us ? "USD" : "KRW") ||
        ![bar.openPrice, bar.highPrice, bar.lowPrice, bar.closePrice, bar.volume].every(value =>
          (typeof value === "string" || typeof value === "number") &&
          /^(?:\d+(?:\.\d+)?|\.\d+)$/.test(String(value)) && Number.isFinite(Number(value)))) continue;
    const row = xw(bar);
    if (row.low <= 0 || row.low > Math.min(row.open, row.close) ||
        row.high < Math.max(row.open, row.close)) continue;
    // A minute timestamp is the exclusive end. The chart layer anchors the start once.
    rowsByTime.set(stamp, row);
  }
  const stamps = Array.from(rowsByTime.keys()).sort((a, b) => a - b);
  const rows = stamps.map(stamp => rowsByTime.get(stamp));
  if (result.candles.length && !rows.length) throw new Error("토스증권 주식 봉 데이터를 확인할 수 없습니다.");
  // before is inclusive. Stop on a repeated cursor even if the offset changed.
  const next = tossTime156(result.nextBefore);
  const nextBefore = next <= stamps[0] && next < upper ? result.nextBefore : null;
  return {rows, nextBefore};
}
