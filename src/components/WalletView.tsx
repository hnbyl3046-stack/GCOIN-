import React, { useEffect, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpRight,
  BarChart2,
  Eye,
  EyeOff,
  PiggyBank,
  Plus,
  Vault,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { CoinAvatar, formatNum, VerifiedBadge } from './ui/PagePrimitives.tsx';

export const WalletView: React.FC = () => {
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

  const isAr = lang === 'ar';
  const wallets: any[] = data?.wallets || [];
  const gcoWallet = wallets.find((w) => w.isNative) || wallets[0];
  const gcoAvailable = gcoWallet?.available ?? '0';
  const totalPortfolioUsd = data?.totalPortfolioUsd ?? '0';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#111827] dark:text-white">
            {isAr ? 'المحفظة' : 'Wallet'}
          </h1>
          <p className="text-xs text-[#6B7280] dark:text-slate-400 mt-0.5">
            {isAr
              ? `إجمالي المحفظة: $${hideBalances ? '••••' : formatNum(totalPortfolioUsd, 2)}`
              : `Total Value: $${hideBalances ? '••••' : formatNum(totalPortfolioUsd, 2)}`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigateMore('portfolio_analysis')}
          aria-label={isAr ? 'تحليل المحفظة' : 'Portfolio Analysis'}
          className="w-10 h-10 rounded-full bg-white dark:bg-[#131A26] border border-[#ECEEF2] dark:border-slate-800 flex items-center justify-center text-[#111827] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
        >
          <BarChart2 className="w-5 h-5" />
        </button>
      </div>

      {/* Hero GCO Balance Card */}
      <div className="gc-hero-pastel p-6">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-[#6B7280] dark:text-slate-400">
            {isAr ? 'رصيد GCO' : 'GCO Balance'}
          </span>
          <button
            type="button"
            onClick={toggleHideBalances}
            className="w-9 h-9 rounded-full bg-white/80 dark:bg-slate-800 border border-[#ECEEF2] dark:border-slate-700 flex items-center justify-center text-[#6B7280] dark:text-slate-300"
          >
            {hideBalances ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>

        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-4xl font-extrabold font-mono-num text-[#111827] dark:text-white">
            {loading ? '...' : hideBalances ? '••••••' : formatNum(gcoAvailable, 2)}
          </span>
          <span className="text-sm font-extrabold text-[#9A7209] dark:text-amber-400">GCO</span>
        </div>

        {/* 3 Action Pills inside Hero */}
        <div className="mt-5 grid grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={() => navigateMore('deposit')}
            className="min-h-[42px] rounded-full bg-white dark:bg-slate-800 border border-[#ECEEF2] dark:border-slate-700 text-xs font-bold text-[#111827] dark:text-white flex items-center justify-center gap-1.5 hover:border-[#9A7209]/50 transition"
          >
            <ArrowDownToLine className="w-3.5 h-3.5 text-[#9A7209]" />
            <span>{isAr ? 'إيداع' : 'Deposit'}</span>
          </button>
          <button
            type="button"
            onClick={() => navigateMore('transfer')}
            className="min-h-[42px] rounded-full bg-white dark:bg-slate-800 border border-[#ECEEF2] dark:border-slate-700 text-xs font-bold text-[#111827] dark:text-white flex items-center justify-center gap-1.5 hover:border-[#9A7209]/50 transition"
          >
            <ArrowUpRight className="w-3.5 h-3.5 text-[#9A7209]" />
            <span>{isAr ? 'تحويل' : 'Transfer'}</span>
          </button>
          <button
            type="button"
            onClick={() => navigateMore('convert')}
            className="min-h-[42px] rounded-full bg-white dark:bg-slate-800 border border-[#ECEEF2] dark:border-slate-700 text-xs font-bold text-[#111827] dark:text-white flex items-center justify-center gap-1.5 hover:border-[#9A7209]/50 transition"
          >
            <ArrowLeftRight className="w-3.5 h-3.5 text-[#9A7209]" />
            <span>{isAr ? 'تبديل' : 'Swap'}</span>
          </button>
        </div>
      </div>

      {/* 3 Sub-Navigation Chips */}
      <div className="grid grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={() => navigateMore('vaults')}
          className="gc-card py-3 px-3 flex items-center justify-center gap-2 text-xs font-bold text-[#111827] dark:text-slate-200 hover:border-[#9A7209]/50 transition"
        >
          <Vault className="w-4 h-4 text-[#9A7209]" />
          <span>{isAr ? 'الخزائن' : 'Vaults'}</span>
        </button>
        <button
          type="button"
          onClick={() => navigateMore('budget')}
          className="gc-card py-3 px-3 flex items-center justify-center gap-2 text-xs font-bold text-[#111827] dark:text-slate-200 hover:border-[#9A7209]/50 transition"
        >
          <PiggyBank className="w-4 h-4 text-[#10B981]" />
          <span>{isAr ? 'الميزانية' : 'Budget'}</span>
        </button>
        <button
          type="button"
          onClick={() => navigateMore('portfolio_analysis')}
          className="gc-card py-3 px-3 flex items-center justify-center gap-2 text-xs font-bold text-[#111827] dark:text-slate-200 hover:border-[#9A7209]/50 transition"
        >
          <BarChart2 className="w-4 h-4 text-indigo-500" />
          <span>{isAr ? 'التحليل' : 'Analysis'}</span>
        </button>
      </div>

      {/* Your Coins */}
      <div>
        <div className="flex items-center justify-between mb-3 px-1">
          <h2 className="text-base font-extrabold text-[#111827] dark:text-white">
            {isAr ? 'عملاتك' : 'Your Coins'}
          </h2>
          <button
            type="button"
            onClick={() => navigateMore('coin_create')}
            className="text-xs font-bold text-[#9A7209] dark:text-amber-400 flex items-center gap-1 hover:underline"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isAr ? 'عملة جديدة' : 'New Coin'}</span>
          </button>
        </div>

        <div className="gc-card divide-y divide-[#ECEEF2] dark:divide-slate-800 overflow-hidden">
          {loading ? (
            <div className="p-6 text-center text-xs text-[#6B7280]">
              {isAr ? 'جاري تحميل الأرصدة...' : 'Loading balances...'}
            </div>
          ) : wallets.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#6B7280]">
              {isAr ? 'لا توجد عملات في محفظتك بعد.' : 'No coins in your wallet yet.'}
            </div>
          ) : (
            wallets.map((w: any) => {
              const pnl = Number(w.pnlGco || 0);
              return (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => navigateMore('coin_detail', w.symbol)}
                  className="w-full p-4 flex items-center justify-between gap-3 hover:bg-[#F8F9FB] dark:hover:bg-slate-800/50 transition text-start"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <CoinAvatar symbol={w.symbol} logoUrl={w.logoUrl} isNative={w.isNative} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-extrabold text-sm text-[#111827] dark:text-white">
                          {w.symbol}
                        </span>
                        {w.isNative && <VerifiedBadge className="w-3.5 h-3.5" />}
                      </div>
                      <p className="text-xs text-[#6B7280] dark:text-slate-400 truncate mt-0.5">
                        {w.name}
                        {Number(w.reserved) > 0 && (
                          <span className="ms-2 text-[#9A7209]">
                            · {isAr ? 'محجوز:' : 'Reserved:'} {formatNum(w.reserved, 2)}
                          </span>
                        )}
                        {Number(w.frozen) > 0 && (
                          <span className="ms-2 text-red-500">
                            · {isAr ? 'مجمد:' : 'Frozen:'} {formatNum(w.frozen, 2)}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="text-end shrink-0">
                    <p className="font-mono-num text-sm font-extrabold text-[#111827] dark:text-white">
                      {hideBalances ? '••••' : formatNum(w.available, 4)}
                    </p>
                    <p className="text-[11px] font-mono-num text-[#6B7280] dark:text-slate-400 mt-0.5">
                      {hideBalances ? '•••' : `$${formatNum(w.usdValue, 2)}`}
                      {!w.isNative && !hideBalances && pnl !== 0 && (
                        <span className={`ms-1.5 font-bold ${pnl >= 0 ? 'text-[#10B981]' : 'text-red-500'}`}>
                          {pnl >= 0 ? '+' : ''}
                          {formatNum(pnl, 2)}
                        </span>
                      )}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
