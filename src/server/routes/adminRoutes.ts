import { Router } from 'express';
import { desc, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  auditLogs,
  coins,
  depositsWithdrawals,
  earnProducts,
  exchangeOrders,
  learnArticles,
  ledgerEntries,
  ledgerTransactions,
  miniApps,
  p2pAds,
  p2pTrades,
  platformSettings,
  projects,
  securityAlerts,
  supportTickets,
  ticketMessages,
  trades,
  treasuries,
  users,
  wallets,
} from '../../db/schema.ts';
import { AuthedRequest, requireAdmin, requireAuth } from '../auth.ts';
import {
  executeLedgerTx,
  getGcoCoin,
  getPlatformSettingsRow,
  recordAndDispatchNotifications,
} from '../ledger.ts';
import { formatUnits, parseUnits } from '../math.ts';
import { emitToUser } from '../realtime.ts';
import {
  cancelP2pTrade,
  releaseP2pEscrow,
  reviewDepositOrWithdrawal,
} from '../services/ecosystemService.ts';

export const adminRouter = Router();
adminRouter.use(requireAuth, requireAdmin);

adminRouter.get('/overview', async (_req, res) => {
  const settings = await getPlatformSettingsRow();
  const allUsers = await db
    .select({
      id: users.id,
      uid: users.uid,
      username: users.username,
      email: users.email,
      displayName: users.displayName,
      role: users.role,
      membershipTier: users.membershipTier,
      isVerified: users.isVerified,
      isBanned: users.isBanned,
      walletLocked: users.walletLocked,
      loyaltyPoints: users.loyaltyPoints,
      referredByUserId: users.referredByUserId,
      referralRewardStatus: users.referralRewardStatus,
      createdAt: users.createdAt,
    })
    .from(users)
    .orderBy(desc(users.createdAt));

  const allCoins = await db
    .select()
    .from(coins)
    .orderBy(desc(coins.isNative), desc(coins.isVerified), desc(coins.createdAt));

  const allTreasuries = await db
    .select({
      treasury: treasuries,
      coinSymbol: coins.symbol,
      ownerUsername: users.username,
    })
    .from(treasuries)
    .innerJoin(coins, eq(treasuries.coinId, coins.id))
    .leftJoin(users, eq(treasuries.ownerUserId, users.id))
    .orderBy(desc(treasuries.createdAt));

  const pendingFinRequests = await db
    .select({
      req: depositsWithdrawals,
      username: users.username,
    })
    .from(depositsWithdrawals)
    .innerJoin(users, eq(depositsWithdrawals.userId, users.id))
    .orderBy(desc(depositsWithdrawals.createdAt))
    .limit(60);

  const p2pDisputes = await db
    .select()
    .from(p2pTrades)
    .orderBy(desc(p2pTrades.createdAt))
    .limit(50);

  const allP2pAds = await db
    .select({
      ad: p2pAds,
      username: users.username,
      coinSymbol: coins.symbol,
    })
    .from(p2pAds)
    .innerJoin(users, eq(p2pAds.userId, users.id))
    .innerJoin(coins, eq(p2pAds.coinId, coins.id))
    .orderBy(desc(p2pAds.createdAt))
    .limit(50);

  const allOrders = await db.select().from(exchangeOrders).orderBy(desc(exchangeOrders.createdAt)).limit(50);
  const allTrades = await db.select().from(trades).orderBy(desc(trades.createdAt)).limit(50);
  const allProjects = await db.select().from(projects).orderBy(desc(projects.createdAt));
  const allMiniApps = await db.select().from(miniApps).orderBy(desc(miniApps.createdAt));
  const allTickets = await db.select().from(supportTickets).orderBy(desc(supportTickets.createdAt));
  const recentLedger = await db.select().from(ledgerTransactions).orderBy(desc(ledgerTransactions.createdAt)).limit(60);
  const recentAudit = await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(60);
  const alerts = await db.select().from(securityAlerts).orderBy(desc(securityAlerts.createdAt)).limit(40);
  const articles = await db.select().from(learnArticles).orderBy(desc(learnArticles.createdAt));
  const allEarnProducts = await db
    .select({
      product: earnProducts,
      coinSymbol: coins.symbol,
    })
    .from(earnProducts)
    .innerJoin(coins, eq(earnProducts.coinId, coins.id))
    .orderBy(desc(earnProducts.createdAt));

  const pendingReferrals = allUsers.filter((u) => u.referralRewardStatus === 'pending');

  const stats = {
    totalUsers: allUsers.length,
    verifiedUsers: allUsers.filter((u) => u.isVerified).length,
    bannedUsers: allUsers.filter((u) => u.isBanned).length,
    totalCoins: allCoins.length,
    verifiedCoins: allCoins.filter((c) => c.isVerified || c.isNative).length,
    suspendedCoins: allCoins.filter((c) => c.tradingSuspended).length,
    pendingFinCount: pendingFinRequests.filter((r) => r.req.status === 'pending').length,
    disputedTradesCount: p2pDisputes.filter((t) => t.status === 'disputed').length,
    openTicketsCount: allTickets.filter((t) => t.status !== 'resolved').length,
    activeProjectsCount: allProjects.filter((p) => p.status === 'active').length,
    activeAdsCount: allP2pAds.filter((a) => a.ad.isActive).length,
    activeEarnCount: allEarnProducts.filter((e) => e.product.isActive).length,
  };

  res.json({
    stats,
    settings,
    users: allUsers,
    coins: allCoins,
    treasuries: allTreasuries,
    financeRequests: pendingFinRequests,
    p2pTrades: p2pDisputes,
    p2pAds: allP2pAds,
    orders: allOrders,
    trades: allTrades,
    projects: allProjects,
    miniApps: allMiniApps,
    tickets: allTickets,
    ledgerTransactions: recentLedger,
    auditLogs: recentAudit,
    securityAlerts: alerts,
    learnArticles: articles,
    earnProducts: allEarnProducts,
    pendingReferrals,
  });
});

