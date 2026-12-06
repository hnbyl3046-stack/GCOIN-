import React, { useEffect, useState } from 'react';
import { CheckCircle2, Droplets, Plus, Rocket, Waves } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import {
  BottomSheet,
  CoinAvatar,
  EmptyStateCard,
  formatNum,
  translateStatusAr,
  VerifiedBadge,
} from './ui/PagePrimitives.tsx';

export const LiquidityView: React.FC = () => {
  const { user, apiFetch, pushToast, navigateMore, wsTick } = useApp();

  const [tab, setTab] = useState<'pools' | 'ico' | 'contributions'>('pools');
  const [pools, setPools] = useState<any[]>([]);
  const [positions, setPositions] = useState<any[]>([]);
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [myContributions, setMyContributions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedPool, setSelectedPool] = useState<any>(null);
  const [lpMode, setLpMode] = useState<'add' | 'remove'>('add');
  const [amountCoin, setAmountCoin] = useState('');
  const [amountGco, setAmountGco] = useState('');
  const [lpShares, setLpShares] = useState('');

  const [selectedIco, setSelectedIco] = useState<any>(null);
  const [icoAmountGco, setIcoAmountGco] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadAll = () => {
    Promise.all([apiFetch('/api/liquidity'), apiFetch('/api/ico')])
      .then(([liqRes, icoRes]) => {
        setPools(liqRes.pools || []);
        setPositions(liqRes.positions || []);
        setCampaigns(icoRes.campaigns || []);
        setMyContributions(icoRes.myContributions || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadAll();
  }, [apiFetch, wsTick]);

  const totalPoolGco = pools.reduce((acc, row) => acc + Number(row.pool.reserveGco || 0), 0);

  const handleLiquiditySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPool) return;
    setSubmitting(true);
    try {
      if (lpMode === 'add') {
        await apiFetch('/api/liquidity/add', {
          method: 'POST',
          body: JSON.stringify({
            coinId: selectedPool.pool.coinId,
            amountCoin,
            amountGco,
          }),
        });
        pushToast('تمت إضافة السيولة بنجاح', undefined, 'success');
      } else {
        await apiFetch('/api/liquidity/remove', {
          method: 'POST',
          body: JSON.stringify({
            poolId: selectedPool.pool.id,
            lpShares,
          }),
        });
        pushToast('تم سحب السيولة بنجاح', undefined, 'success');
      }
      setSelectedPool(null);
      setAmountCoin('');
      setAmountGco('');
      setLpShares('');
      loadAll();
    } catch (err: any) {
      pushToast('خطأ في العملية', err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleIcoSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIco) return;
    setSubmitting(true);
    try {
      await apiFetch('/api/ico/subscribe', {
        method: 'POST',
        body: JSON.stringify({
          campaignId: selectedIco.campaign.id,
          amountGco: icoAmountGco,
        }),
      });
      pushToast('تمت المساهمة في الاكتتاب بنجاح', undefined, 'success');
      setSelectedIco(null);
      setIcoAmountGco('');
      loadAll();
    } catch (err: any) {
      pushToast('تعذر الاشتراك', err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFinalizeIco = async (campaignId: number, outcome: 'succeed' | 'fail') => {
    try {
      await apiFetch(`/api/ico/${campaignId}/finalize`, {
        method: 'POST',
        body: JSON.stringify({ outcome }),
      });
      pushToast('تم إنهاء الحملة بنجاح', undefined, 'success');
      loadAll();
    } catch (err: any) {
      pushToast('تعذر إنهاء الحملة', err.message, 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#111827] dark:text-white">السيولة</h1>
          <p className="text-xs font-mono-num text-[#6B7280] dark:text-slate-400 mt-0.5">
            {formatNum(totalPoolGco, 2)} GCO في البرك
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigateMore('coin_create')}
          className="gc-btn-gold px-4 py-2 text-xs flex items-center gap-1.5"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>إنشاء عملة</span>
        </button>
      </div>

      <div className="gc-pill-track grid grid-cols-3 gap-1">
        <button
          type="button"
          onClick={() => setTab('pools')}
          className={`min-h-[40px] text-xs transition ${
            tab === 'pools'
              ? 'gc-pill-active'
              : 'text-[#6B7280] dark:text-slate-300 font-semibold'
          }`}
        >
          البرك
        </button>
        <button
          type="button"
          onClick={() => setTab('ico')}
          className={`min-h-[40px] text-xs transition ${
            tab === 'ico'
              ? 'gc-pill-active'
              : 'text-[#6B7280] dark:text-slate-300 font-semibold'
          }`}
        >
          الاكتتاب
        </button>
        <button
          type="button"
          onClick={() => setTab('contributions')}
          className={`min-h-[40px] text-xs transition ${
            tab === 'contributions'
              ? 'gc-pill-active'
              : 'text-[#6B7280] dark:text-slate-300 font-semibold'
          }`}
        >
          مساهمتي
        </button>
      </div>

      {tab === 'pools' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {loading ? (
            <div className="gc-card p-6 text-center text-xs text-[#6B7280] md:col-span-2">
              جاري تحميل البرك...
            </div>
          ) : pools.length === 0 ? (
            <div className="md:col-span-2">
              <EmptyStateCard
                icon={<Waves className="w-7 h-7" />}
                title="لا توجد برك سيولة بعد"
                description="أنشئ عملة جديدة مع سيولة مبدئية لتظهر بركتها هنا."
              />
            </div>
          ) : (
            pools.map((row: any) => {
              const { pool, coinSymbol, coinName, priceGco, coinIsVerified, coinIsNative } = row;
              const userPos = positions.find((p) => p.poolId === pool.id);
              return (
                <div key={pool.id} className="gc-card p-5 space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <CoinAvatar symbol={coinSymbol} isNative={coinIsNative} />
                      <div>
                        <div className="flex items-center gap-1">
                          <p className="font-extrabold text-sm text-[#111827] dark:text-white">
                            {coinSymbol} / GCO
                          </p>
                          {(coinIsVerified || coinIsNative) && (
                            <VerifiedBadge className="w-3.5 h-3.5" />
                          )}
                        </div>
                        <p className="text-xs text-[#6B7280] dark:text-slate-400">{coinName}</p>
                      </div>
                    </div>
                    <span className="font-mono-num text-xs font-extrabold text-[#9A7209] dark:text-amber-400">
                      {formatNum(priceGco, 4)} GCO
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 text-xs bg-[#F8F9FB] dark:bg-slate-900 rounded-2xl p-3.5">
                    <div>
                      <p className="text-[#6B7280] dark:text-slate-400">احتياطي GCO</p>
                      <p className="font-mono-num font-bold text-[#111827] dark:text-white mt-0.5">
                        {formatNum(pool.reserveGco, 2)} GCO
                      </p>
                    </div>
                    <div>
                      <p className="text-[#6B7280] dark:text-slate-400">احتياطي {coinSymbol}</p>
                      <p className="font-mono-num font-bold text-[#111827] dark:text-white mt-0.5">
                        {formatNum(pool.reserveCoin, 2)} {coinSymbol}
                      </p>
                    </div>
                  </div>

                  {userPos && Number(userPos.lpShares) > 0 && (
                    <p className="text-xs font-mono-num text-[#10B981] font-semibold">
                      حصتك في البركة: {formatNum(userPos.lpShares, 4)}
                    </p>
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPool(row);
                        setLpMode('add');
                      }}
                      className="flex-1 min-h-[42px] gc-btn-gold text-xs flex items-center justify-center gap-1.5"
                    >
                      <Droplets className="w-3.5 h-3.5" />
                      <span>إضافة</span>
                    </button>
                    {userPos && Number(userPos.lpShares) > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPool(row);
                          setLpMode('remove');
                        }}
                        className="min-h-[42px] px-4 rounded-full bg-[#F1F3F5] dark:bg-slate-800 text-xs font-bold text-[#111827] dark:text-white"
                      >
                        سحب
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => navigateMore('coin_detail', coinSymbol)}
                      className="min-h-[42px] px-4 rounded-full bg-[#F5EFE0] dark:bg-amber-500/15 text-xs font-bold text-[#9A7209] dark:text-amber-400"
                    >
                      تداول
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === 'ico' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {campaigns.length === 0 ? (
            <div className="md:col-span-2">
              <EmptyStateCard
                icon={<Rocket className="w-7 h-7" />}
                title="لا توجد حملات اكتتاب حالياً"
                description="يمكن لمنشئي العملات إطلاق حملة اكتتاب عند إصدار عملتهم."
              />
            </div>
          ) : (
            campaigns.map((item: any) => {
              const { campaign, coinSymbol, coinName, coinIsVerified, coinIsNative } = item;
              const raised = Number(campaign.raisedGco || 0);
              const target = Math.max(1, Number(campaign.hardCapGco ?? campaign.targetGco ?? 1));
              const pct = Math.min(100, Math.round((raised / target) * 100));
              const canManage =
                user?.id === campaign.creatorUserId ||
                ['admin', 'super_admin'].includes(user?.role || '');

              return (
                <div key={campaign.id} className="gc-card p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <CoinAvatar symbol={coinSymbol} isNative={coinIsNative} />
                      <div>
                        <div className="flex items-center gap-1">
                          <p className="font-extrabold text-sm text-[#111827] dark:text-white">
                            {coinName} ({coinSymbol})
                          </p>
                          {(coinIsVerified || coinIsNative) && (
                            <VerifiedBadge className="w-3.5 h-3.5" />
                          )}
                        </div>
                        <p className="text-xs text-[#6B7280] dark:text-slate-400">
                          سعر الاكتتاب:{' '}
                          <span className="font-mono-num font-bold">
                            {formatNum(campaign.priceGco ?? campaign.tokenPriceGco, 4)} GCO
                          </span>
                        </p>
                      </div>
                    </div>
                    <span
                      className={`text-xs font-bold ${
                        campaign.status === 'active'
                          ? 'text-[#10B981]'
                          : campaign.status === 'succeeded'
                          ? 'text-[#9A7209]'
                          : 'text-red-500'
                      }`}
                    >
                      {translateStatusAr(campaign.status)}
                    </span>
                  </div>

                  <div>
                    <div className="flex justify-between text-xs font-mono-num mb-1.5">
                      <span className="font-bold text-[#111827] dark:text-white">
                        {formatNum(raised, 2)} / {formatNum(target, 2)} GCO
                      </span>
                      <span className="font-bold text-[#9A7209]">{pct}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-[#F1F3F5] dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#F5C518] to-[#9A7209]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  {campaign.status === 'active' && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedIco(item)}
                        className="flex-1 min-h-[42px] gc-btn-gold text-xs"
                      >
                        مساهمة الآن
                      </button>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => handleFinalizeIco(campaign.id, 'succeed')}
                          className="min-h-[42px] px-3 rounded-full bg-[#F5EFE0] dark:bg-amber-500/15 text-[#9A7209] text-xs font-bold"
                        >
                          إنهاء الحملة
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === 'contributions' && (
        <div className="space-y-4">
          {positions.filter((p) => Number(p.lpShares) > 0).length === 0 &&
          myContributions.length === 0 ? (
            <EmptyStateCard
              icon={<Waves className="w-7 h-7" />}
              title="لا مساهمات"
              description="ساهم في حملة اكتتاب أو أضف سيولة لتظهر هنا."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {positions
                .filter((p) => Number(p.lpShares) > 0)
                .map((pos: any) => {
                  const poolRow = pools.find((r) => r.pool.id === pos.poolId);
                  return (
                    <div key={pos.id} className="gc-card p-5 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold text-sm text-[#111827] dark:text-white">
                          {poolRow ? `${poolRow.coinSymbol} / GCO` : `بركة #${pos.poolId}`}
                        </span>
                        <span className="text-xs font-bold text-[#10B981]">حصة سيولة</span>
                      </div>
                      <p className="text-xs text-[#6B7280] dark:text-slate-400">
                        حصتك:{' '}
                        <span className="font-mono-num font-bold text-[#111827] dark:text-white">
                          {formatNum(pos.lpShares, 4)}
                        </span>
                      </p>
                      {poolRow && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedPool(poolRow);
                            setLpMode('remove');
                          }}
                          className="min-h-[38px] px-4 rounded-full bg-[#F1F3F5] dark:bg-slate-800 text-xs font-bold text-[#111827] dark:text-white mt-2"
                        >
                          سحب السيولة
                        </button>
                      )}
                    </div>
                  );
                })}

              {myContributions.map((c: any) => (
                <div key={c.id} className="gc-card p-5 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-sm text-[#111827] dark:text-white">
                      اكتتاب #{c.campaignId}
                    </span>
                    <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
                  </div>
                  <p className="text-xs font-mono-num text-[#6B7280] dark:text-slate-400">
                    {formatNum(c.amountGco, 2)} GCO → {formatNum(c.allocatedCoin ?? c.tokensAllocated, 4)}
                  </p>
                  <p className="text-[11px] font-semibold text-[#9A7209]">
                    {translateStatusAr(c.status)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <BottomSheet
        open={Boolean(selectedPool)}
        onClose={() => setSelectedPool(null)}
        title={
          selectedPool
            ? lpMode === 'add'
              ? `إضافة سيولة (${selectedPool.coinSymbol})`
              : `سحب سيولة (${selectedPool.coinSymbol})`
            : ''
        }
      >
        <form onSubmit={handleLiquiditySubmit} className="space-y-4">
          {lpMode === 'add' ? (
            <>
              <div>
                <label className="block text-xs font-bold text-[#6B7280] mb-1.5">
                  كمية {selectedPool?.coinSymbol}
                </label>
                <input
                  type="number"
                  step="any"
                  required
                  value={amountCoin}
                  onChange={(e) => setAmountCoin(e.target.value)}
                  placeholder="0.00"
                  className="gc-input font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#6B7280] mb-1.5">كمية GCO</label>
                <input
                  type="number"
                  step="any"
                  required
                  value={amountGco}
                  onChange={(e) => setAmountGco(e.target.value)}
                  placeholder="0.00"
                  className="gc-input font-mono-num"
                />
              </div>
            </>
          ) : (
            <div>
              <label className="block text-xs font-bold text-[#6B7280] mb-1.5">
                عدد حصص السيولة المطلوب سحبها
              </label>
              <input
                type="number"
                step="any"
                required
                value={lpShares}
                onChange={(e) => setLpShares(e.target.value)}
                placeholder="0.00"
                className="gc-input font-mono-num"
              />
            </div>
          )}
          <button type="submit" disabled={submitting} className="w-full min-h-[48px] gc-btn-gold text-sm">
            {submitting
              ? 'جاري التنفيذ...'
              : lpMode === 'add'
              ? 'تأكيد الإضافة'
              : 'تأكيد السحب'}
          </button>
        </form>
      </BottomSheet>

      <BottomSheet
        open={Boolean(selectedIco)}
        onClose={() => setSelectedIco(null)}
        title={`المساهمة في ${selectedIco?.coinSymbol || ''}`}
      >
        <form onSubmit={handleIcoSubscribe} className="space-y-4">
          <div className="p-3.5 rounded-2xl bg-[#F8F9FB] dark:bg-slate-900 text-xs flex justify-between">
            <span className="text-[#6B7280]">سعر العملة:</span>
            <span className="font-mono-num font-bold text-[#111827] dark:text-white">
              {formatNum(
                selectedIco?.campaign?.priceGco ?? selectedIco?.campaign?.tokenPriceGco,
                4
              )}{' '}
              GCO
            </span>
          </div>
          <div>
            <label className="block text-xs font-bold text-[#6B7280] mb-1.5">المبلغ بـ GCO</label>
            <input
              type="number"
              step="any"
              required
              value={icoAmountGco}
              onChange={(e) => setIcoAmountGco(e.target.value)}
              placeholder="0.00"
              className="gc-input font-mono-num"
            />
          </div>
          <button type="submit" disabled={submitting} className="w-full min-h-[48px] gc-btn-gold text-sm">
            {submitting ? 'جاري التنفيذ...' : 'تأكيد المساهمة'}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
};
