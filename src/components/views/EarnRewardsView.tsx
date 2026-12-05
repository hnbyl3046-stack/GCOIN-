import React, { useCallback, useEffect, useState } from 'react';
import { Award, CheckCircle2, Copy, Gift, Share2, Sparkles, Users } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  BottomSheet,
  CoinAvatar,
  EmptyStateCard,
  formatNum,
  SubPageHeader,
} from '../ui/PagePrimitives.tsx';

export const EarnView: React.FC = () => {
  const { lang, apiFetch, pushToast, wsTick } = useApp();
  const isAr = lang === 'ar';

  const [products, setProducts] = useState<any[]>([]);
  const [subscriptions, setSubscriptions] = useState<any[]>([]);
  const [selectedProd, setSelectedProd] = useState<any>(null);
  const [amount, setAmount] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(() => {
    apiFetch('/api/earn')
      .then((res) => {
        setProducts(res.products || []);
        setSubscriptions(res.subscriptions || []);
      })
      .catch(() => {});
  }, [apiFetch]);

  useEffect(() => {
    load();
  }, [load, wsTick]);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProd) return;
    setSubmitting(true);
    try {
      await apiFetch('/api/earn/subscribe', {
        method: 'POST',
        body: JSON.stringify({ productId: selectedProd.product.id, amount }),
      });
      pushToast(isAr ? 'تم الاشتراك في الادخار' : 'Subscribed to Earn', undefined, 'success');
      setSelectedProd(null);
      setAmount('');
      load();
    } catch (err: any) {
      pushToast(isAr ? 'خطأ' : 'Error', err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRedeem = async (subId: number) => {
    try {
      await apiFetch(`/api/earn/subscriptions/${subId}/redeem`, { method: 'POST' });
      pushToast(isAr ? 'تم فك الاشتراك وتحويل العوائد' : 'Redeemed with yield', undefined, 'success');
      load();
    } catch (err: any) {
      pushToast(isAr ? 'خطأ' : 'Error', err.message, 'error');
    }
  };

  return (
    <div className="space-y-5">
      <SubPageHeader
        title={isAr ? 'فرص الادخار والعوائد' : 'Earn & Savings'}
        subtitle={isAr ? 'استثمر عملاتك بعوائد سنوية شفافة' : 'Flexible & locked APY pools'}
      />

      {products.length === 0 ? (
        <EmptyStateCard
          icon={<Sparkles className="w-7 h-7" />}
          title={isAr ? 'لا توجد منتجات ادخار متاحة حالياً' : 'No Earn products available'}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {products.map((row) => (
            <div key={row.product.id} className="gc-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <CoinAvatar symbol={row.coinSymbol} isNative={row.coinSymbol === 'GCO'} />
                  <div>
                    <p className="font-extrabold text-sm text-[#111827] dark:text-white">
                      {row.product.title}
                    </p>
                    <p className="text-xs text-[#6B7280]">
                      {row.coinSymbol} ·{' '}
                      {row.product.lockDays > 0
                        ? isAr ? `قفل ${row.product.lockDays} يوم` : `${row.product.lockDays}d lock`
                        : isAr ? 'سحب مرن' : 'Flexible'}
                    </p>
                  </div>
                </div>
                <span className="font-mono-num text-base font-extrabold text-[#10B981]">
                  {formatNum(row.product.apyPct, 2)}% APY
                </span>
              </div>

              <button
                type="button"
                onClick={() => setSelectedProd(row)}
                className="w-full min-h-[42px] gc-btn-gold text-xs"
              >
                {isAr ? 'اشتراك الآن' : 'Subscribe'}
              </button>
            </div>
          ))}
        </div>
      )}

      {subscriptions.length > 0 && (
        <div className="gc-card p-5 space-y-3">
          <h3 className="text-sm font-extrabold text-[#111827] dark:text-white">
            {isAr ? 'اشتراكاتك الحالية' : 'Your Subscriptions'}
          </h3>
          <div className="divide-y divide-[#ECEEF2] dark:divide-slate-800">
            {subscriptions.map((s) => (
              <div key={s.id} className="py-3 flex items-center justify-between gap-2 text-xs">
                <div>
                  <p className="font-bold text-[#111827] dark:text-white font-mono-num">
                    {formatNum(s.principalAmount, 4)} · {s.status}
                  </p>
                  <p className="text-[#6B7280]">{new Date(s.createdAt).toLocaleDateString()}</p>
                </div>
                {s.status === 'active' && (
                  <button
                    type="button"
                    onClick={() => handleRedeem(s.id)}
                    className="min-h-[36px] px-3.5 rounded-full bg-[#F5EFE0] text-[#9A7209] font-bold"
                  >
                    {isAr ? 'استرداد' : 'Redeem'}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <BottomSheet
        open={Boolean(selectedProd)}
        onClose={() => setSelectedProd(null)}
        title={selectedProd?.product?.title || ''}
      >
        <form onSubmit={handleSubscribe} className="space-y-4">
          <input
            type="number"
            step="any"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder={isAr ? `المبلغ (${selectedProd?.coinSymbol})` : 'Amount'}
            className="gc-input font-mono-num"
          />
          <button type="submit" disabled={submitting} className="w-full min-h-[48px] gc-btn-gold text-sm">
            {submitting ? (isAr ? 'جاري التنفيذ...' : 'Processing...') : isAr ? 'تأكيد الاشتراك' : 'Confirm'}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
};

export const RewardsView: React.FC = () => {
  const { lang, apiFetch, pushToast, refreshUser } = useApp();
  const isAr = lang === 'ar';

  const [tab, setTab] = useState<'referrals' | 'tasks'>('referrals');
  const [data, setData] = useState<any>(null);

  const load = useCallback(() => {
    apiFetch('/api/rewards')
      .then(setData)
      .catch(() => {});
  }, [apiFetch]);

  useEffect(() => {
    load();
  }, [load]);

  const claimTask = async (taskCode: string) => {
    try {
      const res = await apiFetch('/api/rewards/claim-task', {
        method: 'POST',
        body: JSON.stringify({ taskCode }),
      });
      pushToast(
        isAr ? 'تم استلام المكافأة' : 'Reward Claimed',
        `+${res.points} pts · +${Number(res.gcoRewarded)} GCO`,
        'success'
      );
      await refreshUser();
      load();
    } catch (err: any) {
      pushToast(isAr ? 'خطأ' : 'Notice', err.message, 'error');
    }
  };

  const stats = data?.referralStats || {
    invitedCount: 0,
    pendingCount: 0,
    approvedCount: 0,
    earnedGco: '0.00',
    rewardPerReferralGco: '2',
  };

  const tasks = [
    {
      code: 'DAILY_CHECKIN',
      titleAr: 'تسجيل الحضور اليومي',
      titleEn: 'Daily Check-in',
      reward: '+10 pts · 0.1 GCO',
    },
    {
      code: 'COMMUNITY_ENGAGE',
      titleAr: 'المشاركة في المجتمع اليومية',
      titleEn: 'Daily Community Engagement',
      reward: '+20 pts · 0.2 GCO',
    },
    {
      code: 'WEEKLY_TRADER',
      titleAr: 'مكافأة التداول الأسبوعية',
      titleEn: 'Weekly Trader Bonus',
      reward: '+50 pts · 0.5 GCO',
    },
  ];

  return (
    <div className="space-y-5">
      <SubPageHeader
        title={isAr ? 'الإحالات والمكافآت' : 'Referrals & Rewards'}
        subtitle={
          isAr
            ? `نقاط الولاء: ${data?.loyaltyPoints ?? 0}`
            : `Loyalty Points: ${data?.loyaltyPoints ?? 0}`
        }
      />

      <div className="gc-pill-track grid grid-cols-2 gap-1">
        <button
          type="button"
          onClick={() => setTab('referrals')}
          className={`min-h-[40px] text-xs ${tab === 'referrals' ? 'gc-pill-active' : 'font-semibold text-[#6B7280]'}`}
        >
          {isAr ? 'الإحالات' : 'Referrals'}
        </button>
        <button
          type="button"
          onClick={() => setTab('tasks')}
          className={`min-h-[40px] text-xs ${tab === 'tasks' ? 'gc-pill-active' : 'font-semibold text-[#6B7280]'}`}
        >
          {isAr ? 'المهام' : 'Tasks'}
        </button>
      </div>

      {tab === 'referrals' && (
        <div className="space-y-4">
          {/* Pastel Referral Code Card */}
          <div className="gc-hero-pastel p-6 text-center space-y-4">
            <p className="text-xs font-bold text-[#6B7280]">
              {isAr ? 'كود الإحالة الخاص بك' : 'Your Referral Code'}
            </p>
            <p className="font-mono-num text-2xl font-extrabold text-[#9A7209] tracking-wider">
              {data?.referralCode || '...'}
            </p>
            <div className="flex justify-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(data?.referralCode || '');
                  pushToast(isAr ? 'تم نسخ كود الإحالة' : 'Code copied', undefined, 'success');
                }}
                className="min-h-[40px] px-5 gc-btn-gold text-xs flex items-center gap-1.5"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{isAr ? 'نسخ الكود' : 'Copy Code'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(`${window.location.origin}/?ref=${data?.referralCode}`);
                  pushToast(isAr ? 'تم نسخ رابط الدعوة' : 'Invite link copied', undefined, 'success');
                }}
                className="min-h-[40px] px-5 rounded-full bg-white dark:bg-slate-800 border border-[#ECEEF2] dark:border-slate-700 text-xs font-bold flex items-center gap-1.5"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>{isAr ? 'مشاركة' : 'Share'}</span>
              </button>
            </div>
          </div>

          {/* 3 Counters */}
          <div className="grid grid-cols-3 gap-3">
            <div className="gc-card p-3.5 text-center">
              <p className="text-[11px] text-[#6B7280]">{isAr ? 'مدعوون' : 'Invited'}</p>
              <p className="font-mono-num text-lg font-extrabold text-[#111827] dark:text-white mt-0.5">
                {stats.invitedCount}
              </p>
            </div>
            <div className="gc-card p-3.5 text-center">
              <p className="text-[11px] text-[#6B7280]">{isAr ? 'قيد المراجعة' : 'Pending'}</p>
              <p className="font-mono-num text-lg font-extrabold text-[#9A7209] mt-0.5">
                {stats.pendingCount}
              </p>
            </div>
            <div className="gc-card p-3.5 text-center">
              <p className="text-[11px] text-[#6B7280]">{isAr ? 'GCO مكتسبة' : 'Earned GCO'}</p>
              <p className="font-mono-num text-lg font-extrabold text-[#10B981] mt-0.5">
                {stats.earnedGco}
              </p>
            </div>
          </div>

          {/* 2 GCO Rule Card */}
          <div className="gc-card p-5 space-y-2 text-xs text-[#6B7280] dark:text-slate-300">
            <p className="text-sm font-extrabold text-[#111827] dark:text-white">
              {isAr ? 'المكافأة 2 GCO لكل إحالة معتمدة' : '2 GCO Reward per Approved Referral'}
            </p>
            <p className="leading-relaxed">
              {isAr
                ? 'عند انضمام صديق بدعوتك وتوثيق حسابه من قبل الإدارة، تحصل مباشرة على مكافأة قدرها 2 GCO تضاف إلى رصيد محفظتك.'
                : 'When a referred friend registers and passes admin review, 2 GCO is credited directly to your wallet.'}
            </p>
          </div>
        </div>
      )}

      {tab === 'tasks' && (
        <div className="space-y-3">
          {tasks.map((task) => (
            <div key={task.code} className="gc-card p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[#F5EFE0] dark:bg-amber-500/15 text-[#9A7209] flex items-center justify-center">
                  <Award className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-extrabold text-[#111827] dark:text-white">
                    {isAr ? task.titleAr : task.titleEn}
                  </p>
                  <p className="font-mono-num text-xs font-bold text-[#10B981] mt-0.5">
                    {task.reward}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => claimTask(task.code)}
                className="min-h-[38px] px-4 gc-btn-gold text-xs"
              >
                {isAr ? 'استلام' : 'Claim'}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