adminRouter.patch('/settings', async (req: AuthedRequest, res) => {
  const current = await getPlatformSettingsRow();
  const body = req.body ?? {};

  await db
    .update(platformSettings)
    .set({
      ...(body.appName ? { appName: String(body.appName) } : {}),
      ...(body.coinCreationFeeGco !== undefined
        ? { coinCreationFeeGco: formatUnits(parseUnits(body.coinCreationFeeGco)) }
        : {}),
      ...(body.creatorAllocationPct !== undefined
        ? { creatorAllocationPct: formatUnits(parseUnits(body.creatorAllocationPct), 4) }
        : {}),
      ...(body.defaultTransferFeeGco !== undefined
        ? { defaultTransferFeeGco: formatUnits(parseUnits(body.defaultTransferFeeGco)) }
        : {}),
      ...(body.tradingFeePct !== undefined
        ? { tradingFeePct: formatUnits(parseUnits(body.tradingFeePct), 4) }
        : {}),
      ...(body.p2pFeePct !== undefined
        ? { p2pFeePct: formatUnits(parseUnits(body.p2pFeePct), 4) }
        : {}),
      ...(body.platformFeeSharePct !== undefined
        ? { platformFeeSharePct: formatUnits(parseUnits(body.platformFeeSharePct), 4) }
        : {}),
      ...(body.creatorFeeSharePct !== undefined
        ? { creatorFeeSharePct: formatUnits(parseUnits(body.creatorFeeSharePct), 4) }
        : {}),
      ...(body.dailyTransferLimitGco !== undefined
        ? { dailyTransferLimitGco: formatUnits(parseUnits(body.dailyTransferLimitGco)) }
        : {}),
      ...(body.telegramChannelUrl ? { telegramChannelUrl: String(body.telegramChannelUrl) } : {}),
      ...(body.supportUrl ? { supportUrl: String(body.supportUrl) } : {}),
      ...(body.paymentMethodsJson ? { paymentMethodsJson: String(body.paymentMethodsJson) } : {}),
      ...(body.announcementsJson ? { announcementsJson: String(body.announcementsJson) } : {}),
      updatedAt: new Date(),
    })
    .where(eq(platformSettings.id, current.id));
  const [updated] = await db.select().from(platformSettings).where(eq(platformSettings.id, current.id));

  await db.insert(auditLogs).values({
    actorUserId: req.authUser!.id,
    action: 'PLATFORM_SETTINGS_UPDATED',
    targetType: 'platform_settings',
    targetId: String(updated.id),
    detailsJson: JSON.stringify(body),
  });

  res.json({ settings: updated });
});

