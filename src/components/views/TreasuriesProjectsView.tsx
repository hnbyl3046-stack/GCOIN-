import React, { useCallback, useEffect, useState } from 'react';
import { Briefcase, Coins, PiggyBank, Plus, ShieldCheck, Vault } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  BottomSheet,
  EmptyStateCard,
  formatNum,
  SubPageHeader,
} from '../ui/PagePrimitives.tsx';

export const TreasuriesView: React.FC = () => {
  const { lang, apiFetch, pushToast, wsTick } = useApp();
  const isAr = lang === 'ar';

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
          treasuryType: 'vault',
          coinId,
          financialGoal: financialGoal || 0,
          targetDate: targetDate || undefined,
          note,
        }),
      });
      pushToast(isAr ? 'تم إنشاء الخزينة بنجاح' : 'Vault created', undefined, 'success');
      setCreateOpen(false);
      setName('');
      setFinancialGoal('');
      setTargetDate('');
      setNote('');
      load();
    } catch (err: any) {
      pushToast(isAr ? 'خطأ' : 'Error', err.message, 'error');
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
      pushToast(isAr ? 'تم تحديث رصيد الخزينة' : 'Vault balance updated', undefined, 'success');
      setActionVault(null);
      setMoveAmount('');
      load();
    } catch (err: any) {
      pushToast(isAr ? 'خطأ' : 'Error', err.message, 'error');
    }
  };

  const withdrawCreatorEarnings = async (trId: number, avail: string) => {
    try {
      await apiFetch(`/api/treasuries/${trId}/withdraw-earnings`, {
        method: 'POST',
        body: JSON.stringify({ amount: avail }),
      });
      pushToast(isAr ? 'تم سحب أرباح المنشئ لمحفظتك' : 'Earnings withdrawn', undefined, 'success');
      load();
    } catch (err: any) {
      pushToast(isAr ? 'خطأ' : 'Error', err.message, 'error');
    }
  };

  return (
    <div className="space-y-5">
      <SubPageHeader
        title={isAr ? 'الخزائن' : 'Vaults'}
        subtitle={isAr ? 'خزائن الادخار والأهداف المالية' : 'Savings vaults & treasuries'}
        action={
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="gc-btn-gold px-4 py-2 text-xs flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isAr ? 'خزينة' : 'Vault'}</span>
          </button>
        }
      />

      {/* Pastel Savings Hero */}
      <div className="gc-hero-pastel p-6">
        <p className="text-xs font-semibold text-[#6B7280]">{isAr ? 'إجمالي المدخرات في الخزائن' : 'Total Vault Savings'}</p>
        <p className="font-mono-num text-3xl font-extrabold text-[#111827] dark:text-white mt-1">
          ${formatNum(totalSavedGco, 2)}
        </p>
      </div>

      {personalVaults.length === 0 ? (
        <EmptyStateCard
          icon={<Vault className="w-7 h-7" />}
          title={isAr ? 'لا توجد خزائن بعد' : 'No vaults yet'}
          description={isAr ? 'أنشئ خزينة ادخار لهدف معين وتابع تقدمك.' : 'Create a savings vault for your goals.'}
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
                      {v.coinSymbol} {v.targetDate ? `· ${v.targetDate}` : ''}
                    </p>
                  </div>
                  <span className="font-mono-num text-base font-extrabold text-[#9A7209]">
                    {formatNum(bal, 2)} {v.coinSymbol}
                  </span>
                </div>

                {goal > 0 && (
                  <div>
                    <div className="flex justify-between text-[11px] font-mono-num text-[#6B7280] mb-1">
                      <span>{isAr ? 'الهدف:' : 'Goal:'} {formatNum(goal, 2)}</span>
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
                    {isAr ? 'إيداع' : 'Deposit'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActionVault({ row: v, mode: 'withdraw' })}
                    className="flex-1 min-h-[38px] rounded-full bg-[#F1F3F5] dark:bg-slate-800 text-xs font-bold"
                  >
                    {isAr ? 'سحب' : 'Withdraw'}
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
            {isAr ? 'خزائن عوائد منشئي العملات' : 'Creator Earnings Treasuries'}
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
                    {isAr ? 'سحب الأرباح' : 'Withdraw'}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* New Vault Bottom Sheet (Matches Screenshot 6 exactly) */}
      <BottomSheet
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={isAr ? 'خزينة جديدة' : 'New Vault'}
      >
        <form onSubmit={handleCreateVault} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#6B7280] mb-1.5">
              {isAr ? 'اسم الخزينة' : 'Vault Name'}
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={isAr ? 'مثال: احتياطي الطوارئ' : 'e.g. Emergency Reserve'}
              className="gc-input"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#6B7280] mb-1.5">
              {isAr ? 'العملة' : 'Coin'}
            </label>
            <select value={coinId} onChange={(e) => setCoinId(Number(e.target.value))} className="gc-input font-bold">
              {coins.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.symbol} · {c.name}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-[#6B7280] mt-1">
              {isAr ? 'لا يمكن تغيير عملة الخزينة بعد إنشائها.' : 'Vault coin cannot be changed after creation.'}
            </p>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#6B7280] mb-1.5">
              {isAr ? 'المبلغ المستهدف' : 'Target Amount'}
            </label>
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
            <label className="block text-xs font-bold text-[#6B7280] mb-1.5">
              {isAr ? 'تاريخ الهدف' : 'Target Date'}
            </label>
            <input
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="gc-input"
            />
            <p className="text-[11px] text-[#6B7280] mt-1">{isAr ? 'اختياري' : 'Optional'}</p>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#6B7280] mb-1.5">
              {isAr ? 'ملاحظة' : 'Note'}
            </label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={isAr ? 'اختياري' : 'Optional'}
              className="gc-input py-3"
            />
          </div>

          <button type="submit" className="w-full min-h-[48px] gc-btn-gold text-sm">
            {isAr ? 'إنشاء الخزينة' : 'Create Vault'}
          </button>
        </form>
      </BottomSheet>

      {/* Vault Move Sheet */}
      <BottomSheet
        open={Boolean(actionVault)}
        onClose={() => setActionVault(null)}
        title={
          actionVault?.mode === 'deposit'
            ? isAr ? `إيداع في ${actionVault.row.name}` : `Deposit to ${actionVault?.row?.name}`
            : isAr ? `سحب من ${actionVault?.row?.name}` : `Withdraw from ${actionVault?.row?.name}`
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
            {isAr ? 'تأكيد' : 'Confirm'}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
};

export const ProjectsView: React.FC = () => {
  const { lang, user, apiFetch, pushToast } = useApp();
  const isAr = lang === 'ar';

  const [projects, setProjects] = useState<any[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [targetGco, setTargetGco] = useState('5000');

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
        body: JSON.stringify({ name, description, targetGco }),
      });
      pushToast(isAr ? 'تم إنشاء المشروع بخزينة مستقلة' : 'Project created', undefined, 'success');
      setCreateOpen(false);
      setName('');
      setDescription('');
      load();
    } catch (err: any) {
      pushToast(isAr ? 'خطأ' : 'Error', err.message, 'error');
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
      pushToast(isAr ? 'تم تمويل المشروع بنجاح' : 'Project funded', undefined, 'success');
      setFundTarget(null);
      setFundAmount('');
      load();
    } catch (err: any) {
      pushToast(isAr ? 'خطأ' : 'Error', err.message, 'error');
    }
  };

  return (
    <div className="space-y-5">
      <SubPageHeader
        title={isAr ? 'المشاريع' : 'Projects'}
        subtitle={isAr ? 'شركات ومشاريع استثمارية بخزائن مستقلة' : 'Funded ventures & treasuries'}
        action={
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="gc-btn-gold px-4 py-2 text-xs flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isAr ? 'مشروع' : 'Project'}</span>
          </button>
        }
      />

      {projects.length === 0 ? (
        <EmptyStateCard
          icon={<Briefcase className="w-7 h-7" />}
          title={isAr ? 'لا توجد مشاريع بعد' : 'No projects yet'}
          description={isAr ? 'أطلق أول مشروع بخزينة مالية مستقلة وشارك المستثمرين.' : 'Launch your first funded project.'}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {projects.map((item) => {
            const p = item.project;
            const raised = Number(p.raisedGco || 0);
            const target = Math.max(1, Number(p.targetGco || 1));
            const pct = Math.min(100, Math.round((raised / target) * 100));
            return (
              <div key={p.id} className="gc-card p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-extrabold text-sm text-[#111827] dark:text-white">{p.name}</h3>
                    <p className="text-xs text-[#6B7280]">@{item.ownerUsername}</p>
                  </div>
                  <span className="text-xs font-bold text-[#10B981]">{p.status}</span>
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
                  {isAr ? 'تمويل المشروع' : 'Fund Project'}
                </button>
              </div>
            );
          })}
        </div>
      )}

      <BottomSheet
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={isAr ? 'إطلاق مشروع جديد' : 'New Project'}
      >
        <form onSubmit={handleCreate} className="space-y-3.5">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={isAr ? 'اسم المشروع' : 'Project Name'}
            className="gc-input"
          />
          <textarea
            rows={3}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={isAr ? 'وصف المشروع وأهدافه' : 'Description'}
            className="gc-input py-3"
          />
          <input
            type="number"
            step="any"
            required
            value={targetGco}
            onChange={(e) => setTargetGco(e.target.value)}
            placeholder={isAr ? 'الهدف التمويلي GCO' : 'Funding Target GCO'}
            className="gc-input font-mono-num"
          />
          <button type="submit" className="w-full min-h-[48px] gc-btn-gold text-sm">
            {isAr ? 'إنشاء المشروع' : 'Create Project'}
          </button>
        </form>
      </BottomSheet>

      <BottomSheet
        open={Boolean(fundTarget)}
        onClose={() => setFundTarget(null)}
        title={isAr ? `تمويل ${fundTarget?.project?.name}` : `Fund ${fundTarget?.project?.name}`}
      >
        <form onSubmit={handleFund} className="space-y-4">
          <input
            type="number"
            step="any"
            required
            value={fundAmount}
            onChange={(e) => setFundAmount(e.target.value)}
            placeholder="GCO"
            className="gc-input font-mono-num"
          />
          <button type="submit" className="w-full min-h-[48px] gc-btn-gold text-sm">
            {isAr ? 'تأكيد التمويل' : 'Confirm Funding'}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
};
