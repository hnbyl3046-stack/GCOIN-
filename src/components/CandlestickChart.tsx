import React, { useMemo, useRef, useState } from 'react';
import { CandlestickChart as CandleIcon, LineChart, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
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
  embedded?: boolean;
}

const TIMEFRAMES: Array<{ id: string; label: string }> = [
  { id: '1m', label: '1د' },
  { id: '5m', label: '5د' },
  { id: '15m', label: '15د' },
  { id: '1h', label: '1س' },
  { id: '4h', label: '4س' },
  { id: '1d', label: '1ي' },
  { id: '1w', label: '1أ' },
  { id: '1M', label: '1ش' },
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
    if (losses === 0) return gains === 0 ? 50 : 100;
    const rs = gains / losses;
    return 100 - 100 / (1 + rs);
  });
}

function formatChartTime(ts: number, timeframe: string): string {
  const d = new Date(ts);
  if (['1d', '1w', '1M', '1y'].includes(timeframe)) {
    return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
  }
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function formatFullTime(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')} ${String(
    d.getHours()
  ).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export const CandlestickChart: React.FC<Props> = ({
  symbol,
  candles,
  timeframe,
  onTimeframeChange,
  hasRealTrades = false,
  isNative = false,
  embedded = false,
}) => {
  const [chartMode, setChartMode] = useState<'candles' | 'line'>('candles');
  const [showMA, setShowMA] = useState(true);
  const [showBB, setShowBB] = useState(false);
  const [showVol, setShowVol] = useState(true);
  const [showRSI, setShowRSI] = useState(false);
  const [showMACD, setShowMACD] = useState(false);
  const [visibleCount, setVisibleCount] = useState<number>(36);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const visibleCandles = useMemo(() => {
    if (candles.length <= visibleCount) return candles;
    return candles.slice(-visibleCount);
  }, [candles, visibleCount]);

  const stats = useMemo(() => {
    const closes = visibleCandles.map((c) => c.close);
    const ma7 = calcSMA(closes, Math.min(7, Math.max(2, closes.length)));
    const ma25 = calcSMA(closes, Math.min(25, Math.max(4, closes.length)));
    const periodLen = Math.min(20, Math.max(4, closes.length));
    const sma20 = calcSMA(closes, periodLen);
    const bbUpper: Array<number | null> = [];
    const bbLower: Array<number | null> = [];
    closes.forEach((_, idx) => {
      const m = sma20[idx];
      if (m === null) {
        bbUpper.push(null);
        bbLower.push(null);
      } else {
        const slice = closes.slice(idx + 1 - periodLen, idx + 1);
        const variance = slice.reduce((a, b) => a + (b - m) ** 2, 0) / periodLen;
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

    return { ma7, ma25, bbUpper, bbLower, rsi, macdLine, signalLine, macdHist };
  }, [visibleCandles]);

  // Responsive SVG geometry matched to mobile & desktop without vertical gaps
  const width = 640;
  const height = 270;
  const padLeft = 10;
  const padRight = 64;
  const padTop = 10;
  const padBottom = 22;
  const chartW = width - padLeft - padRight;
  const volHeight = showVol ? 38 : 0;
  const pricePlotH = height - padTop - padBottom - (showVol ? volHeight + 8 : 0);

  const rawMin = visibleCandles.length > 0 ? Math.min(...visibleCandles.map((c) => c.low)) : 1;
  const rawMax = visibleCandles.length > 0 ? Math.max(...visibleCandles.map((c) => c.high)) : 1;
  const rawSpan = rawMax - rawMin;
  const margin = rawSpan < 1e-8 ? Math.max(rawMax * 0.002, 0.0005) : rawSpan * 0.1;
  const minPrice = Math.max(0.000001, rawMin - margin);
  const maxPrice = rawMax + margin;
  const priceSpan = Math.max(maxPrice - minPrice, 1e-8);
  const maxVol = visibleCandles.length > 0 ? Math.max(...visibleCandles.map((c) => c.volume), 1) : 1;

  const yForPrice = (p: number) =>
    padTop + ((maxPrice - p) / priceSpan) * pricePlotH;

  const stepX = visibleCandles.length > 0 ? chartW / visibleCandles.length : 18;
  const candleW = Math.max(4, Math.min(12, stepX * 0.66));
  const xForIdx = (idx: number) => padLeft + idx * stepX + stepX / 2;

  const latestCandle = visibleCandles.at(-1);
  const firstCandle = visibleCandles[0];
  const activeIdx =
    hoverIndex !== null && hoverIndex >= 0 && hoverIndex < visibleCandles.length
      ? hoverIndex
      : Math.max(0, visibleCandles.length - 1);
  const activeCandle = visibleCandles[activeIdx];

  const periodChangePct =
    firstCandle && latestCandle && firstCandle.open > 0
      ? ((latestCandle.close - firstCandle.open) / firstCandle.open) * 100
      : 0;

  const activeChangePct =
    activeCandle && activeCandle.open > 0
      ? ((activeCandle.close - activeCandle.open) / activeCandle.open) * 100
      : 0;

  const currentPrice = latestCandle?.close ?? 1;
  const currentY = yForPrice(currentPrice);
  const isUpLatest = (latestCandle?.close ?? 1) >= (latestCandle?.open ?? 1);
  const activeMa7 = stats.ma7[activeIdx];
  const activeMa25 = stats.ma25[activeIdx];
  const latestRsi = stats.rsi[activeIdx] ?? stats.rsi.filter((v): v is number => v !== null).at(-1);
  const latestMacd = stats.macdLine[activeIdx] ?? stats.macdLine.at(-1);

  const decimals = currentPrice >= 100 ? 2 : currentPrice >= 1 ? 4 : 6;

  const handlePointer = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!svgRef.current || visibleCandles.length === 0) return;
    const rect = svgRef.current.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * width;
    if (relX < padLeft || relX > width - padRight) {
      setHoverIndex(null);
      return;
    }
    const idx = Math.min(
      visibleCandles.length - 1,
      Math.max(0, Math.floor((relX - padLeft) / stepX))
    );
    setHoverIndex(idx);
  };

  const rsiPoints = stats.rsi
    .map((v, idx) => {
      if (v === null) return null;
      const y = 6 + ((100 - v) / 100) * 40;
      return `${xForIdx(idx).toFixed(1)},${y.toFixed(1)}`;
    })
    .filter(Boolean)
    .join(' ');

  const macdMaxAbs = Math.max(
    1e-6,
    ...stats.macdLine.map((v) => Math.abs(v)),
    ...stats.signalLine.map((v) => Math.abs(v)),
    ...stats.macdHist.map((v) => Math.abs(v))
  );
  const yForMacd = (v: number) => 26 - (v / macdMaxAbs) * 20;

  return (
    <div className={embedded ? 'space-y-2.5' : 'gc-card p-4 space-y-2.5'}>
      {/* Row 1: Pair + Status + Mode & Zoom */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs sm:text-sm font-extrabold text-[#111827] dark:text-white font-mono-num">
            {isNative ? 'GCO / USD' : `${symbol} / GCO`}
          </span>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
              isNative
                ? 'bg-emerald-50 dark:bg-emerald-500/15 text-[#10B981]'
                : hasRealTrades
                ? 'bg-[#F5EFE0] dark:bg-amber-500/15 text-[#9A7209] dark:text-amber-300'
                : 'bg-[#F1F3F5] dark:bg-slate-800 text-[#6B7280] dark:text-slate-300'
            }`}
          >
            {isNative ? 'سعر ثابت 1 دولار' : hasRealTrades ? 'تداول مباشر' : 'سعر مرجعي'}
          </span>
          <span
            dir="ltr"
            className={`px-2 py-0.5 rounded-full text-[10px] font-bold font-mono-num ${
              periodChangePct > 0.001
                ? 'bg-emerald-50 dark:bg-emerald-500/15 text-[#10B981]'
                : periodChangePct < -0.001
                ? 'bg-red-50 dark:bg-red-500/15 text-[#EF4444]'
                : 'bg-[#F1F3F5] dark:bg-slate-800 text-[#6B7280] dark:text-slate-300'
            }`}
          >
            {periodChangePct >= 0 ? '+' : ''}
            {periodChangePct.toFixed(2)}%
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="gc-pill-track flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => setChartMode('candles')}
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 transition ${
                chartMode === 'candles'
                  ? 'gc-pill-active'
                  : 'text-[#6B7280] dark:text-slate-300'
              }`}
            >
              <CandleIcon className="w-3 h-3" />
              <span>شموع</span>
            </button>
            <button
              type="button"
              onClick={() => setChartMode('line')}
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 transition ${
                chartMode === 'line'
                  ? 'gc-pill-active'
                  : 'text-[#6B7280] dark:text-slate-300'
              }`}
            >
              <LineChart className="w-3 h-3" />
              <span>خطي</span>
            </button>
          </div>

          <div className="flex items-center bg-[#F1F3F5] dark:bg-slate-800 rounded-full p-0.5">
            <button
              type="button"
              onClick={() => setVisibleCount((c) => Math.max(14, c - 8))}
              title="تكبير"
              className="p-1.5 text-[#6B7280] dark:text-slate-300 hover:text-[#111827] dark:hover:text-white"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setVisibleCount((c) => Math.min(candles.length || 36, c + 8))}
              title="تصغير"
              className="p-1.5 text-[#6B7280] dark:text-slate-300 hover:text-[#111827] dark:hover:text-white"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setVisibleCount(36)}
              title="إعادة ضبط"
              className="p-1.5 text-[#6B7280] dark:text-slate-300 hover:text-[#111827] dark:hover:text-white"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Row 2: Timeframes */}
      <div className="gc-pill-track flex items-center gap-0.5 overflow-x-auto no-scrollbar">
        {TIMEFRAMES.map((tf) => (
          <button
            key={tf.id}
            type="button"
            onClick={() => onTimeframeChange(tf.id)}
            className={`px-2.5 py-1 text-[11px] rounded-full transition whitespace-nowrap flex-1 ${
              timeframe === tf.id
                ? 'gc-pill-active'
                : 'text-[#6B7280] dark:text-slate-300 font-semibold hover:text-[#111827] dark:hover:text-white'
            }`}
          >
            {tf.label}
          </button>
        ))}
      </div>

      {/* Row 3: Compact Indicator Toggles + Dynamic OHLCV Readout */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 flex-wrap">
          {[
            { id: 'MA', label: 'المتوسط', active: showMA, toggle: () => setShowMA((v) => !v) },
            { id: 'BB', label: 'بولينجر', active: showBB, toggle: () => setShowBB((v) => !v) },
            { id: 'VOL', label: 'الحجم', active: showVol, toggle: () => setShowVol((v) => !v) },
            { id: 'RSI', label: 'RSI', active: showRSI, toggle: () => setShowRSI((v) => !v) },
            { id: 'MACD', label: 'MACD', active: showMACD, toggle: () => setShowMACD((v) => !v) },
          ].map((ind) => (
            <button
              key={ind.id}
              type="button"
              onClick={ind.toggle}
              className={`px-2.5 py-0.5 text-[10px] rounded-full border transition font-bold ${
                ind.active
                  ? 'border-[#9A7209]/50 bg-[#F5EFE0] dark:bg-amber-500/15 text-[#9A7209] dark:text-amber-300'
                  : 'border-[#ECEEF2] dark:border-slate-700 text-[#6B7280] dark:text-slate-400'
              }`}
            >
              {ind.label}
            </button>
          ))}
        </div>

        {showMA && (
          <div className="flex items-center gap-2.5 text-[10px] font-mono-num" dir="ltr">
            <span className="text-[#9A7209] dark:text-amber-400 font-bold">
              MA7: {activeMa7 !== null && activeMa7 !== undefined ? formatNum(activeMa7, decimals) : '—'}
            </span>
            <span className="text-violet-600 dark:text-violet-400 font-bold">
              MA25: {activeMa25 !== null && activeMa25 !== undefined ? formatNum(activeMa25, decimals) : '—'}
            </span>
          </div>
        )}
      </div>

      {/* Live Hover / Latest OHLCV Bar */}
      {activeCandle && (
        <div
          className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1.5 rounded-xl bg-[#F8F9FB] dark:bg-slate-900 border border-[#ECEEF2] dark:border-slate-800 text-[10px] font-mono-num"
          dir="ltr"
        >
          <span className="text-[#6B7280] dark:text-slate-400">{formatFullTime(activeCandle.time)}</span>
          <span className="text-[#111827] dark:text-slate-200">
            <span className="text-[#6B7280] dark:text-slate-400">O:</span> {formatNum(activeCandle.open, decimals)}
          </span>
          <span className="text-[#10B981] font-bold">
            <span className="text-[#6B7280] dark:text-slate-400 font-normal">H:</span> {formatNum(activeCandle.high, decimals)}
          </span>
          <span className="text-[#EF4444] font-bold">
            <span className="text-[#6B7280] dark:text-slate-400 font-normal">L:</span> {formatNum(activeCandle.low, decimals)}
          </span>
          <span className={activeCandle.close >= activeCandle.open ? 'text-[#10B981] font-bold' : 'text-[#EF4444] font-bold'}>
            <span className="text-[#6B7280] dark:text-slate-400 font-normal">C:</span> {formatNum(activeCandle.close, decimals)}
          </span>
          <span className={activeChangePct >= 0 ? 'text-[#10B981] font-bold' : 'text-[#EF4444] font-bold'}>
            {activeChangePct >= 0 ? '+' : ''}
            {activeChangePct.toFixed(2)}%
          </span>
          {activeCandle.volume > 0 && (
            <span className="text-[#9A7209] dark:text-amber-400 font-bold">
              <span className="text-[#6B7280] dark:text-slate-400 font-normal">Vol:</span> {formatNum(activeCandle.volume, 2)}
            </span>
          )}
        </div>
      )}

      {/* Main Chart Surface (Cohesive Light & Optional Dark) */}
      {visibleCandles.length === 0 ? (
        <div className="h-44 flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#ECEEF2] dark:border-slate-800 text-center px-4">
          <p className="text-xs font-bold text-[#6B7280] dark:text-slate-300">
            جاري تجهيز الرسم البياني للعملة...
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          <div dir="ltr" className="rounded-2xl bg-[#F8F9FB] dark:bg-slate-900/80 border border-[#ECEEF2] dark:border-slate-800 p-1.5 select-none">
            <svg
              ref={svgRef}
              viewBox={`0 0 ${width} ${height}`}
              onPointerMove={handlePointer}
              onPointerDown={handlePointer}
              onPointerLeave={() => setHoverIndex(null)}
              className="w-full h-auto touch-none cursor-crosshair block"
            >
              <defs>
                <linearGradient id={`gcArea-${symbol}`} x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor={isUpLatest ? '#10B981' : '#EF4444'} stopOpacity="0.28" />
                  <stop offset="100%" stopColor={isUpLatest ? '#10B981' : '#EF4444'} stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {/* Horizontal Gridlines & Right Price Scale */}
              {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                const y = padTop + frac * pricePlotH;
                const priceLabel = maxPrice - frac * priceSpan;
                return (
                  <g key={frac}>
                    <line
                      x1={padLeft}
                      x2={width - padRight}
                      y1={y}
                      y2={y}
                      stroke="currentColor"
                      className="text-[#E5E7EB] dark:text-slate-800"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={width - padRight + 6}
                      y={y + 3.5}
                      textAnchor="start"
                      className="fill-[#6B7280] dark:fill-slate-400 text-[10px] font-mono-num"
                    >
                      {formatNum(priceLabel, decimals)}
                    </text>
                  </g>
                );
              })}

              {/* Vertical Gridlines & Bottom Time Axis */}
              {visibleCandles.map((c, idx) => {
                const stride = Math.max(5, Math.floor(visibleCandles.length / 5));
                if (idx % stride !== 0 && idx !== visibleCandles.length - 1) return null;
                const cx = xForIdx(idx);
                return (
                  <g key={`x-${c.time}`}>
                    <line
                      x1={cx}
                      x2={cx}
                      y1={padTop}
                      y2={height - padBottom}
                      stroke="currentColor"
                      className="text-[#ECEEF2] dark:text-slate-800"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={cx}
                      y={height - 6}
                      textAnchor="middle"
                      className="fill-[#6B7280] dark:fill-slate-400 text-[9.5px] font-mono-num"
                    >
                      {formatChartTime(c.time, timeframe)}
                    </text>
                  </g>
                );
              })}

              {/* Right Y-Axis Hairline */}
              <line
                x1={width - padRight}
                x2={width - padRight}
                y1={padTop}
                y2={height - padBottom}
                stroke="currentColor"
                className="text-[#E5E7EB] dark:text-slate-800"
              />

              {/* Bollinger Bands */}
              {showBB && (
                <>
                  <polyline
                    fill="none"
                    stroke="#0EA5E9"
                    strokeWidth={1.1}
                    strokeDasharray="3 2"
                    opacity={0.75}
                    points={stats.bbUpper
                      .map((v, idx) => (v !== null ? `${xForIdx(idx)},${yForPrice(v)}` : null))
                      .filter(Boolean)
                      .join(' ')}
                  />
                  <polyline
                    fill="none"
                    stroke="#0EA5E9"
                    strokeWidth={1.1}
                    strokeDasharray="3 2"
                    opacity={0.75}
                    points={stats.bbLower
                      .map((v, idx) => (v !== null ? `${xForIdx(idx)},${yForPrice(v)}` : null))
                      .filter(Boolean)
                      .join(' ')}
                  />
                </>
              )}

              {/* Volume Histogram Bars */}
              {showVol &&
                visibleCandles.map((c, idx) => {
                  if (c.volume <= 0) return null;
                  const cx = xForIdx(idx);
                  const isUp = c.close >= c.open;
                  const color = isUp ? '#10B981' : '#EF4444';
                  const barH = Math.max(2, (c.volume / maxVol) * volHeight);
                  const barY = height - padBottom - barH;
                  return (
                    <rect
                      key={`vol-${c.time}`}
                      x={cx - candleW / 2}
                      y={barY}
                      width={candleW}
                      height={barH}
                      fill={color}
                      opacity={0.26}
                      rx={1.5}
                    />
                  );
                })}

              {/* Candlesticks OR Smooth Area Line */}
              {chartMode === 'candles' ? (
                visibleCandles.map((c, idx) => {
                  const cx = xForIdx(idx);
                  const isUp = c.close >= c.open;
                  const color = isUp ? '#10B981' : '#EF4444';
                  const yHigh = yForPrice(c.high);
                  const yLow = yForPrice(c.low);
                  const yOpen = yForPrice(c.open);
                  const yClose = yForPrice(c.close);
                  const bodyTop = Math.min(yOpen, yClose);
                  const bodyH = Math.max(2.5, Math.abs(yClose - yOpen));
                  const isHovered = hoverIndex === idx;

                  return (
                    <g key={c.time}>
                      {isHovered && (
                        <rect
                          x={cx - stepX / 2}
                          y={padTop}
                          width={stepX}
                          height={height - padTop - padBottom}
                          fill="#9A7209"
                          opacity={0.07}
                        />
                      )}
                      <line
                        x1={cx}
                        x2={cx}
                        y1={yHigh}
                        y2={yLow}
                        stroke={color}
                        strokeWidth={isHovered ? 2 : 1.5}
                      />
                      <rect
                        x={cx - candleW / 2}
                        y={bodyTop}
                        width={candleW}
                        height={bodyH}
                        fill={color}
                        rx={1.5}
                      />
                    </g>
                  );
                })
              ) : (
                <>
                  <polygon
                    fill={`url(#gcArea-${symbol})`}
                    points={`${xForIdx(0)},${padTop + pricePlotH} ${visibleCandles
                      .map((c, idx) => `${xForIdx(idx)},${yForPrice(c.close)}`)
                      .join(' ')} ${xForIdx(visibleCandles.length - 1)},${padTop + pricePlotH}`}
                  />
                  <polyline
                    fill="none"
                    stroke={isUpLatest ? '#10B981' : '#EF4444'}
                    strokeWidth={2}
                    points={visibleCandles
                      .map((c, idx) => `${xForIdx(idx)},${yForPrice(c.close)}`)
                      .join(' ')}
                  />
                </>
              )}

              {/* MA(7) Gold & MA(25) Violet */}
              {showMA && (
                <>
                  <polyline
                    fill="none"
                    stroke="#D97706"
                    strokeWidth={1.6}
                    points={stats.ma7
                      .map((v, idx) => (v !== null ? `${xForIdx(idx)},${yForPrice(v)}` : null))
                      .filter(Boolean)
                      .join(' ')}
                  />
                  <polyline
                    fill="none"
                    stroke="#8B5CF6"
                    strokeWidth={1.3}
                    points={stats.ma25
                      .map((v, idx) => (v !== null ? `${xForIdx(idx)},${yForPrice(v)}` : null))
                      .filter(Boolean)
                      .join(' ')}
                  />
                </>
              )}

              {/* Live Current Price Line & Tag */}
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={currentY}
                y2={currentY}
                stroke={isUpLatest ? '#10B981' : '#EF4444'}
                strokeWidth={1.1}
                strokeDasharray="4 3"
              />
              <rect
                x={width - padRight + 2}
                y={currentY - 9}
                width={padRight - 5}
                height={18}
                rx={5}
                fill={isUpLatest ? '#10B981' : '#EF4444'}
              />
              <text
                x={width - padRight + (padRight - 3) / 2}
                y={currentY + 3.5}
                textAnchor="middle"
                className="fill-white text-[9.5px] font-extrabold font-mono-num"
              >
                {formatNum(currentPrice, decimals)}
              </text>

              {/* Crosshair Overlay */}
              {hoverIndex !== null && activeCandle && (
                <g pointerEvents="none">
                  <line
                    x1={xForIdx(hoverIndex)}
                    x2={xForIdx(hoverIndex)}
                    y1={padTop}
                    y2={height - padBottom}
                    stroke="#9A7209"
                    strokeWidth={1}
                    strokeDasharray="3 3"
                  />
                  <line
                    x1={padLeft}
                    x2={width - padRight}
                    y1={yForPrice(activeCandle.close)}
                    y2={yForPrice(activeCandle.close)}
                    stroke="#9A7209"
                    strokeWidth={1}
                    strokeDasharray="3 3"
                  />
                  <rect
                    x={width - padRight + 2}
                    y={yForPrice(activeCandle.close) - 9}
                    width={padRight - 5}
                    height={18}
                    rx={5}
                    fill="#111827"
                  />
                  <text
                    x={width - padRight + (padRight - 3) / 2}
                    y={yForPrice(activeCandle.close) + 3.5}
                    textAnchor="middle"
                    className="fill-white text-[9.5px] font-bold font-mono-num"
                  >
                    {formatNum(activeCandle.close, decimals)}
                  </text>
                  <rect
                    x={Math.min(width - padRight - 46, Math.max(padLeft, xForIdx(hoverIndex) - 24))}
                    y={height - padBottom + 3}
                    width={48}
                    height={16}
                    rx={4}
                    fill="#111827"
                  />
                  <text
                    x={Math.min(width - padRight - 22, Math.max(padLeft + 24, xForIdx(hoverIndex)))}
                    y={height - 8}
                    textAnchor="middle"
                    className="fill-white text-[9px] font-bold font-mono-num"
                  >
                    {formatChartTime(activeCandle.time, timeframe)}
                  </text>
                </g>
              )}
            </svg>
          </div>

          {/* Plotted RSI Sub-Pane */}
          {showRSI && (
            <div className="rounded-2xl bg-[#F8F9FB] dark:bg-slate-900/80 border border-[#ECEEF2] dark:border-slate-800 p-2">
              <div className="flex items-center justify-between text-[10px] font-mono-num mb-1 px-1">
                <span className="text-[#6B7280] dark:text-slate-400">مؤشر القوة النسبية RSI(14)</span>
                <strong className="text-[#9A7209] dark:text-amber-400">
                  {latestRsi !== undefined && latestRsi !== null ? latestRsi.toFixed(2) : '50.00'}
                </strong>
              </div>
              <div dir="ltr">
                <svg viewBox={`0 0 ${width} 52`} className="w-full h-auto block">
                <line x1={padLeft} x2={width - padRight} y1={17} y2={17} stroke="currentColor" className="text-[#E5E7EB] dark:text-slate-800" strokeDasharray="3 3" />
                <line x1={padLeft} x2={width - padRight} y1={35} y2={35} stroke="currentColor" className="text-[#E5E7EB] dark:text-slate-800" strokeDasharray="3 3" />
                <text x={width - padRight + 6} y={20} className="fill-[#6B7280] text-[9px] font-mono-num">70</text>
                <text x={width - padRight + 6} y={38} className="fill-[#6B7280] text-[9px] font-mono-num">30</text>
                {rsiPoints && (
                  <polyline fill="none" stroke="#9A7209" strokeWidth={1.6} points={rsiPoints} />
                )}
                </svg>
              </div>
            </div>
          )}

          {/* Plotted MACD Sub-Pane */}
          {showMACD && (
            <div className="rounded-2xl bg-[#F8F9FB] dark:bg-slate-900/80 border border-[#ECEEF2] dark:border-slate-800 p-2">
              <div className="flex items-center justify-between text-[10px] font-mono-num mb-1 px-1">
                <span className="text-[#6B7280] dark:text-slate-400">مؤشر MACD (12, 26, 9)</span>
                <strong className="text-sky-600 dark:text-sky-400">
                  {latestMacd !== undefined ? latestMacd.toFixed(6) : '0.000000'}
                </strong>
              </div>
              <div dir="ltr">
                <svg viewBox={`0 0 ${width} 52`} className="w-full h-auto block">
                <line x1={padLeft} x2={width - padRight} y1={26} y2={26} stroke="currentColor" className="text-[#E5E7EB] dark:text-slate-800" strokeDasharray="2 2" />
                {stats.macdHist.map((h, idx) => {
                  const cx = xForIdx(idx);
                  const yZero = 26;
                  const yVal = yForMacd(h);
                  const top = Math.min(yZero, yVal);
                  const barH = Math.max(1.5, Math.abs(yVal - yZero));
                  return (
                    <rect
                      key={idx}
                      x={cx - Math.max(2, candleW / 2)}
                      y={top}
                      width={Math.max(4, candleW)}
                      height={barH}
                      fill={h >= 0 ? '#10B981' : '#EF4444'}
                      opacity={0.75}
                    />
                  );
                })}
                <polyline
                  fill="none"
                  stroke="#D97706"
                  strokeWidth={1.3}
                  points={stats.macdLine.map((v, idx) => `${xForIdx(idx)},${yForMacd(v)}`).join(' ')}
                />
                <polyline
                  fill="none"
                  stroke="#0EA5E9"
                  strokeWidth={1.2}
                  points={stats.signalLine.map((v, idx) => `${xForIdx(idx)},${yForMacd(v)}`).join(' ')}
                />
                </svg>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