// Global Broadcast Notification to All Active Users or Single User
adminRouter.post('/broadcast', async (req: AuthedRequest, res) => {
  try {
    const { title, body, targetUserId } = req.body ?? {};
    const cleanTitle = String(title || '').trim();
    const cleanBody = String(body || '').trim();
    if (!cleanTitle || !cleanBody) {
      return res.status(400).json({ error: 'العنوان والمحتوى مطلوبان لإرسال الإشعار' });
    }

    if (targetUserId) {
      await recordAndDispatchNotifications([
        {
          userId: Number(targetUserId),
          targetRole: 'user',
          category: 'system',
          title: cleanTitle,
          body: cleanBody,
        },
      ]);
      await db.insert(auditLogs).values({
        actorUserId: req.authUser!.id,
        action: 'ADMIN_BROADCAST_USER',
        targetType: 'user',
        targetId: String(targetUserId),
        detailsJson: JSON.stringify({ title: cleanTitle }),
      });
      return res.json({ ok: true, recipientsCount: 1 });
    }

    const activeUsers = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.isBanned, false));

    const payload = activeUsers.map((u) => ({
      userId: u.id,
      targetRole: 'user' as const,
      category: 'system',
      title: cleanTitle,
      body: cleanBody,
    }));

    await recordAndDispatchNotifications(payload);

    await db.insert(auditLogs).values({
      actorUserId: req.authUser!.id,
      action: 'ADMIN_BROADCAST_ALL',
      targetType: 'platform',
      targetId: 'all_users',
      detailsJson: JSON.stringify({ title: cleanTitle, count: activeUsers.length }),
    });

    res.json({ ok: true, recipientsCount: activeUsers.length });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'تعذر إرسال الإشعار الجماعي' });
  }
});

