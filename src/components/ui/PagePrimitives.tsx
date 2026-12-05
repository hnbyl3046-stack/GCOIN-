import React from 'react';
import { BadgeCheck, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';

export const NATIVE_GCO_LOGO = '/src/assets/images/gcoin_logo_emblem_1796506368969.jpg';
export const DEFAULT_USER_AVATAR = '/src/assets/images/avatar_user_default_1796506369211.jpg';

export function formatNum(val: string | number | null | undefined, maxDecimals = 4): string {
  const n = Number(val ?? 0);
  if (!Number.isFinite(n)) return '0';
  if (Math.abs(n) >= 1_000_000) {
    return n.toLocaleString('en-US', { maximumFractionDigits: 2 });
  }
  return n.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  });
}

export function formatTimeAgo(dateStr: string | Date, lang: 'ar' | 'en'): string {
  const ts = new Date(dateStr).getTime();
  const diffSec = Math.max(1, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return lang === 'ar' ? `منذ ${diffSec} ث` : `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return lang === 'ar' ? `منذ ${diffMin} د` : `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return lang === 'ar' ? `منذ ${diffHr} س` : `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return lang === 'ar' ? `منذ ${diffDay} ي` : `${diffDay}d ago`;
}

export const SubPageHeader: React.FC<{
  title: string;
  subtitle?: string;
  onBack?: () => void;
  action?: React.ReactNode;
}> = ({ title, subtitle, onBack, action }) => {
  const { lang, navigateMore } = useApp();
  const handleBack = onBack || (() => navigateMore('hub'));

  return (
    <div className="flex items-center justify-between gap-3 mb-5">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={handleBack}
          aria-label={lang === 'ar' ? 'رجوع' : 'Back'}
          className="w-10 h-10 rounded-full bg-[#F1F3F5] dark:bg-slate-800 hover:bg-[#E5E7EB] dark:hover:bg-slate-700 flex items-center justify-center text-[#111827] dark:text-slate-100 shrink-0 transition"
        >
          {lang === 'ar' ? <ChevronRight className="w-5 h-5" /> : <ChevronLeft className="w-5 h-5" />}
        </button>
        <div className="min-w-0">
          <h1 className="text-xl font-extrabold text-[#111827] dark:text-white truncate leading-tight">
            {title}
          </h1>
          {subtitle && (
            <p className="text-xs text-[#6B7280] dark:text-slate-400 truncate mt-0.5">{subtitle}</p>
          )}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
};

export const BottomSheet: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, children }) => {
  if (!open) return null;
  return (
    <div className="gc-sheet-backdrop" onClick={onClose}>
      <div className="gc-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="w-10 h-1 rounded-full bg-slate-200 dark:bg-slate-700 mx-auto mb-4 md:hidden" />
        <div className="flex items-center justify-between gap-3 mb-5">
          <h3 className="text-lg font-extrabold text-[#111827] dark:text-white">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 rounded-full bg-[#F1F3F5] dark:bg-slate-800 hover:bg-[#E5E7EB] dark:hover:bg-slate-700 flex items-center justify-center text-[#111827] dark:text-slate-200 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};

export const CoinAvatar: React.FC<{
  symbol: string;
  logoUrl?: string | null;
  isNative?: boolean;
  size?: 'sm' | 'md' | 'lg';
}> = ({ symbol, logoUrl, isNative, size = 'md' }) => {
  const [failed, setFailed] = React.useState(false);
  const dim =
    size === 'sm'
      ? 'w-8 h-8 text-xs'
      : size === 'lg'
      ? 'w-14 h-14 text-lg'
      : 'w-10 h-10 text-sm';

  const src = isNative ? NATIVE_GCO_LOGO : logoUrl;

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={symbol}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${dim} rounded-full object-cover border border-[#ECEEF2] dark:border-slate-700 shrink-0 bg-amber-50`}
      />
    );
  }

  return (
    <div
      className={`${dim} rounded-full bg-[#F5EFE0] dark:bg-amber-500/20 text-[#9A7209] dark:text-amber-300 font-extrabold flex items-center justify-center shrink-0 border border-amber-200/70 dark:border-amber-500/30`}
    >
      {symbol.slice(0, 3).toUpperCase()}
    </div>
  );
};

export const VerifiedBadge: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <BadgeCheck className={`${className} text-amber-500 inline-block shrink-0`} />
);

export const EmptyStateCard: React.FC<{
  icon: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <div className="gc-card p-8 text-center flex flex-col items-center justify-center">
    <div className="w-14 h-14 rounded-2xl bg-[#F5EFE0] dark:bg-amber-500/15 text-[#9A7209] dark:text-amber-400 flex items-center justify-center mb-3">
      {icon}
    </div>
    <p className="text-base font-extrabold text-[#111827] dark:text-white">{title}</p>
    {description && (
      <p className="text-xs text-[#6B7280] dark:text-slate-400 mt-1.5 max-w-xs leading-relaxed">
        {description}
      </p>
    )}
    {action && <div className="mt-4">{action}</div>}
  </div>
);
