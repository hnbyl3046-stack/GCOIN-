import { Router } from 'express';
import { desc, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  auditLogs,
  coins,
  depositsWithdrawals,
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
import { executeLedgerTx, getGcoCoin, getPlatformSettingsRow } from '../ledger.ts';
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

  const allCoins = await db.select().from(coins).orderBy(desc(coins.isNative), desc(coins.createdAt));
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
    .limit(50);

  const p2pDisputes = await db
    .select()
    .from(p2pTrades)
    .orderBy(desc(p2pTrades.createdAt))
    .limit(40);

  const allP2pAds = await db.select().from(p2pAds).orderBy(desc(p2pAds.createdAt)).limit(40);
  const allOrders = await db.select().from(exchangeOrders).orderBy(desc(exchangeOrders.createdAt)).limit(40);
  const allTrades = await db.select().from(trades).orderBy(desc(trades.createdAt)).limit(40);
  const allProjects = await db.select().from(projects).orderBy(desc(projects.createdAt));
  const allMiniApps = await db.select().from(miniApps).orderBy(desc(miniApps.createdAt));
  const allTickets = await db.select().from(supportTickets).orderBy(desc(supportTickets.createdAt));
  const recentLedger = await db.select().from(ledgerTransactions).orderBy(desc(ledgerTransactions.createdAt)).limit(50);
  const recentAudit = await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(50);
  const alerts = await db.select().from(securityAlerts).orderBy(desc(securityAlerts.createdAt)).limit(30);
  const articles = await db.select().from(learnArticles).orderBy(desc(learnArticles.createdAt));
  const pendingReferrals = allUsers.filter((u) => (u as any).referralRewardStatus === 'pending');

  res.json({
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
    pendingReferrals,
  });
});

adminRouter.patch('/settings', async (req: AuthedRequest, res) => {
  const current = await getPlatformSettingsRow();
  const body = req.body ?? {};

  const [updated] = await db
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
    .where(eq(platformSettings.id, current.id))
    .returning();

  await db.insert(auditLogs).values({
    actorUserId: req.authUser!.id,
    action: 'PLATFORM_SETTINGS_UPDATED',
    targetType: 'platform_settings',
    targetId: String(updated.id),
    detailsJson: JSON.stringify(body),
  });

  res.json({ settings: updated });
});