adminRouter.post('/users/:id/action', async (req: AuthedRequest, res) => {
  try {
    const targetUserId = Number(req.params.id);
    const { action, role, membershipTier, creditGcoAmount, debitGcoAmount } = req.body ?? {};

    if (action === 'ban') {
      await db.update(users).set({ isBanned: true }).where(eq(users.id, targetUserId));
    } else if (action === 'unban') {
      await db.update(users).set({ isBanned: false }).where(eq(users.id, targetUserId));
    } else if (action === 'verify') {
      await db.update(users).set({ isVerified: true }).where(eq(users.id, targetUserId));
      await recordAndDispatchNotifications([
        {
          userId: targetUserId,
          targetRole: 'user',
          category: 'system',
          title: 'تم توثيق حسابك بنجاح',
          body: 'حصل حسابك على شارة التوثيق الرسمية من إدارة المنصة.',
        },
      ]);
    } else if (action === 'unverify') {
      await db.update(users).set({ isVerified: false }).where(eq(users.id, targetUserId));
    } else if (action === 'lock_wallet') {
      await db.update(users).set({ walletLocked: true }).where(eq(users.id, targetUserId));
    } else if (action === 'unlock_wallet') {
      await db.update(users).set({ walletLocked: false }).where(eq(users.id, targetUserId));
    } else if (
      action === 'set_role' &&
      ['user', 'support', 'moderator', 'admin', 'super_admin'].includes(role)
    ) {
      await db.update(users).set({ role }).where(eq(users.id, targetUserId));
    } else if (
      action === 'set_membership' &&
      ['Free', 'Silver', 'Gold', 'Platinum', 'VIP'].includes(membershipTier)
    ) {
      const expires =
        membershipTier === 'Free' ? null : new Date(Date.now() + 30 * 86400_000);
      await db
        .update(users)
        .set({ membershipTier, membershipExpiresAt: expires })
        .where(eq(users.id, targetUserId));
      await recordAndDispatchNotifications([
        {
          userId: targetUserId,
          targetRole: 'user',
          category: 'system',
          title: `تم تحديث عضويتك إلى ${membershipTier}`,
          body: 'قامت الإدارة بتحديث مستوى العضوية الخاص بحسابك.',
        },
      ]);
    } else if (action === 'credit_gco') {
      const amountUnits = parseUnits(creditGcoAmount);
      if (amountUnits <= 0n) throw new Error('يجب إدخال مبلغ GCO موجب');
      await db.transaction(async (tx) => {
        const gco = await getGcoCoin(tx);
        await executeLedgerTx(tx, {
          txType: 'admin_credit_gco',
          initiatorUserId: req.authUser!.id,
          coinId: gco.id,
          referenceType: 'user',
          referenceId: String(targetUserId),
          description: `إيداع إداري معتمد (${formatUnits(amountUnits, 2)} GCO)`,
          postings: [
            {
              accountType: 'system_issuance',
              coinId: gco.id,
              direction: 'debit',
              amountUnits,
              sourceLabel: 'admin_gco_issuance',
            },
            {
              accountType: 'user_wallet',
              userId: targetUserId,
              coinId: gco.id,
              direction: 'credit',
              amountUnits,
              sourceLabel: 'admin_gco_credit',
              costBasisDeltaUnits: amountUnits,
            },
          ],
        });
      });
      await recordAndDispatchNotifications([
        {
          userId: targetUserId,
          targetRole: 'user',
          category: 'transfer',
          title: `تمت إضافة ${formatUnits(amountUnits, 2)} GCO لحسابك`,
          body: 'أضافت الإدارة رصيد GCO إلى محفظتك المتاحة.',
        },
      ]);
      emitToUser(targetUserId, 'wallet:updated', { adminCredit: true });
    } else if (action === 'debit_gco') {
      const amountUnits = parseUnits(debitGcoAmount);
      if (amountUnits <= 0n) throw new Error('يجب إدخال مبلغ GCO موجب للخصم');
      await db.transaction(async (tx) => {
        const gco = await getGcoCoin(tx);
        await executeLedgerTx(tx, {
          txType: 'admin_debit_gco',
          initiatorUserId: req.authUser!.id,
          coinId: gco.id,
          referenceType: 'user',
          referenceId: String(targetUserId),
          description: `خصم إداري معتمد (${formatUnits(amountUnits, 2)} GCO)`,
          postings: [
            {
              accountType: 'user_wallet',
              userId: targetUserId,
              coinId: gco.id,
              direction: 'debit',
              amountUnits,
              sourceLabel: 'admin_gco_debit',
            },
            {
              accountType: 'system_issuance',
              coinId: gco.id,
              direction: 'credit',
              amountUnits,
              sourceLabel: 'admin_gco_reclaim',
            },
          ],
        });
      });
      await recordAndDispatchNotifications([
        {
          userId: targetUserId,
          targetRole: 'user',
          category: 'transfer',
          title: `تم خصم ${formatUnits(amountUnits, 2)} GCO من محفظتك`,
          body: 'تم تنفيذ تسوية خصم إدارية من رصيد GCO المتاح.',
        },
      ]);
      emitToUser(targetUserId, 'wallet:updated', { adminDebit: true });
    } else {
      return res.status(400).json({ error: 'إجراء إداري غير صالح' });
    }

    await db.insert(auditLogs).values({
      actorUserId: req.authUser!.id,
      action: `ADMIN_USER_${String(action).toUpperCase()}`,
      targetType: 'user',
      targetId: String(targetUserId),
      detailsJson: JSON.stringify({ role, membershipTier, creditGcoAmount, debitGcoAmount }),
    });

    res.json({ ok: true });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'فشل تنفيذ الإجراء' });
  }
});

