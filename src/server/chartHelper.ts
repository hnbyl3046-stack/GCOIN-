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

/**
 * Builds deterministic OHLCV candles from actual PostgreSQL trades.
 * When a coin (such as native GCO or a newly launched coin) has zero trades yet,
 * constructs honest deterministic baseline candles from its on-chain anchor / pool ratio
 * so every coin always displays a chart without synthetic random noise.
 */
export function buildCoinCandles(
  coin: CoinLike,
  coinTrades: TradeLike[],
  timeframe = '1h'
): { candles: OhlcvCandle[]; hasRealTrades: boolean } {
  const bucketMs = TIMEFRAME_MS[timeframe] ?? 3_600_000;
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
    return {
      candles: Array.from(candleBuckets.values()),
      hasRealTrades: true,
    };
  }

  // Deterministic baseline candles (no random values)
  const currentPrice = coin.isNative ? 1 : Math.max(0.000001, Number(coin.priceGco || 1));
  const initGco = Number(coin.initialLiquidityGco || 0);
  const initCoin = Number(coin.initialLiquidityCoin || 0);
  const initialAnchor =
    coin.isNative
      ? 1
      : initCoin > 0 && initGco > 0
      ? initGco / initCoin
      : currentPrice;

  const pointsCount = 12;
  const nowBucket = Math.floor(Date.now() / bucketMs) * bucketMs;
  const candles: OhlcvCandle[] = [];
  for (let i = pointsCount - 1; i >= 0; i--) {
    const t = nowBucket - i * bucketMs;
    const progressStart = (pointsCount - 1 - i) / Math.max(1, pointsCount - 1);
    const progressPrev = Math.max(0, (pointsCount - 2 - i) / Math.max(1, pointsCount - 1));
    const open =
      i === pointsCount - 1
        ? initialAnchor
        : initialAnchor + (currentPrice - initialAnchor) * progressPrev;
    const close = initialAnchor + (currentPrice - initialAnchor) * progressStart;
    const high = Math.max(open, close);
    const low = Math.min(open, close);
    candles.push({
      time: t,
      open,
      high,
      low,
      close,
      volume: 0,
    });
  }

  return { candles, hasRealTrades: false };
}

export function buildCoinSparkline(coin: CoinLike, coinTrades: TradeLike[]): number[] {
  const sorted = [...coinTrades]
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
    .slice(-16);
  const currentPrice = coin.isNative ? 1 : Math.max(0.000001, Number(coin.priceGco || 1));

  if (sorted.length >= 2) {
    return sorted.map((t) => Number(t.price));
  }
  if (sorted.length === 1) {
    return [Number(sorted[0].price), currentPrice];
  }
  const initGco = Number(coin.initialLiquidityGco || 0);
  const initCoin = Number(coin.initialLiquidityCoin || 0);
  const anchor = !coin.isNative && initCoin > 0 && initGco > 0 ? initGco / initCoin : currentPrice;
  return [anchor, (anchor + currentPrice) / 2, currentPrice];
}
