import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Award,
  Droplets,
  Edit3,
  ExternalLink,
  Flame,
  Globe,
  MessageCircle,
  Search,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  BottomSheet,
  CoinAvatar,
  EmptyStateCard,
  formatNum,
  NATIVE_GCO_LOGO,
  SubPageHeader,
  VerifiedBadge,
} from '../ui/PagePrimitives.tsx';

export const CoinDetailView: React.FC = () => {
  const { lang, user, selectedCoinSymbol, apiFetch, navigateMore, pushToast, wsTick } = useApp();
  const isAr = lang === 'ar';

  const [detail, setDetail] = useState<any>(null);
  const [exchangeData, setExchangeData] = useState<any>(null);
  const [userWallet, setUserWallet] = useState<any>(null);
  const [timeframe, setTimeframe] = useState<'1m' | '5m' | '15m' | '1h' | '4h' | '1d'>('1h');
  const [loading, setLoading] = useState(true);

  const [editOpen, setEditOpen] = useState(false);
  const [editDesc, setEditDesc] = useState('');
  const [editTg, setEditTg] = useState('');
  const [editTw, setEditTw] = useState('');
  const [editWeb, setEditWeb] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const loadCoin = async () => {
    setLoading(true);
    try {
      const [cRes, ovRes] = await Promise.all([
        apiFetch(`/api/coins/${encodeURIComponent(selectedCoinSymbol || 'GCO')}`),
        apiFetch('/api/overview'),
      ]);
      setDetail(cRes);
      const w = (ovRes.wallets || []).find((row: any) => row.coinId === cRes.coin.id);
      setUserWallet(w || null);
      setEditDesc(cRes.coin.description || '');
      setEditTg(cRes.coin.telegramUrl || '');
      setEditTw(cRes.coin.twitterUrl || '');
      setEditWeb(cRes.coin.websiteUrl || '');

      if (!cRes.coin.isNative) {
        const exRes = await apiFetch(
          `/api/exchange/${cRes.coin.id}?timeframe=${timeframe}`
        ).catch(() => null);
        setExchangeData(exRes);
      } else {
        setExchangeData(null);
      }
    } catch {
      // handled gracefully
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCoin();
  }, [selectedCoinSymbol, timeframe, wsTick]);

  const coin = detail?.coin;
  const pool = detail?.pool;
  const candles: Array<{ time: number; open: number; high: number; low: number; close: number }> =
    exchangeData?.candles || [];

  const latestCandle = candles[candles.length - 1];
  const priceNow = Number(coin?.priceGco || 1);
  const openPrice = latestCandle?.open ?? priceNow;
  const highPrice = latestCandle?.high ?? priceNow;
  const lowPrice = latestCandle?.low ?? priceNow;
  const closePrice = latestCandle?.close ?? priceNow;

  const canEdit =
    coin &&
    (coin.creatorUserId === user?.id || ['admin', 'super_admin'].includes(user?.role || ''));

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!coin) return;
    setSavingEdit(true);
    try {
      await apiFetch(`/api/coins/${coin.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          description: editDesc,
          telegramUrl: editTg,
          twitterUrl: editTw,
          websiteUrl: editWeb,
        }),
      });
      pushToast(isAr ? 'تم تحديث بيانات العملة' : 'Coin updated', undefined, 'success');
      setEditOpen(false);
      loadCoin();
    } catch (err: any) {
      pushToast(isAr ? 'خطأ' : 'Error', err.message, 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const tfOptions: Array<{ id: typeof timeframe; labelAr: string; labelEn: string }> = [
    { id: '1m', labelAr: 'دقيقة', labelEn: '1m' },
    { id: '5m', labelAr: '5 د', labelEn: '5m' },
    { id: '15m', labelAr: '15 د', labelEn: '15m' },
    { id: '1h', labelAr: 'ساعة', labelEn: '1h' },
    { id: '4h', labelAr: '4 س', labelEn: '4h' },
    { id: '1d', labelAr: 'يوم', labelEn: '1d' },
  ];

  // Build SVG polyline from candles or flat peg line
  const renderChart = () => {
    if (coin?.isNative || candles.length === 0) {
      return (
        <div className="h-44 rounded-2xl bg-[#F8F9FB] dark:bg-slate-900 flex flex-col items-center justify-center relative overflow-hidden p-4">
          <svg viewBox="0 0 320 100" className="w-full h-24">
            <line
              x1="10"
              y1="50"
              x2="310"
              y2="50"
              stroke="#9A7209"
              strokeWidth="2.5"
              strokeDasharray={coin?.isNative ? undefined : '4 4'}
            />
          </svg>
          <p className="text-xs font-bold text-[#9A7209] dark:text-amber-400">
            {coin?.isNative
              ? isAr
                ? '1.00 GCO ثابت بالتصميم (1 USD)'
                : '1.00 GCO Fixed Peg (1 USD)'
              : isAr
              ? `السعر الحالي ${formatNum(priceNow, 4)} GCO · بانتظار أول صفقة`
              : `Current Price ${formatNum(priceNow, 4)} GCO · Awaiting first trade`}
          </p>
        </div>
      );
    }

    const minV = Math.min(...candles.map((c) => c.low));
    const maxV = Math.max(...candles.map((c) => c.high));
    const range = Math.max(1e-6, maxV - minV);
    const width = 320;
    const height = 130;
    const step = width / Math.max(1, candles.length);

    return (
      <div className="h-44 rounded-2xl bg-[#F8F9FB] dark:bg-slate-900 p-3 flex items-center justify-center">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full">
          {candles.slice(-24).map((c, idx, arr) => {
            const x = (idx + 0.5) * (width / Math.max(1, arr.length));
            const yHigh = height - 10 - ((c.high - minV) / range) * (height - 20);
            const yLow = height - 10 - ((c.low - minV) / range) * (height - 20);
            const yOpen = height - 10 - ((c.open - minV) / range) * (height - 20);
            const yClose = height - 10 - ((c.close - minV) / range) * (height - 20);
            const bullish = c.close >= c.open;
            const color = bullish ? '#10B981' : '#EF4444';
            const bodyY = Math.min(yOpen, yClose);
            const bodyH = Math.max(3, Math.abs(yClose - yOpen));
            const barW = Math.max(4, Math.min(12, step * 0.55));
            return (
              <g key={c.time}>
                <line x1={x} y1={yHigh} x2={x} y2={yLow} stroke={color} strokeWidth="1.5" />
                <rect
                  x={x - barW / 2}
                  y={bodyY}
                  width={barW}
                  height={bodyH}
                  rx="2"
                  fill={color}
                />
              </g>
            );
          })}
        </svg>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <SubPageHeader
        title={coin ? `${coin.symbol} · ${coin.name}` : selectedCoinSymbol}
        subtitle={coin?.internalCoinId || (isAr ? 'تفاصيل العملة' : 'Coin Details')}
        action={
          canEdit ? (
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              className="gc-btn-gold-soft px-3.5 py-2 text-xs flex items-center gap-1.5"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>{isAr ? 'تعديل' : 'Edit'}</span>
            </button>
          ) : undefined
        }
      />

      {loading || !coin ? (
        <div className="gc-card p-8 text-center text-xs text-[#6B7280]">
          {isAr ? 'جاري تحميل بيانات العملة...' : 'Loading coin details...'}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Chart & OHLC */}
          <div className="lg:col-span-7 space-y-5">
            <div className="gc-card p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <CoinAvatar
                    symbol={coin.symbol}
                    logoUrl={coin.logoUrl}
                    isNative={coin.isNative}
                    size="lg"
                  />
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-lg font-extrabold text-[#111827] dark:text-white">
                        {coin.name}
                      </span>
                      {(coin.isNative || coin.isFeatured) && <VerifiedBadge />}
                    </div>
                    <p className="font-mono-num text-2xl font-extrabold text-[#9A7209] dark:text-amber-400 mt-0.5">
                      {formatNum(coin.priceGco, coin.isNative ? 2 : 6)} GCO
                    </p>
                  </div>
                </div>
                {coin.isNative && (
                  <span className="text-xs font-bold text-[#10B981]">
                    {isAr ? 'ثابت 1 USD' : 'Fixed 1 USD'}
                  </span>
                )}
              </div>

              {!coin.isNative && (
                <div className="gc-pill-track grid grid-cols-6 gap-1">
                  {tfOptions.map((tf) => (
                    <button
                      key={tf.id}
                      type="button"
                      onClick={() => setTimeframe(tf.id)}
                      className={`min-h-[34px] text-[11px] transition ${
                        timeframe === tf.id
                          ? 'gc-pill-active'
                          : 'text-[#6B7280] dark:text-slate-300 font-semibold'
                      }`}
                    >
                      {isAr ? tf.labelAr : tf.labelEn}
                    </button>
                  ))}
                </div>
              )}

              {renderChart()}

              {/* 2x2 OHLC Grid */}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-2xl bg-[#F8F9FB] dark:bg-slate-900">
                  <p className="text-[11px] text-[#6B7280]">{isAr ? 'الافتتاح' : 'Open'}</p>
                  <p className="font-mono-num text-sm font-bold text-[#111827] dark:text-white mt-0.5">
                    {formatNum(openPrice, 4)} GCO
                  </p>
                </div>
                <div className="p-3 rounded-2xl bg-[#F8F9FB] dark:bg-slate-900">
                  <p className="text-[11px] text-[#6B7280]">{isAr ? 'الإغلاق' : 'Close'}</p>
                  <p className="font-mono-num text-sm font-bold text-[#111827] dark:text-white mt-0.5">
                    {formatNum(closePrice, 4)} GCO
                  </p>
                </div>
                <div className="p-3 rounded-2xl bg-[#F8F9FB] dark:bg-slate-900">
                  <p className="text-[11px] text-[#6B7280]">{isAr ? 'الأعلى' : 'High'}</p>
                  <p className="font-mono-num text-sm font-bold text-[#10B981] mt-0.5">
                    {formatNum(highPrice, 4)} GCO
                  </p>
                </div>
                <div className="p-3 rounded-2xl bg-[#F8F9FB] dark:bg-slate-900">
                  <p className="text-[11px] text-[#6B7280]">{isAr ? 'الأدنى' : 'Low'}</p>
                  <p className="font-mono-num text-sm font-bold text-red-500 mt-0.5">
                    {formatNum(lowPrice, 4)} GCO
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Right Info, Supply, Balance, Actions */}
          <div className="lg:col-span-5 space-y-5">
            <div className="gc-card p-5 space-y-3">
              <div className="flex justify-between text-xs">
                <span className="text-[#6B7280]">{isAr ? 'رصيدك الحالي' : 'Your Balance'}</span>
                <span className="font-mono-num font-extrabold text-[#111827] dark:text-white">
                  {formatNum(userWallet?.available || 0, 4)} {coin.symbol}
                </span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-[#6B7280]">{isAr ? 'المعروض الكلي' : 'Total Supply'}</span>
                <span className="font-mono-num font-bold text-[#111827] dark:text-white">
                  {formatNum(coin.totalSupply, 2)} {coin.symbol}
                </span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-[#6B7280]">{isAr ? 'الكمية المحروقة' : 'Burned Amount'}</span>
                <span className="font-mono-num font-bold text-amber-600">
                  {formatNum(coin.burnedAmount || 0, 2)} {coin.symbol}
                </span>
              </div>
              {pool && (
                <div className="flex justify-between text-xs">
                  <span className="text-[#6B7280]">{isAr ? 'احتياطي السيولة (GCO)' : 'Pool GCO Reserve'}</span>
                  <span className="font-mono-num font-bold text-[#10B981]">
                    {formatNum(pool.reserveGco, 2)} GCO
                  </span>
                </div>
              )}

              <div className="pt-2 grid grid-cols-2 gap-2.5">
                {!coin.isNative ? (
                  <button
                    type="button"
                    onClick={() => navigateMore('exchange', coin.symbol)}
                    className="min-h-[44px] gc-btn-gold text-xs flex items-center justify-center gap-1.5"
                  >
                    <TrendingUp className="w-4 h-4" />
                    <span>{isAr ? 'تداول الآن' : 'Trade Now'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => navigateMore('transfer')}
                    className="min-h-[44px] gc-btn-gold text-xs flex items-center justify-center gap-1.5"
                  >
                    <span>{isAr ? 'تحويل GCO' : 'Transfer GCO'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => navigateMore('convert', coin.symbol)}
                  className="min-h-[44px] gc-btn-gold-soft text-xs flex items-center justify-center gap-1.5"
                >
                  <ArrowLeftRight className="w-4 h-4" />
                  <span>{isAr ? 'تبديل' : 'Swap'}</span>
                </button>
              </div>
            </div>

            {/* Description & Socials */}
            <div className="gc-card p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-[#111827] dark:text-white">
                {isAr ? 'الوصف' : 'Description'}
              </h3>
              <p className="text-xs text-[#6B7280] dark:text-slate-400 leading-relaxed">
                {coin.description || (isAr ? 'لا يوجد وصف مضاف لهذه العملة.' : 'No description added.')}
              </p>

              <div className="pt-2 border-t border-[#ECEEF2] dark:border-slate-800 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#6B7280]">{isAr ? 'المنشئ' : 'Creator'}</span>
                  <span className="font-bold text-[#111827] dark:text-white">
                    @{coin.creatorUsername}
                  </span>
                </div>

                {(coin.telegramUrl || coin.twitterUrl || coin.websiteUrl) && (
                  <div className="flex flex-wrap gap-2 pt-2">
                    {coin.telegramUrl && (
                      <a
                        href={coin.telegramUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-1.5 rounded-full bg-[#F1F3F5] dark:bg-slate-800 text-xs font-semibold text-[#111827] dark:text-white flex items-center gap-1"
                      >
                        <MessageCircle className="w-3.5 h-3.5 text-sky-500" />
                        <span>Telegram</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    {coin.twitterUrl && (
                      <a
                        href={coin.twitterUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-1.5 rounded-full bg-[#F1F3F5] dark:bg-slate-800 text-xs font-semibold text-[#111827] dark:text-white flex items-center gap-1"
                      >
                        <span>X / Twitter</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    {coin.websiteUrl && (
                      <a
                        href={coin.websiteUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-1.5 rounded-full bg-[#F1F3F5] dark:bg-slate-800 text-xs font-semibold text-[#111827] dark:text-white flex items-center gap-1"
                      >
                        <Globe className="w-3.5 h-3.5 text-[#9A7209]" />
                        <span>{isAr ? 'الموقع' : 'Website'}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Owner Edit Modal */}
      <BottomSheet
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title={isAr ? 'تعديل معلومات العملة' : 'Edit Coin Info'}
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#6B7280] mb-1.5">
              {isAr ? 'الوصف' : 'Description'}
            </label>
            <textarea
              rows={3}
              value={editDesc}
              onChange={(e) => setEditDesc(e.target.value)}
              className="gc-input py-3"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#6B7280] mb-1.5">Telegram URL</label>
            <input
              type="url"
              value={editTg}
              onChange={(e) => setEditTg(e.target.value)}
              placeholder="https://t.me/..."
              className="gc-input"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#6B7280] mb-1.5">X / Twitter URL</label>
            <input
              type="url"
              value={editTw}
              onChange={(e) => setEditTw(e.target.value)}
              placeholder="https://x.com/..."
              className="gc-input"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#6B7280] mb-1.5">Website URL</label>
            <input
              type="url"
              value={editWeb}
              onChange={(e) => setEditWeb(e.target.value)}
              placeholder="https://..."
              className="gc-input"
            />
          </div>
          <button type="submit" disabled={savingEdit} className="w-full min-h-[48px] gc-btn-gold text-sm">
            {savingEdit ? (isAr ? 'جاري الحفظ...' : 'Saving...') : isAr ? 'حفظ التغييرات' : 'Save Changes'}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
};

export const CoinCreateView: React.FC = () => {
  const { lang, apiFetch, pushToast, navigateMore } = useApp();
  const isAr = lang === 'ar';

  const [name, setName] = useState('');
  const [symbol, setSymbol] = useState('');
  const [description, setDescription] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [totalSupply, setTotalSupply] = useState('1000000');
  const [burnedAmount, setBurnedAmount] = useState('0');
  const [telegramUrl, setTelegramUrl] = useState('');
  const [twitterUrl, setTwitterUrl] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [initLiqGco, setInitLiqGco] = useState('');
  const [initLiqCoin, setInitLiqCoin] = useState('');
  const [enableIco, setEnableIco] = useState(false);
  const [icoPriceGco, setIcoPriceGco] = useState('0.1');
  const [icoTargetSupply, setIcoTargetSupply] = useState('100000');
  const [submitting, setSubmitting] = useState(false);

  const initialPricePreview =
    Number(initLiqGco) > 0 && Number(initLiqCoin) > 0
      ? (Number(initLiqGco) / Number(initLiqCoin)).toFixed(4)
      : enableIco && Number(icoPriceGco) > 0
      ? Number(icoPriceGco).toFixed(4)
      : '1.0000';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiFetch('/api/coins', {
        method: 'POST',
        body: JSON.stringify({
          name,
          symbol: symbol.toUpperCase(),
          description,
          logoUrl: logoUrl || NATIVE_GCO_LOGO,
          totalSupply,
          burnedAmount,
          telegramUrl,
          twitterUrl,
          websiteUrl,
          initialLiquidityGco: initLiqGco || 0,
          initialLiquidityCoin: initLiqCoin || 0,
          icoOptions: enableIco
            ? {
                enabled: true,
                priceGco: icoPriceGco,
                targetSupply: icoTargetSupply,
                softCapGco: Number(icoTargetSupply) * Number(icoPriceGco) * 0.25,
                hardCapGco: Number(icoTargetSupply) * Number(icoPriceGco),
                durationDays: 14,
              }
            : undefined,
        }),
      });
      pushToast(
        isAr ? `تم إصدار عملة ${res.coin.symbol} بنجاح` : `Coin ${res.coin.symbol} issued`,
        undefined,
        'success'
      );
      navigateMore('coin_detail', res.coin.symbol);
    } catch (err: any) {
      pushToast(isAr ? 'فشل إنشاء العملة' : 'Coin creation failed', err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5 max-w-3xl mx-auto">
      <SubPageHeader
        title={isAr ? 'إنشاء عملة جديدة' : 'Create New Coin'}
        subtitle={isAr ? 'إصدار عملة متكاملة مع 4 خزائن وبركة سيولة' : 'Issue coin with 4 treasuries & AMM pool'}
        action={
          <span className="px-3 py-1 rounded-full bg-[#F5EFE0] dark:bg-amber-500/20 text-[#9A7209] dark:text-amber-400 text-[11px] font-extrabold">
            NEW
          </span>
        }
      />

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Basic Info */}
        <div className="gc-card p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#6B7280] mb-1.5">
                {isAr ? 'اسم العملة' : 'Coin Name'}
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={isAr ? 'مثال: Gold Star' : 'e.g. Gold Star'}
                className="gc-input"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#6B7280] mb-1.5">
                {isAr ? 'الرمز (2-12 حرف)' : 'Symbol (2-12 chars)'}
              </label>
              <input
                type="text"
                required
                maxLength={12}
                value={symbol}
                onChange={(e) => setSymbol(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                placeholder="GSTAR"
                className="gc-input font-mono-num uppercase"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#6B7280] mb-1.5">
              {isAr ? 'رابط الشعار (اختياري)' : 'Logo URL (Optional)'}
            </label>
            <input
              type="url"
              value={logoUrl}
              onChange={(e) => setLogoUrl(e.target.value)}
              placeholder="https://..."
              className="gc-input"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#6B7280] mb-1.5">
              {isAr ? 'الوصف' : 'Description'}
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={isAr ? 'نبذة عن المشروع واستخدامات العملة...' : 'About the coin...'}
              className="gc-input py-3"
            />
          </div>
        </div>

        {/* Supply & Burn */}
        <div className="gc-card p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#6B7280] mb-1.5">
                {isAr ? 'المعروض الكلي (Total Supply)' : 'Total Supply'}
              </label>
              <input
                type="number"
                required
                min="1"
                value={totalSupply}
                onChange={(e) => setTotalSupply(e.target.value)}
                className="gc-input font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#6B7280] mb-1.5">
                {isAr ? 'الكمية المحروقة المبدئية (اختياري)' : 'Burned Amount (Optional)'}
              </label>
              <input
                type="number"
                min="0"
                value={burnedAmount}
                onChange={(e) => setBurnedAmount(e.target.value)}
                className="gc-input font-mono-num"
              />
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#FBF8EE] dark:bg-amber-500/10 text-xs text-[#9A7209] dark:text-amber-300 font-semibold">
            {isAr
              ? `التوزيع التلقائي عند الإنشاء: 10% (${formatNum(Number(totalSupply || 0) * 0.1, 2)} ${symbol || 'COIN'}) لمحفظتك + 90% لخزينة العملة.`
              : `Auto allocation: 10% (${formatNum(Number(totalSupply || 0) * 0.1, 2)}) to creator wallet + 90% to Coin Treasury.`}
          </div>
        </div>

        {/* Social Links */}
        <div className="gc-card p-5 space-y-4">
          <h3 className="text-sm font-extrabold text-[#111827] dark:text-white">
            {isAr ? 'الروابط الاجتماعية (اختياري)' : 'Social Links (Optional)'}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="url"
              value={telegramUrl}
              onChange={(e) => setTelegramUrl(e.target.value)}
              placeholder="Telegram URL"
              className="gc-input text-xs"
            />
            <input
              type="url"
              value={twitterUrl}
              onChange={(e) => setTwitterUrl(e.target.value)}
              placeholder="X / Twitter URL"
              className="gc-input text-xs"
            />
            <input
              type="url"
              value={websiteUrl}
              onChange={(e) => setWebsiteUrl(e.target.value)}
              placeholder="Website URL"
              className="gc-input text-xs"
            />
          </div>
        </div>

        {/* Initial Liquidity & Optional ICO */}
        <div className="gc-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[#111827] dark:text-white">
              {isAr ? 'السيولة الأولية (تحدد السعر)' : 'Initial Liquidity (Sets Price)'}
            </h3>
            <span className="font-mono-num text-xs font-bold text-[#9A7209]">
              {initialPricePreview} GCO
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#6B7280] mb-1.5">
                {isAr ? 'كمية GCO للبركة (اختياري)' : 'Initial GCO Liquidity'}
              </label>
              <input
                type="number"
                step="any"
                value={initLiqGco}
                onChange={(e) => setInitLiqGco(e.target.value)}
                placeholder="0.00"
                className="gc-input font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#6B7280] mb-1.5">
                {isAr ? 'كمية العملة (من حصتك 10%)' : 'Initial Coin Liquidity'}
              </label>
              <input
                type="number"
                step="any"
                value={initLiqCoin}
                onChange={(e) => setInitLiqCoin(e.target.value)}
                placeholder="0.00"
                className="gc-input font-mono-num"
              />
            </div>
          </div>

          <label className="flex items-center justify-between pt-2 border-t border-[#ECEEF2] dark:border-slate-800 cursor-pointer">
            <span className="text-xs font-bold text-[#111827] dark:text-white">
              {isAr ? 'إطلاق حملة اكتتاب ICO مع العملة' : 'Launch ICO Campaign with Coin'}
            </span>
            <input
              type="checkbox"
              checked={enableIco}
              onChange={(e) => setEnableIco(e.target.checked)}
              className="w-5 h-5 accent-[#9A7209]"
            />
          </label>

          {enableIco && (
            <div className="grid grid-cols-2 gap-3 pt-2">
              <div>
                <label className="block text-xs font-bold text-[#6B7280] mb-1.5">
                  {isAr ? 'سعر الاكتتاب (GCO)' : 'ICO Price (GCO)'}
                </label>
                <input
                  type="number"
                  step="any"
                  value={icoPriceGco}
                  onChange={(e) => setIcoPriceGco(e.target.value)}
                  className="gc-input font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#6B7280] mb-1.5">
                  {isAr ? 'الكمية المطروحة للاكتتاب' : 'Target Supply'}
                </label>
                <input
                  type="number"
                  step="any"
                  value={icoTargetSupply}
                  onChange={(e) => setIcoTargetSupply(e.target.value)}
                  className="gc-input font-mono-num"
                />
              </div>
            </div>
          )}
        </div>

        {/* Fee Summary & Submit */}
        <div className="gc-card p-5 space-y-4">
          <div className="flex items-center justify-between text-sm">
            <span className="text-[#6B7280] font-semibold">
              {isAr ? 'رسوم إنشاء العملة' : 'Coin Creation Fee'}
            </span>
            <span className="font-mono-num font-extrabold text-[#111827] dark:text-white">
              5.00 GCO
            </span>
          </div>
          <button type="submit" disabled={submitting} className="w-full min-h-[50px] gc-btn-gold text-sm">
            {submitting
              ? isAr ? 'جاري إصدار العملة...' : 'Issuing Coin...'
              : isAr ? 'إنشاء العملة (5 GCO)' : 'Create Coin (5 GCO)'}
          </button>
        </div>
      </form>
    </div>
  );
};

export const CoinsDirectoryView: React.FC = () => {
  const { lang, apiFetch, navigateMore } = useApp();
  const isAr = lang === 'ar';
  const [coins, setCoins] = useState<any[]>([]);
  const [query, setQuery] = useState('');

  useEffect(() => {
    apiFetch('/api/coins')
      .then((res) => setCoins(res.coins || []))
      .catch(() => {});
  }, [apiFetch]);

  const filtered = coins.filter(
    (c) =>
      c.name.toLowerCase().includes(query.toLowerCase()) ||
      c.symbol.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="space-y-5">
      <SubPageHeader
        title={isAr ? 'استكشاف العملات' : 'Explore Coins'}
        subtitle={isAr ? `${coins.length} عملة مسجلة بالمنصة` : `${coins.length} listed coins`}
        action={
          <button
            type="button"
            onClick={() => navigateMore('coin_create')}
            className="gc-btn-gold px-4 py-2 text-xs"
          >
            {isAr ? '+ عملة' : '+ Coin'}
          </button>
        }
      />

      <div className="relative">
        <Search className="w-4 h-4 text-[#6B7280] absolute top-1/2 -translate-y-1/2 start-4" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={isAr ? 'ابحث باسم العملة أو الرمز...' : 'Search by coin name or symbol...'}
          className="gc-input ps-11"
        />
      </div>

      <div className="gc-card divide-y divide-[#ECEEF2] dark:divide-slate-800 overflow-hidden">
        {filtered.map((coin, idx) => (
          <button
            key={coin.id}
            type="button"
            onClick={() => navigateMore('coin_detail', coin.symbol)}
            className="w-full p-4 flex items-center justify-between gap-3 hover:bg-[#F8F9FB] dark:hover:bg-slate-800/50 transition text-start"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-5 text-xs font-mono-num font-bold text-[#6B7280] text-center">
                {idx + 1}
              </span>
              <CoinAvatar symbol={coin.symbol} logoUrl={coin.logoUrl} isNative={coin.isNative} />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-extrabold text-sm text-[#111827] dark:text-white">
                    {coin.symbol}
                  </span>
                  {(coin.isNative || coin.isFeatured) && <VerifiedBadge className="w-3.5 h-3.5" />}
                </div>
                <p className="text-xs text-[#6B7280] truncate">{coin.name}</p>
              </div>
            </div>
            <div className="text-end shrink-0">
              <p className="font-mono-num text-sm font-extrabold text-[#111827] dark:text-white">
                {formatNum(coin.priceGco, 4)} GCO
              </p>
              <p className="text-[11px] text-[#6B7280]">@{coin.creatorUsername}</p>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};

export const FeaturedCoinsView: React.FC = () => {
  const { lang, apiFetch, navigateMore } = useApp();
  const isAr = lang === 'ar';
  const [featured, setFeatured] = useState<any[]>([]);

  useEffect(() => {
    apiFetch('/api/overview')
      .then((res) => setFeatured(res.featuredCoins || []))
      .catch(() => {});
  }, [apiFetch]);

  return (
    <div className="space-y-5">
      <SubPageHeader
        title={isAr ? 'العملات المميزة' : 'Featured Coins'}
        subtitle={isAr ? 'أبرز العملات المعتمدة في المنظومة' : 'Highlighted ecosystem assets'}
      />

      {featured.length === 0 ? (
        <EmptyStateCard
          icon={<Award className="w-7 h-7" />}
          title={isAr ? 'لا توجد عملات مميزة بعد' : 'No featured coins yet'}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {featured.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => navigateMore('coin_detail', c.symbol)}
              className="gc-hero-pastel p-5 text-start flex items-center justify-between gap-3 hover:border-[#9A7209]/50 transition"
            >
              <div className="flex items-center gap-3 min-w-0">
                <CoinAvatar symbol={c.symbol} logoUrl={c.logoUrl} isNative={c.isNative} size="lg" />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-extrabold text-base text-[#111827] dark:text-white">
                      {c.symbol}
                    </span>
                    <VerifiedBadge />
                  </div>
                  <p className="text-xs text-[#6B7280] dark:text-slate-400 truncate">{c.name}</p>
                </div>
              </div>
              <div className="text-end shrink-0">
                <p className="font-mono-num text-base font-extrabold text-[#9A7209] dark:text-amber-400">
                  {formatNum(c.priceGco, c.isNative ? 2 : 4)} GCO
                </p>
                <span className="text-[11px] font-bold text-[#10B981]">
                  {c.isNative ? (isAr ? 'عملة المنصة' : 'Native') : isAr ? 'مميزة' : 'Featured'}
                </span>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