adminRouter.post('/coins/:id/action', async (req: AuthedRequest, res) => {
  try {
    const coinId = Number(req.params.id);
    const {
      action,
      name,
      description,
      priceGco,
      logoUrl,
      telegramUrl,
      twitterUrl,
      websiteUrl,
    } = req.body ?? {};

    const [coin] = await db.select().from(coins).where(eq(coins.id, coinId));
    if (!coin) return res.status(404).json({ error: 'العملة غير موجودة' });

    if (action === 'toggle_verified') {
      if (coin.isNative) {
        return res.status(400).json({ error: 'العملة الأساسية GCO موثقة دائماً' });
      }
      const nextVerified = !coin.isVerified;
      await db.update(coins).set({ isVerified: nextVerified }).where(eq(coins.id, coinId));

      if (coin.creatorUserId) {
        await recordAndDispatchNotifications([
          {
            userId: coin.creatorUserId,
            targetRole: 'user',
            category: 'system',
            title: nextVerified
              ? `تم توثيق عملتك (${coin.symbol}) رسمياً`
              : `تمت إزالة شارة التوثيق عن (${coin.symbol})`,
            body: nextVerified
              ? `حصلت عملة ${coin.name} (${coin.symbol}) على شارة التحقق الرسمية من إدارة المنصة.`
              : `تم تحديث حالة التوثيق الرسمية لعملة ${coin.name} (${coin.symbol}).`,
            metadata: { coinId: coin.id, symbol: coin.symbol, isVerified: nextVerified },
          },
        ]);
        emitToUser(coin.creatorUserId, 'wallet:updated', { coinVerified: coin.symbol });
      }
    } else if (action === 'toggle_featured') {
      await db.update(coins).set({ isFeatured: !coin.isFeatured }).where(eq(coins.id, coinId));
    } else if (action === 'toggle_suspend') {
      if (coin.isNative) return res.status(400).json({ error: 'لا يمكن إيقاف العملة الأساسية GCO' });
      await db
        .update(coins)
        .set({ tradingSuspended: !coin.tradingSuspended })
        .where(eq(coins.id, coinId));
    } else if (action === 'update_info') {
      const updates: Record<string, any> = {};
      if (name !== undefined && String(name).trim()) updates.name = String(name).trim();
      if (description !== undefined) updates.description = String(description).trim();
      if (logoUrl !== undefined) updates.logoUrl = String(logoUrl).trim() || null;
      if (telegramUrl !== undefined) updates.telegramUrl = String(telegramUrl).trim() || null;
      if (twitterUrl !== undefined) updates.twitterUrl = String(twitterUrl).trim() || null;
      if (websiteUrl !== undefined) updates.websiteUrl = String(websiteUrl).trim() || null;
      if (priceGco !== undefined && !coin.isNative) {
        const parsed = parseUnits(priceGco);
        if (parsed <= 0n) throw new Error('يجب أن يكون سعر العملة أكبر من صفر');
        updates.priceGco = formatUnits(parsed);
      }
      if (Object.keys(updates).length > 0) {
        await db.update(coins).set(updates).where(eq(coins.id, coinId));
      }
    } else {
      return res.status(400).json({ error: 'إجراء عملة غير صالح' });
    }

    await db.insert(auditLogs).values({
      actorUserId: req.authUser!.id,
      action: `ADMIN_COIN_${String(action).toUpperCase()}`,
      targetType: 'coin',
      targetId: String(coinId),
      detailsJson: JSON.stringify(req.body ?? {}),
    });

    res.json({ ok: true });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'فشل تحديث بيانات العملة' });
  }
});

// Projects Governance
adminRouter.post('/projects/:id/action', async (req: AuthedRequest, res) => {
  try {
    const projectId = Number(req.params.id);
    const { status } = req.body ?? {};
    if (!['active', 'funded', 'completed', 'suspended'].includes(status)) {
      return res.status(400).json({ error: 'حالة المشروع غير صالحة' });
    }
    const [existingProj] = await db.select().from(projects).where(eq(projects.id, projectId));
    if (!existingProj) return res.status(404).json({ error: 'المشروع غير موجود' });
    await db
      .update(projects)
      .set({ status })
      .where(eq(projects.id, projectId));
    const [updated] = await db.select().from(projects).where(eq(projects.id, projectId));

    await db.insert(auditLogs).values({
      actorUserId: req.authUser!.id,
      action: 'ADMIN_PROJECT_STATUS',
      targetType: 'project',
      targetId: String(projectId),
      detailsJson: JSON.stringify({ status }),
    });
    res.json({ project: updated });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'فشل تحديث حالة المشروع' });
  }
});

// P2P / OTC Ads Governance
adminRouter.post('/p2p-ads/:id/action', async (req: AuthedRequest, res) => {
  try {
    const adId = Number(req.params.id);
    const { action } = req.body ?? {};
    const [ad] = await db.select().from(p2pAds).where(eq(p2pAds.id, adId));
    if (!ad) return res.status(404).json({ error: 'الإعلان غير موجود' });

    if (action === 'toggle_active') {
      await db.update(p2pAds).set({ isActive: !ad.isActive }).where(eq(p2pAds.id, adId));
    } else if (action === 'delete') {
      const linked = await db.select({ id: p2pTrades.id }).from(p2pTrades).where(eq(p2pTrades.adId, adId)).limit(1);
      if (linked.length > 0) {
        await db.update(p2pAds).set({ isActive: false }).where(eq(p2pAds.id, adId));
      } else {
        await db.delete(p2pAds).where(eq(p2pAds.id, adId));
      }
    } else {
      return res.status(400).json({ error: 'إجراء إعلان غير صالح' });
    }

    await db.insert(auditLogs).values({
      actorUserId: req.authUser!.id,
      action: `ADMIN_P2P_AD_${String(action).toUpperCase()}`,
      targetType: 'p2p_ad',
      targetId: String(adId),
    });
    res.json({ ok: true });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'فشل تعديل الإعلان' });
  }
});

