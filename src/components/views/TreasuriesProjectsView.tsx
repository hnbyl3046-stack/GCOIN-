import React, { useCallback, useEffect, useState } from 'react';
import { Briefcase, Plus, Vault } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  BottomSheet,
  EmptyStateCard,
  formatNum,
  SubPageHeader,
  translateStatusAr,
} from '../ui/PagePrimitives.tsx';

export const TreasuriesView: React.FC = () => {
  const { apiFetch, pushToast, wsTick } = useApp();

  const [treasuries, setTreasuries] = useState<any[]>([]);
  const [coins, setCoins] = useState<any[]>([]);
  const [createOpen, setCreateOpen] = useState(false);

  const [name, setName] = useState('');
  const [coinId, setCoinId] = useState<number>(1);
  const [financialGoal, setFinancialGoal] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [note, setNote] = useState('');

  const [actionVault, setActionVault] = useState<{ row: any; mode: 'deposit' | 'withdraw' } | null>(null);
  const [moveAmount, setMoveAmount] = useState('');

  const load = useCallback(() => {
    Promise.all([apiFetch('/api/treasuries'), apiFetch('/api/coins')])
      .then(([trRes, cRes]) => {
        setTreasuries(trRes.treasuries || []);
        setCoins(cRes.coins || []);
        const gco = (cRes.coins || []).find((c: any) => c.isNative) || cRes.coins?.[0];
        if (gco) setCoinId(gco.id);
      })
      .catch(() => {});
  }, [apiFetch]);

  useEffect(() => {
    load();
  }, [load, wsTick]);

  const personalVaults = treasuries.filter(
    (t) => t.treasuryType === 'personal_budget' || t.treasuryType === 'business_treasury'
  );
  const creatorTreasuries = treasuries.filter((t) => t.treasuryType === 'creator_earnings');
  const totalSavedGco = personalVaults.reduce((acc, t) => acc + Number(t.availableBalance || 0), 0);

  const handleCreateVault = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/treasuries', {
        method: 'POST',
        body: JSON.stringify({
          name,
          treasuryType: 'personal_budget',
          coinId,
          financialGoal: financialGoal || 0,
          targetDate: targetDate || undefined,
          note,
        }),
      });
      pushToast('تم إنشاء الخزينة بنجاح', undefined, 'success');
      setCreateOpen(false);
      setName('');
      setFinancialGoal('');
      setTargetDate('');
      setNote('');
      load();
    } catch (err: any) {
      pushToast('خطأ في إنشاء الخزينة', err.message, 'error');
    }
  };

  const handleVaultMove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionVault) return;
    try {
      const endpoint =
        actionVault.mode === 'deposit'
          ? `/api/treasuries/${actionVault.row.id}/deposit`
          : `/api/treasuries/${actionVault.row.id}/withdraw`;
      await apiFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify({ amount: moveAmount }),
      });
      pushToast('تم تحديث رصيد الخزينة', undefined, 'success');
      setActionVault(null);
      setMoveAmount('');
      load();
    } catch (err: any) {
      pushToast('تعذر تنفيذ العملية', err.message, 'error');
    }
  };

  const withdrawCreatorEarnings = async (trId: number, avail: string) => {
    try {
      await apiFetch(`/api/treasuries/${trId}/withdraw-earnings`, {
        method: 'POST',
        body: JSON.stringify({ amount: avail }),
      });
      pushToast('تم سحب أرباح المنشئ لمحفظتك', undefined, 'success');
      load();
    } catch (err: any) {
      pushToast('تعذر سحب الأرباح', err.message, 'error');
    }
  };

  return (
    <div className="space-y-5">
      <SubPageHeader
        title="الخزائن"
        subtitle="خزائن الادخار والأهداف المالية"
        action={
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="gc-btn-gold px-4 py-2 text-xs flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>خزينة</span>
          </button>
        }
      />

      <div className="gc-hero-pastel p-6">
        <p className="text-xs font-semibold text-[#6B7280]">إجمالي المدخرات في الخزائن</p>
        <p className="font-mono-num text-3xl font-extrabold text-[#111827] dark:text-white mt-1">
          ${formatNum(totalSavedGco, 2)}
        </p>
      </div>

      {personalVaults.length === 0 ? (
        <EmptyStateCard
          icon={<Vault className="w-7 h-7" />}
          title="لا توجد خزائن بعد"
          description="أنشئ خزينة ادخار لهدف معين وتابع تقدمك."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {personalVaults.map((v) => {
            const bal = Number(v.availableBalance || 0);
            const goal = Number(v.financialGoal || 0);
            const pct = goal > 0 ? Math.min(100, Math.round((bal / goal) * 100)) : 0;
            return (
              <div key={v.id} className="gc-card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-extrabold text-sm text-[#111827] dark:text-white">{v.name}</p>
                    <p className="text-xs text-[#6B7280]">
                      {v.coinSymbol || 'GCO'} {v.targetDate ? `· ${v.targetDate}` : ''}
                    </p>
                  </div>
                  <span className="font-mono-num text-base font-extrabold text-[#9A7209]">
                    {formatNum(bal, 2)} {v.coinSymbol || 'GCO'}
                  </span>
                </div>

                {goal > 0 && (
                  <div>
                    <div className="flex justify-between text-[11px] font-mono-num text-[#6B7280] mb-1">
                      <span>الهدف: {formatNum(goal, 2)}</span>
                      <span>{pct}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-[#F1F3F5] dark:bg-slate-800 overflow-hidden">
                      <div className="h-full rounded-full bg-[#9A7209]" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                )}

                {v.note && <p className="text-xs text-[#6B7280]">{v.note}</p>}

                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setActionVault({ row: v, mode: 'deposit' })}
                    className="flex-1 min-h-[38px] gc-btn-gold text-xs"
                  >
                    إيداع
                  </button>
                  <button
                    type="button"
                    onClick={() => setActionVault({ row: v, mode: 'withdraw' })}
                    className="flex-1 min-h-[38px] rounded-full bg-[#F1F3F5] dark:bg-slate-800 text-xs font-bold"
                  >
                    سحب
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {creatorTreasuries.length > 0 && (
        <div className="gc-card p-5 space-y-3">
          <h3 className="text-sm font-extrabold text-[#111827] dark:text-white">
            خزائن عوائد منشئي العملات
          </h3>
          <div className="divide-y divide-[#ECEEF2] dark:divide-slate-800">
            {creatorTreasuries.map((ct) => (
              <div key={ct.id} className="py-3 flex items-center justify-between gap-2 text-xs">
                <div>
                  <p className="font-bold text-[#111827] dark:text-white">{ct.name}</p>
                  <p className="font-mono-num text-[#10B981]">
                    {formatNum(ct.availableBalance, 4)} GCO
                  </p>
                </div>
                {Number(ct.availableBalance) > 0 && (
                  <button
                    type="button"
                    onClick={() => withdrawCreatorEarnings(ct.id, ct.availableBalance)}
                    className="min-h-[36px] px-3.5 gc-btn-gold text-xs"
                  >
                    سحب الأرباح
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <BottomSheet
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="خزينة جديدة"
      >
        <form onSubmit={handleCreateVault} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#6B7280] mb-1.5">اسم الخزينة</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثال: احتياطي الطوارئ"
              className="gc-input"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#6B7280] mb-1.5">العملة</label>
            <select
              value={coinId}
              onChange={(e) => setCoinId(Number(e.target.value))}
              className="gc-input font-bold"
            >
              {coins.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.symbol} · {c.name}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-[#6B7280] mt-1">
              لا يمكن تغيير عملة الخزينة بعد إنشائها.
            </p>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#6B7280] mb-1.5">المبلغ المستهدف</label>
            <input
              type="number"
              step="any"
              value={financialGoal}
              onChange={(e) => setFinancialGoal(e.target.value)}
              placeholder="0.00"
              className="gc-input font-mono-num"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#6B7280] mb-1.5">تاريخ الهدف</label>
            <input
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="gc-input"
            />
            <p className="text-[11px] text-[#6B7280] mt-1">اختياري</p>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#6B7280] mb-1.5">ملاحظة</label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="اختياري"
              className="gc-input py-3"
            />
          </div>

          <button type="submit" className="w-full min-h-[48px] gc-btn-gold text-sm">
            إنشاء الخزينة
          </button>
        </form>
      </BottomSheet>

      <BottomSheet
        open={Boolean(actionVault)}
        onClose={() => setActionVault(null)}
        title={
          actionVault?.mode === 'deposit'
            ? `إيداع في ${actionVault.row.name}`
            : `سحب من ${actionVault?.row?.name || ''}`
        }
      >
        <form onSubmit={handleVaultMove} className="space-y-4">
          <input
            type="number"
            step="any"
            required
            value={moveAmount}
            onChange={(e) => setMoveAmount(e.target.value)}
            placeholder="0.00"
            className="gc-input font-mono-num"
          />
          <button type="submit" className="w-full min-h-[48px] gc-btn-gold text-sm">
            تأكيد
          </button>
        </form>
      </BottomSheet>
    </div>
  );
};

export const ProjectsView: React.FC = () => {
  const { apiFetch, pushToast } = useApp();

  const [projects, setProjects] = useState<any[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('تقنية ومالية');
  const [description, setDescription] = useState('');
  const [fundingGoalGco, setFundingGoalGco] = useState('5000');
  const [equityOfferedPct, setEquityOfferedPct] = useState('10');

  const [fundTarget, setFundTarget] = useState<any>(null);
  const [fundAmount, setFundAmount] = useState('');

  const load = useCallback(() => {
    apiFetch('/api/projects')
      .then((res) => setProjects(res.projects || []))
      .catch(() => {});
  }, [apiFetch]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/projects', {
        method: 'POST',
        body: JSON.stringify({
          name,
          description,
          category,
          fundingGoalGco,
          equityOfferedPct,
        }),
      });
      pushToast('تم إنشاء المشروع بخزينة مستقلة', undefined, 'success');
      setCreateOpen(false);
      setName('');
      setDescription('');
      load();
    } catch (err: any) {
      pushToast('تعذر إنشاء المشروع', err.message, 'error');
    }
  };

  const handleFund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fundTarget) return;
    try {
      await apiFetch(`/api/projects/${fundTarget.project.id}/fund`, {
        method: 'POST',
        body: JSON.stringify({ amountGco: fundAmount }),
      });
      pushToast('تم تمويل المشروع بنجاح', undefined, 'success');
      setFundTarget(null);
      setFundAmount('');
      load();
    } catch (err: any) {
      pushToast('تعذر التمويل', err.message, 'error');
    }
  };

  return (
    <div className="space-y-5">
      <SubPageHeader
        title="المشاريع"
        subtitle="شركات ومشاريع استثمارية بخزائن مستقلة"
        action={
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="gc-btn-gold px-4 py-2 text-xs flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>مشروع</span>
          </button>
        }
      />

      {projects.length === 0 ? (
        <EmptyStateCard
          icon={<Briefcase className="w-7 h-7" />}
          title="لا توجد مشاريع بعد"
          description="أطلق أول مشروع بخزينة مالية مستقلة وشارك المستثمرين."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {projects.map((item) => {
            const p = item.project;
            const raised = Number(p.raisedGco || 0);
            const target = Math.max(1, Number(p.fundingGoalGco ?? p.targetGco ?? 1));
            const pct = Math.min(100, Math.round((raised / target) * 100));
            return (
              <div key={p.id} className="gc-card p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-extrabold text-sm text-[#111827] dark:text-white">{p.name}</h3>
                    <p className="text-xs text-[#6B7280]">@{item.ownerUsername}</p>
                  </div>
                  <span className="text-xs font-bold text-[#10B981]">
                    {translateStatusAr(p.status)}
                  </span>
                </div>

                {p.description && <p className="text-xs text-[#6B7280] line-clamp-2">{p.description}</p>}

                <div>
                  <div className="flex justify-between text-xs font-mono-num mb-1">
                    <span className="font-bold text-[#111827] dark:text-white">
                      {formatNum(raised, 2)} / {formatNum(target, 2)} GCO
                    </span>
                    <span className="font-bold text-[#9A7209]">{pct}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-[#F1F3F5] dark:bg-slate-800 overflow-hidden">
                    <div className="h-full rounded-full bg-[#9A7209]" style={{ width: `${pct}%` }} />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setFundTarget(item)}
                  className="w-full min-h-[42px] gc-btn-gold text-xs"
                >
                  تمويل المشروع
                </button>
              </div>
            );
          })}
        </div>
      )}

      <BottomSheet
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="إطلاق مشروع جديد"
      >
        <form onSubmit={handleCreate} className="space-y-3.5">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="اسم المشروع"
            className="gc-input"
          />
          <input
            type="text"
            required
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="تصنيف المشروع"
            className="gc-input"
          />
          <textarea
            rows={3}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="وصف المشروع وأهدافه"
            className="gc-input py-3"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              type="number"
              step="any"
              required
              value={fundingGoalGco}
              onChange={(e) => setFundingGoalGco(e.target.value)}
              placeholder="الهدف التمويلي (GCO)"
              className="gc-input font-mono-num"
            />
            <input
              type="number"
              step="any"
              required
              value={equityOfferedPct}
              onChange={(e) => setEquityOfferedPct(e.target.value)}
              placeholder="نسبة الحصص (%)"
              className="gc-input font-mono-num"
            />
          </div>
          <button type="submit" className="w-full min-h-[48px] gc-btn-gold text-sm">
            إنشاء المشروع
          </button>
        </form>
      </BottomSheet>

      <BottomSheet
        open={Boolean(fundTarget)}
        onClose={() => setFundTarget(null)}
        title={`تمويل ${fundTarget?.project?.name || ''}`}
      >
        <form onSubmit={handleFund} className="space-y-4">
          <input
            type="number"
            step="any"
            required
            value={fundAmount}
            onChange={(e) => setFundAmount(e.target.value)}
            placeholder="المبلغ بـ GCO"
            className="gc-input font-mono-num"
          />
          <button type="submit" className="w-full min-h-[48px] gc-btn-gold text-sm">
            تأكيد التمويل
          </button>
        </form>
      </BottomSheet>
    </div>
  );
};