adminRouter.post('/users/:id/action', async (req: AuthedRequest, res) => {
  try {
    const targetUserId = Number(req.params.id);
    const { action, role, creditGcoAmount } = req.body ?? {};

    if (action === 'ban') {
      await db.update(users).set({ isBanned: true }).where(eq(users.id, targetUserId));
    } else if (action === 'unban') {
      await db.update(users).set({ isBanned: false }).where(eq(users.id, targetUserId));
    } else if (action === 'verify') {
      await db.update(users).set({ isVerified: true }).where(eq(users.id, targetUserId));
    } else if (action === 'lock_wallet') {
      await db.update(users).set({ walletLocked: true }).where(eq(users.id, targetUserId));
    } else if (action === 'unlock_wallet') {
      await db.update(users).set({ walletLocked: false }).where(eq(users.id, targetUserId));
    } else if (action === 'set_role' && ['user', 'support', 'moderator', 'admin'].includes(role)) {
      await db.update(users).set({ role }).where(eq(users.id, targetUserId));
    } else if (action === 'credit_gco') {
      const amountUnits = parseUnits(creditGcoAmount);
      if (amountUnits <= 0n) throw new Error('Positive GCO amount required');
      await db.transaction(async (tx) => {
        const gco = await getGcoCoin(tx);
        await executeLedgerTx(tx, {
          txType: 'admin_credit_gco',
          initiatorUserId: req.authUser!.id,
          coinId: gco.id,
          referenceType: 'user',
          referenceId: String(targetUserId),
          description: `Admin authorized GCO credit (${formatUnits(amountUnits, 2)} GCO)`,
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
      emitToUser(targetUserId, 'wallet:updated', { adminCredit: true });
    } else {
      return res.status(400).json({ error: 'Invalid user admin action' });
    }

    await db.insert(auditLogs).values({
      actorUserId: req.authUser!.id,
      action: `ADMIN_USER_${String(action).toUpperCase()}`,
      targetType: 'user',
      targetId: String(targetUserId),
      detailsJson: JSON.stringify({ role, creditGcoAmount }),
    });

    res.json({ ok: true });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Action failed' });
  }
});

adminRouter.post('/coins/:id/action', async (req: AuthedRequest, res) => {
  const coinId = Number(req.params.id);
  const { action, name, description } = req.body ?? {};
  const [coin] = await db.select().from(coins).where(eq(coins.id, coinId));
  if (!coin) return res.status(404).json({ error: 'Coin not found' });

  if (action === 'toggle_featured') {
    await db.update(coins).set({ isFeatured: !coin.isFeatured }).where(eq(coins.id, coinId));
  } else if (action === 'toggle_suspend') {
    if (coin.isNative) return res.status(400).json({ error: 'Cannot suspend native GCO' });
    await db
      .update(coins)
      .set({ tradingSuspended: !coin.tradingSuspended })
      .where(eq(coins.id, coinId));
  } else if (action === 'update_info') {
    await db
      .update(coins)
      .set({
        ...(name ? { name: String(name) } : {}),
        ...(description !== undefined ? { description: String(description) } : {}),
      })
      .where(eq(coins.id, coinId));
  }

  await db.insert(auditLogs).values({
    actorUserId: req.authUser!.id,
    action: `ADMIN_COIN_${String(action).toUpperCase()}`,
    targetType: 'coin',
    targetId: String(coinId),
  });
  res.json({ ok: true });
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
    res.status(400).json({ error: err.message || 'Review failed' });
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
    res.status(400).json({ error: err.message || 'Dispute resolution failed' });
  }
});

adminRouter.post('/mini-apps/:id/review', async (req: AuthedRequest, res) => {
  const status = req.body?.status === 'approved' ? 'approved' : 'rejected';
  const [updated] = await db
    .update(miniApps)
    .set({ status })
    .where(eq(miniApps.id, Number(req.params.id)))
    .returning();
  res.json({ app: updated });
});

adminRouter.post('/treasuries/transfer', async (req: AuthedRequest, res) => {
  try {
    if (req.authUser!.role !== 'super_admin' && req.authUser!.role !== 'admin') {
      return res.status(403).json({ error: 'Strict admin privilege required for treasury transfer' });
    }
    const { fromTreasuryId, toTreasuryId, amount, reason } = req.body ?? {};
    const amountUnits = parseUnits(amount);
    if (amountUnits <= 0n) throw new Error('Amount must be positive');

    const txResult = await db.transaction(async (tx) => {
      const [fromTr] = await tx
        .select()
        .from(treasuries)
        .where(eq(treasuries.id, Number(fromTreasuryId)));
      const [toTr] = await tx
        .select()
        .from(treasuries)
        .where(eq(treasuries.id, Number(toTreasuryId)));
      if (!fromTr || !toTr) throw new Error('Treasury not found');
      if (fromTr.balanceCoinId !== toTr.balanceCoinId) {
        throw new Error('Treasuries must hold the same settlement currency');
      }

      const ledgerRes = await executeLedgerTx(tx, {
        txType: 'admin_treasury_transfer',
        initiatorUserId: req.authUser!.id,
        coinId: fromTr.balanceCoinId,
        description: String(reason || `Treasury transfer ${fromTr.treasuryCode} -> ${toTr.treasuryCode}`),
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
    res.status(400).json({ error: err.message || 'Treasury transfer failed' });
  }
});

adminRouter.post('/ledger/:txId/reverse', async (req: AuthedRequest, res) => {
  try {
    const txId = Number(req.params.txId);
    const reason = String(req.body?.reason || 'Administrative Ledger Correction');

    const reversal = await db.transaction(async (tx) => {
      const [origTx] = await tx
        .select()
        .from(ledgerTransactions)
        .where(eq(ledgerTransactions.id, txId));
      if (!origTx) throw new Error('Original transaction not found');

      const entries = await tx
        .select()
        .from(ledgerEntries)
        .where(eq(ledgerEntries.transactionId, origTx.id));
      if (entries.length === 0) throw new Error('No ledger entries to reverse');

      // Flip debit <-> credit while keeping wallets/treasuries & buckets identical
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
        description: `Reversal of ${origTx.txRef}: ${reason}`,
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
    res.status(400).json({ error: err.message || 'Ledger reversal failed' });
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
  const [updated] = await db
    .update(supportTickets)
    .set({
      status: ['open', 'in_progress', 'resolved'].includes(status) ? status : 'in_progress',
      assignedAdminId: req.authUser!.id,
      updatedAt: new Date(),
    })
    .where(eq(supportTickets.id, ticketId))
    .returning();
  res.json({ ticket: updated });
});

// Learn & News CMS
adminRouter.post('/learn', async (req: AuthedRequest, res) => {
  try {
    const { category, title, summary, content } = req.body ?? {};
    if (!title || !content) return res.status(400).json({ error: 'Title and content required' });
    const [created] = await db
      .insert(learnArticles)
      .values({
        category: ['news', 'tutorials', 'faq'].includes(category) ? category : 'news',
        title: String(title).trim(),
        summary: String(summary || '').trim(),
        content: String(content).trim(),
        authorUserId: req.authUser!.id,
        isPublished: true,
      })
      .returning();
    res.status(201).json({ article: created });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to publish article' });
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
      if (!invited || !invited.referredByUserId) throw new Error('Referral record not found');
      if (invited.referralRewardStatus !== 'pending') {
        throw new Error('Referral reward already processed');
      }

      if (decision === 'approved') {
        const gco = await getGcoCoin(tx);
        const [rewardsTr] = await tx
          .select()
          .from(treasuries)
          .where(eq(treasuries.treasuryCode, 'TR-GCO-REWARDS'))
          .limit(1);
        if (!rewardsTr) throw new Error('Rewards pool treasury missing');

        await executeLedgerTx(tx, {
          txType: 'referral_reward',
          initiatorUserId: req.authUser!.id,
          coinId: gco.id,
          idempotencyKey: `REF_APPROVED:${invited.id}`,
          description: `Approved 2 GCO referral reward for inviting @${invited.username}`,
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
    res.status(400).json({ error: err.message || 'Referral decision failed' });
  }
});