// Earn Products Governance
adminRouter.post('/earn', async (req: AuthedRequest, res) => {
  try {
    const { title, type, durationDays, aprPct, minAmount, rewardBudgetRemaining, coinId } =
      req.body ?? {};
    if (!String(title || '').trim()) {
      return res.status(400).json({ error: 'عنوان خطة الادخار مطلوب' });
    }
    const gco = await getGcoCoin();
    const [rewardsTr] = await db
      .select()
      .from(treasuries)
      .where(eq(treasuries.treasuryCode, 'TR-GCO-REWARDS'))
      .limit(1);

    const targetCoinId = Number(coinId) || gco.id;
    const [{ id: earnId }] = await db
      .insert(earnProducts)
      .values({
        title: String(title).trim(),
        coinId: targetCoinId,
        rewardCoinId: gco.id,
        type: ['flexible', 'fixed', 'launchpool'].includes(type) ? type : 'flexible',
        durationDays: Math.max(0, Number(durationDays || 0)),
        aprPct: formatUnits(parseUnits(aprPct || '5'), 4),
        minAmount: formatUnits(parseUnits(minAmount || '10')),
        rewardBudgetRemaining: formatUnits(parseUnits(rewardBudgetRemaining || '10000')),
        rewardSourceTreasuryId: rewardsTr?.id ?? null,
        isActive: true,
      })
      .$returningId();
    const [created] = await db.select().from(earnProducts).where(eq(earnProducts.id, earnId));

    res.status(201).json({ product: created });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'فشل إنشاء خطة الادخار' });
  }
});

adminRouter.post('/earn/:id/toggle', async (req: AuthedRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [prod] = await db.select().from(earnProducts).where(eq(earnProducts.id, id));
    if (!prod) return res.status(404).json({ error: 'الخطة غير موجودة' });
    await db
      .update(earnProducts)
      .set({ isActive: !prod.isActive })
      .where(eq(earnProducts.id, id));
    const [updated] = await db.select().from(earnProducts).where(eq(earnProducts.id, id));
    res.json({ product: updated });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'فشل تحديث خطة الادخار' });
  }
});

adminRouter.post('/deposits-withdrawals/:id/review', async (req: AuthedRequest, res) => {
  try {
    const decision = req.body?.decision === 'approved' ? 'approved' : 'rejected';
    const updated = await reviewDepositOrWithdrawal({
      adminUserId: req.authUser!.id,
      requestId: Number(req.params.id),
      decision,
      reviewNote: req.body?.reviewNote,
    });
    res.json({ request: updated });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'فشلت مراجعة الطلب' });
  }
});

adminRouter.post('/p2p/:id/resolve', async (req: AuthedRequest, res) => {
  try {
    const tradeId = Number(req.params.id);
    if (req.body?.resolution === 'release_to_buyer') {
      const updated = await releaseP2pEscrow({
        actorUserId: req.authUser!.id,
        tradeId,
        isAdmin: true,
      });
      return res.json({ trade: updated });
    }
    const updated = await cancelP2pTrade({
      actorUserId: req.authUser!.id,
      tradeId,
      isAdmin: true,
    });
    res.json({ trade: updated });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'فشلت تسوية النزاع' });
  }
});

adminRouter.post('/mini-apps/:id/review', async (req: AuthedRequest, res) => {
  const appId = Number(req.params.id);
  const status = req.body?.status === 'approved' ? 'approved' : 'rejected';
  await db
    .update(miniApps)
    .set({ status })
    .where(eq(miniApps.id, appId));
  const [updated] = await db.select().from(miniApps).where(eq(miniApps.id, appId));
  res.json({ app: updated });
});

