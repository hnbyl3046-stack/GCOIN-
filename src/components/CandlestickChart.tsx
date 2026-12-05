import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
import { formatNum } from './ui/PagePrimitives.tsx';

export interface CandlePoint {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

interface Props {
  symbol: string;
  candles: CandlePoint[];
  timeframe: string;
  onTimeframeChange: (tf: string) => void;
  hasRealTrades?: boolean;
  isNative?: boolean;
}

const TIMEFRAMES: Array<{ id: string; ar: string; en: string }> = [
  { id: '1m', ar: '1د', en: '1m' },
  { id: '5m', ar: '5د', en: '5m' },
  { id: '15m', ar: '15د', en: '15m' },
  { id: '1h', ar: '1س', en: '1h' },
  { id: '4h', ar: '4س', en: '4h' },
  { id: '1d', ar: '1ي', en: '1d' },
  { id: '1w', ar: '1أ', en: '1w' },
  { id: '1M', ar: '1ش', en: '1M' },
];

function calcSMA(values: number[], period: number): Array<number | null> {
  return values.map((_, idx) => {
    if (idx + 1 < period) return null;
    const slice = values.slice(idx + 1 - period, idx + 1);
    return slice.reduce((a, b) => a + b, 0) / period;
  });
}

function calcEMA(values: number[], period: number): number[] {
  const k = 2 / (period + 1);
  const out: number[] = [];
  values.forEach((v, i) => {
    if (i === 0) out.push(v);
    else out.push(v * k + out[i - 1] * (1 - k));
  });
  return out;
}

function calcRSI(closes: number[], period = 14): Array<number | null> {
  return closes.map((_, idx) => {
    if (idx < period) return null;
    let gains = 0;
    let losses = 0;
    for (let i = idx - period + 1; i <= idx; i++) {
      const diff = closes[i] - closes[i - 1];
      if (diff >= 0) gains += diff;
      else losses -= diff;
    }
    if (losses === 0) return 100;
    const rs = gains / losses;
    return 100 - 100 / (1 + rs);
  });
}

export const CandlestickChart: React.FC<Props> = ({
  symbol,
  candles,
  timeframe,
  onTimeframeChange,
  hasRealTrades = true,
  isNative = false,
}) => {
  const { lang } = useApp();
  const isAr = lang === 'ar';
  const [showMA, setShowMA] = useState(true);
  const [showBB, setShowBB] = useState(false);
  const [showRSI, setShowRSI] = useState(true);
  const [showMACD, setShowMACD] = useState(false);

  const stats = useMemo(() => {
    const closes = candles.map((c) => c.close);
    const ma7 = calcSMA(closes, Math.min(7, Math.max(2, closes.length)));
    const sma20 = calcSMA(closes, 20);
    const bbUpper: Array<number | null> = [];
    const bbLower: Array<number | null> = [];
    closes.forEach((_, idx) => {
      const m = sma20[idx];
      if (m === null) {
        bbUpper.push(null);
        bbLower.push(null);
      } else {
        const slice = closes.slice(idx - 19, idx + 1);
        const variance = slice.reduce((a, b) => a + (b - m) ** 2, 0) / 20;
        const sd = Math.sqrt(variance);
        bbUpper.push(m + 2 * sd);
        bbLower.push(m - 2 * sd);
      }
    });
    const rsi = calcRSI(closes, Math.min(14, Math.max(2, closes.length - 1)));
    const ema12 = calcEMA(closes, 12);
    const ema26 = calcEMA(closes, 26);
    const macdLine = closes.map((_, i) => ema12[i] - ema26[i]);
    const signalLine = calcEMA(macdLine, 9);
    const macdHist = macdLine.map((m, i) => m - signalLine[i]);

    return { ma7, bbUpper, bbLower, rsi, macdLine, signalLine, macdHist };
  }, [candles]);

  const width = 760;
  const height = 260;
  const padX = 16;
  const padY = 18;

  const rawMin = candles.length > 0 ? Math.min(...candles.map((c) => c.low)) : 1;
  const rawMax = candles.length > 0 ? Math.max(...candles.map((c) => c.high)) : 1;
  const isFlat = Math.abs(rawMax - rawMin) < 1e-9;
  const minPrice = isFlat ? rawMin * 0.99 : rawMin * 0.985;
  const maxPrice = isFlat ? rawMax * 1.01 : rawMax * 1.015;
  const priceSpan = Math.max(maxPrice - minPrice, 0.000001);
  const maxVol = candles.length > 0 ? Math.max(...candles.map((c) => c.volume), 1) : 1;

  const yForPrice = (p: number) =>
    padY + ((maxPrice - p) / priceSpan) * (height - padY * 2 - 42);

  const stepX = candles.length > 0 ? (width - padX * 2) / candles.length : 20;
  const candleW = Math.max(4, Math.min(16, stepX * 0.6));

  const latestRsi = stats.rsi.filter((v): v is number => v !== null).at(-1);
  const latestMacd = stats.macdLine.at(-1);

  return (
    <div className="gc-card p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-sm font-extrabold text-[#111827] dark:text-white font-mono-num">
            {isNative ? 'GCO / USD' : `${symbol} / GCO`}
          </span>
          <span
            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
              isNative
                ? 'bg-emerald-50 dark:bg-emerald-500/15 text-[#10B981]'
                : hasRealTrades
                ? 'bg-[#F5EFE0] dark:bg-amber-500/15 text-[#9A7209] dark:text-amber-300'
                : 'bg-[#F1F3F5] dark:bg-slate-800 text-[#6B7280] dark:text-slate-300'
            }`}
          >
            {isNative
              ? isAr
                ? 'سعر ثابت 1 دولار'
                : '1 USD Fixed Peg'
              : hasRealTrades
              ? isAr
                ? 'شموع التداول الفعلي'
                : 'Live Trades'
              : isAr
              ? 'السعر المرجعي للعملة'
              : 'Anchor Price'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {[
            { id: 'MA', label: isAr ? 'المتوسط' : 'MA', active: showMA, toggle: () => setShowMA((v) => !v) },
            { id: 'BB', label: isAr ? 'بولينجر' : 'BB', active: showBB, toggle: () => setShowBB((v) => !v) },
            { id: 'RSI', label: isAr ? 'القوة النسبية' : 'RSI', active: showRSI, toggle: () => setShowRSI((v) => !v) },
            { id: 'MACD', label: isAr ? 'الماكد' : 'MACD', active: showMACD, toggle: () => setShowMACD((v) => !v) },
          ].map((ind) => (
            <button
              key={ind.id}
              type="button"
              onClick={ind.toggle}
              className={`px-2.5 py-1 text-[11px] rounded-full border transition font-bold ${
                ind.active
                  ? 'border-[#9A7209]/50 bg-[#F5EFE0] dark:bg-amber-500/15 text-[#9A7209] dark:text-amber-300'
                  : 'border-[#ECEEF2] dark:border-slate-700 text-[#6B7280] dark:text-slate-400'
              }`}
            >
              {ind.label}
            </button>
          ))}
        </div>
      </div>

      {/* Timeframes */}
      <div className="gc-pill-track flex items-center gap-1 overflow-x-auto no-scrollbar">
        {TIMEFRAMES.map((tf) => (
          <button
            key={tf.id}
            type="button"
            onClick={() => onTimeframeChange(tf.id)}
            className={`px-3 py-1.5 text-[11px] rounded-full transition whitespace-nowrap flex-1 ${
              timeframe === tf.id
                ? 'gc-pill-active'
                : 'text-[#6B7280] dark:text-slate-300 font-semibold hover:text-[#111827] dark:hover:text-white'
            }`}
          >
            {isAr ? tf.ar : tf.en}
          </button>
        ))}
      </div>

      {candles.length === 0 ? (
        <div className="h-56 flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#ECEEF2] dark:border-slate-800 text-center px-4">
          <p className="text-sm font-bold text-[#6B7280] dark:text-slate-300">
            {isAr ? 'جاري تجهيز الرسم البياني للعملة...' : 'Preparing chart...'}
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="rounded-2xl bg-[#F8F9FB] dark:bg-slate-900/70 p-2.5">
            <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-56 sm:h-64 overflow-visible">
              {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                const y = padY + frac * (height - padY * 2 - 42);
                const priceLabel = maxPrice - frac * priceSpan;
                return (
                  <g key={frac}>
                    <line
                      x1={padX}
                      x2={width - padX}
                      y1={y}
                      y2={y}
                      stroke="currentColor"
                      className="text-[#E5E7EB] dark:text-slate-800"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={width - padX}
                      y={y - 3}
                      textAnchor="end"
                      className="fill-[#6B7280] dark:fill-slate-400 text-[10px] font-mono-num"
                    >
                      {formatNum(priceLabel, 4)}
                    </text>
                  </g>
                );
              })}

              {candles.map((c, idx) => {
                const cx = padX + idx * stepX + stepX / 2;
                const isUp = c.close >= c.open;
                const color = isNative ? '#9A7209' : isUp ? '#10B981' : '#EF4444';
                const yHigh = yForPrice(c.high);
                const yLow = yForPrice(c.low);
                const yOpen = yForPrice(c.open);
                const yClose = yForPrice(c.close);
                const bodyTop = Math.min(yOpen, yClose);
                const bodyH = Math.max(3, Math.abs(yClose - yOpen));
                const volH = (c.volume / maxVol) * 30;

                return (
                  <g key={c.time}>
                    {c.volume > 0 && (
                      <rect
                        x={cx - candleW / 2}
                        y={height - 6 - volH}
                        width={candleW}
                        height={volH}
                        fill={color}
                        opacity={0.22}
                        rx={1.5}
                      />
                    )}
                    <line x1={cx} x2={cx} y1={yHigh} y2={yLow} stroke={color} strokeWidth={1.6} />
                    <rect
                      x={cx - candleW / 2}
                      y={bodyTop}
                      width={candleW}
                      height={bodyH}
                      fill={color}
                      rx={2}
                    />
                  </g>
                );
              })}

              {showMA && (
                <polyline
                  fill="none"
                  stroke="#D97706"
                  strokeWidth={1.8}
                  points={stats.ma7
                    .map((v, idx) =>
                      v !== null ? `${padX + idx * stepX + stepX / 2},${yForPrice(v)}` : null
                    )
                    .filter(Boolean)
                    .join(' ')}
                />
              )}

              {showBB && (
                <>
                  <polyline
                    fill="none"
                    stroke="#0EA5E9"
                    strokeWidth={1.2}
                    strokeDasharray="3 2"
                    points={stats.bbUpper
                      .map((v, idx) =>
                        v !== null ? `${padX + idx * stepX + stepX / 2},${yForPrice(v)}` : null
                      )
                      .filter(Boolean)
                      .join(' ')}
                  />
                  <polyline
                    fill="none"
                    stroke="#0EA5E9"
                    strokeWidth={1.2}
                    strokeDasharray="3 2"
                    points={stats.bbLower
                      .map((v, idx) =>
                        v !== null ? `${padX + idx * stepX + stepX / 2},${yForPrice(v)}` : null
                      )
                      .filter(Boolean)
                      .join(' ')}
                  />
                </>
              )}
            </svg>
          </div>

          {(showRSI || showMACD) && (
            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-mono-num">
              {showRSI && (
                <span className="text-[#6B7280] dark:text-slate-300">
                  {isAr ? 'مؤشر القوة النسبية (14):' : 'RSI(14):'}{' '}
                  <strong className="text-[#9A7209] dark:text-amber-400">
                    {latestRsi !== undefined ? latestRsi.toFixed(2) : '—'}
                  </strong>
                </span>
              )}
              {showMACD && (
                <span className="text-[#6B7280] dark:text-slate-300">
                  {isAr ? 'مؤشر الماكد:' : 'MACD:'}{' '}
                  <strong className="text-sky-500">
                    {latestMacd !== undefined ? latestMacd.toFixed(6) : '—'}
                  </strong>
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
