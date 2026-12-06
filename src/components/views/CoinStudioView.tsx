import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Award,
  Edit3,
  ExternalLink,
  Globe,
  MessageCircle,
  Search,
  TrendingUp,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { CandlestickChart } from '../CandlestickChart.tsx';
import {
  BottomSheet,
  CoinAvatar,
  EmptyStateCard,
  formatNum,
  MiniSparkline,
  NATIVE_GCO_LOGO,
  SubPageHeader,
  VerifiedBadge,
} from '../ui/PagePrimitives.tsx';

export const CoinDetailView: React.FC = () => {
  const { user, selectedCoinSymbol, apiFetch, navigateMore, pushToast, wsTick } = useApp();

  const [detail, setDetail] = useState<any>(null);
  const [userWallet, setUserWallet] = useState<any>(null);
  const [timeframe, setTimeframe] = useState<string>('1h');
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
        apiFetch(
          `/api/coins/${encodeURIComponent(selectedCoinSymbol || 'GCO')}?timeframe=${encodeURIComponent(
            timeframe
          )}`
        ),
        apiFetch('/api/overview'),
      ]);
      setDetail(cRes);
      const w = (ovRes.wallets || []).find((row: any) => row.coinId === cRes.coin.id);
      setUserWallet(w || null);
      setEditDesc(cRes.coin.description || '');
      setEditTg(cRes.coin.telegramUrl || '');
      setEditTw(cRes.coin.twitterUrl || '');
      setEditWeb(cRes.coin.websiteUrl || '');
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
  const candles: Array<{
    time: number;
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
  }> = detail?.candles || [];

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
      pushToast('تم تحديث بيانات العملة', undefined, 'success');
      setEditOpen(false);
      loadCoin();
    } catch (err: any) {
      pushToast('خطأ', err.message, 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const isVerifiedCoin = Boolean(coin?.isNative || coin?.isVerified);

  return (
    <div className="space-y-5">
      <SubPageHeader
        title={coin ? `${coin.symbol} · ${coin.name}` : selectedCoinSymbol}
        subtitle={coin?.internalCoinId || 'تفاصيل العملة'}
        action={
          canEdit ? (
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              className="gc-btn-gold-soft px-3.5 py-2 text-xs flex items-center gap-1.5"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>تعديل</span>
            </button>
          ) : undefined
        }
      />

      {loading || !coin ? (
        <div className="gc-card p-8 text-center text-xs text-[#6B7280]">
          جاري تحميل بيانات العملة...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Chart & OHLC */}
          <div className="lg:col-span-7 space-y-4">
            <div className="gc-card p-4 sm:p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <CoinAvatar
                    symbol={coin.symbol}
                    logoUrl={coin.logoUrl}
                    isNative={coin.isNative}
                    size="lg"
                  />
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-lg font-extrabold text-[#111827] dark:text-white">
                        {coin.name}
                      </span>
                      {isVerifiedCoin && <VerifiedBadge />}
                      {isVerifiedCoin && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/15 text-[#9A7209] dark:text-amber-300 text-[10px] font-bold">
                          عملة موثقة
                        </span>
                      )}
                    </div>
                    <p className="font-mono-num text-2xl font-extrabold text-[#9A7209] dark:text-amber-400 mt-0.5">
                      {formatNum(coin.priceGco, coin.isNative ? 2 : 6)} GCO
                    </p>
                  </div>
                </div>
                {coin.isNative && (
                  <span className="text-xs font-bold text-[#10B981]">ثابت 1 دولار</span>
                )}
              </div>

              <CandlestickChart
                symbol={coin.symbol}
                candles={candles}
                timeframe={timeframe}
                onTimeframeChange={setTimeframe}
                hasRealTrades={detail?.hasRealTrades ?? false}
                isNative={coin.isNative}
                embedded
              />

              {/* 2x2 OHLC Grid */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-2.5 rounded-2xl bg-[#F8F9FB] dark:bg-slate-900">
                  <p className="text-[11px] text-[#6B7280]">الافتتاح</p>
                  <p className="font-mono-num text-sm font-bold text-[#111827] dark:text-white mt-0.5">
                    {formatNum(openPrice, 4)} GCO
                  </p>
                </div>
                <div className="p-2.5 rounded-2xl bg-[#F8F9FB] dark:bg-slate-900">
                  <p className="text-[11px] text-[#6B7280]">الإغلاق</p>
                  <p className="font-mono-num text-sm font-bold text-[#111827] dark:text-white mt-0.5">
                    {formatNum(closePrice, 4)} GCO
                  </p>
                </div>
                <div className="p-2.5 rounded-2xl bg-[#F8F9FB] dark:bg-slate-900">
                  <p className="text-[11px] text-[#6B7280]">الأعلى</p>
                  <p className="font-mono-num text-sm font-bold text-[#10B981] mt-0.5">
                    {formatNum(highPrice, 4)} GCO
                  </p>
                </div>
                <div className="p-2.5 rounded-2xl bg-[#F8F9FB] dark:bg-slate-900">
                  <p className="text-[11px] text-[#6B7280]">الأدنى</p>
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
                <span className="text-[#6B7280]">رصيدك الحالي</span>
                <span className="font-mono-num font-extrabold text-[#111827] dark:text-white">
                  {formatNum(userWallet?.available || 0, 4)} {coin.symbol}
                </span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-[#6B7280]">المعروض الكلي</span>
                <span className="font-mono-num font-bold text-[#111827] dark:text-white">
                  {formatNum(coin.totalSupply, 2)} {coin.symbol}
                </span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-[#6B7280]">الكمية المحروقة</span>
                <span className="font-mono-num font-bold text-amber-600">
                  {formatNum(coin.burnedAmount || 0, 2)} {coin.symbol}
                </span>
              </div>
              {pool && (
                <div className="flex justify-between text-xs">
                  <span className="text-[#6B7280]">احتياطي السيولة (GCO)</span>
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
                    <span>تداول الآن</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => navigateMore('transfer')}
                    className="min-h-[44px] gc-btn-gold text-xs flex items-center justify-center gap-1.5"
                  >
                    <span>تحويل GCO</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => navigateMore('convert', coin.symbol)}
                  className="min-h-[44px] gc-btn-gold-soft text-xs flex items-center justify-center gap-1.5"
                >
                  <ArrowLeftRight className="w-4 h-4" />
                  <span>تبديل</span>
                </button>
              </div>
            </div>

            {/* Description & Socials */}
            <div className="gc-card p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-[#111827] dark:text-white">الوصف</h3>
              <p className="text-xs text-[#6B7280] dark:text-slate-400 leading-relaxed">
                {coin.description || 'لا يوجد وصف مضاف لهذه العملة.'}
              </p>

              <div className="pt-2 border-t border-[#ECEEF2] dark:border-slate-800 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#6B7280]">المنشئ</span>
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
                        <span>تيليجرام</span>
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
                        <span>منصة إكس</span>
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
                        <span>الموقع</span>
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
        title="تعديل معلومات العملة"
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#6B7280] mb-1.5">الوصف</label>
            <textarea
              rows={3}
              value={editDesc}
              onChange={(e) => setEditDesc(e.target.value)}
              className="gc-input py-3"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#6B7280] mb-1.5">رابط تيليجرام</label>
            <input
              type="url"
              value={editTg}
              onChange={(e) => setEditTg(e.target.value)}
              placeholder="https://t.me/..."
              className="gc-input"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#6B7280] mb-1.5">رابط منصة إكس</label>
            <input
              type="url"
              value={editTw}
              onChange={(e) => setEditTw(e.target.value)}
              placeholder="https://x.com/..."
              className="gc-input"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#6B7280] mb-1.5">رابط الموقع الرسمي</label>
            <input
              type="url"
              value={editWeb}
              onChange={(e) => setEditWeb(e.target.value)}
              placeholder="https://..."
              className="gc-input"
            />
          </div>
          <button type="submit" disabled={savingEdit} className="w-full min-h-[48px] gc-btn-gold text-sm">
            {savingEdit ? 'جاري الحفظ...' : 'حفظ التغييرات'}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
};

export const CoinCreateView: React.FC = () => {
  const { apiFetch, pushToast, navigateMore } = useApp();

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
      pushToast(`تم إصدار عملة ${res.coin.symbol} بنجاح`, undefined, 'success');
      navigateMore('coin_detail', res.coin.symbol);
    } catch (err: any) {
      pushToast('فشل إنشاء العملة', err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5 max-w-3xl mx-auto">
      <SubPageHeader
        title="إنشاء عملة جديدة"
        subtitle="إصدار عملة متكاملة مع 4 خزائن وبركة سيولة"
        action={
          <span className="px-3 py-1 rounded-full bg-[#F5EFE0] dark:bg-amber-500/20 text-[#9A7209] dark:text-amber-400 text-[11px] font-extrabold">
            جديد
          </span>
        }
      />

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Basic Info */}
        <div className="gc-card p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#6B7280] mb-1.5">اسم العملة</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="مثال: نجمة الذهب"
                className="gc-input"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#6B7280] mb-1.5">
                الرمز (2-12 حرفاً إنجليزياً)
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
              رابط الشعار (اختياري)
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
            <label className="block text-xs font-bold text-[#6B7280] mb-1.5">الوصف</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="نبذة عن المشروع واستخدامات العملة..."
              className="gc-input py-3"
            />
          </div>
        </div>

        {/* Supply & Burn */}
        <div className="gc-card p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#6B7280] mb-1.5">
                المعروض الكلي للعملة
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
                الكمية المحروقة المبدئية (اختياري)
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
            التوزيع التلقائي عند الإنشاء: 10% ({formatNum(Number(totalSupply || 0) * 0.1, 2)}{' '}
            {symbol || 'GCO'}) لمحفظتك + 90% لخزينة العملة.
          </div>
        </div>

        {/* Social Links */}
        <div className="gc-card p-5 space-y-4">
          <h3 className="text-sm font-extrabold text-[#111827] dark:text-white">
            الروابط الاجتماعية (اختياري)
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="url"
              value={telegramUrl}
              onChange={(e) => setTelegramUrl(e.target.value)}
              placeholder="رابط تيليجرام"
              className="gc-input text-xs"
            />
            <input
              type="url"
              value={twitterUrl}
              onChange={(e) => setTwitterUrl(e.target.value)}
              placeholder="رابط منصة إكس"
              className="gc-input text-xs"
            />
            <input
              type="url"
              value={websiteUrl}
              onChange={(e) => setWebsiteUrl(e.target.value)}
              placeholder="رابط الموقع الرسمي"
              className="gc-input text-xs"
            />
          </div>
        </div>

        {/* Initial Liquidity & Optional ICO */}
        <div className="gc-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[#111827] dark:text-white">
              السيولة الأولية (تحدد السعر)
            </h3>
            <span className="font-mono-num text-xs font-bold text-[#9A7209]">
              {initialPricePreview} GCO
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#6B7280] mb-1.5">
                كمية GCO للبركة (اختياري)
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
                كمية العملة (من حصتك 10%)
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
              إطلاق حملة اكتتاب مع العملة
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
                  سعر الاكتتاب (GCO)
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
                  الكمية المطروحة للاكتتاب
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
            <span className="text-[#6B7280] font-semibold">رسوم إنشاء العملة</span>
            <span className="font-mono-num font-extrabold text-[#111827] dark:text-white">
              5.00 GCO
            </span>
          </div>
          <button type="submit" disabled={submitting} className="w-full min-h-[50px] gc-btn-gold text-sm">
            {submitting ? 'جاري إصدار العملة...' : 'إنشاء العملة (5 GCO)'}
          </button>
        </div>
      </form>
    </div>
  );
};

export const CoinsDirectoryView: React.FC = () => {
  const { apiFetch, navigateMore } = useApp();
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
        title="استكشاف العملات"
        subtitle={`${coins.length} عملة مسجلة بالمنصة`}
        action={
          <button
            type="button"
            onClick={() => navigateMore('coin_create')}
            className="gc-btn-gold px-4 py-2 text-xs"
          >
            + عملة
          </button>
        }
      />

      <div className="relative">
        <Search className="w-4 h-4 text-[#6B7280] absolute top-1/2 -translate-y-1/2 start-4" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="ابحث باسم العملة أو الرمز..."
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
                  {(coin.isNative || coin.isVerified) && <VerifiedBadge className="w-3.5 h-3.5" />}
                </div>
                <p className="text-xs text-[#6B7280] truncate">{coin.name}</p>
              </div>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <MiniSparkline points={coin.sparkline} positive={Number(coin.priceGco) >= 1} />
              <div className="text-end">
                <p className="font-mono-num text-sm font-extrabold text-[#111827] dark:text-white">
                  {formatNum(coin.priceGco, 4)} GCO
                </p>
                <p className="text-[11px] text-[#6B7280]">@{coin.creatorUsername}</p>
              </div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};

export const FeaturedCoinsView: React.FC = () => {
  const { apiFetch, navigateMore } = useApp();
  const [featured, setFeatured] = useState<any[]>([]);

  useEffect(() => {
    apiFetch('/api/overview')
      .then((res) => setFeatured(res.featuredCoins || []))
      .catch(() => {});
  }, [apiFetch]);

  return (
    <div className="space-y-5">
      <SubPageHeader
        title="العملات المميزة والموثقة"
        subtitle="أبرز العملات المعتمدة في المنظومة"
      />

      {featured.length === 0 ? (
        <EmptyStateCard
          icon={<Award className="w-7 h-7" />}
          title="لا توجد عملات مميزة بعد"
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
                    {(c.isNative || c.isVerified) && <VerifiedBadge />}
                  </div>
                  <p className="text-xs text-[#6B7280] dark:text-slate-400 truncate">{c.name}</p>
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <MiniSparkline points={c.sparkline} positive={Number(c.priceGco) >= 1} />
                <div className="text-end">
                  <p className="font-mono-num text-base font-extrabold text-[#9A7209] dark:text-amber-400">
                    {formatNum(c.priceGco, c.isNative ? 2 : 4)} GCO
                  </p>
                  <span className="text-[11px] font-bold text-[#10B981]">
                    {c.isNative ? 'عملة المنصة' : c.isVerified ? 'عملة موثقة' : 'مميزة'}
                  </span>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