adminRouter.post('/treasuries/transfer', async (req: AuthedRequest, res) => {
  try {
    if (req.authUser!.role !== 'super_admin' && req.authUser!.role !== 'admin') {
      return res.status(403).json({ error: 'صلاحيات مسؤول عليا مطلوبة للتحويل بين الخزائن' });
    }
    const { fromTreasuryId, toTreasuryId, amount, reason } = req.body ?? {};
    const amountUnits = parseUnits(amount);
    if (amountUnits <= 0n) throw new Error('يجب أن يكون المبلغ موجباً');

    const txResult = await db.transaction(async (tx) => {
      const [fromTr] = await tx
        .select()
        .from(treasuries)
        .where(eq(treasuries.id, Number(fromTreasuryId)));
      const [toTr] = await tx
        .select()
        .from(treasuries)
        .where(eq(treasuries.id, Number(toTreasuryId)));
      if (!fromTr || !toTr) throw new Error('الخزينة غير موجودة');
      if (fromTr.balanceCoinId !== toTr.balanceCoinId) {
        throw new Error('يجب أن تحمل الخزينتان نفس عملة التسوية');
      }

      const ledgerRes = await executeLedgerTx(tx, {
        txType: 'admin_treasury_transfer',
        initiatorUserId: req.authUser!.id,
        coinId: fromTr.balanceCoinId,
        description: String(reason || `تحويل خزينة ${fromTr.treasuryCode} -> ${toTr.treasuryCode}`),
        postings: [
          {
            accountType: 'treasury',
            treasuryId: fromTr.id,
            coinId: fromTr.balanceCoinId,
            direction: 'debit',
            amountUnits,
            sourceLabel: 'admin_treasury_transfer_out',
          },
          {
            accountType: 'treasury',
            treasuryId: toTr.id,
            coinId: toTr.balanceCoinId,
            direction: 'credit',
            amountUnits,
            sourceLabel: 'admin_treasury_transfer_in',
          },
        ],
      });

      await tx.insert(auditLogs).values({
        actorUserId: req.authUser!.id,
        action: 'ADMIN_TREASURY_TRANSFER',
        targetType: 'treasury',
        targetId: `${fromTr.id}->${toTr.id}`,
        detailsJson: JSON.stringify({ amount: formatUnits(amountUnits), reason }),
      });

      return ledgerRes.transaction;
    });

    res.json({ transaction: txResult });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'فشل التحويل بين الخزائن' });
  }
});

adminRouter.post('/ledger/:txId/reverse', async (req: AuthedRequest, res) => {
  try {
    const txId = Number(req.params.txId);
    const reason = String(req.body?.reason || 'تصحيح إداري لدفتر الأستاذ');

    const reversal = await db.transaction(async (tx) => {
      const [origTx] = await tx
        .select()
        .from(ledgerTransactions)
        .where(eq(ledgerTransactions.id, txId));
      if (!origTx) throw new Error('المعاملة الأصلية غير موجودة');

      const entries = await tx
        .select()
        .from(ledgerEntries)
        .where(eq(ledgerEntries.transactionId, origTx.id));
      if (entries.length === 0) throw new Error('لا توجد قيود لعكسها');

      const reversePostings = await Promise.all(
        entries.map(async (e) => {
          let userId: number | undefined;
          if (e.accountType === 'user_wallet' && e.walletId) {
            const [w] = await tx
              .select({ userId: wallets.userId })
              .from(wallets)
              .where(eq(wallets.id, e.walletId));
            userId = w?.userId;
          }
          return {
            accountType: e.accountType as 'user_wallet' | 'treasury' | 'system_issuance',
            userId,
            treasuryId: e.treasuryId ?? undefined,
            bucket: e.bucket as 'available' | 'reserved' | 'frozen',
            coinId: e.coinId,
            direction: (e.direction === 'debit' ? 'credit' : 'debit') as 'debit' | 'credit',
            amountUnits: parseUnits(e.amount),
            sourceLabel: `reversal_of_${origTx.txRef}`,
          };
        })
      );

      const resTx = await executeLedgerTx(tx, {
        txType: 'reversal',
        initiatorUserId: req.authUser!.id,
        coinId: origTx.coinId ?? undefined,
        idempotencyKey: `REV:${origTx.id}`,
        referenceType: 'ledger_transaction',
        referenceId: String(origTx.id),
        description: `عكس قيد ${origTx.txRef}: ${reason}`,
        postings: reversePostings,
      });

      await tx.insert(auditLogs).values({
        actorUserId: req.authUser!.id,
        action: 'LEDGER_REVERSAL',
        targetType: 'ledger_transaction',
        targetId: String(origTx.id),
        detailsJson: JSON.stringify({ origTxRef: origTx.txRef, reversalTxRef: resTx.transaction.txRef, reason }),
      });

      return resTx.transaction;
    });

    res.json({ reversalTransaction: reversal });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'فشل عكس القيد' });
  }
});

