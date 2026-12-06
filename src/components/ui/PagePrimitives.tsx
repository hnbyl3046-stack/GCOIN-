import React from 'react';
import { BadgeCheck, ChevronRight, X } from 'lucide-react';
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

export function formatTimeAgo(dateStr: string | Date, _lang: 'ar' | 'en' = 'ar'): string {
  const ts = new Date(dateStr).getTime();
  const diffSec = Math.max(1, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return `منذ ${diffSec} ث`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `منذ ${diffMin} د`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `منذ ${diffHr} س`;
  const diffDay = Math.floor(diffHr / 24);
  return `منذ ${diffDay} ي`;
}

export function translateStatusAr(status?: string | null): string {
  switch (String(status || '').toLowerCase()) {
    case 'pending':
      return 'قيد الانتظار';
    case 'pending_payment':
      return 'بانتظار الدفع';
    case 'paid':
      return 'مدفوع';
    case 'released':
      return 'مكتمل ومحرّر';
    case 'disputed':
      return 'قيد النزاع';
    case 'cancelled':
    case 'canceled':
      return 'ملغي';
    case 'approved':
      return 'مقبول';
    case 'rejected':
      return 'مرفوض';
    case 'active':
      return 'نشط';
    case 'suspended':
      return 'موقوف';
    case 'funded':
      return 'ممول';
    case 'completed':
    case 'succeeded':
      return 'مكتمل';
    case 'failed':
      return 'فاشل';
    case 'open':
      return 'مفتوح';
    case 'partial':
      return 'منفّذ جزئياً';
    case 'filled':
      return 'منفّذ بالكامل';
    case 'pending_trigger':
      return 'بانتظار التفعيل';
    case 'in_progress':
      return 'قيد المراجعة';
    case 'resolved':
      return 'تم الحل';
    case 'redeemed':
      return 'تم الاسترداد';
    case 'frozen':
      return 'محجوز';
    case 'none':
      return 'لا يوجد';
    default:
      return status || '—';
  }
}

export function translateRoleAr(role?: string | null): string {
  switch (role) {
    case 'super_admin':
      return 'مدير أعلى';
    case 'admin':
      return 'مسؤول';
    case 'moderator':
      return 'مشرف';
    case 'support':
      return 'دعم فني';
    case 'user':
    default:
      return 'مستخدم';
  }
}

export function translateTierAr(tier?: string | null): string {
  switch (tier) {
    case 'Silver':
      return 'فضية';
    case 'Gold':
      return 'ذهبية';
    case 'Platinum':
      return 'بلاتينية';
    case 'VIP':
      return 'كبار الشخصيات';
    case 'Free':
    default:
      return 'مجانية';
  }
}

export const MiniSparkline: React.FC<{
  points?: number[] | null;
  positive?: boolean;
  width?: number;
  height?: number;
  className?: string;
}> = ({ points, positive = true, width = 64, height = 24, className = '' }) => {
  const pts = points && points.length >= 2 ? points : [1, 1];
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const span = Math.max(max - min, 1e-9);
  const isFlat = Math.abs(max - min) < 1e-9;

  const coordStr = pts
    .map((val, idx) => {
      const x = (idx / Math.max(1, pts.length - 1)) * (width - 4) + 2;
      const y = isFlat ? height / 2 : height - 3 - ((val - min) / span) * (height - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const stroke = isFlat ? '#9A7209' : positive ? '#10B981' : '#EF4444';

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={`overflow-visible shrink-0 ${className}`}
      aria-hidden="true"
    >
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coordStr}
      />
    </svg>
  );
};

export const SubPageHeader: React.FC<{
  title: string;
  subtitle?: string;
  onBack?: () => void;
  action?: React.ReactNode;
}> = ({ title, subtitle, onBack, action }) => {
  const { navigateMore } = useApp();
  const handleBack = onBack || (() => navigateMore('hub'));

  return (
    <div className="flex items-center justify-between gap-3 mb-5">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={handleBack}
          aria-label="رجوع"
          className="w-10 h-10 rounded-full bg-[#F1F3F5] dark:bg-slate-800 hover:bg-[#E5E7EB] dark:hover:bg-slate-700 flex items-center justify-center text-[#111827] dark:text-slate-100 shrink-0 transition"
        >
          <ChevronRight className="w-5 h-5" />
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
            aria-label="إغلاق"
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
  <BadgeCheck
    aria-label="عملة موثقة"
    className={`${className} text-amber-500 inline-block shrink-0`}
  />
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
