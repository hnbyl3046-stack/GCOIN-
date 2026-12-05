import React, { useCallback, useEffect, useState } from 'react';
import { BellRing, Copy, Plus, Search, Star, Trash2, TrendingUp } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  BottomSheet,
  CoinAvatar,
  EmptyStateCard,
  formatNum,
  SubPageHeader,
  VerifiedBadge,
} from '../ui/PagePrimitives.tsx';

export const GlobalSearchView: React.FC = () => {
  const { lang, apiFetch, navigateMore } = useApp();
  const isAr = lang === 'ar';

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<any>(null);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults(null);
      return;
    }
    const timer = setTimeout(() => {
      apiFetch(`/api/search?q=${encodeURIComponent(q)}`)
        .then(setResults)
        .catch(() => {});
    }, 250);
    return () => clearTimeout(timer);
  }, [query, apiFetch]);

  return (
    <div className="space-y-5">
      <SubPageHeader
        title={isAr ? 'البحث' : 'Search'}
        subtitle={isAr ? 'عملات، مستخدمون، مقالات، وحركاتك' : 'Coins, users, articles & transactions'}
      />

      <div className="relative">
        <Search className="w-4 h-4 text-[#6B7280] absolute top-1/2 -translate-y-1/2 start-4" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={isAr ? 'ابحث بالاسم أو الرمز...' : 'Search by name or symbol...'}
          className="gc-input ps-11 border-[#9A7209]/40"
        />
      </div>

      {query.trim().length < 2 ? (
        <EmptyStateCard
          icon={<Search className="w-7 h-7" />}
          title={isAr ? 'اكتب حرفين على الأقل' : 'Type at least 2 characters'}
          description={
            isAr
              ? 'نبحث في العملات المتاحة، المستخدمين بأسمائهم، مقالات مركز التعلّم، وحركات حسابك.'
              : 'Search across coins, users, learn articles, and your ledger history.'
          }
        />
      ) : !results ? (
        <div className="gc-card p-6 text-center text-xs text-[#6B7280]">
          {isAr ? 'جاري البحث...' : 'Searching...'}
        </div>
      ) : (
        <div className="space-y-5">
          {results.coins?.length > 0 && (
            <div className="gc-card p-4 space-y-2">
              <p className="text-xs font-bold text-[#6B7280]">{isAr ? 'العملات' : 'Coins'}</p>
              <div className="divide-y divide-[#ECEEF2] dark:divide-slate-800">
                {results.coins.map((c: any) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => navigateMore('coin_detail', c.symbol)}
                    className="w-full py-2.5 flex items-center justify-between text-start"
                  >
                    <div className="flex items-center gap-2.5">
                      <CoinAvatar symbol={c.symbol} logoUrl={c.logoUrl} isNative={c.isNative} size="sm" />
                      <span className="font-bold text-sm text-[#111827] dark:text-white">
                        {c.symbol} · {c.name}
                      </span>
                    </div>
                    <span className="font-mono-num text-xs font-bold text-[#9A7209]">
                      {formatNum(c.priceGco, 4)} GCO
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {results.users?.length > 0 && (
            <div className="gc-card p-4 space-y-2">
              <p className="text-xs font-bold text-[#6B7280]">{isAr ? 'المستخدمون' : 'Users'}</p>
              <div className="divide-y divide-[#ECEEF2] dark:divide-slate-800">
                {results.users.map((u: any) => (
                  <div key={u.id} className="py-2.5 flex items-center justify-between text-xs">
                    <span className="font-bold text-[#111827] dark:text-white">
                      {u.displayName} {u.isVerified && <VerifiedBadge className="w-3.5 h-3.5" />}
                    </span>
                    <span className="font-mono-num text-[#6B7280]">@{u.username}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {results.articles?.length > 0 && (
            <div className="gc-card p-4 space-y-2">
              <p className="text-xs font-bold text-[#6B7280]">{isAr ? 'التعلّم والأخبار' : 'Learn & News'}</p>
              <div className="divide-y divide-[#ECEEF2] dark:divide-slate-800">
                {results.articles.map((a: any) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => navigateMore('learn_news')}
                    className="w-full py-2.5 text-start"
                  >
                    <p className="text-sm font-bold text-[#111827] dark:text-white">{a.title}</p>
                    <p className="text-xs text-[#6B7280] truncate">{a.summary}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {results.transactions?.length > 0 && (
            <div className="gc-card p-4 space-y-2">
              <p className="text-xs font-bold text-[#6B7280]">{isAr ? 'حركاتك' : 'Transactions'}</p>
              <div className="divide-y divide-[#ECEEF2] dark:divide-slate-800">
                {results.transactions.map((t: any) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => navigateMore('transactions')}
                    className="w-full py-2.5 text-start text-xs"
                  >
                    <p className="font-bold text-[#111827] dark:text-white">{t.description}</p>
                    <p className="font-mono-num text-[#6B7280]">{t.txRef}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {results.coins?.length === 0 &&
            results.users?.length === 0 &&
            results.articles?.length === 0 &&
            results.transactions?.length === 0 && (
              <EmptyStateCard
                icon={<Search className="w-7 h-7" />}
                title={isAr ? 'لا توجد نتائج مطابقة' : 'No matching results'}
              />
            )}
        </div>
      )}
    </div>
  );
};

export const MarketWatchView: React.FC = () => {
  const { lang, apiFetch, navigateMore, wsTick } = useApp();
  const isAr = lang === 'ar';

  const [coins, setCoins] = useState<any[]>([]);
  const [filter, setFilter] = useState<'all' | 'gainers' | 'losers' | 'volume' | 'watched'>('all');

  const load = useCallback(() => {
    apiFetch('/api/market/watch')
      .then((res) => setCoins(res.coins || []))
      .catch(() => {});
  }, [apiFetch]);

  useEffect(() => {
    load();
  }, [load, wsTick]);

  const toggleWatch = async (coinId: number, e: React.MouseEvent) => {
    e.stopPropagation();
    await apiFetch(`/api/market/watchlist/${coinId}`, { method: 'POST' });
    load();
  };

  const displayed = [...coins]
    .filter((c) => (filter === 'watched' ? c.isWatched : true))
    .sort((a, b) => {
      if (filter === 'gainers') return b.change24hPct - a.change24hPct;
      if (filter === 'losers') return a.change24hPct - b.change24hPct;
      if (filter === 'volume') return Number(b.volume24h) - Number(a.volume24h);
      return 0;
    });

  return (
    <div className="space-y-5">
      <SubPageHeader
        title={isAr ? 'متابعة السوق' : 'Market Watch'}
        subtitle={isAr ? 'الأسعار، السيولة، وقائمة المفضلة' : 'Prices, 24h change & watchlist'}
        action={
          <button
            type="button"
            onClick={() => navigateMore('price_alerts')}
            className="gc-btn-gold-soft px-3.5 py-2 text-xs"
          >
            {isAr ? 'تنبيهات الأسعار' : 'Price Alerts'}
          </button>
        }
      />

      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {[
          { id: 'all', ar: 'الكل', en: 'All' },
          { id: 'watched', ar: 'المفضلة', en: 'Watchlist' },
          { id: 'gainers', ar: 'الأكثر ارتفاعاً', en: 'Top Gainers' },
          { id: 'losers', ar: 'الأكثر انخفاضاً', en: 'Top Losers' },
          { id: 'volume', ar: 'الأكثر تداولاً', en: 'Top Volume' },
        ].map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id as any)}
            className={`min-h-[38px] px-4 rounded-full text-xs font-bold shrink-0 ${
              filter === f.id
                ? 'gc-pill-active'
                : 'bg-white dark:bg-[#131A26] border border-[#ECEEF2] dark:border-slate-800 text-[#6B7280]'
            }`}
          >
            {isAr ? f.ar : f.en}
          </button>
        ))}
      </div>

      <div className="gc-card divide-y divide-[#ECEEF2] dark:divide-slate-800 overflow-hidden">
        {displayed.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#6B7280]">
            {isAr ? 'لا توجد عملات في هذه القائمة.' : 'No coins in this list.'}
          </div>
        ) : (
          displayed.map((c) => (
            <div
              key={c.id}
              onClick={() => navigateMore('coin_detail', c.symbol)}
              className="p-4 flex items-center justify-between gap-3 hover:bg-[#F8F9FB] dark:hover:bg-slate-800/40 cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={(e) => toggleWatch(c.id, e)}
                  className={`p-1.5 rounded-full ${
                    c.isWatched ? 'text-amber-500' : 'text-slate-300 dark:text-slate-600'
                  }`}
                >
                  <Star className={`w-4 h-4 ${c.isWatched ? 'fill-amber-500' : ''}`} />
                </button>
                <CoinAvatar symbol={c.symbol} logoUrl={c.logoUrl} isNative={c.isNative} />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-extrabold text-sm text-[#111827] dark:text-white">
                      {c.symbol}
                    </span>
                    {(c.isNative || c.isFeatured) && <VerifiedBadge className="w-3.5 h-3.5" />}
                  </div>
                  <p className="text-[11px] font-mono-num text-[#6B7280]">
                    {isAr ? 'السيولة:' : 'Liq:'} {formatNum(c.liquidityGco, 2)} GCO
                  </p>
                </div>
              </div>

              <div className="text-end font-mono-num shrink-0">
                <p className="text-sm font-extrabold text-[#111827] dark:text-white">
                  {formatNum(c.priceGco, 4)} GCO
                </p>
                <p
                  className={`text-[11px] font-bold ${
                    c.change24hPct >= 0 ? 'text-[#10B981]' : 'text-red-500'
                  }`}
                >
                  {c.change24hPct >= 0 ? '+' : ''}
                  {c.change24hPct}%
                </p>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export const PriceAlertsView: React.FC = () => {
  const { lang, apiFetch, pushToast, wsTick } = useApp();
  const isAr = lang === 'ar';

  const [alerts, setAlerts] = useState<any[]>([]);
  const [coins, setCoins] = useState<any[]>([]);
  const [open, setOpen] = useState(false);

  const [coinId, setCoinId] = useState<number>(0);
  const [condition, setCondition] = useState<'above_or_equal' | 'below_or_equal'>('above_or_equal');
  const [targetPriceGco, setTargetPriceGco] = useState('');

  const load = useCallback(() => {
    Promise.all([apiFetch('/api/price-alerts'), apiFetch('/api/coins')])
      .then(([alRes, cRes]) => {
        setAlerts(alRes.alerts || []);
        const tradable = (cRes.coins || []).filter((c: any) => !c.isNative);
        setCoins(tradable);
        if (tradable[0] && !coinId) setCoinId(tradable[0].id);
      })
      .catch(() => {});
  }, [apiFetch, coinId]);

  useEffect(() => {
    load();
  }, [load, wsTick]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/price-alerts', {
        method: 'POST',
        body: JSON.stringify({ coinId, condition, targetPriceGco }),
      });
      pushToast(isAr ? 'تم إنشاء تنبيه السعر' : 'Price alert created', undefined, 'success');
      setOpen(false);
      setTargetPriceGco('');
      load();
    } catch (err: any) {
      pushToast(isAr ? 'خطأ' : 'Error', err.message, 'error');
    }
  };

  const removeAlert = async (id: number) => {
    await apiFetch(`/api/price-alerts/${id}`, { method: 'DELETE' });
    load();
  };

  return (
    <div className="space-y-5">
      <SubPageHeader
        title={isAr ? 'تنبيهات الأسعار' : 'Price Alerts'}
        subtitle={isAr ? 'إشعار فوري عند بلوغ السعر المستهدف' : 'Instant alerts on target price'}
        action={
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="gc-btn-gold px-4 py-2 text-xs flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isAr ? 'تنبيه' : 'Alert'}</span>
          </button>
        }
      />

      {alerts.length === 0 ? (
        <EmptyStateCard
          icon={<BellRing className="w-7 h-7" />}
          title={isAr ? 'لا توجد تنبيهات أسعار' : 'No price alerts yet'}
          description={
            isAr
              ? 'أضف تنبيهاً لأي عملة ليصلك إشعار فوري عند تجاوز السعر أو هبوطه.'
              : 'Create an alert to be notified when a coin hits your target price.'
          }
        />
      ) : (
        <div className="gc-card divide-y divide-[#ECEEF2] dark:divide-slate-800">
          {alerts.map((row) => (
            <div key={row.alert.id} className="p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <CoinAvatar symbol={row.coinSymbol} logoUrl={row.coinLogoUrl} />
                <div>
                  <p className="text-sm font-extrabold text-[#111827] dark:text-white">
                    {row.coinSymbol}/GCO{' '}
                    <span className="text-xs font-semibold text-[#9A7209]">
                      {row.alert.condition === 'above_or_equal'
                        ? isAr ? '≥' : '>='
                        : isAr ? '≤' : '<='}{' '}
                      {formatNum(row.alert.targetPriceGco, 4)} GCO
                    </span>
                  </p>
                  <p className="text-xs text-[#6B7280]">
                    {row.alert.isTriggered
                      ? isAr ? 'تم التفعيل' : 'Triggered'
                      : isAr ? 'نشط بالمراقبة' : 'Watching'}{' '}
                    · {isAr ? 'الحالي:' : 'Now:'} {formatNum(row.currentPriceGco, 4)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(`${row.coinSymbol}/GCO`);
                    pushToast(isAr ? 'تم نسخ الزوج' : 'Pair copied', undefined, 'info');
                  }}
                  className="p-2 rounded-full bg-[#F1F3F5] dark:bg-slate-800 text-[#6B7280]"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => removeAlert(row.alert.id)}
                  className="p-2 rounded-full bg-red-50 dark:bg-red-500/10 text-red-500"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <BottomSheet
        open={open}
        onClose={() => setOpen(false)}
        title={isAr ? 'تنبيه سعر جديد' : 'New Price Alert'}
      >
        <form onSubmit={handleCreate} className="space-y-3.5">
          {coins.length === 0 ? (
            <p className="text-xs text-red-500">
              {isAr ? 'لا توجد عملات متقلبة السعر بعد (سعر GCO ثابت).' : 'No variable-price coins listed yet.'}
            </p>
          ) : (
            <select value={coinId} onChange={(e) => setCoinId(Number(e.target.value))} className="gc-input">
              {coins.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.symbol}/GCO ({formatNum(c.priceGco, 4)})
                </option>
              ))}
            </select>
          )}
          <div className="gc-pill-track grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => setCondition('above_or_equal')}
              className={`min-h-[38px] text-xs ${condition === 'above_or_equal' ? 'gc-pill-active' : 'font-semibold text-[#6B7280]'}`}
            >
              {isAr ? 'يبلغ أو يتجاوز' : 'Above or Equal'}
            </button>
            <button
              type="button"
              onClick={() => setCondition('below_or_equal')}
              className={`min-h-[38px] text-xs ${condition === 'below_or_equal' ? 'gc-pill-active' : 'font-semibold text-[#6B7280]'}`}
            >
              {isAr ? 'ينزل إلى أو أقل' : 'Below or Equal'}
            </button>
          </div>
          <input
            type="number"
            step="any"
            required
            value={targetPriceGco}
            onChange={(e) => setTargetPriceGco(e.target.value)}
            placeholder={isAr ? 'السعر المستهدف (GCO)' : 'Target Price (GCO)'}
            className="gc-input font-mono-num"
          />
          <button type="submit" disabled={coins.length === 0} className="w-full min-h-[48px] gc-btn-gold text-sm">
            {isAr ? 'حفظ التنبيه' : 'Create Alert'}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
};