adminRouter.post('/support/tickets/:id/reply', async (req: AuthedRequest, res) => {
  const ticketId = Number(req.params.id);
  const { message, status } = req.body ?? {};
  if (message) {
    await db.insert(ticketMessages).values({
      ticketId,
      senderId: req.authUser!.id,
      isStaff: true,
      message: String(message).trim(),
    });
  }
  await db
    .update(supportTickets)
    .set({
      status: ['open', 'in_progress', 'resolved'].includes(status) ? status : 'in_progress',
      assignedAdminId: req.authUser!.id,
      updatedAt: new Date(),
    })
    .where(eq(supportTickets.id, ticketId));
  const [updated] = await db.select().from(supportTickets).where(eq(supportTickets.id, ticketId));
  res.json({ ticket: updated });
});

// Learn & News CMS
adminRouter.post('/learn', async (req: AuthedRequest, res) => {
  try {
    const { category, title, summary, content } = req.body ?? {};
    if (!title || !content) return res.status(400).json({ error: 'العنوان والمحتوى مطلوبان' });
    const [{ id: articleId }] = await db
      .insert(learnArticles)
      .values({
        category: ['news', 'tutorials', 'faq'].includes(category) ? category : 'news',
        title: String(title).trim(),
        summary: String(summary || '').trim(),
        content: String(content).trim(),
        authorUserId: req.authUser!.id,
        isPublished: true,
      })
      .$returningId();
    const [created] = await db.select().from(learnArticles).where(eq(learnArticles.id, articleId));
    res.status(201).json({ article: created });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'فشل نشر المقال' });
  }
});

adminRouter.delete('/learn/:id', async (req: AuthedRequest, res) => {
  await db.delete(learnArticles).where(eq(learnArticles.id, Number(req.params.id)));
  res.json({ ok: true });
});

// Referral Reward Review (2 GCO per approved referral)
adminRouter.post('/referrals/:userId/decide', async (req: AuthedRequest, res) => {
  try {
    const invitedUserId = Number(req.params.userId);
    const decision = req.body?.decision === 'approved' ? 'approved' : 'rejected';

    await db.transaction(async (tx) => {
      const [invited] = await tx.select().from(users).where(eq(users.id, invitedUserId));
      if (!invited || !invited.referredByUserId) throw new Error('سجل الإحالة غير موجود');
      if (invited.referralRewardStatus !== 'pending') {
        throw new Error('تمت معالجة مكافأة هذه الإحالة مسبقاً');
      }

      if (decision === 'approved') {
        const gco = await getGcoCoin(tx);
        const [rewardsTr] = await tx
          .select()
          .from(treasuries)
          .where(eq(treasuries.treasuryCode, 'TR-GCO-REWARDS'))
          .limit(1);
        if (!rewardsTr) throw new Error('خزينة مكافآت المنظومة مفقودة');

        await executeLedgerTx(tx, {
          txType: 'referral_reward',
          initiatorUserId: req.authUser!.id,
          coinId: gco.id,
          idempotencyKey: `REF_APPROVED:${invited.id}`,
          description: `اعتماد مكافأة إحالة 2 GCO لدعوة @${invited.username}`,
          postings: [
            {
              accountType: 'treasury',
              treasuryId: rewardsTr.id,
              coinId: gco.id,
              direction: 'debit',
              amountUnits: parseUnits('2'),
              sourceLabel: 'referral_approved_payout',
            },
            {
              accountType: 'user_wallet',
              userId: invited.referredByUserId,
              coinId: gco.id,
              direction: 'credit',
              amountUnits: parseUnits('2'),
              sourceLabel: 'referral_inviter_reward_2gco',
            },
          ],
        });
      }

      await tx
        .update(users)
        .set({ referralRewardStatus: decision })
        .where(eq(users.id, invited.id));
    });

    res.json({ ok: true, decision });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'فشل اعتماد قرار الإحالة' });
  }
});
