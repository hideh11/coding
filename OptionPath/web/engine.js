/* OptionPath 1.0.0 — European Black–Scholes–Merton analytics, ACT/365. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.OptionMath = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const DAYS_PER_YEAR = 365;
  const SQRT_2PI = Math.sqrt(2 * Math.PI);
  const normalPDF = x => Math.exp(-0.5 * x * x) / SQRT_2PI;

  // Hart rational normal-tail approximation. Keeping the small tail directly
  // avoids cancellation for negative d values in out-of-the-money options.
  function normalCDF(x) {
    if (x === Infinity) return 1;
    if (x === -Infinity) return 0;
    if (Number.isNaN(x)) return NaN;
    const y = Math.abs(x);
    let tail;
    if (y > 37) tail = 0;
    else if (y < 7.07106781186547) {
      const numerator = ((((((0.0352624965998911 * y + 0.700383064443688) * y + 6.37396220353165) * y + 33.912866078383) * y + 112.079291497871) * y + 221.213596169931) * y + 220.206867912376);
      const denominator = (((((((0.0883883476483184 * y + 1.75566716318264) * y + 16.064177579207) * y + 86.7807322029461) * y + 296.564248779674) * y + 637.333633378831) * y + 793.826512519948) * y + 440.413735824752);
      tail = Math.exp(-0.5 * y * y) * numerator / denominator;
    } else {
      let fraction = y + 0.65;
      for (let n = 4; n >= 1; n--) fraction = y + n / fraction;
      tail = Math.exp(-0.5 * y * y) / fraction / SQRT_2PI;
    }
    return x > 0 ? 1 - tail : tail;
  }

  function number(value, name, minimum) {
    if (!Number.isFinite(value) || (minimum !== undefined && value < minimum)) {
      throw new RangeError(name + ' must be a finite number' + (minimum !== undefined ? ' >= ' + minimum : ''));
    }
    return value;
  }

  function parameters(input) {
    if (!input || typeof input !== 'object') throw new TypeError('Parameters are required');
    const p = {
      spot: number(input.spot, 'spot', 0),
      strike: number(input.strike, 'strike', Number.MIN_VALUE),
      time: number(input.time, 'time', 0),
      rate: number(input.rate === undefined ? 0 : input.rate, 'rate'),
      dividend: number(input.dividend === undefined ? 0 : input.dividend, 'dividend'),
      volatility: number(input.volatility, 'volatility', 0),
      type: input.type === undefined ? 'call' : input.type
    };
    if (p.type !== 'call' && p.type !== 'put') throw new RangeError('type must be call or put');
    if (!Number.isFinite(Math.exp(-p.rate * p.time)) || !Number.isFinite(Math.exp(-p.dividend * p.time))) {
      throw new RangeError('Rate, dividend and time combination exceeds numeric limits');
    }
    return p;
  }

  /** Prices/Greeks are per underlying unit. Theta: /calendar day;
   * vega/rho: /one percentage point. Inputs use decimals, time uses years.
   * At expiry theta is unavailable; at the payoff kink delta/gamma are too. */
  function bs(input) {
    const p = parameters(input);
    const {spot: S, strike: K, time: T, rate: r, dividend: q, volatility: v, type} = p;
    const call = type === 'call';
    if (T === 0) {
      const difference = S - K;
      return {
        price: Math.max(call ? difference : -difference, 0),
        delta: difference === 0 ? null : (call ? (difference > 0 ? 1 : 0) : (difference < 0 ? -1 : 0)),
        gamma: difference === 0 ? null : 0, theta: null, vega: 0, rho: 0,
        d1: null, d2: null, expired: true
      };
    }
    const dq = Math.exp(-q * T), dr = Math.exp(-r * T);
    const A = S * dq, B = K * dr;
    if (!Number.isFinite(A) || !Number.isFinite(B)) throw new RangeError('Discounted input exceeds numeric limits');
    if (S === 0) {
      return {price: call ? 0 : B, delta: call ? 0 : -dq, gamma: 0,
        theta: call ? 0 : r * B / DAYS_PER_YEAR, vega: 0,
        rho: call ? 0 : -T * B / 100, d1: null, d2: null, expired: false};
    }
    if (v === 0) {
      const difference = A - B, atKink = difference === 0;
      const active = call ? difference > 0 : difference < 0;
      return {
        price: Math.max(call ? difference : -difference, 0),
        delta: atKink ? null : (active ? (call ? dq : -dq) : 0),
        gamma: atKink ? null : 0,
        theta: atKink ? null : (active ? (call ? q * A - r * B : r * B - q * A) / DAYS_PER_YEAR : 0),
        vega: atKink ? A * Math.sqrt(T) / SQRT_2PI / 100 : 0,
        rho: atKink ? null : (active ? (call ? T * B : -T * B) / 100 : 0),
        d1: null, d2: null, expired: false
      };
    }
    const sqrtT = Math.sqrt(T);
    const d1 = (Math.log(S / K) + (r - q + v * v / 2) * T) / (v * sqrtT);
    const d2 = d1 - v * sqrtT;
    const density = normalPDF(d1);
    const gamma = dq * density / (S * v * sqrtT);
    const vega = A * density * sqrtT / 100;
    const diffusionTheta = -A * density * v / (2 * sqrtT);
    let price, delta, theta, rho;
    if (call) {
      price = A * normalCDF(d1) - B * normalCDF(d2);
      delta = dq * normalCDF(d1);
      theta = (diffusionTheta - r * B * normalCDF(d2) + q * A * normalCDF(d1)) / DAYS_PER_YEAR;
      rho = T * B * normalCDF(d2) / 100;
    } else {
      price = B * normalCDF(-d2) - A * normalCDF(-d1);
      delta = -dq * normalCDF(-d1);
      theta = (diffusionTheta + r * B * normalCDF(-d2) - q * A * normalCDF(-d1)) / DAYS_PER_YEAR;
      rho = -T * B * normalCDF(-d2) / 100;
    }
    // Only removes floating-point violations of the analytical bounds.
    price = Math.max(Math.max(call ? A - B : B - A, 0), Math.min(call ? A : B, price));
    return {price, delta, gamma, theta, vega, rho, d1, d2, expired: false};
  }

  function result(status, value, message, extra) {
    return Object.assign({status, value, message: message || ''}, extra || {});
  }

  /** Returns {status,value,message}; value is decimal IV, not percent.
   * 'boundary' with value 0 is the zero-volatility limit. Missing finite IV
   * never becomes an arbitrary fallback volatility. */
  function impliedVolatility(premium, input) {
    number(premium, 'premium', 0);
    const p = parameters(Object.assign({volatility: 0}, input));
    if (p.time === 0 || p.spot === 0) return result('undefined', null, '만기 또는 주가 0에서는 내재변동성을 식별할 수 없습니다.');
    const lower = bs(Object.assign({}, p, {volatility: 0})).price;
    const upper = p.type === 'call' ? p.spot * Math.exp(-p.dividend * p.time) : p.strike * Math.exp(-p.rate * p.time);
    const tolerance = 1e-12 * Math.max(1, premium, lower, upper);
    if (premium < lower - tolerance || premium > upper + tolerance) return result('unattainable', null, '옵션 시세가 유럽형 모형의 가격 범위를 벗어났습니다.', {lower, upper});
    if (premium >= upper - tolerance) return result('boundary', null, '가격 상한에서는 유한한 내재변동성이 존재하지 않습니다.', {lower, upper});
    if (premium <= lower + tolerance) return result('boundary', 0, '변동성 0의 가격 하한입니다.', {lower, upper});
    let lo = 0, hi = 1;
    while (hi < 1048576 && bs(Object.assign({}, p, {volatility: hi})).price < premium) hi *= 2;
    if (bs(Object.assign({}, p, {volatility: hi})).price < premium) return result('unattainable', null, '수치 탐색 범위에서 내재변동성을 찾지 못했습니다.', {lower, upper});
    for (let i = 0; i < 160; i++) {
      const mid = (lo + hi) / 2;
      if (bs(Object.assign({}, p, {volatility: mid})).price < premium) lo = mid;
      else hi = mid;
    }
    return result('ok', (lo + hi) / 2, '', {lower, upper});
  }

  /** Inverts price in S. 'range' means zero premium has many expiry prices;
   * 'boundary' may contain spot 0; null value is never a valid price. */
  function requiredSpot(targetPremium, input) {
    number(targetPremium, 'targetPremium', 0);
    const p = parameters(input);
    const {strike: K, time: T, rate: r, dividend: q, volatility: v, type} = p;
    const call = type === 'call', dq = Math.exp(-q * T), B = K * Math.exp(-r * T);
    if (!call && targetPremium > B) return result('unattainable', null, '목표 옵션 가격이 풋의 최대 모형 가격을 초과합니다.', {maximumPremium: B});
    if (T === 0 || v === 0) {
      const threshold = B / dq;
      if (targetPremium === 0) return result('range', null, '옵션 가격 0에 해당하는 주가 구간입니다.',
        call ? {lowerSpot: 0, upperSpot: threshold} : {lowerSpot: threshold, upperSpot: null});
      return result('ok', call ? (B + targetPremium) / dq : (B - targetPremium) / dq);
    }
    if (targetPremium === 0) return call ? result('boundary', 0, '만기 전 콜 가격 0의 경계값입니다.')
      : result('boundary', null, '만기 전 풋 가격은 유한한 양의 주가에서 정확히 0이 되지 않습니다.');
    if (!call && targetPremium === B) return result('boundary', 0, '주가 0에서만 풋 가격 상한에 도달합니다.');
    let lo = 0;
    let hi = Math.max(p.spot, K, 1, call ? (B + targetPremium) / dq : 0);
    let boundPrice = bs(Object.assign({}, p, {spot: hi})).price;
    for (let i = 0; i < 200 && (call ? boundPrice < targetPremium : boundPrice > targetPremium); i++) {
      hi *= 2;
      if (!Number.isFinite(hi)) return result('unattainable', null, '필요 주가가 수치 범위를 초과합니다.');
      boundPrice = bs(Object.assign({}, p, {spot: hi})).price;
    }
    if (call ? boundPrice < targetPremium : boundPrice > targetPremium) return result('unattainable', null, '필요 주가의 탐색 구간을 찾지 못했습니다.');
    for (let i = 0; i < 160; i++) {
      const mid = (lo + hi) / 2;
      const price = bs(Object.assign({}, p, {spot: mid})).price;
      if ((price < targetPremium) === call) lo = mid;
      else hi = mid;
    }
    const value = (lo + hi) / 2;
    return result('ok', value, '', {priceError: bs(Object.assign({}, p, {spot: value})).price - targetPremium});
  }

  /** Local delta/gamma/theta expansion at the original spot and time.
   * Rates and IV stay fixed. This is a comparison, not the main target curve. */
  function greekApproxSpot(targetPremium, input, elapsedYears) {
    number(targetPremium, 'targetPremium', 0);
    const p = parameters(input);
    number(elapsedYears, 'elapsedYears', 0);
    if (elapsedYears > p.time + 1e-12) throw new RangeError('elapsedYears cannot exceed time');
    const g = bs(p);
    if (g.delta === null || g.gamma === null || g.theta === null) return result('undefined', null, '이 입력에서는 그릭 근사를 정의할 수 없습니다.');
    const y = targetPremium - g.price - g.theta * DAYS_PER_YEAR * elapsedYears;
    let change;
    if (y === 0) change = 0;
    else if (g.gamma === 0) {
      if (g.delta === 0) return result('undefined', null, '델타와 감마가 0이므로 그릭 역산이 불가능합니다.');
      change = y / g.delta;
    } else {
      const discriminant = g.delta * g.delta + 2 * g.gamma * y;
      if (discriminant < 0) return result('unattainable', null, '현재 그릭의 이차 근사에는 실수해가 없습니다.');
      const sign = p.type === 'call' ? 1 : -1;
      const denominator = g.delta + sign * Math.sqrt(discriminant);
      if (denominator === 0) return result('undefined', null, '그릭 역산이 수치적으로 불안정합니다.');
      change = 2 * y / denominator;
    }
    const value = p.spot + change;
    if (!Number.isFinite(value) || value < 0) return result('unattainable', null, '그릭 근사에서 유효한 주가를 얻지 못했습니다.');
    const exactPrice = bs(Object.assign({}, p, {spot: value, time: Math.max(0, p.time - elapsedYears)})).price;
    return result('ok', value, '', {priceError: exactPrice - targetPremium,
      relativePriceError: targetPremium > 0 ? (exactPrice - targetPremium) / targetPremium : null});
  }

  /** returns use decimals: .5 is +50%. Each point is an independent future
   * target threshold, not a forecast trajectory connecting actual prices. */
  function targetPaths(input, basePremium, returns, steps) {
    const p = parameters(input);
    number(basePremium, 'basePremium', Number.MIN_VALUE);
    returns = returns === undefined ? [0, 0.25, 0.5, 1] : returns;
    steps = steps === undefined ? 30 : steps;
    if (!Array.isArray(returns) || !returns.length) throw new RangeError('returns must be a non-empty array');
    if (!Number.isInteger(steps) || steps < 1 || steps > 1000) throw new RangeError('steps must be an integer from 1 to 1000');
    return returns.map(returnRate => {
      number(returnRate, 'returnRate', -1);
      const targetPremium = basePremium * (1 + returnRate);
      if (!Number.isFinite(targetPremium)) throw new RangeError('Target premium exceeds numeric limits');
      const points = [];
      for (let i = 0; i <= steps; i++) {
        const elapsedYears = p.time * i / steps;
        const remainingYears = i === steps ? 0 : Math.max(0, p.time - elapsedYears);
        const exact = requiredSpot(targetPremium, Object.assign({}, p, {time: remainingYears}));
        const approx = greekApproxSpot(targetPremium, p, elapsedYears);
        points.push({elapsedYears, remainingYears, spot: exact.value, status: exact.status,
          message: exact.message, lowerSpot: exact.lowerSpot, upperSpot: exact.upperSpot,
          greekSpot: approx.value, greekStatus: approx.status,
          greekPriceError: approx.priceError === undefined ? null : approx.priceError});
      }
      return {returnRate, targetPremium, points};
    });
  }
  return {DAYS_PER_YEAR, normalCDF, normalPDF, bs, impliedVolatility, requiredSpot, greekApproxSpot, targetPaths};
});
