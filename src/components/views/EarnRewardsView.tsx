import React, { useCallback, useEffect, useState } from 'react';
import { Award, Copy, Share2, Sparkles } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  BottomSheet,
  CoinAvatar,
  EmptyStateCard,
  formatNum,
  SubPageHeader,
  translateStatusAr,
} from '../ui/PagePrimitives.tsx';

export const EarnView: React.FC = () => {
  const { apiFetch, pushToast, wsTick } = useApp();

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
      pushToast('تم الاشتراك في خطة الادخار بنجاح', undefined, 'success');
      setSelectedProd(null);
      setAmount('');
      load();
    } catch (err: any) {
      pushToast('خطأ في الاشتراك', err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRedeem = async (subId: number) => {
    try {
      await apiFetch(`/api/earn/subscriptions/${subId}/redeem`, { method: 'POST' });
      pushToast('تم فك الاشتراك وتحويل العوائد لمحفظتك', undefined, 'success');
      load();
    } catch (err: any) {
      pushToast('تعذر الاسترداد', err.message, 'error');
    }
  };

  return (
    <div className="space-y-5">
      <SubPageHeader
        title="فرص الادخار والعوائد"
        subtitle="استثمر عملاتك بعوائد سنوية شفافة"
      />

      {products.length === 0 ? (
        <EmptyStateCard
          icon={<Sparkles className="w-7 h-7" />}
          title="لا توجد منتجات ادخار متاحة حالياً"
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
                      {Number(row.product.durationDays) > 0
                        ? `قفل ${row.product.durationDays} يوم`
                        : 'سحب مرن'}
                    </p>
                  </div>
                </div>
                <span className="font-mono-num text-base font-extrabold text-[#10B981]">
                  {formatNum(row.product.aprPct, 2)}% سنوياً
                </span>
              </div>

              <button
                type="button"
                onClick={() => setSelectedProd(row)}
                className="w-full min-h-[42px] gc-btn-gold text-xs"
              >
                اشتراك الآن
              </button>
            </div>
          ))}
        </div>
      )}

      {subscriptions.length > 0 && (
        <div className="gc-card p-5 space-y-3">
          <h3 className="text-sm font-extrabold text-[#111827] dark:text-white">
            اشتراكاتك الحالية
          </h3>
          <div className="divide-y divide-[#ECEEF2] dark:divide-slate-800">
            {subscriptions.map((s) => (
              <div key={s.id} className="py-3 flex items-center justify-between gap-2 text-xs">
                <div>
                  <p className="font-bold text-[#111827] dark:text-white font-mono-num">
                    {formatNum(s.amount, 4)} · {translateStatusAr(s.status)}
                  </p>
                  <p className="text-[#6B7280]">{new Date(s.createdAt).toLocaleDateString('ar-SA')}</p>
                </div>
                {s.status === 'active' && (
                  <button
                    type="button"
                    onClick={() => handleRedeem(s.id)}
                    className="min-h-[36px] px-3.5 rounded-full bg-[#F5EFE0] text-[#9A7209] font-bold"
                  >
                    استرداد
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
            placeholder={`المبلغ (${selectedProd?.coinSymbol || 'GCO'})`}
            className="gc-input font-mono-num"
          />
          <button type="submit" disabled={submitting} className="w-full min-h-[48px] gc-btn-gold text-sm">
            {submitting ? 'جاري التنفيذ...' : 'تأكيد الاشتراك'}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
};

export const RewardsView: React.FC = () => {
  const { apiFetch, pushToast, refreshUser } = useApp();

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
        'تم استلام المكافأة',
        `+${res.points} نقطة · +${Number(res.gcoRewarded)} GCO`,
        'success'
      );
      await refreshUser();
      load();
    } catch (err: any) {
      pushToast('تنبيه', err.message, 'error');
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
      reward: '+10 نقطة · 0.1 GCO',
    },
    {
      code: 'COMMUNITY_ENGAGE',
      titleAr: 'المشاركة في المجتمع اليومية',
      reward: '+20 نقطة · 0.2 GCO',
    },
    {
      code: 'WEEKLY_TRADER',
      titleAr: 'مكافأة التداول الأسبوعية',
      reward: '+50 نقطة · 0.5 GCO',
    },
  ];

  return (
    <div className="space-y-5">
      <SubPageHeader
        title="الإحالات والمكافآت"
        subtitle={`نقاط الولاء: ${data?.loyaltyPoints ?? 0}`}
      />

      <div className="gc-pill-track grid grid-cols-2 gap-1">
        <button
          type="button"
          onClick={() => setTab('referrals')}
          className={`min-h-[40px] text-xs ${tab === 'referrals' ? 'gc-pill-active' : 'font-semibold text-[#6B7280]'}`}
        >
          الإحالات
        </button>
        <button
          type="button"
          onClick={() => setTab('tasks')}
          className={`min-h-[40px] text-xs ${tab === 'tasks' ? 'gc-pill-active' : 'font-semibold text-[#6B7280]'}`}
        >
          المهام
        </button>
      </div>

      {tab === 'referrals' && (
        <div className="space-y-4">
          <div className="gc-hero-pastel p-6 text-center space-y-4">
            <p className="text-xs font-bold text-[#6B7280]">كود الإحالة الخاص بك</p>
            <p className="font-mono-num text-2xl font-extrabold text-[#9A7209] tracking-wider">
              {data?.referralCode || '...'}
            </p>
            <div className="flex justify-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(data?.referralCode || '');
                  pushToast('تم نسخ كود الإحالة', undefined, 'success');
                }}
                className="min-h-[40px] px-5 gc-btn-gold text-xs flex items-center gap-1.5"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>نسخ الكود</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(`${window.location.origin}/?ref=${data?.referralCode}`);
                  pushToast('تم نسخ رابط الدعوة', undefined, 'success');
                }}
                className="min-h-[40px] px-5 rounded-full bg-white dark:bg-slate-800 border border-[#ECEEF2] dark:border-slate-700 text-xs font-bold flex items-center gap-1.5"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>مشاركة</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="gc-card p-3.5 text-center">
              <p className="text-[11px] text-[#6B7280]">مدعوون</p>
              <p className="font-mono-num text-lg font-extrabold text-[#111827] dark:text-white mt-0.5">
                {stats.invitedCount}
              </p>
            </div>
            <div className="gc-card p-3.5 text-center">
              <p className="text-[11px] text-[#6B7280]">قيد المراجعة</p>
              <p className="font-mono-num text-lg font-extrabold text-[#9A7209] mt-0.5">
                {stats.pendingCount}
              </p>
            </div>
            <div className="gc-card p-3.5 text-center">
              <p className="text-[11px] text-[#6B7280]">GCO مكتسبة</p>
              <p className="font-mono-num text-lg font-extrabold text-[#10B981] mt-0.5">
                {stats.earnedGco}
              </p>
            </div>
          </div>

          <div className="gc-card p-5 space-y-2 text-xs text-[#6B7280] dark:text-slate-300">
            <p className="text-sm font-extrabold text-[#111827] dark:text-white">
              المكافأة 2 GCO لكل إحالة معتمدة
            </p>
            <p className="leading-relaxed">
              عند انضمام صديق بدعوتك وتوثيق حسابه من قبل الإدارة، تحصل مباشرة على مكافأة قدرها 2 GCO تضاف إلى رصيد محفظتك.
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
                    {task.titleAr}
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
                استلام
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
