import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Handshake,
  MessageSquare,
  Plus,
  Send,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  BottomSheet,
  CoinAvatar,
  EmptyStateCard,
  formatNum,
  SubPageHeader,
  translateStatusAr,
  VerifiedBadge,
} from '../ui/PagePrimitives.tsx';

export const P2pMarketView: React.FC = () => {
  const { user, apiFetch, pushToast, wsTick } = useApp();

  const [tab, setTab] = useState<'market' | 'my_trades' | 'my_ads'>('market');
  const [ads, setAds] = useState<any[]>([]);
  const [trades, setTrades] = useState<any[]>([]);
  const [coins, setCoins] = useState<any[]>([]);

  const [createOpen, setCreateOpen] = useState(false);
  const [side, setSide] = useState<'sell' | 'buy'>('sell');
  const [coinId, setCoinId] = useState<number>(1);
  const [priceUsd, setPriceUsd] = useState('1');
  const [minAmount, setMinAmount] = useState('10');
  const [maxAmount, setMaxAmount] = useState('1000');
  const [availableAmount, setAvailableAmount] = useState('500');
  const [terms, setTerms] = useState('');

  const [takeAd, setTakeAd] = useState<any>(null);
  const [takeAmount, setTakeAmount] = useState('');
  const [chatTradeId, setChatTradeId] = useState<number | null>(null);
  const [chatMsgs, setChatMsgs] = useState<any[]>([]);
  const [chatInput, setChatInput] = useState('');

  const loadAll = () => {
    Promise.all([apiFetch('/api/p2p/ads'), apiFetch('/api/p2p/trades'), apiFetch('/api/coins')])
      .then(([adsRes, trRes, cRes]) => {
        setAds((adsRes.ads || []).filter((r: any) => r.ad.adType !== 'otc'));
        setTrades(trRes.trades || []);
        setCoins(cRes.coins || []);
        if (cRes.coins?.[0] && !coinId) setCoinId(cRes.coins[0].id);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadAll();
  }, [apiFetch, wsTick]);

  const handleCreateAd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/p2p/ads', {
        method: 'POST',
        body: JSON.stringify({
          coinId,
          side,
          adType: 'p2p',
          priceUsd,
          minAmount,
          maxAmount,
          availableAmount,
          paymentMethods: ['تحويل بنكي', 'دفع فوري'],
          terms,
        }),
      });
      pushToast('تم نشر إعلان التداول المباشر بنجاح', undefined, 'success');
      setCreateOpen(false);
      loadAll();
    } catch (err: any) {
      pushToast('تعذر نشر الإعلان', err.message, 'error');
    }
  };

  const handleInitiateTrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!takeAd) return;
    try {
      await apiFetch('/api/p2p/trades', {
        method: 'POST',
        body: JSON.stringify({ adId: takeAd.ad.id, amount: takeAmount }),
      });
      pushToast('تم فتح صفقة الضمان بنجاح', undefined, 'success');
      setTakeAd(null);
      setTakeAmount('');
      setTab('my_trades');
      loadAll();
    } catch (err: any) {
      pushToast('تعذر فتح الصفقة', err.message, 'error');
    }
  };

  const tradeAction = async (id: number, endpoint: string, body?: any) => {
    try {
      await apiFetch(`/api/p2p/trades/${id}/${endpoint}`, {
        method: 'POST',
        body: JSON.stringify(body || {}),
      });
      pushToast('تم تحديث حالة الصفقة', undefined, 'success');
      loadAll();
    } catch (err: any) {
      pushToast('خطأ في التحديث', err.message, 'error');
    }
  };

  const openChat = async (tradeId: number) => {
    setChatTradeId(tradeId);
    const res = await apiFetch(`/api/p2p/trades/${tradeId}/messages`).catch(() => ({ messages: [] }));
    setChatMsgs(res.messages || []);
  };

  const sendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatTradeId || !chatInput.trim()) return;
    await apiFetch(`/api/p2p/trades/${chatTradeId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ message: chatInput }),
    });
    setChatInput('');
    openChat(chatTradeId);
  };

  const myAds = ads.filter((r) => r.ad.userId === user?.id);

  return (
    <div className="space-y-5">
      <SubPageHeader
        title="سوق التداول المباشر"
        subtitle="تداول آمن بالضمان · رسوم 0.2% للمنصة + 0.1% لمنشئ العملة"
        action={
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="gc-btn-gold px-4 py-2 text-xs flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>إعلان جديد</span>
          </button>
        }
      />

      <div className="gc-pill-track grid grid-cols-3 gap-1">
        <button
          type="button"
          onClick={() => setTab('market')}
          className={`min-h-[40px] text-xs ${tab === 'market' ? 'gc-pill-active' : 'text-[#6B7280] font-semibold'}`}
        >
          السوق
        </button>
        <button
          type="button"
          onClick={() => setTab('my_trades')}
          className={`min-h-[40px] text-xs ${tab === 'my_trades' ? 'gc-pill-active' : 'text-[#6B7280] font-semibold'}`}
        >
          طلباتي ({trades.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('my_ads')}
          className={`min-h-[40px] text-xs ${tab === 'my_ads' ? 'gc-pill-active' : 'text-[#6B7280] font-semibold'}`}
        >
          إعلاناتي ({myAds.length})
        </button>
      </div>

      {tab === 'market' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {ads.length === 0 ? (
            <div className="md:col-span-2">
              <EmptyStateCard
                icon={<Users className="w-7 h-7" />}
                title="لا توجد إعلانات متاحة حالياً"
                description="أنشئ أول إعلان بيع أو شراء بالضمان المالي."
              />
            </div>
          ) : (
            ads.map((row) => (
              <div key={row.ad.id} className="gc-card p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CoinAvatar symbol={row.coinSymbol} isNative={row.coinIsNative} size="sm" />
                    <div>
                      <div className="flex items-center gap-1">
                        <span className="font-extrabold text-sm text-[#111827] dark:text-white">
                          @{row.username}
                        </span>
                        {row.isVerified && <VerifiedBadge className="w-3.5 h-3.5" />}
                      </div>
                      <div className="flex items-center gap-1 text-[11px] text-[#6B7280]">
                        <span>
                          {row.ad.side === 'sell' ? 'يبيع' : 'يشتري'} {row.coinSymbol}
                        </span>
                        {(row.coinIsVerified || row.coinIsNative) && (
                          <VerifiedBadge className="w-3 h-3" />
                        )}
                      </div>
                    </div>
                  </div>
                  <span className="font-mono-num text-base font-extrabold text-[#9A7209]">
                    ${formatNum(row.ad.priceUsd, 2)}
                  </span>
                </div>

                <div className="text-xs text-[#6B7280] flex justify-between">
                  <span>المتاح: {formatNum(row.ad.availableAmount, 2)}</span>
                  <span>
                    {formatNum(row.ad.minAmount, 0)} - {formatNum(row.ad.maxAmount, 0)}
                  </span>
                </div>

                {row.ad.userId !== user?.id && (
                  <button
                    type="button"
                    onClick={() => setTakeAd(row)}
                    className="w-full min-h-[42px] gc-btn-gold text-xs"
                  >
                    {row.ad.side === 'sell' ? 'شراء الآن' : 'بيع الآن'}
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'my_trades' && (
        <div className="space-y-4">
          {trades.length === 0 ? (
            <EmptyStateCard icon={<Handshake className="w-7 h-7" />} title="لا توجد صفقات حالياً" />
          ) : (
            trades.map((row) => {
              const tr = row.trade;
              const isBuyer = tr.buyerId === user?.id;
              const canMarkPaid = isBuyer && ['pending_payment', 'escrowed'].includes(tr.status);
              const canRelease = !isBuyer && ['pending_payment', 'escrowed', 'paid'].includes(tr.status);
              const canDispute = ['pending_payment', 'escrowed', 'paid'].includes(tr.status);

              return (
                <div key={tr.id} className="gc-card p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-sm text-[#111827] dark:text-white">
                      {tr.tradeRef} · {row.coinSymbol}
                    </span>
                    <span className="text-xs font-bold text-[#9A7209]">
                      {translateStatusAr(tr.status)}
                    </span>
                  </div>
                  <p className="text-xs font-mono-num text-[#6B7280]">
                    {formatNum(tr.amount, 4)} {row.coinSymbol} · ${formatNum(tr.totalUsd, 2)}
                  </p>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => openChat(tr.id)}
                      className="min-h-[38px] px-3.5 rounded-full bg-[#F1F3F5] dark:bg-slate-800 text-xs font-bold flex items-center gap-1"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>الدردشة</span>
                    </button>

                    {canMarkPaid && (
                      <button
                        type="button"
                        onClick={() => tradeAction(tr.id, 'mark-paid', { proofNote: 'تم الدفع' })}
                        className="min-h-[38px] px-4 gc-btn-gold text-xs"
                      >
                        تم الدفع
                      </button>
                    )}

                    {canRelease && (
                      <button
                        type="button"
                        onClick={() => tradeAction(tr.id, 'release')}
                        className="min-h-[38px] px-4 rounded-full bg-[#10B981] text-white text-xs font-bold"
                      >
                        تحرير الضمان
                      </button>
                    )}

                    {canDispute && (
                      <button
                        type="button"
                        onClick={() =>
                          tradeAction(tr.id, 'dispute', { reason: 'نزاع مفتوح من أحد الطرفين' })
                        }
                        className="min-h-[38px] px-3.5 rounded-full bg-red-50 text-red-600 text-xs font-bold flex items-center gap-1"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        <span>نزاع</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === 'my_ads' && (
        <div className="space-y-3">
          {myAds.length === 0 ? (
            <EmptyStateCard icon={<Plus className="w-7 h-7" />} title="لا توجد إعلانات خاصة بك" />
          ) : (
            myAds.map((row) => (
              <div key={row.ad.id} className="gc-card p-4 flex items-center justify-between">
                <div>
                  <p className="font-extrabold text-sm text-[#111827] dark:text-white">
                    {row.ad.side === 'sell' ? 'بيع' : 'شراء'} {row.coinSymbol}
                  </p>
                  <p className="text-xs font-mono-num text-[#6B7280]">
                    {formatNum(row.ad.availableAmount, 2)} @ ${formatNum(row.ad.priceUsd, 2)}
                  </p>
                </div>
                <span className="text-xs font-bold text-[#10B981]">نشط</span>
              </div>
            ))
          )}
        </div>
      )}

      <BottomSheet
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="إعلان تداول مباشر جديد"
      >
        <form onSubmit={handleCreateAd} className="space-y-3.5">
          <div className="gc-pill-track grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => setSide('sell')}
              className={`min-h-[38px] text-xs ${side === 'sell' ? 'gc-pill-active' : 'font-semibold text-[#6B7280]'}`}
            >
              بيع
            </button>
            <button
              type="button"
              onClick={() => setSide('buy')}
              className={`min-h-[38px] text-xs ${side === 'buy' ? 'gc-pill-active' : 'font-semibold text-[#6B7280]'}`}
            >
              شراء
            </button>
          </div>
          <select value={coinId} onChange={(e) => setCoinId(Number(e.target.value))} className="gc-input">
            {coins.map((c) => (
              <option key={c.id} value={c.id}>
                {c.symbol} - {c.name}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <input
              type="number"
              step="any"
              required
              value={priceUsd}
              onChange={(e) => setPriceUsd(e.target.value)}
              placeholder="السعر بالدولار"
              className="gc-input font-mono-num"
            />
            <input
              type="number"
              step="any"
              required
              value={availableAmount}
              onChange={(e) => setAvailableAmount(e.target.value)}
              placeholder="الكمية المتاحة"
              className="gc-input font-mono-num"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input
              type="number"
              step="any"
              required
              value={minAmount}
              onChange={(e) => setMinAmount(e.target.value)}
              placeholder="الحد الأدنى"
              className="gc-input font-mono-num"
            />
            <input
              type="number"
              step="any"
              required
              value={maxAmount}
              onChange={(e) => setMaxAmount(e.target.value)}
              placeholder="الحد الأقصى"
              className="gc-input font-mono-num"
            />
          </div>
          <input
            type="text"
            value={terms}
            onChange={(e) => setTerms(e.target.value)}
            placeholder="شروط الدفع (اختياري)"
            className="gc-input"
          />
          <p className="text-[11px] text-[#6B7280]">
            الرسوم: 0.2% رسوم المنصة + 0.1% لمنشئ العملة.
          </p>
          <button type="submit" className="w-full min-h-[48px] gc-btn-gold text-sm">
            نشر الإعلان
          </button>
        </form>
      </BottomSheet>

      <BottomSheet
        open={Boolean(takeAd)}
        onClose={() => setTakeAd(null)}
        title={`بدء صفقة مع @${takeAd?.username || ''}`}
      >
        <form onSubmit={handleInitiateTrade} className="space-y-4">
          <input
            type="number"
            step="any"
            required
            value={takeAmount}
            onChange={(e) => setTakeAmount(e.target.value)}
            placeholder={`الكمية (${takeAd?.coinSymbol || ''})`}
            className="gc-input font-mono-num"
          />
          <button type="submit" className="w-full min-h-[48px] gc-btn-gold text-sm">
            تأكيد وفتح الضمان
          </button>
        </form>
      </BottomSheet>

      <BottomSheet
        open={chatTradeId !== null}
        onClose={() => setChatTradeId(null)}
        title="دردشة الصفقة"
      >
        <div className="space-y-3">
          <div className="max-h-60 overflow-y-auto space-y-2 p-3 rounded-2xl bg-[#F8F9FB] dark:bg-slate-900">
            {chatMsgs.length === 0 ? (
              <p className="text-xs text-[#6B7280] text-center">لا توجد رسائل بعد.</p>
            ) : (
              chatMsgs.map((m) => (
                <div key={m.msg.id} className="text-xs">
                  <span className="font-bold text-[#9A7209]">@{m.senderUsername}: </span>
                  <span className="text-[#111827] dark:text-slate-200">{m.msg.message}</span>
                </div>
              ))
            )}
          </div>
          <form onSubmit={sendChat} className="flex gap-2">
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="اكتب رسالة..."
              className="gc-input flex-1"
            />
            <button type="submit" className="w-12 h-12 rounded-2xl gc-btn-gold flex items-center justify-center">
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </BottomSheet>
    </div>
  );
};

export const OtcMarketView: React.FC = () => {
  const { user, apiFetch, pushToast, wsTick } = useApp();

  const [tab, setTab] = useState<'all' | 'mine' | 'others'>('all');
  const [offers, setOffers] = useState<any[]>([]);
  const [coins, setCoins] = useState<any[]>([]);
  const [createOpen, setCreateOpen] = useState(false);

  const [side, setSide] = useState<'sell' | 'buy'>('sell');
  const [coinId, setCoinId] = useState<number>(0);
  const [priceUsd, setPriceUsd] = useState('1');
  const [availableAmount, setAvailableAmount] = useState('1000');
  const [terms, setTerms] = useState('');

  const loadAll = () => {
    Promise.all([apiFetch('/api/p2p/ads'), apiFetch('/api/coins')])
      .then(([adsRes, cRes]) => {
        setOffers((adsRes.ads || []).filter((r: any) => r.ad.adType === 'otc'));
        const nonGco = (cRes.coins || []).filter((c: any) => !c.isNative);
        setCoins(nonGco);
        if (nonGco[0] && !coinId) setCoinId(nonGco[0].id);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadAll();
  }, [apiFetch, wsTick]);

  const handleCreateOtc = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/p2p/ads', {
        method: 'POST',
        body: JSON.stringify({
          coinId,
          side,
          adType: 'otc',
          priceUsd,
          minAmount: availableAmount,
          maxAmount: availableAmount,
          availableAmount,
          terms,
        }),
      });
      pushToast('تم نشر عرض الكميات الكبيرة بنجاح', undefined, 'success');
      setCreateOpen(false);
      loadAll();
    } catch (err: any) {
      pushToast('تعذر نشر العرض', err.message, 'error');
    }
  };

  const handleAcceptOtc = async (adId: number, qty: string) => {
    try {
      await apiFetch(`/api/otc/offers/${adId}/accept`, {
        method: 'POST',
        body: JSON.stringify({ amount: qty }),
      });
      pushToast('تم تنفيذ الصفقة الكبيرة بنجاح', undefined, 'success');
      loadAll();
    } catch (err: any) {
      pushToast('فشل تنفيذ العرض', err.message, 'error');
    }
  };

  const filtered = offers.filter((r) => {
    if (tab === 'mine') return r.ad.userId === user?.id;
    if (tab === 'others') return r.ad.userId !== user?.id;
    return true;
  });

  return (
    <div className="space-y-5">
      <SubPageHeader
        title="سوق الصفقات الكبيرة"
        subtitle="تسوية فورية للكميات الكبيرة · رسوم المنصة 0.3%"
        action={
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="gc-btn-gold px-4 py-2 text-xs flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>عرض جديد</span>
          </button>
        }
      />

      <div className="gc-pill-track grid grid-cols-3 gap-1">
        <button
          type="button"
          onClick={() => setTab('all')}
          className={`min-h-[40px] text-xs ${tab === 'all' ? 'gc-pill-active' : 'font-semibold text-[#6B7280]'}`}
        >
          كل العروض
        </button>
        <button
          type="button"
          onClick={() => setTab('mine')}
          className={`min-h-[40px] text-xs ${tab === 'mine' ? 'gc-pill-active' : 'font-semibold text-[#6B7280]'}`}
        >
          عروضي
        </button>
        <button
          type="button"
          onClick={() => setTab('others')}
          className={`min-h-[40px] text-xs ${tab === 'others' ? 'gc-pill-active' : 'font-semibold text-[#6B7280]'}`}
        >
          عروض الآخرين
        </button>
      </div>

      {filtered.length === 0 ? (
        <EmptyStateCard
          icon={<Handshake className="w-7 h-7" />}
          title="لا توجد عروض حالياً"
          description="أنشئ عرض بيع أو شراء فوري بكميات كبيرة."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((r) => (
            <div key={r.ad.id} className="gc-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <CoinAvatar symbol={r.coinSymbol} isNative={r.coinIsNative} size="sm" />
                  <div>
                    <div className="flex items-center gap-1">
                      <p className="font-extrabold text-sm text-[#111827] dark:text-white">
                        {r.ad.side === 'sell' ? 'عرض بيع' : 'طلب شراء'} {r.coinSymbol}
                      </p>
                      {(r.coinIsVerified || r.coinIsNative) && (
                        <VerifiedBadge className="w-3.5 h-3.5" />
                      )}
                    </div>
                    <p className="text-xs text-[#6B7280] flex items-center gap-1">
                      <span>@{r.username}</span>
                      {r.isVerified && <VerifiedBadge className="w-3 h-3" />}
                    </p>
                  </div>
                </div>
                <span className="font-mono-num text-sm font-extrabold text-[#9A7209]">
                  {formatNum(r.ad.priceUsd, 4)} GCO
                </span>
              </div>

              <div className="flex justify-between text-xs bg-[#F8F9FB] dark:bg-slate-900 rounded-2xl p-3">
                <span className="text-[#6B7280]">الكمية:</span>
                <span className="font-mono-num font-bold text-[#111827] dark:text-white">
                  {formatNum(r.ad.availableAmount, 4)} {r.coinSymbol}
                </span>
              </div>

              {r.ad.userId !== user?.id && (
                <button
                  type="button"
                  onClick={() => handleAcceptOtc(r.ad.id, r.ad.availableAmount)}
                  className="w-full min-h-[42px] gc-btn-gold text-xs flex items-center justify-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>قبول وتنفيذ العرض</span>
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <BottomSheet
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="إنشاء عرض صفقة كبيرة"
      >
        <form onSubmit={handleCreateOtc} className="space-y-3.5">
          <div className="gc-pill-track grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => setSide('sell')}
              className={`min-h-[38px] text-xs ${side === 'sell' ? 'gc-pill-active' : 'font-semibold text-[#6B7280]'}`}
            >
              بيع عملة مقابل GCO
            </button>
            <button
              type="button"
              onClick={() => setSide('buy')}
              className={`min-h-[38px] text-xs ${side === 'buy' ? 'gc-pill-active' : 'font-semibold text-[#6B7280]'}`}
            >
              شراء عملة بـ GCO
            </button>
          </div>
          {coins.length === 0 ? (
            <p className="text-xs text-red-500">
              يجب وجود عملات مدرجة غير GCO لإنشاء عرض صفقة كبيرة.
            </p>
          ) : (
            <select value={coinId} onChange={(e) => setCoinId(Number(e.target.value))} className="gc-input">
              {coins.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.symbol} - {c.name}
                </option>
              ))}
            </select>
          )}
          <input
            type="number"
            step="any"
            required
            value={priceUsd}
            onChange={(e) => setPriceUsd(e.target.value)}
            placeholder="السعر لكل وحدة بـ GCO"
            className="gc-input font-mono-num"
          />
          <input
            type="number"
            step="any"
            required
            value={availableAmount}
            onChange={(e) => setAvailableAmount(e.target.value)}
            placeholder="الكمية الإجمالية"
            className="gc-input font-mono-num"
          />
          <input
            type="text"
            value={terms}
            onChange={(e) => setTerms(e.target.value)}
            placeholder="ملاحظات الصفقة (اختياري)"
            className="gc-input"
          />
          <p className="text-[11px] text-[#6B7280]">رسوم التسوية الفورية: 0.3% للمنصة.</p>
          <button type="submit" disabled={coins.length === 0} className="w-full min-h-[48px] gc-btn-gold text-sm">
            نشر العرض
          </button>
        </form>
      </BottomSheet>
    </div>
  );
};
