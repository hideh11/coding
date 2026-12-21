/* OptionPath public-data adapters. No credentials are persisted. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OptionData = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';
  const ARCHIVE = 'https://api.onclickmedia.com';
  const MARKET = 'https://api.marketdata.app/v1';
  const pending = new Map();
  let sequence = 0;
  const finite = value => value !== null && value !== '' && value !== undefined && Number.isFinite(Number(value));
  const number = value => finite(value) ? Number(value) : null;
  const positive = value => finite(value) && Number(value) > 0 ? Number(value) : null;
  const field = (data, name, index = 0) => Array.isArray(data[name]) ? data[name][index] : data[name];
  const fail = message => { throw new Error(message); };

  function validateDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value))) fail('날짜는 YYYY-MM-DD 형식이어야 합니다.');
    const date = new Date(value + 'T00:00:00Z');
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) fail('존재하지 않는 날짜입니다.');
    return value;
  }

  function normalize(config) {
    const symbol = String(config.symbol || '').trim().toUpperCase();
    if (!/^[A-Z][A-Z0-9.\-]{0,14}$/.test(symbol)) fail('공개 데이터 종목 코드를 확인해 주세요. 예: AAPL, SPY');
    const strike = positive(config.strike);
    if (!strike) fail('행사가는 0보다 커야 합니다.');
    if (!['call', 'put'].includes(config.type)) fail('콜 또는 풋을 선택해 주세요.');
    const expiry = validateDate(config.expiry);
    const now = config.now === undefined ? Date.now() : Number(config.now);
    if (!Number.isFinite(now)) fail('계산 기준 시각을 확인해 주세요.');
    return Object.assign({}, config, { symbol, strike, expiry, now, provider: config.provider === 'onclick' ? 'archive' : config.provider });
  }

  function epochISO(value) {
    const n = positive(value);
    if (!n) return null;
    const date = new Date(n < 1e12 ? n * 1000 : n);
    return Number.isFinite(date.getTime()) ? date.toISOString() : null;
  }

  // EOD data are selected only after the stated session has finished in New York.
  // 17:00 is deliberately later than the ordinary 16:00 close. Half-days remain
  // safe, with a conservative wait. Availability comes from the provider list.
  function completedSessionDate(now) {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', hourCycle: 'h23'
    }).formatToParts(new Date(now));
    const p = Object.fromEntries(parts.map(item => [item.type, item.value]));
    const date = p.year + '-' + p.month + '-' + p.day;
    if (Number(p.hour) >= 17) return date;
    return new Date(Date.parse(date + 'T12:00:00Z') - 86400000).toISOString().slice(0, 10);
  }

  function selectSnapshot(payload, symbol, now, requested) {
    const dates = Array.isArray(payload) ? payload : payload && payload[symbol];
    if (!Array.isArray(dates)) fail('공급자의 옵션 날짜 목록을 해석할 수 없습니다.');
    const cutoff = completedSessionDate(now);
    const available = [...new Set(dates.filter(d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && d <= cutoff))].sort();
    if (requested) {
      validateDate(requested);
      if (requested > cutoff) fail('아직 완료되지 않은 미국 거래일의 EOD 데이터는 사용할 수 없습니다.');
      if (!available.includes(requested)) fail('선택한 날짜에 공개 옵션 데이터가 없습니다.');
      return requested;
    }
    if (!available.length) fail('완료된 거래일의 옵션 데이터가 없습니다.');
    return available[available.length - 1];
  }

  function optionSymbol(symbol, expiry, type, strike) {
    if (!/^[A-Z]{1,6}$/.test(symbol)) fail('이 데이터 공급원에서는 일반 미국 옵션 코드만 자동 생성합니다. 조정·특수 계약은 직접 입력을 이용해 주세요.');
    const scaled = Math.round(strike * 1000);
    if (Math.abs(scaled / 1000 - strike) > 1e-7 || scaled > 99999999) fail('행사가는 소수 셋째 자리까지, 100000 미만으로 입력해 주세요.');
    return symbol + expiry.slice(2).replace(/-/g, '') + (type === 'call' ? 'C' : 'P') + String(scaled).padStart(8, '0');
  }

  root.OptionNativeResponse = function (id, payload) {
    const item = pending.get(String(id));
    if (!item) return;
    pending.delete(String(id));
    clearTimeout(item.timer);
    if (typeof payload === 'string') {
      try { payload = JSON.parse(payload); } catch (_) { item.reject(new Error('네이티브 데이터 응답을 해석할 수 없습니다.')); return; }
    }
    if (payload && payload.ok) item.resolve(payload.data);
    else item.reject(new Error(payload && payload.error || '공개 데이터 요청 실패 (HTTP ' + (payload && payload.status || '?') + ')'));
  };

  async function request(url, token) {
    let parsed;
    try { parsed = new URL(url); } catch (_) { fail('허용되지 않은 데이터 주소입니다.'); }
    const treasury = parsed.protocol === 'https:' && parsed.hostname === 'home.treasury.gov' &&
      parsed.pathname === '/resource-center/data-chart-center/interest-rates/pages/xml' &&
      !parsed.port && !parsed.username && !parsed.password && !parsed.hash &&
      parsed.searchParams.getAll('data').length === 1 && parsed.searchParams.get('data') === 'daily_treasury_yield_curve' &&
      parsed.searchParams.getAll('field_tdr_date_value').length === 1 && /^\d{4}$/.test(parsed.searchParams.get('field_tdr_date_value')) &&
      [...parsed.searchParams.keys()].length === 2;
    if (!treasury && !/^https:\/\/(api\.onclickmedia\.com|api\.marketdata\.app)\//.test(url)) fail('허용되지 않은 데이터 주소입니다.');
    if (treasury) token = '';
    if (root.OptionNative && typeof root.OptionNative.request === 'function') {
      return new Promise((resolve, reject) => {
        const id = String(++sequence);
        const timer = setTimeout(() => { pending.delete(id); reject(new Error('공개 데이터 서버 응답 시간이 초과되었습니다.')); }, 35000);
        pending.set(id, { resolve, reject, timer });
        try { root.OptionNative.request(url, id, token || ''); }
        catch (_) { clearTimeout(timer); pending.delete(id); reject(new Error('기기 네트워크 요청에 실패했습니다.')); }
      });
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30000);
    try {
      const headers = { Accept: treasury ? 'application/xml,text/xml' : 'application/json' };
      if (token) headers.Authorization = 'Bearer ' + token;
      const response = await fetch(url, { headers, signal: controller.signal, cache: 'no-store', credentials: 'omit' });
      if (!response.ok) fail('공개 데이터 요청 실패 (HTTP ' + response.status + '). 제공 범위·조회 한도·연결을 확인해 주세요.');
      if (treasury) return { text: await response.text() };
      const json = await response.json();
      if (json && (json.error || json.s === 'error' || json.s === 'no_data')) fail('공급자 응답: ' + String(json.error || json.errmsg || json.s).slice(0, 180));
      return json;
    } catch (error) {
      if (error.name === 'AbortError') fail('공개 데이터 서버 응답 시간이 초과되었습니다.');
      if (error instanceof TypeError) fail('데이터 연결에 실패했습니다. 인터넷 또는 브라우저 CORS 제한을 확인하거나 Android 앱·직접 입력을 이용해 주세요.');
      throw error;
    } finally { clearTimeout(timer); }
  }

  function parseArchiveOptions(payload, config, snapshot) {
    if (!Array.isArray(payload)) fail('공개 옵션 응답 형식이 변경되었습니다.');
    const messages = payload.filter(row => row && row.warning).map(row => '제공 범위 제한: ' + row.warning);
    const rows = payload.filter(row => row && row.ticker === config.symbol && row.date === snapshot);
    const row = rows.find(row => row.expiration === config.expiry && row.type === config.type && Math.abs(Number(row.strike) - config.strike) < 1e-7);
    if (!row) fail('해당 종목·행사가·만기의 공개 옵션 데이터가 없습니다. 다른 계약 또는 직접 입력을 이용해 주세요.');
    const bid = number(row.bid), ask = number(row.ask);
    const validSpread = bid !== null && ask !== null && bid >= 0 && ask >= bid && ask > 0;
    // Provider-smoothed/theoretical marks are deliberately never used as an observed premium.
    const premium = validSpread ? (bid + ask) / 2 : positive(row.last);
    if (!validSpread) messages.push('유효한 매수·매도 호가 쌍이 없어 마지막 체결가를 표시합니다. 오래된 체결일 수 있습니다.');
    else if (bid === 0) messages.push('매수호가가 0인 계약입니다. 중간가는 실제 매도 가능 가격을 보장하지 않습니다.');
    const volatility = positive(row.implied_volatility);
    if (volatility === null) messages.push('실제 제공 IV가 없습니다. 임의 변동성이나 역사적 변동성으로 대체하지 않습니다.');
    return {
      volatility, premium, bid, ask, ivAsOf: snapshot,
      ivSource: 'OnclickMedia 제공 IV (EOD, 산출 모델은 블랙–숄즈와 다를 수 있음)',
      premiumSource: validSpread ? '실제 bid/ask 중간가' : '마지막 체결가',
      messages,
      expiries: [...new Set(rows.map(row => row.expiration))].sort(),
      strikes: [...new Set(rows.filter(row => row.expiration === config.expiry).map(row => Number(row.strike)))].sort((a, b) => a - b)
    };
  }

  function parseArchiveSpot(payload, snapshot, now = Date.now()) {
    if (!Array.isArray(payload) || payload.length !== 1 || !positive(payload[0].close)) fail('해당 EOD 날짜의 기초자산 종가를 확인할 수 없습니다.');
    validateDate(snapshot);
    if (snapshot > completedSessionDate(now)) fail('완료되지 않은 거래일의 종가입니다.');
    const raw = String(payload[0].timestamp || '');
    const date = raw.match(/^(\d{4}-\d{2}-\d{2})(?:[T ]|$)/);
    // The verified v2 daily format labels a session at the following midnight.
    // Treat it as a bar label, never as an exact quote timestamp with an invented zone.
    const next = new Date(Date.parse(snapshot + 'T12:00:00Z') + 86400000).toISOString().slice(0, 10);
    if (!date || (date[1] !== snapshot && !(date[1] === next && /(?:12:00 AM|T00:00| 00:00)/.test(raw)))) fail('기초자산 일봉의 기준 날짜가 요청과 일치하지 않습니다.');
    return { spot: Number(payload[0].close), spotAsOf: snapshot, spotTimestampRaw: String(payload[0].timestamp || ''), spotKind: '미국 정규장 EOD 종가' };
  }

  function parseMarketOption(payload, config) {
    if (!payload || payload.s !== 'ok') fail('해당 옵션의 공개 시세가 없습니다.');
    const desired = optionSymbol(config.symbol, config.expiry, config.type, config.strike);
    const i = Array.isArray(payload.optionSymbol) ? payload.optionSymbol.indexOf(desired) : 0;
    if (i < 0 || field(payload, 'optionSymbol', i) !== desired || field(payload, 'side', i) !== config.type || number(field(payload, 'strike', i)) !== config.strike) fail('요청한 계약과 공급자 응답이 일치하지 않습니다.');
    const ivAsOf = epochISO(field(payload, 'updated', i));
    if (!ivAsOf || Date.parse(ivAsOf) > config.now + 60000) fail('옵션 시세 기준 시각이 없거나 미래로 표시되어 사용할 수 없습니다.');
    const expiryTimestamp = epochISO(field(payload, 'expiration', i));
    if (!expiryTimestamp || expiryTimestamp.slice(0, 10) !== config.expiry || field(payload, 'underlying', i) !== config.symbol) fail('공급자 응답의 기초자산 또는 만기가 요청과 일치하지 않습니다.');
    const bid = number(field(payload, 'bid', i)), ask = number(field(payload, 'ask', i));
    const validSpread = bid !== null && ask !== null && bid >= 0 && ask >= bid && ask > 0;
    const premium = validSpread ? (bid + ask) / 2 : positive(field(payload, 'last', i));
    const messages = [];
    if (!validSpread) messages.push('유효한 호가 쌍이 없어 마지막 체결가를 표시합니다.');
    else if (bid === 0) messages.push('매수호가가 0입니다. 중간가는 매도 가능 가격을 보장하지 않습니다.');
    const volatility = positive(field(payload, 'iv', i));
    if (volatility === null) messages.push('공급자가 유효한 IV를 반환하지 않았습니다. 직접 입력이 필요합니다.');
    return { volatility, premium, bid, ask, ivAsOf,
      observedUnderlying: positive(field(payload, 'underlyingPrice', i)),
      expiryTimestamp,
      ivSource: 'MarketData 제공 IV (미국형 모형 등 산출 모델이 다를 수 있음)',
      premiumSource: validSpread ? '실제 bid/ask 중간가' : '마지막 체결가', messages };
  }

  function parseMarketSpot(payload, symbol, now) {
    if (!payload || payload.s !== 'ok') fail('기초자산 공개 시세가 없습니다.');
    const i = Array.isArray(payload.symbol) ? payload.symbol.indexOf(symbol) : 0;
    if (i < 0 || field(payload, 'symbol', i) !== symbol) fail('기초자산 종목과 시세 응답이 일치하지 않습니다.');
    const spot = positive(field(payload, 'last', i));
    const spotAsOf = epochISO(field(payload, 'updated', i));
    if (!spot || !spotAsOf || Date.parse(spotAsOf) > now + 60000) fail('기초자산 시세 또는 기준 시각을 확인할 수 없습니다.');
    return { spot, spotAsOf, spotKind: '공급자 최신 제공 체결가 (지연 시세)' };
  }

  async function load(rawConfig) {
    const config = normalize(rawConfig);
    const get = config.transport || request;
    const base = { symbol: config.symbol, currency: 'USD', source: '', rate: number(config.rate), dividend: number(config.dividend), fetchedAt: new Date(config.now).toISOString(), messages: [] };
    if (config.provider === 'manual') return Object.assign(base, { spot: null, spotAsOf: null, volatility: null, ivAsOf: null, ivSource: '직접 입력', source: '직접 입력', premium: null, bid: null, ask: null });
    if (config.provider === 'archive') {
      const dates = await get(ARCHIVE + '/options/?' + new URLSearchParams({ ticker: config.symbol, list: 'date' }));
      const snapshot = selectSnapshot(dates, config.symbol, config.now, config.snapshotDate);
      const optionsUrl = ARCHIVE + '/options/?' + new URLSearchParams({ ticker: config.symbol, date: snapshot, expiration: config.expiry, type: config.type, strike: String(config.strike), data: 'all', output: 'json-v1' });
      const payload = await get(optionsUrl);
      const option = parseArchiveOptions(payload, config, snapshot);
      const result = Object.assign(base, option, { source: 'OnclickMedia 무료 EOD 공개 API', snapshotDate: snapshot });
      result.messages.unshift('EOD 자료입니다. 실시간 현재가·현재 IV가 아니며 기준일은 ' + snapshot + '입니다.');
      // The verified stock route is adjusted. Do not combine a split-adjusted
      // historical close with an unadjusted option strike. A raw-price route has
      // not been verified, so this adapter requires a separately observed spot.
      result.spot = null; result.spotAsOf = null;
      result.messages.push('EOD 공급원의 확인된 주가 경로는 조정주가이므로 현재가에 자동 적용하지 않습니다. 실제 현재가를 직접 입력하거나 MarketData를 이용해 주세요.');
      const ageDays = Math.floor((config.now - Date.parse(snapshot + 'T23:59:59Z')) / 86400000);
      if (ageDays >= 5) result.messages.push('공개 데이터가 ' + ageDays + '일 이상 오래되었습니다. 최신 시장 상태를 반영하지 않습니다.');
      return result;
    }
    if (config.provider === 'marketdata') {
      const token = String(config.token || '').trim();
      if (!token && config.symbol !== 'AAPL') fail('MarketData 무키 데모는 AAPL만 지원합니다. 다른 종목은 무료 개인 API 키 또는 EOD 공급원을 이용해 주세요.');
      const contract = optionSymbol(config.symbol, config.expiry, config.type, config.strike);
      const results = await Promise.allSettled([
        get(MARKET + '/options/quotes/' + contract + '/', token),
        get(MARKET + '/stocks/quotes/' + encodeURIComponent(config.symbol) + '/', token)
      ]);
      let option = { volatility: null, premium: null, bid: null, ask: null, ivAsOf: null, ivSource: '해당 계약 IV 없음', messages: [] };
      if (results[0].status === 'fulfilled') {
        try { option = parseMarketOption(results[0].value, config); }
        catch (error) { option.messages.push('옵션 조회 실패: ' + error.message); }
      } else option.messages.push('옵션 조회 실패: ' + results[0].reason.message);
      const result = Object.assign(base, option, { source: token ? 'MarketData 무료 개인 API' : 'MarketData AAPL 무키 데모', isDemo: !token });
      result.messages.unshift('무료 시세는 최소 24시간 지연됩니다. 주가·옵션의 개별 기준 시각을 확인해 주세요.');
      if (results[1].status === 'fulfilled') {
        try { Object.assign(result, parseMarketSpot(results[1].value, config.symbol, config.now)); }
        catch (error) { result.messages.push(error.message); }
      } else result.messages.push('별도 주가 조회 실패: ' + results[1].reason.message);
      if (!result.spot && option.observedUnderlying) {
        result.spot = option.observedUnderlying; result.spotAsOf = option.ivAsOf; result.spotKind = '옵션 스냅샷의 기초자산 가격';
        result.messages.push('옵션 스냅샷에 포함된 기초자산 가격을 사용했습니다.');
      }
      if (!result.spot) { result.spot = null; result.spotAsOf = null; result.messages.push('기초자산 가격을 직접 입력해 주세요.'); }
      if (result.spotAsOf && result.ivAsOf && result.spotAsOf !== result.ivAsOf) result.messages.push('주가와 IV의 기준 시각이 다릅니다. 이 가격과 IV를 결합한 시나리오 계산입니다.');
      const age = result.ivAsOf ? Math.floor((config.now - Date.parse(result.ivAsOf)) / 86400000) : 0;
      if (age >= 5) result.messages.push('옵션 데이터가 ' + age + '일 이상 오래되었습니다.');
      return result;
    }
    fail('데이터 공급원을 선택해 주세요.');
  }

  return { load, request, normalize, validateDate, completedSessionDate, selectSnapshot, optionSymbol, parseArchiveOptions, parseArchiveSpot, parseMarketOption, parseMarketSpot };
});
