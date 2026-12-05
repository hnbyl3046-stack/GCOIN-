import React, { useEffect, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpRight,
  Bell,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  PlusCircle,
  Search,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { CoinAvatar, formatNum, formatTimeAgo, VerifiedBadge } from './ui/PagePrimitives.tsx';

export const HomeView: React.FC = () => {
  const {
    lang,
    apiFetch,
    hideBalances,
    toggleHideBalances,
    navigateMore,
    wsTick,
  } = useApp();

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    apiFetch('/api/overview')
      .then((res) => {
        if (active) setData(res);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [apiFetch, wsTick]);

  const gcoWallet = data?.wallets?.find((w: any) => w.isNative) || data?.wallets?.[0];
  const gcoBalance = gcoWallet?.available ?? '0';
  const totalPortfolioUsd = data?.totalPortfolioUsd ?? '0';
  const unreadCount = Number(data?.unreadNotificationsCount || 0);
  const coins: any[] = data?.coins || [];
  const recentTx: any[] = data?.recentTransactions || [];

  const isAr = lang === 'ar';
  const DisclosureChevron = isAr ? ChevronLeft : ChevronRight;

  const quickActions = [
    {
      id: 'coin_create' as const,
      label: isAr ? 'إنشاء عملة' : 'Create',
      icon: <PlusCircle className="w-5 h-5" />,
    },
    {
      id: 'deposit' as const,
      label: isAr ? 'إيداع' : 'Deposit',
      icon: <ArrowDownToLine className="w-5 h-5" />,
    },
    {
      id: 'transfer' as const,
      label: isAr ? 'تحويل' : 'Transfer',
      icon: <ArrowUpRight className="w-5 h-5" />,
    },
    {
      id: 'convert' as const,
      label: isAr ? 'تبديل' : 'Swap',
      icon: <ArrowLeftRight className="w-5 h-5" />,
    },
    {
      id: 'p2p' as const,
      label: 'P2P',
      icon: <Users className="w-5 h-5" />,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-[#111827] dark:text-white tracking-tight">
            Gcoin Wallet
          </h1>
          <p className="text-xs font-medium text-[#10B981] mt-0.5 flex items-center gap-1.5">
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#10B981]" />
            <span>{isAr ? 'مباشر · 1 GCO = 1 USD' : 'Live · 1 GCO = 1 USD'}</span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigateMore('search')}
            aria-label={isAr ? 'بحث' : 'Search'}
            className="w-10 h-10 rounded-full bg-white dark:bg-[#131A26] border border-[#ECEEF2] dark:border-slate-800 flex items-center justify-center text-[#111827] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
          >
            <Search className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => navigateMore('notifications')}
            aria-label={isAr ? 'الإشعارات' : 'Notifications'}
            className="relative w-10 h-10 rounded-full bg-white dark:bg-[#131A26] border border-[#ECEEF2] dark:border-slate-800 flex items-center justify-center text-[#111827] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -end-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#9A7209] text-white text-[10px] font-bold flex items-center justify-center">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Desktop 12-Col Layout / Mobile Vertical Stack */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-6">
          {/* Pastel Hero Balance Card */}
          <div className="gc-hero-pastel p-6">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-semibold text-[#6B7280] dark:text-slate-400">
                {isAr ? 'رصيد GCO' : 'GCO Balance'}
              </span>
              <button
                type="button"
                onClick={toggleHideBalances}
                aria-label={isAr ? 'إخفاء أو إظهار الرصيد' : 'Toggle balance visibility'}
                className="w-9 h-9 rounded-full bg-white/80 dark:bg-slate-800/70 border border-[#ECEEF2] dark:border-slate-700 flex items-center justify-center text-[#6B7280] dark:text-slate-300 hover:text-[#111827] transition"
              >
                {hideBalances ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            <div className="mt-3 flex items-baseline gap-2.5 flex-wrap">
              <span className="text-4xl font-extrabold font-mono-num text-[#111827] dark:text-white tracking-tight">
                {loading ? '...' : hideBalances ? '••••••' : formatNum(gcoBalance, 2)}
              </span>
              <span className="text-base font-extrabold text-[#9A7209] dark:text-amber-400">GCO</span>
            </div>

            <div className="mt-2 flex items-center justify-between text-xs text-[#6B7280] dark:text-slate-400">
              <span className="font-mono-num">
                {hideBalances
                  ? '•••• USD'
                  : `${isAr ? 'إجمالي المحفظة:' : 'Total Portfolio:'} $${formatNum(totalPortfolioUsd, 2)}`}
              </span>
              <button
                type="button"
                onClick={() => navigateMore('portfolio_analysis')}
                className="font-semibold text-[#9A7209] dark:text-amber-400 hover:underline"
              >
                {isAr ? 'تحليل المحفظة' : 'Portfolio Analysis'}
              </button>
            </div>
          </div>

          {/* 5 Circular Quick Actions */}
          <div className="grid grid-cols-5 gap-2">
            {quickActions.map((act) => (
              <button
                key={act.id}
                type="button"
                onClick={() => navigateMore(act.id)}
                className="flex flex-col items-center gap-2 py-1 group"
              >
                <div className="w-12 h-12 rounded-full bg-[#F5EFE0] dark:bg-amber-500/15 text-[#9A7209] dark:text-amber-400 flex items-center justify-center border border-amber-200/50 dark:border-amber-500/25 group-hover:scale-105 transition-transform">
                  {act.icon}
                </div>
                <span className="text-[11px] font-bold text-[#111827] dark:text-slate-200 text-center leading-tight whitespace-nowrap">
                  {act.label}
                </span>
              </button>
            ))}
          </div>

          {/* Market Section */}
          <div>
            <div className="flex items-center justify-between mb-3 px-1">
              <h2 className="text-base font-extrabold text-[#111827] dark:text-white">
                {isAr ? 'السوق' : 'Market'}
              </h2>
              <button
                type="button"
                onClick={() => navigateMore('market_watch')}
                className="text-xs font-bold text-[#9A7209] dark:text-amber-400 flex items-center gap-0.5 hover:underline"
              >
                <span>{isAr ? 'الكل' : 'All'}</span>
                <DisclosureChevron className="w-4 h-4" />
              </button>
            </div>

            <div className="gc-card divide-y divide-[#ECEEF2] dark:divide-slate-800 overflow-hidden">
              {loading ? (
                <div className="p-6 text-center text-xs text-[#6B7280]">
                  {isAr ? 'جاري تحميل بيانات السوق...' : 'Loading market data...'}
                </div>
              ) : (
                coins.slice(0, 6).map((coin: any, idx: number) => (
                  <button
                    key={coin.id}
                    type="button"
                    onClick={() => navigateMore('coin_detail', coin.symbol)}
                    className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[#F8F9FB] dark:hover:bg-slate-800/50 transition text-start"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-5 text-xs font-bold font-mono-num text-[#6B7280] dark:text-slate-400 text-center shrink-0">
                        {idx + 1}
                      </span>
                      <CoinAvatar
                        symbol={coin.symbol}
                        logoUrl={coin.logoUrl}
                        isNative={coin.isNative}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-extrabold text-sm text-[#111827] dark:text-white truncate">
                            {coin.symbol}
                          </span>
                          {(coin.isNative || coin.isFeatured) && <VerifiedBadge className="w-3.5 h-3.5" />}
                          {coin.isNative && (
                            <span className="text-[11px] font-semibold text-[#9A7209] dark:text-amber-400">
                              {isAr ? '· رئيسية' : '· Primary'}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#6B7280] dark:text-slate-400 truncate mt-0.5">
                          {coin.name}
                        </p>
                      </div>
                    </div>

                    <div className="text-end shrink-0">
                      <p className="font-mono-num text-sm font-extrabold text-[#111827] dark:text-white">
                        {formatNum(coin.priceGco, coin.isNative ? 2 : 4)} GCO
                      </p>
                      <p className="text-[11px] font-semibold text-[#10B981] mt-0.5">
                        {coin.isNative ? (isAr ? 'ثابت 1 USD' : 'Fixed 1 USD') : `$${formatNum(coin.priceGco, 4)}`}
                      </p>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Right Column on Desktop / Bottom Section on Mobile */}
        <div className="lg:col-span-5 space-y-6">
          {/* Quick Highlights Row */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => navigateMore('featured_coins')}
              className="gc-card p-4 text-start hover:border-[#9A7209]/40 transition"
            >
              <div className="w-9 h-9 rounded-xl bg-[#F5EFE0] dark:bg-amber-500/15 text-[#9A7209] dark:text-amber-400 flex items-center justify-center mb-2.5">
                <Sparkles className="w-4 h-4" />
              </div>
              <p className="text-sm font-extrabold text-[#111827] dark:text-white">
                {isAr ? 'العملات المميزة' : 'Featured Coins'}
              </p>
              <p className="text-xs text-[#6B7280] dark:text-slate-400 mt-0.5">
                {isAr ? `${data?.featuredCoins?.length || 1} عملات نشطة` : `${data?.featuredCoins?.length || 1} active`}
              </p>
            </button>

            <button
              type="button"
              onClick={() => navigateMore('merchant_pay')}
              className="gc-card p-4 text-start hover:border-[#9A7209]/40 transition"
            >
              <div className="w-9 h-9 rounded-xl bg-[#EEF2FF] dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-2.5">
                <Wallet className="w-4 h-4" />
              </div>
              <p className="text-sm font-extrabold text-[#111827] dark:text-white">
                {isAr ? 'الدفع التجاري' : 'Merchant Pay'}
              </p>
              <p className="text-xs text-[#6B7280] dark:text-slate-400 mt-0.5">
                {isAr ? 'روابط تحصيل GCO' : 'GCO payment links'}
              </p>
            </button>
          </div>

          {/* Recent Transactions */}
          <div>
            <div className="flex items-center justify-between mb-3 px-1">
              <h2 className="text-base font-extrabold text-[#111827] dark:text-white">
                {isAr ? 'آخر المعاملات' : 'Recent Transactions'}
              </h2>
              <button
                type="button"
                onClick={() => navigateMore('transactions')}
                className="text-xs font-bold text-[#9A7209] dark:text-amber-400 flex items-center gap-0.5 hover:underline"
              >
                <span>{isAr ? 'الكل' : 'All'}</span>
                <DisclosureChevron className="w-4 h-4" />
              </button>
            </div>

            <div className="gc-card divide-y divide-[#ECEEF2] dark:divide-slate-800 overflow-hidden">
              {recentTx.length === 0 ? (
                <div className="p-8 text-center">
                  <p className="text-sm font-bold text-[#111827] dark:text-white">
                    {isAr ? 'لا توجد معاملات بعد' : 'No transactions yet'}
                  </p>
                  <p className="text-xs text-[#6B7280] dark:text-slate-400 mt-1">
                    {isAr
                      ? 'ابدأ بإيداع GCO أو التحويل أو التداول لتظهر حركاتك هنا.'
                      : 'Deposit GCO, transfer, or trade to see your ledger history.'}
                  </p>
                </div>
              ) : (
                recentTx.slice(0, 6).map((tx: any) => (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => navigateMore('transactions')}
                    className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[#F8F9FB] dark:hover:bg-slate-800/50 transition text-start"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#111827] dark:text-white truncate">
                        {tx.description || tx.txType}
                      </p>
                      <p className="text-xs text-[#6B7280] dark:text-slate-400 mt-0.5">
                        {formatTimeAgo(tx.createdAt, lang)} · {tx.txRef}
                      </p>
                    </div>
                    <DisclosureChevron className="w-4 h-4 text-[#9CA3AF] shrink-0" />
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
