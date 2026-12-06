import React, { useMemo, useRef, useState } from 'react';
import { BarChart2, CandlestickChart as CandleIcon, LineChart, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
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
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export const CandlestickChart: React.FC<Props> = ({
  symbol,
  candles,
  timeframe,
  onTimeframeChange,
  hasRealTrades = false,
  isNative = false,
}) => {
  const [chartMode, setChartMode] = useState<'candles' | 'line'>('candles');
  const [showMA, setShowMA] = useState(true);
  const [showBB, setShowBB] = useState(false);
  const [showVol, setShowVol] = useState(true);
  const [showRSI, setShowRSI] = useState(true);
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
    const sma20 = calcSMA(closes, Math.min(20, Math.max(4, closes.length)));
    const periodLen = Math.min(20, Math.max(4, closes.length));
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

  // SVG Layout Geometry
  const width = 780;
  const height = 290;
  const padLeft = 14;
  const padRight = 78; // right Y-axis price column like Binance / TradingView
  const padTop = 16;
  const padBottom = 26;
  const chartW = width - padLeft - padRight;
  const volHeight = showVol ? 46 : 0;
  const pricePlotH = height - padTop - padBottom - (showVol ? volHeight + 10 : 0);

  const rawMin = visibleCandles.length > 0 ? Math.min(...visibleCandles.map((c) => c.low)) : 1;
  const rawMax = visibleCandles.length > 0 ? Math.max(...visibleCandles.map((c) => c.high)) : 1;
  const rawSpan = rawMax - rawMin;
  const margin = rawSpan < 1e-8 ? Math.max(rawMax * 0.002, 0.0005) : rawSpan * 0.12;
  const minPrice = Math.max(0.000001, rawMin - margin);
  const maxPrice = rawMax + margin;
  const priceSpan = Math.max(maxPrice - minPrice, 1e-8);
  const maxVol = visibleCandles.length > 0 ? Math.max(...visibleCandles.map((c) => c.volume), 1) : 1;

  const yForPrice = (p: number) =>
    padTop + ((maxPrice - p) / priceSpan) * pricePlotH;

  const stepX = visibleCandles.length > 0 ? chartW / visibleCandles.length : 20;
  const candleW = Math.max(4, Math.min(14, stepX * 0.64));
  const xForIdx = (idx: number) => padLeft + idx * stepX + stepX / 2;

  const latestCandle = visibleCandles.at(-1);
  const firstCandle = visibleCandles[0];
  const activeIdx =
    hoverIndex !== null && hoverIndex >= 0 && hoverIndex < visibleCandles.length
      ? hoverIndex
      : Math.max(0, visibleCandles.length - 1);
  const activeCandle = visibleCandles[activeIdx];

  const periodHigh = visibleCandles.length > 0 ? Math.max(...visibleCandles.map((c) => c.high)) : 1;
  const periodLow = visibleCandles.length > 0 ? Math.min(...visibleCandles.map((c) => c.low)) : 1;
  const periodVol = visibleCandles.reduce((acc, c) => acc + c.volume, 0);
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

  // RSI Path
  const rsiPoints = stats.rsi
    .map((v, idx) => {
      if (v === null) return null;
      const y = 6 + ((100 - v) / 100) * 44;
      return `${xForIdx(idx).toFixed(1)},${y.toFixed(1)}`;
    })
    .filter(Boolean)
    .join(' ');

  // MACD bounds
  const macdMaxAbs = Math.max(
    1e-6,
    ...stats.macdLine.map((v) => Math.abs(v)),
    ...stats.signalLine.map((v) => Math.abs(v)),
    ...stats.macdHist.map((v) => Math.abs(v))
  );
  const yForMacd = (v: number) => 28 - (v / macdMaxAbs) * 22;

  return (
    <div className="rounded-[24px] bg-[#0B0E11] border border-[#1E2329] text-slate-100 p-3.5 sm:p-4 space-y-3 shadow-lg">
      {/* Top Crypto Pair & 24h Metrics Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E2329] pb-3">
        <div className="flex items-center gap-3 flex-wrap">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-extrabold text-white font-mono-num tracking-tight">
                {isNative ? 'GCO / USD' : `${symbol} / GCO`}
              </span>
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                  isNative
                    ? 'bg-emerald-500/15 text-[#0ECB81]'
                    : hasRealTrades
                    ? 'bg-[#F0B90B]/15 text-[#F0B90B]'
                    : 'bg-slate-800 text-slate-300'
                }`}
              >
                {isNative
                  ? 'ربط مستقر 1:1 USD'
                  : hasRealTrades
                  ? 'سوق مباشر'
                  : 'سعر مرجعي'}
              </span>
            </div>
            <div className="flex items-baseline gap-2.5 mt-1">
              <span
                className={`text-xl font-extrabold font-mono-num ${
                  isUpLatest ? 'text-[#0ECB81]' : 'text-[#F6465D]'
                }`}
              >
                {formatNum(currentPrice, decimals)}
              </span>
              <span
                className={`text-xs font-bold font-mono-num px-1.5 py-0.5 rounded ${
                  periodChangePct > 0.001
                    ? 'bg-[#0ECB81]/15 text-[#0ECB81]'
                    : periodChangePct < -0.001
                    ? 'bg-[#F6465D]/15 text-[#F6465D]'
                    : 'bg-slate-800 text-slate-300'
                }`}
                dir="ltr"
              >
                {periodChangePct >= 0 ? '+' : ''}
                {periodChangePct.toFixed(2)}%
              </span>
            </div>
          </div>
        </div>

        {/* Period High / Low / Volume Strip */}
        <div className="grid grid-cols-3 gap-4 text-[11px] font-mono-num">
          <div>
            <p className="text-slate-400 text-[10px]">أعلى سعر</p>
            <p className="font-bold text-slate-100 mt-0.5">{formatNum(periodHigh, decimals)}</p>
          </div>
          <div>
            <p className="text-slate-400 text-[10px]">أدنى سعر</p>
            <p className="font-bold text-slate-100 mt-0.5">{formatNum(periodLow, decimals)}</p>
          </div>
          <div>
            <p className="text-slate-400 text-[10px]">حجم التداول</p>
            <p className="font-bold text-[#F0B90B] mt-0.5">{formatNum(periodVol, 2)}</p>
          </div>
        </div>
      </div>

      {/* Timeframes + Chart Mode + Zoom + Technical Indicator Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 bg-[#161A1E] p-1 rounded-xl overflow-x-auto no-scrollbar">
          {TIMEFRAMES.map((tf) => (
            <button
              key={tf.id}
              type="button"
              onClick={() => onTimeframeChange(tf.id)}
              className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition whitespace-nowrap ${
                timeframe === tf.id
                  ? 'bg-[#F0B90B] text-[#0B0E11]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {tf.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <div className="flex items-center bg-[#161A1E] p-0.5 rounded-lg">
            <button
              type="button"
              onClick={() => setChartMode('candles')}
              title="شموع يابانية"
              className={`px-2 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 transition ${
                chartMode === 'candles'
                  ? 'bg-[#2B3139] text-[#F0B90B]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <CandleIcon className="w-3.5 h-3.5" />
              <span>شموع</span>
            </button>
            <button
              type="button"
              onClick={() => setChartMode('line')}
              title="مخطط خطي"
              className={`px-2 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 transition ${
                chartMode === 'line'
                  ? 'bg-[#2B3139] text-[#F0B90B]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <LineChart className="w-3.5 h-3.5" />
              <span>خطي</span>
            </button>
          </div>

          <div className="flex items-center bg-[#161A1E] p-0.5 rounded-lg">
            <button
              type="button"
              onClick={() => setVisibleCount((c) => Math.max(14, c - 8))}
              title="تكبير"
              className="p-1 text-slate-400 hover:text-white"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setVisibleCount((c) => Math.min(candles.length || 36, c + 8))}
              title="تصغير"
              className="p-1 text-slate-400 hover:text-white"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setVisibleCount(36)}
              title="إعادة ضبط"
              className="p-1 text-slate-400 hover:text-white"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Indicators Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-1.5 flex-wrap">
          {[
            { id: 'MA', label: 'MA(7/25)', active: showMA, toggle: () => setShowMA((v) => !v) },
            { id: 'BB', label: 'BOLL', active: showBB, toggle: () => setShowBB((v) => !v) },
            { id: 'VOL', label: 'الحجم', active: showVol, toggle: () => setShowVol((v) => !v) },
            { id: 'RSI', label: 'RSI(14)', active: showRSI, toggle: () => setShowRSI((v) => !v) },
            { id: 'MACD', label: 'MACD', active: showMACD, toggle: () => setShowMACD((v) => !v) },
          ].map((ind) => (
            <button
              key={ind.id}
              type="button"
              onClick={ind.toggle}
              className={`px-2 py-0.5 rounded-md border text-[10px] font-bold transition ${
                ind.active
                  ? 'border-[#F0B90B]/60 bg-[#F0B90B]/15 text-[#F0B90B]'
                  : 'border-[#2B3139] text-slate-400 hover:text-slate-200'
              }`}
            >
              {ind.label}
            </button>
          ))}
        </div>

        {showMA && (
          <div className="flex items-center gap-3 font-mono-num text-[10px]">
            <span className="text-[#F0B90B]">
              MA(7): {activeMa7 !== null && activeMa7 !== undefined ? formatNum(activeMa7, decimals) : '—'}
            </span>
            <span className="text-violet-400">
              MA(25): {activeMa25 !== null && activeMa25 !== undefined ? formatNum(activeMa25, decimals) : '—'}
            </span>
          </div>
        )}
      </div>

      {/* Dynamic OHLCV Crosshair Header Strip */}
      {activeCandle && (
        <div
          className="flex flex-wrap items-center gap-x-3 gap-y-1 px-2.5 py-1.5 rounded-xl bg-[#161A1E] text-[10px] font-mono-num"
          dir="ltr"
        >
          <span className="text-slate-400">{formatFullTime(activeCandle.time)}</span>
          <span>
            <span className="text-slate-400">O:</span>{' '}
            <strong className="text-white">{formatNum(activeCandle.open, decimals)}</strong>
          </span>
          <span>
            <span className="text-slate-400">H:</span>{' '}
            <strong className="text-[#0ECB81]">{formatNum(activeCandle.high, decimals)}</strong>
          </span>
          <span>
            <span className="text-slate-400">L:</span>{' '}
            <strong className="text-[#F6465D]">{formatNum(activeCandle.low, decimals)}</strong>
          </span>
          <span>
            <span className="text-slate-400">C:</span>{' '}
            <strong className={activeCandle.close >= activeCandle.open ? 'text-[#0ECB81]' : 'text-[#F6465D]'}>
              {formatNum(activeCandle.close, decimals)}
            </strong>
          </span>
          <span className={activeChangePct >= 0 ? 'text-[#0ECB81]' : 'text-[#F6465D]'}>
            {activeChangePct >= 0 ? '+' : ''}
            {activeChangePct.toFixed(2)}%
          </span>
          {activeCandle.volume > 0 && (
            <span>
              <span className="text-slate-400">Vol:</span>{' '}
              <strong className="text-[#F0B90B]">{formatNum(activeCandle.volume, 2)}</strong>
            </span>
          )}
        </div>
      )}

      {/* Main TradingView-Style SVG Canvas */}
      {visibleCandles.length === 0 ? (
        <div className="h-64 flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#2B3139] text-center px-4">
          <BarChart2 className="w-7 h-7 text-[#F0B90B] mb-2" />
          <p className="text-xs font-bold text-slate-300">جاري تجهيز بيانات الشموع الرقمية...</p>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="rounded-xl bg-[#0B0E11] border border-[#1E2329] overflow-hidden select-none">
            <svg
              ref={svgRef}
              viewBox={`0 0 ${width} ${height}`}
              onPointerMove={handlePointer}
              onPointerDown={handlePointer}
              onPointerLeave={() => setHoverIndex(null)}
              className="w-full h-64 sm:h-72 touch-none cursor-crosshair block"
            >
              <defs>
                <linearGradient id={`gcArea-${symbol}`} x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor={isUpLatest ? '#0ECB81' : '#F6465D'} stopOpacity="0.32" />
                  <stop offset="100%" stopColor={isUpLatest ? '#0ECB81' : '#F6465D'} stopOpacity="0.01" />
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
                      stroke="#1E2329"
                      strokeWidth={1}
                      strokeDasharray="3 3"
                    />
                    <text
                      x={width - padRight + 8}
                      y={y + 3.5}
                      textAnchor="start"
                      className="fill-slate-400 text-[10px] font-mono-num"
                    >
                      {formatNum(priceLabel, decimals)}
                    </text>
                  </g>
                );
              })}

              {/* Vertical Gridlines & Bottom Time Axis */}
              {visibleCandles.map((c, idx) => {
                const stride = Math.max(4, Math.floor(visibleCandles.length / 6));
                if (idx % stride !== 0 && idx !== visibleCandles.length - 1) return null;
                const cx = xForIdx(idx);
                return (
                  <g key={`x-${c.time}`}>
                    <line
                      x1={cx}
                      x2={cx}
                      y1={padTop}
                      y2={height - padBottom}
                      stroke="#1E2329"
                      strokeWidth={1}
                      strokeDasharray="3 3"
                    />
                    <text
                      x={cx}
                      y={height - 8}
                      textAnchor="middle"
                      className="fill-slate-500 text-[9.5px] font-mono-num"
                    >
                      {formatChartTime(c.time, timeframe)}
                    </text>
                  </g>
                );
              })}

              {/* Right Y-Axis Divider */}
              <line
                x1={width - padRight}
                x2={width - padRight}
                y1={0}
                y2={height - padBottom}
                stroke="#1E2329"
                strokeWidth={1}
              />

              {/* Bollinger Bands */}
              {showBB && (
                <>
                  <polyline
                    fill="none"
                    stroke="#38BDF8"
                    strokeWidth={1.1}
                    strokeDasharray="3 2"
                    opacity={0.7}
                    points={stats.bbUpper
                      .map((v, idx) => (v !== null ? `${xForIdx(idx)},${yForPrice(v)}` : null))
                      .filter(Boolean)
                      .join(' ')}
                  />
                  <polyline
                    fill="none"
                    stroke="#38BDF8"
                    strokeWidth={1.1}
                    strokeDasharray="3 2"
                    opacity={0.7}
                    points={stats.bbLower
                      .map((v, idx) => (v !== null ? `${xForIdx(idx)},${yForPrice(v)}` : null))
                      .filter(Boolean)
                      .join(' ')}
                  />
                </>
              )}

              {/* Volume Histogram Bars (Bottom Pane) */}
              {showVol &&
                visibleCandles.map((c, idx) => {
                  if (c.volume <= 0) return null;
                  const cx = xForIdx(idx);
                  const isUp = c.close >= c.open;
                  const color = isUp ? '#0ECB81' : '#F6465D';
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
                      opacity={0.32}
                      rx={1}
                    />
                  );
                })}

              {/* Candlestick Bars OR Smooth Area Line */}
              {chartMode === 'candles' ? (
                visibleCandles.map((c, idx) => {
                  const cx = xForIdx(idx);
                  const isUp = c.close >= c.open;
                  const color = isUp ? '#0ECB81' : '#F6465D';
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
                          fill="#FFFFFF"
                          opacity={0.04}
                        />
                      )}
                      <line
                        x1={cx}
                        x2={cx}
                        y1={yHigh}
                        y2={yLow}
                        stroke={color}
                        strokeWidth={isHovered ? 2 : 1.4}
                      />
                      <rect
                        x={cx - candleW / 2}
                        y={bodyTop}
                        width={candleW}
                        height={bodyH}
                        fill={color}
                        rx={1}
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
                    stroke={isUpLatest ? '#0ECB81' : '#F6465D'}
                    strokeWidth={2}
                    points={visibleCandles
                      .map((c, idx) => `${xForIdx(idx)},${yForPrice(c.close)}`)
                      .join(' ')}
                  />
                </>
              )}

              {/* MA(7) & MA(25) Overlays */}
              {showMA && (
                <>
                  <polyline
                    fill="none"
                    stroke="#F0B90B"
                    strokeWidth={1.5}
                    points={stats.ma7
                      .map((v, idx) => (v !== null ? `${xForIdx(idx)},${yForPrice(v)}` : null))
                      .filter(Boolean)
                      .join(' ')}
                  />
                  <polyline
                    fill="none"
                    stroke="#A855F7"
                    strokeWidth={1.4}
                    points={stats.ma25
                      .map((v, idx) => (v !== null ? `${xForIdx(idx)},${yForPrice(v)}` : null))
                      .filter(Boolean)
                      .join(' ')}
                  />
                </>
              )}

              {/* Live Current Price Line + Highlighted Y-Axis Price Badge */}
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={currentY}
                y2={currentY}
                stroke={isUpLatest ? '#0ECB81' : '#F6465D'}
                strokeWidth={1}
                strokeDasharray="4 3"
                opacity={0.85}
              />
              <rect
                x={width - padRight + 2}
                y={currentY - 9}
                width={padRight - 6}
                height={18}
                rx={4}
                fill={isUpLatest ? '#0ECB81' : '#F6465D'}
              />
              <text
                x={width - padRight + (padRight - 4) / 2}
                y={currentY + 3.5}
                textAnchor="middle"
                className="fill-[#0B0E11] text-[9.5px] font-extrabold font-mono-num"
              >
                {formatNum(currentPrice, decimals)}
              </text>

              {/* Interactive Hover Crosshair */}
              {hoverIndex !== null && activeCandle && (
                <g pointerEvents="none">
                  <line
                    x1={xForIdx(hoverIndex)}
                    x2={xForIdx(hoverIndex)}
                    y1={padTop}
                    y2={height - padBottom}
                    stroke="#94A3B8"
                    strokeWidth={1}
                    strokeDasharray="3 3"
                  />
                  <line
                    x1={padLeft}
                    x2={width - padRight}
                    y1={yForPrice(activeCandle.close)}
                    y2={yForPrice(activeCandle.close)}
                    stroke="#94A3B8"
                    strokeWidth={1}
                    strokeDasharray="3 3"
                  />
                  <rect
                    x={width - padRight + 2}
                    y={yForPrice(activeCandle.close) - 9}
                    width={padRight - 6}
                    height={18}
                    rx={4}
                    fill="#334155"
                  />
                  <text
                    x={width - padRight + (padRight - 4) / 2}
                    y={yForPrice(activeCandle.close) + 3.5}
                    textAnchor="middle"
                    className="fill-white text-[9.5px] font-bold font-mono-num"
                  >
                    {formatNum(activeCandle.close, decimals)}
                  </text>
                  <rect
                    x={Math.min(width - padRight - 46, Math.max(padLeft, xForIdx(hoverIndex) - 24))}
                    y={height - padBottom + 4}
                    width={48}
                    height={17}
                    rx={4}
                    fill="#334155"
                  />
                  <text
                    x={Math.min(width - padRight - 22, Math.max(padLeft + 24, xForIdx(hoverIndex)))}
                    y={height - 10}
                    textAnchor="middle"
                    className="fill-white text-[9px] font-bold font-mono-num"
                  >
                    {formatChartTime(activeCandle.time, timeframe)}
                  </text>
                </g>
              )}
            </svg>
          </div>

          {/* RSI(14) Plotted Sub-Pane */}
          {showRSI && (
            <div className="rounded-xl bg-[#0B0E11] border border-[#1E2329] p-2">
              <div className="flex items-center justify-between text-[10px] font-mono-num mb-1 px-1">
                <span className="text-slate-400">مؤشر القوة النسبية RSI(14)</span>
                <strong className="text-[#F0B90B]">
                  {latestRsi !== undefined && latestRsi !== null ? latestRsi.toFixed(2) : '50.00'}
                </strong>
              </div>
              <svg viewBox={`0 0 ${width} 56`} className="w-full h-12 block">
                <line x1={padLeft} x2={width - padRight} y1={19} y2={19} stroke="#2B3139" strokeDasharray="3 3" />
                <line x1={padLeft} x2={width - padRight} y1={37} y2={37} stroke="#2B3139" strokeDasharray="3 3" />
                <text x={width - padRight + 8} y={22} className="fill-slate-500 text-[9px] font-mono-num">70</text>
                <text x={width - padRight + 8} y={40} className="fill-slate-500 text-[9px] font-mono-num">30</text>
                {rsiPoints && (
                  <polyline fill="none" stroke="#F0B90B" strokeWidth={1.6} points={rsiPoints} />
                )}
              </svg>
            </div>
          )}

          {/* MACD Plotted Sub-Pane */}
          {showMACD && (
            <div className="rounded-xl bg-[#0B0E11] border border-[#1E2329] p-2">
              <div className="flex items-center justify-between text-[10px] font-mono-num mb-1 px-1">
                <span className="text-slate-400">مؤشر MACD (12, 26, 9)</span>
                <strong className="text-sky-400">
                  {latestMacd !== undefined ? latestMacd.toFixed(6) : '0.000000'}
                </strong>
              </div>
              <svg viewBox={`0 0 ${width} 56`} className="w-full h-12 block">
                <line x1={padLeft} x2={width - padRight} y1={28} y2={28} stroke="#2B3139" strokeDasharray="2 2" />
                {stats.macdHist.map((h, idx) => {
                  const cx = xForIdx(idx);
                  const yZero = 28;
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
                      fill={h >= 0 ? '#0ECB81' : '#F6465D'}
                      opacity={0.75}
                    />
                  );
                })}
                <polyline
                  fill="none"
                  stroke="#F0B90B"
                  strokeWidth={1.3}
                  points={stats.macdLine.map((v, idx) => `${xForIdx(idx)},${yForMacd(v)}`).join(' ')}
                />
                <polyline
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth={1.2}
                  points={stats.signalLine.map((v, idx) => `${xForIdx(idx)},${yForMacd(v)}`).join(' ')}
                />
              </svg>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
