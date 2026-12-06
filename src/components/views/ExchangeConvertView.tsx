import React, { useEffect, useState } from 'react';
import { ArrowDownUp, BarChart3, Trash2, TrendingUp } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { CandlestickChart } from '../CandlestickChart.tsx';
import {
  EmptyStateCard,
  formatNum,
  SubPageHeader,
  translateStatusAr,
  VerifiedBadge,
} from '../ui/PagePrimitives.tsx';

export const ExchangeProView: React.FC = () => {
  const { selectedCoinSymbol, apiFetch, pushToast, wsTick } = useApp();

  const [coins, setCoins] = useState<any[]>([]);
  const [selectedCoin, setSelectedCoin] = useState<any>(null);
  const [market, setMarket] = useState<any>(null);
  const [timeframe, setTimeframe] = useState<string>('1h');
  const [side, setSide] = useState<'buy' | 'sell'>('buy');
  const [orderType, setOrderType] = useState<'limit' | 'market' | 'stop_loss' | 'take_profit' | 'oco'>('limit');
  const [price, setPrice] = useState('');
  const [stopPrice, setStopPrice] = useState('');
  const [takeProfitPrice, setTakeProfitPrice] = useState('');
  const [quantity, setQuantity] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiFetch('/api/coins')
      .then((res) => {
        const tradable = (res.coins || []).filter((c: any) => !c.isNative);
        setCoins(tradable);
        const preferred =
          tradable.find((c: any) => c.symbol === selectedCoinSymbol) || tradable[0] || null;
        setSelectedCoin(preferred);
        if (preferred) setPrice(preferred.priceGco);
      })
      .catch(() => {});
  }, [apiFetch, selectedCoinSymbol]);

  const loadMarket = (coinId: number, tf: string) => {
    apiFetch(`/api/exchange/${coinId}?timeframe=${encodeURIComponent(tf)}`)
      .then((res) => setMarket(res))
      .catch(() => {});
  };

  useEffect(() => {
    if (selectedCoin) {
      loadMarket(selectedCoin.id, timeframe);
    }
  }, [selectedCoin?.id, timeframe, wsTick]);

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCoin) return;
    setSubmitting(true);
    try {
      await apiFetch('/api/exchange/orders', {
        method: 'POST',
        body: JSON.stringify({
          baseCoinId: selectedCoin.id,
          side,
          orderType,
          price: orderType === 'market' ? undefined : price,
          stopPrice: stopPrice || undefined,
          takeProfitPrice: takeProfitPrice || undefined,
          quantity,
        }),
      });
      pushToast('تم إرسال الأمر بنجاح', undefined, 'success');
      setQuantity('');
      loadMarket(selectedCoin.id, timeframe);
    } catch (err: any) {
      pushToast('خطأ', err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelOrder = async (orderId: number) => {
    try {
      await apiFetch(`/api/exchange/orders/${orderId}`, { method: 'DELETE' });
      pushToast('تم إلغاء الأمر وإعادة الرصيد', undefined, 'info');
      if (selectedCoin) loadMarket(selectedCoin.id, timeframe);
    } catch (err: any) {
      pushToast('خطأ', err.message, 'error');
    }
  };

  const translateOrderType = (t: string) => {
    switch (t) {
      case 'limit':
        return 'محدد';
      case 'market':
        return 'سوق';
      case 'stop_loss':
        return 'إيقاف الخسارة';
      case 'take_profit':
        return 'جني الأرباح';
      case 'oco':
        return 'مزدوج';
      default:
        return t;
    }
  };

  return (
    <div className="space-y-5">
      <SubPageHeader
        title="التداول الفوري"
        subtitle={
          selectedCoin
            ? `${selectedCoin.symbol}/GCO · ${formatNum(selectedCoin.priceGco, 4)} GCO`
            : 'اختر زوج التداول'
        }
      />

      {coins.length === 0 ? (
        <EmptyStateCard
          icon={<TrendingUp className="w-7 h-7" />}
          title="لا توجد عملات مدرجة للتداول بعد"
          description="أنشئ عملة جديدة من صفحة إصدار العملات لتظهر هنا للتداول الفوري مقابل GCO."
        />
      ) : (
        <>
          {/* Pair Selector */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {coins.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setSelectedCoin(c);
                  setPrice(c.priceGco);
                }}
                className={`min-h-[40px] px-4 rounded-full text-xs font-bold flex items-center gap-2 shrink-0 transition ${
                  selectedCoin?.id === c.id
                    ? 'gc-pill-active'
                    : 'bg-white dark:bg-[#131A26] border border-[#ECEEF2] dark:border-slate-800 text-[#111827] dark:text-slate-200'
                }`}
              >
                <span className="flex items-center gap-1">
                  {c.symbol}/GCO
                  {(c.isNative || c.isVerified) && <VerifiedBadge className="w-3.5 h-3.5" />}
                </span>
                <span className="font-mono-num opacity-80">{formatNum(c.priceGco, 4)}</span>
              </button>
            ))}
          </div>

          {selectedCoin && (
            <CandlestickChart
              symbol={selectedCoin.symbol}
              candles={market?.candles || []}
              timeframe={timeframe}
              onTimeframeChange={setTimeframe}
              hasRealTrades={(market?.recentTrades || []).length > 0}
              isNative={false}
            />
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Order Form */}
            <div className="lg:col-span-5 gc-card p-5 space-y-4">
              <div className="gc-pill-track grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() => setSide('buy')}
                  className={`min-h-[40px] rounded-full text-xs font-extrabold transition ${
                    side === 'buy'
                      ? 'bg-[#10B981] text-white'
                      : 'text-[#6B7280] dark:text-slate-300'
                  }`}
                >
                  شراء {selectedCoin?.symbol}
                </button>
                <button
                  type="button"
                  onClick={() => setSide('sell')}
                  className={`min-h-[40px] rounded-full text-xs font-extrabold transition ${
                    side === 'sell'
                      ? 'bg-red-500 text-white'
                      : 'text-[#6B7280] dark:text-slate-300'
                  }`}
                >
                  بيع {selectedCoin?.symbol}
                </button>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#6B7280] mb-1.5">نوع الأمر</label>
                <select
                  value={orderType}
                  onChange={(e) => setOrderType(e.target.value as any)}
                  className="gc-input"
                >
                  <option value="limit">أمر محدد</option>
                  <option value="market">أمر سوق فوري</option>
                  <option value="stop_loss">أمر إيقاف الخسارة</option>
                  <option value="take_profit">أمر جني الأرباح</option>
                  <option value="oco">أمر مزدوج</option>
                </select>
              </div>

              <form onSubmit={handlePlaceOrder} className="space-y-3">
                {orderType !== 'market' && (
                  <div>
                    <label className="block text-xs font-bold text-[#6B7280] mb-1.5">
                      السعر (GCO)
                    </label>
                    <input
                      type="number"
                      step="any"
                      required
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      className="gc-input font-mono-num"
                    />
                  </div>
                )}

                {(orderType === 'stop_loss' || orderType === 'oco') && (
                  <div>
                    <label className="block text-xs font-bold text-[#6B7280] mb-1.5">
                      سعر تفعيل الإيقاف
                    </label>
                    <input
                      type="number"
                      step="any"
                      required
                      value={stopPrice}
                      onChange={(e) => setStopPrice(e.target.value)}
                      className="gc-input font-mono-num"
                    />
                  </div>
                )}

                {(orderType === 'take_profit' || orderType === 'oco') && (
                  <div>
                    <label className="block text-xs font-bold text-[#6B7280] mb-1.5">
                      سعر جني الأرباح
                    </label>
                    <input
                      type="number"
                      step="any"
                      required
                      value={takeProfitPrice}
                      onChange={(e) => setTakeProfitPrice(e.target.value)}
                      className="gc-input font-mono-num"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-[#6B7280] mb-1.5">
                    الكمية ({selectedCoin?.symbol})
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    placeholder="0.00"
                    className="gc-input font-mono-num"
                  />
                </div>

                {orderType !== 'market' && Number(price) > 0 && Number(quantity) > 0 && (
                  <div className="p-3 rounded-2xl bg-[#F8F9FB] dark:bg-slate-900 flex justify-between text-xs">
                    <span className="text-[#6B7280]">الإجمالي التقديري</span>
                    <span className="font-mono-num font-bold text-[#111827] dark:text-white">
                      {formatNum(Number(price) * Number(quantity), 4)} GCO
                    </span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className={`w-full min-h-[48px] rounded-full text-sm font-bold text-white transition ${
                    side === 'buy' ? 'bg-[#10B981] hover:bg-emerald-600' : 'bg-red-500 hover:bg-red-600'
                  }`}
                >
                  {submitting
                    ? 'جاري التنفيذ...'
                    : side === 'buy'
                    ? `تنفيذ شراء ${selectedCoin?.symbol}`
                    : `تنفيذ بيع ${selectedCoin?.symbol}`}
                </button>
              </form>
            </div>

            {/* Order Book & User Orders */}
            <div className="lg:col-span-7 space-y-5">
              <div className="gc-card p-5 space-y-4">
                <h3 className="text-sm font-extrabold text-[#111827] dark:text-white">
                  دفتر الأوامر
                </h3>
                <div className="grid grid-cols-2 gap-4 text-xs">
                  <div>
                    <p className="font-bold text-[#10B981] mb-2">طلبات الشراء</p>
                    <div className="space-y-1.5">
                      {(market?.bids || []).length === 0 ? (
                        <p className="text-[#6B7280]">لا توجد عروض</p>
                      ) : (
                        market.bids.slice(0, 6).map((b: any, i: number) => (
                          <div key={i} className="flex justify-between font-mono-num">
                            <span className="text-[#10B981] font-bold">{formatNum(b.price, 4)}</span>
                            <span className="text-[#111827] dark:text-slate-200">{formatNum(b.quantity, 4)}</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                  <div>
                    <p className="font-bold text-red-500 mb-2">عروض البيع</p>
                    <div className="space-y-1.5">
                      {(market?.asks || []).length === 0 ? (
                        <p className="text-[#6B7280]">لا توجد عروض</p>
                      ) : (
                        market.asks.slice(0, 6).map((a: any, i: number) => (
                          <div key={i} className="flex justify-between font-mono-num">
                            <span className="text-red-500 font-bold">{formatNum(a.price, 4)}</span>
                            <span className="text-[#111827] dark:text-slate-200">{formatNum(a.quantity, 4)}</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="gc-card p-5 space-y-3">
                <h3 className="text-sm font-extrabold text-[#111827] dark:text-white">أوامري</h3>
                {(market?.userOrders || []).length === 0 ? (
                  <p className="text-xs text-[#6B7280]">لا توجد أوامر على هذا الزوج.</p>
                ) : (
                  <div className="divide-y divide-[#ECEEF2] dark:divide-slate-800">
                    {market.userOrders.map((o: any) => (
                      <div key={o.id} className="py-3 flex items-center justify-between gap-2 text-xs">
                        <div>
                          <span
                            className={`font-extrabold ${
                              o.side === 'buy' ? 'text-[#10B981]' : 'text-red-500'
                            }`}
                          >
                            {o.side === 'buy' ? 'شراء' : 'بيع'} · {translateOrderType(o.orderType)}
                          </span>
                          <p className="font-mono-num text-[#6B7280] mt-0.5">
                            {formatNum(o.quantity, 4)} @ {formatNum(o.price, 4)} GCO ({translateStatusAr(o.status)})
                          </p>
                        </div>
                        {['open', 'partial', 'pending_trigger'].includes(o.status) && (
                          <button
                            type="button"
                            onClick={() => handleCancelOrder(o.id)}
                            className="p-2 rounded-full bg-red-50 dark:bg-red-500/10 text-red-500 hover:bg-red-100"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export const ConvertView: React.FC = () => {
  const { selectedCoinSymbol, apiFetch, pushToast } = useApp();

  const [coins, setCoins] = useState<any[]>([]);
  const [wallets, setWallets] = useState<any[]>([]);
  const [fromCoinId, setFromCoinId] = useState<number>(0);
  const [toCoinId, setToCoinId] = useState<number>(0);
  const [amount, setAmount] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiFetch('/api/overview')
      .then((res) => {
        const list = res.coins || [];
        setCoins(list);
        setWallets(res.wallets || []);
        const gco = list.find((c: any) => c.isNative);
        const nonGco =
          list.find((c: any) => !c.isNative && c.symbol === selectedCoinSymbol) ||
          list.find((c: any) => !c.isNative);
        if (gco) setFromCoinId(gco.id);
        if (nonGco) setToCoinId(nonGco.id);
      })
      .catch(() => {});
  }, [apiFetch, selectedCoinSymbol]);

  const fromCoin = coins.find((c) => c.id === fromCoinId);
  const toCoin = coins.find((c) => c.id === toCoinId);
  const fromWallet = wallets.find((w) => w.coinId === fromCoinId);

  const flipCoins = () => {
    setFromCoinId(toCoinId);
    setToCoinId(fromCoinId);
  };

  const estReceive =
    Number(amount) > 0 && fromCoin && toCoin
      ? (Number(amount) * Number(fromCoin.priceGco)) / Math.max(1e-6, Number(toCoin.priceGco))
      : 0;

  const handleConvert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fromCoinId || !toCoinId) return;
    setSubmitting(true);
    try {
      const res = await apiFetch('/api/convert', {
        method: 'POST',
        body: JSON.stringify({ fromCoinId, toCoinId, amount }),
      });
      pushToast(
        'تم التبديل الفوري',
        `${formatNum(res.amountIn, 4)} ${res.fromSymbol} → ${formatNum(res.amountOut, 4)} ${res.toSymbol}`,
        'success'
      );
      setAmount('');
    } catch (err: any) {
      pushToast('خطأ في التبديل', err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5 max-w-xl mx-auto">
      <SubPageHeader
        title="التبديل السريع"
        subtitle="تحويل فوري عبر برك السيولة الآلية"
      />

      <form onSubmit={handleConvert} className="gc-card p-5 space-y-4">
        <div className="p-4 rounded-2xl bg-[#F8F9FB] dark:bg-slate-900 space-y-2.5">
          <div className="flex justify-between text-xs text-[#6B7280]">
            <span>من</span>
            <span className="font-mono-num">
              المتاح: {formatNum(fromWallet?.available || 0, 4)}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <select
              value={fromCoinId}
              onChange={(e) => setFromCoinId(Number(e.target.value))}
              className="gc-input max-w-[140px] font-bold"
            >
              {coins.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.symbol}
                </option>
              ))}
            </select>
            <input
              type="number"
              step="any"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="gc-input font-mono-num text-end font-bold"
            />
          </div>
        </div>

        <div className="flex justify-center -my-2">
          <button
            type="button"
            onClick={flipCoins}
            className="w-10 h-10 rounded-full bg-[#F5EFE0] dark:bg-amber-500/20 text-[#9A7209] flex items-center justify-center border border-amber-200/60"
          >
            <ArrowDownUp className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 rounded-2xl bg-[#F8F9FB] dark:bg-slate-900 space-y-2.5">
          <div className="flex justify-between text-xs text-[#6B7280]">
            <span>إلى</span>
            <span>{toCoin?.name || ''}</span>
          </div>
          <div className="flex items-center gap-3">
            <select
              value={toCoinId}
              onChange={(e) => setToCoinId(Number(e.target.value))}
              className="gc-input max-w-[140px] font-bold"
            >
              {coins.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.symbol}
                </option>
              ))}
            </select>
            <div className="flex-1 text-end font-mono-num text-base font-extrabold text-[#111827] dark:text-white pe-2">
              {estReceive > 0 ? `≈ ${formatNum(estReceive, 4)}` : '0.00'}
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting || coins.length < 2}
          className="w-full min-h-[48px] gc-btn-gold text-sm"
        >
          {submitting ? 'جاري التبديل...' : 'تبديل الآن'}
        </button>
      </form>
    </div>
  );
};

export const ConditionalOrdersView: React.FC = () => {
  const { apiFetch, navigateMore, pushToast } = useApp();
  const [orders, setOrders] = useState<any[]>([]);
  const [coins, setCoins] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const loadOrders = async () => {
    setLoading(true);
    try {
      const ov = await apiFetch('/api/overview');
      const tradable = (ov.coins || []).filter((c: any) => !c.isNative);
      setCoins(tradable);
      const allUserOrders: any[] = [];
      for (const c of tradable.slice(0, 8)) {
        const ex = await apiFetch(`/api/exchange/${c.id}`).catch(() => null);
        if (ex?.userOrders) {
          for (const o of ex.userOrders) {
            if (
              ['stop_loss', 'take_profit', 'oco'].includes(o.orderType) ||
              o.status === 'pending_trigger'
            ) {
              allUserOrders.push({ ...o, symbol: c.symbol });
            }
          }
        }
      }
      setOrders(allUserOrders);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, [apiFetch]);

  const cancelOrder = async (id: number) => {
    try {
      await apiFetch(`/api/exchange/orders/${id}`, { method: 'DELETE' });
      pushToast('تم إلغاء الأمر', undefined, 'info');
      loadOrders();
    } catch (err: any) {
      pushToast('خطأ', err.message, 'error');
    }
  };

  return (
    <div className="space-y-5">
      <SubPageHeader
        title="الأوامر المشروطة"
        subtitle="إيقاف الخسارة، جني الأرباح، والأوامر المزدوجة"
        action={
          <button
            type="button"
            onClick={() => navigateMore('exchange')}
            className="gc-btn-gold px-4 py-2 text-xs"
          >
            + أمر جديد
          </button>
        }
      />

      {loading ? (
        <div className="gc-card p-6 text-center text-xs text-[#6B7280]">جاري التحميل...</div>
      ) : orders.length === 0 ? (
        <EmptyStateCard
          icon={<BarChart3 className="w-7 h-7" />}
          title="لا توجد أوامر مشروطة نشطة"
          description="يمكنك إنشاء أوامر إيقاف الخسارة وجني الأرباح من شاشة التداول الفوري."
          action={
            <button
              type="button"
              onClick={() => navigateMore('exchange', coins[0]?.symbol)}
              className="gc-btn-gold px-5 py-2.5 text-xs"
            >
              الذهاب للتداول
            </button>
          }
        />
      ) : (
        <div className="gc-card divide-y divide-[#ECEEF2] dark:divide-slate-800">
          {orders.map((o) => (
            <div key={o.id} className="p-4 flex items-center justify-between gap-3">
              <div>
                <p className="font-extrabold text-sm text-[#111827] dark:text-white">
                  {o.symbol}/GCO · {o.side === 'buy' ? 'شراء' : 'بيع'} · {translateStatusAr(o.status)}
                </p>
                <p className="text-xs font-mono-num text-[#6B7280] mt-0.5">
                  الكمية: {formatNum(o.quantity, 4)} · الإيقاف: {o.stopPrice || '-'} · جني الربح: {o.takeProfitPrice || '-'}
                </p>
              </div>
              {['open', 'partial', 'pending_trigger'].includes(o.status) && (
                <button
                  type="button"
                  onClick={() => cancelOrder(o.id)}
                  className="p-2 rounded-full bg-red-50 dark:bg-red-500/10 text-red-500"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
