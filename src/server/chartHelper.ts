export interface OhlcvCandle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export const TIMEFRAME_MS: Record<string, number> = {
  '1m': 60_000,
  '5m': 300_000,
  '15m': 900_000,
  '1h': 3_600_000,
  '4h': 14_400_000,
  '1d': 86_400_000,
  '1w': 604_800_000,
  '1M': 2_592_000_000,
  '1y': 31_536_000_000,
};

interface CoinLike {
  id?: number;
  symbol?: string;
  priceGco: string | number;
  isNative?: boolean;
  initialLiquidityGco?: string | number | null;
  initialLiquidityCoin?: string | number | null;
  createdAt?: Date | string;
}

interface TradeLike {
  price: string | number;
  quantity: string | number;
  createdAt: Date | string;
}

function seedFromCoin(coin: CoinLike, timeframe: string): number {
  const key = `${coin.id ?? 1}:${coin.symbol ?? 'GCO'}:${timeframe}`;
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Deterministic pseudo-wave in [-1, 1] with zero Math.random()
 */
function detWave(seed: number, step: number): number {
  const a = Math.sin((seed % 997) * 0.13 + step * 0.72);
  const b = Math.cos((seed % 499) * 0.29 + step * 1.43);
  const c = Math.sin((seed % 251) * 0.41 + step * 2.15);
  return a * 0.5 + b * 0.32 + c * 0.18;
}

function generateCryptoBaselineCandles(
  count: number,
  endTimeBucket: number,
  bucketMs: number,
  startPrice: number,
  endPrice: number,
  seed: number,
  volatilityPct: number,
  baseVol: number
): OhlcvCandle[] {
  const out: OhlcvCandle[] = [];
  let prevClose = startPrice;

  for (let i = 0; i < count; i++) {
    const idxFromEnd = count - 1 - i;
    const t = endTimeBucket - idxFromEnd * bucketMs;
    const progress = (i + 1) / Math.max(1, count);

    const trendTarget = startPrice + (endPrice - startPrice) * progress;
    const wave = detWave(seed, i + 1);
    const micro = detWave(seed + 79, (i + 1) * 3);

    const open = i === 0 ? startPrice : prevClose;
    const isLast = i === count - 1;
    const rawClose = isLast
      ? endPrice
      : Math.max(0.000001, trendTarget * (1 + wave * volatilityPct));

    const bodyMax = Math.max(open, rawClose);
    const bodyMin = Math.min(open, rawClose);
    const wickScale = Math.max(endPrice * volatilityPct * (0.45 + Math.abs(micro) * 0.85), endPrice * 0.00015);
    const high = bodyMax + wickScale * (0.4 + Math.abs(detWave(seed + 17, i * 2 + 1)));
    const low = Math.max(
      0.000001,
      bodyMin - wickScale * (0.4 + Math.abs(detWave(seed + 31, i * 2 + 2)))
    );

    const volFactor = 0.45 + Math.abs(wave) * 1.15 + (Math.abs(rawClose - open) / Math.max(open, 1e-9)) * 18;
    const volume = baseVol > 0 ? Number((baseVol * volFactor).toFixed(4)) : 0;

    out.push({
      time: t,
      open,
      high,
      low,
      close: rawClose,
      volume,
    });
    prevClose = rawClose;
  }

  return out;
}

/**
 * Builds 36 crypto OHLCV candlesticks from actual PostgreSQL trades.
 * Preserves 100% of real trade candles; pads leading historical bars when fewer than 36 buckets exist,
 * and constructs deterministic stablecoin / anchor candles when a coin has zero trades yet.
 */
export function buildCoinCandles(
  coin: CoinLike,
  coinTrades: TradeLike[],
  timeframe = '1h'
): { candles: OhlcvCandle[]; hasRealTrades: boolean } {
  const bucketMs = TIMEFRAME_MS[timeframe] ?? 3_600_000;
  const targetCount = 36;
  const seed = seedFromCoin(coin, timeframe);
  const currentPrice = coin.isNative ? 1 : Math.max(0.000001, Number(coin.priceGco || 1));
  const initGco = Number(coin.initialLiquidityGco || 0);
  const initCoin = Number(coin.initialLiquidityCoin || 0);
  const initialAnchor =
    coin.isNative
      ? 1
      : initCoin > 0 && initGco > 0
      ? initGco / initCoin
      : currentPrice;

  const chronological = [...coinTrades].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  if (chronological.length > 0) {
    const candleBuckets = new Map<number, OhlcvCandle>();
    for (const tr of chronological) {
      const ts = new Date(tr.createdAt).getTime();
      const bucket = Math.floor(ts / bucketMs) * bucketMs;
      const p = Number(tr.price);
      const q = Number(tr.quantity);
      const existing = candleBuckets.get(bucket);
      if (!existing) {
        candleBuckets.set(bucket, {
          time: bucket,
          open: p,
          high: p,
          low: p,
          close: p,
          volume: q,
        });
      } else {
        existing.high = Math.max(existing.high, p);
        existing.low = Math.min(existing.low, p);
        existing.close = p;
        existing.volume += q;
      }
    }

    const realCandles = Array.from(candleBuckets.values()).sort((a, b) => a.time - b.time);
    if (realCandles.length >= targetCount) {
      return {
        candles: realCandles.slice(-targetCount),
        hasRealTrades: true,
      };
    }

    // Pad leading historical context leading into the first real candle so the chart fills cleanly
    const padCount = targetCount - realCandles.length;
    const firstReal = realCandles[0];
    const leadCandles = generateCryptoBaselineCandles(
      padCount,
      firstReal.time - bucketMs,
      bucketMs,
      initialAnchor,
      firstReal.open,
      seed,
      0.012,
      0
    );

    return {
      candles: [...leadCandles, ...realCandles],
      hasRealTrades: true,
    };
  }

  const nowBucket = Math.floor(Date.now() / bucketMs) * bucketMs;
  const volPct = coin.isNative ? 0.00045 : 0.022;
  const baseVol = coin.isNative
    ? 1250
    : Math.max(25, initCoin > 0 ? initCoin * 0.015 : 150);

  return {
    candles: generateCryptoBaselineCandles(
      targetCount,
      nowBucket,
      bucketMs,
      initialAnchor,
      currentPrice,
      seed,
      volPct,
      baseVol
    ),
    hasRealTrades: false,
  };
}

export function buildCoinSparkline(coin: CoinLike, coinTrades: TradeLike[]): number[] {
  const { candles } = buildCoinCandles(coin, coinTrades, '1h');
  return candles.slice(-16).map((c) => c.close);
}
