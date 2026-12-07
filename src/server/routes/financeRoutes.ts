import { Router } from 'express';
import { and, desc, eq, inArray, or, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  budgetEntries,
  budgetLimits,
  coins,
  depositsWithdrawals,
  icoCampaigns,
  ledgerEntries,
  ledgerTransactions,
  liquidityPools,
  merchantPaymentRequests,
  notifications,
  scheduledTransfers,
  trades,
  treasuries,
  treasuryApprovals,
  userWatchlists,
  users,
  wallets,
} from '../../db/schema.ts';
import { AuthedRequest, requireAuth } from '../auth.ts';
import {
  executeLedgerTx,
  generateRef,
  getGcoCoin,
  getPlatformSettingsRow,
  recordAndDispatchNotifications,
} from '../ledger.ts';
import { formatUnits, mulUnits, parseUnits } from '../math.ts';
import { buildCoinCandles, buildCoinSparkline } from '../chartHelper.ts';
import { emitToUser } from '../realtime.ts';
import { createCoinWithEcosystem } from '../services/coinService.ts';
import {
  createDepositOrWithdrawal,
  executeUserTransfer,
  withdrawCreatorEarningsToWallet,
} from '../services/ecosystemService.ts';

export const financeRouter = Router();
financeRouter.use(requireAuth);

financeRouter.get('/overview', async (req: AuthedRequest, res) => {
  try {
    const userId = req.authUser!.id;
    const settings = await getPlatformSettingsRow();
    const allCoins = await db.select().from(coins).orderBy(desc(coins.isNative), desc(coins.isFeatured), desc(coins.priceGco));

    // Ensure GCO is ALWAYS #1
    const sortedCoins = [...allCoins].sort((a, b) => {
      if (a.isNative && !b.isNative) return -1;
      if (!a.isNative && b.isNative) return 1;
      return Number(b.priceGco) - Number(a.priceGco);
    });

    const recentMarketTrades = await db
      .select()
      .from(trades)
      .orderBy(desc(trades.createdAt))
      .limit(400);

    const tradesByCoin = new Map<number, typeof recentMarketTrades>();
    for (const tr of recentMarketTrades) {
      const list = tradesByCoin.get(tr.baseCoinId) || [];
      list.push(tr);
      tradesByCoin.set(tr.baseCoinId, list);
    }

    const coinsWithSpark = sortedCoins.map((c) => ({
      ...c,
      sparkline: buildCoinSparkline(c, tradesByCoin.get(c.id) || []),
    }));

    const userWallets = await db
      .select({
        wallet: wallets,
        coin: coins,
      })
      .from(wallets)
      .innerJoin(coins, eq(wallets.coinId, coins.id))
      .where(eq(wallets.userId, userId));

    // Compute real USD values & P&L; always keep GCO first
    const formattedWallets = userWallets
      .map(({ wallet, coin }) => {
        const avail = parseUnits(wallet.availableBalance);
        const reserved = parseUnits(wallet.reservedBalance);
        const frozen = parseUnits(wallet.frozenBalance);
        const total = avail + reserved + frozen;
        const price = coin.isNative ? parseUnits('1') : parseUnits(coin.priceGco);
        const usdValue = mulUnits(total, price);
        const costBasis = parseUnits(wallet.totalCostBasisGco);
        const pnlGco = coin.isNative ? 0n : usdValue - costBasis;

        return {
          id: wallet.id,
          coinId: coin.id,
          symbol: coin.symbol,
          name: coin.name,
          logoUrl: coin.logoUrl,
          isNative: coin.isNative,
          isVerified: coin.isVerified,
          priceGco: formatUnits(price),
          available: formatUnits(avail),
          reserved: formatUnits(reserved),
          frozen: formatUnits(frozen),
          total: formatUnits(total),
          usdValue: formatUnits(usdValue),
          costBasisGco: formatUnits(costBasis),
          pnlGco: formatUnits(pnlGco),
          sparkline: buildCoinSparkline(coin, tradesByCoin.get(coin.id) || []),
        };
      })
      .sort((a, b) => {
        if (a.isNative && !b.isNative) return -1;
        if (!a.isNative && b.isNative) return 1;
        return Number(b.usdValue) - Number(a.usdValue);
      });

    const totalPortfolioUsd = formattedWallets.reduce(
      (acc, w) => acc + parseUnits(w.usdValue),
      0n
    );

    const userTx = await db
      .select()
      .from(ledgerTransactions)
      .where(eq(ledgerTransactions.initiatorUserId, userId))
      .orderBy(desc(ledgerTransactions.createdAt))
      .limit(15);

    const unreadCountRows = await db
      .select()
      .from(notifications)
      .where(
        and(
          eq(notifications.userId, userId),
          eq(notifications.isRead, false),
          eq(notifications.isHidden, false)
        )
      );

    const watchRows = await db
      .select({ coinId: userWatchlists.coinId })
      .from(userWatchlists)
      .where(eq(userWatchlists.userId, userId));

    res.json({
      settings,
      totalPortfolioUsd: formatUnits(totalPortfolioUsd),
      wallets: formattedWallets,
      coins: coinsWithSpark,
      featuredCoins: coinsWithSpark.filter((c) => c.isNative || c.isVerified || c.isFeatured).slice(0, 6),
      topValueCoins: coinsWithSpark.slice(0, 6),
      recentTransactions: userTx,
      unreadNotificationsCount: unreadCountRows.length,
      watchlistCoinIds: watchRows.map((w) => w.coinId),
    });
  } catch (err: any) {
    console.error('Overview error:', err);
    res.status(500).json({ error: 'فشل تحميل الملخص المالي' });
  }
});

financeRouter.get('/coins', async (_req, res) => {
  const rows = await db
    .select({
      coin: coins,
      creatorUsername: users.username,
    })
    .from(coins)
    .leftJoin(users, eq(coins.creatorUserId, users.id));

  const recentMarketTrades = await db
    .select()
    .from(trades)
    .orderBy(desc(trades.createdAt))
    .limit(400);

  const tradesByCoin = new Map<number, typeof recentMarketTrades>();
  for (const tr of recentMarketTrades) {
    const list = tradesByCoin.get(tr.baseCoinId) || [];
    list.push(tr);
    tradesByCoin.set(tr.baseCoinId, list);
  }

  const sorted = rows
    .map((r) => ({
      ...r.coin,
      creatorUsername: r.creatorUsername || 'النظام',
      sparkline: buildCoinSparkline(r.coin, tradesByCoin.get(r.coin.id) || []),
    }))
    .sort((a, b) => {
      if (a.isNative && !b.isNative) return -1;
      if (!a.isNative && b.isNative) return 1;
      return Number(b.priceGco) - Number(a.priceGco);
    });

  res.json({ coins: sorted });
});

financeRouter.get('/coins/:symbol', async (req, res) => {
  const symbol = String(req.params.symbol || '').trim().toUpperCase();
  const timeframe = String(req.query.timeframe || '1h');
  const coinRows = await db
    .select({
      coin: coins,
      creatorUsername: users.username,
      creatorUid: users.uid,
    })
    .from(coins)
    .leftJoin(users, eq(coins.creatorUserId, users.id))
    .where(eq(coins.symbol, symbol))
    .limit(1);

  if (coinRows.length === 0) return res.status(404).json({ error: 'العملة غير موجودة' });
  const { coin, creatorUsername, creatorUid } = coinRows[0];

  const coinTreasuries = await db
    .select()
    .from(treasuries)
    .where(eq(treasuries.coinId, coin.id));

  const [pool] = await db
    .select()
    .from(liquidityPools)
    .where(eq(liquidityPools.coinId, coin.id));

  const campaigns = await db
    .select()
    .from(icoCampaigns)
    .where(eq(icoCampaigns.coinId, coin.id));

  const allRecentTrades = await db
    .select()
    .from(trades)
    .where(eq(trades.baseCoinId, coin.id))
    .orderBy(desc(trades.createdAt))
    .limit(100);

  const { candles, hasRealTrades } = buildCoinCandles(coin, allRecentTrades, timeframe);

  const issuanceLedger = await db
    .select()
    .from(ledgerTransactions)
    .where(eq(ledgerTransactions.coinId, coin.id))
    .orderBy(desc(ledgerTransactions.createdAt))
    .limit(20);

  res.json({
    coin: { ...coin, creatorUsername: creatorUsername || 'النظام', creatorUid },
    treasuries: coinTreasuries,
    pool: pool ?? null,
    icoCampaigns: campaigns,
    recentTrades: allRecentTrades.slice(0, 20),
    candles,
    hasRealTrades,
    issuanceLedger,
  });
});

financeRouter.post('/coins', async (req: AuthedRequest, res) => {
  try {
    const result = await createCoinWithEcosystem({
      creatorUserId: req.authUser!.id,
      ...req.body,
    });
    res.status(201).json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Coin creation failed' });
  }
});

financeRouter.patch('/coins/:id', async (req: AuthedRequest, res) => {
  try {
    const coinId = Number(req.params.id);
    const [coin] = await db.select().from(coins).where(eq(coins.id, coinId)).limit(1);
    if (!coin) return res.status(404).json({ error: 'Coin not found' });
    const isAdmin = ['admin', 'super_admin'].includes(req.authUser!.role);
    if (!isAdmin && coin.creatorUserId !== req.authUser!.id) {
      return res.status(403).json({ error: 'Only the coin creator or admin can update coin info' });
    }
    const { description, telegramUrl, twitterUrl, websiteUrl } = req.body ?? {};
    await db
      .update(coins)
      .set({
        ...(description !== undefined ? { description: String(description).trim() } : {}),
        ...(telegramUrl !== undefined ? { telegramUrl: String(telegramUrl).trim() || null } : {}),
        ...(twitterUrl !== undefined ? { twitterUrl: String(twitterUrl).trim() || null } : {}),
        ...(websiteUrl !== undefined ? { websiteUrl: String(websiteUrl).trim() || null } : {}),
      })
      .where(eq(coins.id, coinId));
    const [updated] = await db.select().from(coins).where(eq(coins.id, coinId));
    res.json({ coin: updated });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to update coin' });
  }
});

financeRouter.post('/transfers', async (req: AuthedRequest, res) => {
  try {
    const { recipientIdentifier, coinId, amount, note, idempotencyKey } = req.body ?? {};
    const result = await executeUserTransfer({
      senderUserId: req.authUser!.id,
      recipientIdentifier,
      coinId: Number(coinId),
      amount,
      note,
      idempotencyKey,
    });
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Transfer failed' });
  }
});

financeRouter.get('/deposits-withdrawals', async (req: AuthedRequest, res) => {
  const rows = await db
    .select()
    .from(depositsWithdrawals)
    .where(eq(depositsWithdrawals.userId, req.authUser!.id))
    .orderBy(desc(depositsWithdrawals.createdAt));
  res.json({ requests: rows });
});

financeRouter.post('/deposits-withdrawals', async (req: AuthedRequest, res) => {
  try {
    const { type, amount, paymentMethod, paymentDetails, proofReference } = req.body ?? {};
    if (type !== 'deposit' && type !== 'withdrawal') {
      return res.status(400).json({ error: 'Invalid request type' });
    }
    const created = await createDepositOrWithdrawal({
      userId: req.authUser!.id,
      type,
      amount,
      paymentMethod,
      paymentDetails,
      proofReference,
    });
    res.status(201).json({ request: created });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Request failed' });
  }
});

financeRouter.get('/treasuries', async (req: AuthedRequest, res) => {
  const userId = req.authUser!.id;
  const userTreasuries = await db
    .select({
      treasury: treasuries,
      coinSymbol: coins.symbol,
      coinName: coins.name,
    })
    .from(treasuries)
    .innerJoin(coins, eq(treasuries.coinId, coins.id))
    .where(eq(treasuries.ownerUserId, userId))
    .orderBy(desc(treasuries.createdAt));

  const treasuryIds = userTreasuries.map((t) => t.treasury.id);
  const approvals =
    treasuryIds.length > 0
      ? await db
          .select()
          .from(treasuryApprovals)
          .where(inArray(treasuryApprovals.treasuryId, treasuryIds))
          .orderBy(desc(treasuryApprovals.createdAt))
      : [];

  const scheduled = await db
    .select()
    .from(scheduledTransfers)
    .where(eq(scheduledTransfers.userId, userId))
    .orderBy(desc(scheduledTransfers.createdAt));

  res.json({
    treasuries: userTreasuries.map((t) => ({
      ...t.treasury,
      coinSymbol: t.coinSymbol,
      coinName: t.coinName,
    })),
    approvals,
    scheduledTransfers: scheduled,
  });
});

financeRouter.post('/treasuries', async (req: AuthedRequest, res) => {
  try {
    const {
      name,
      treasuryType,
      coinId,
      monthlyBudget,
      financialGoal,
      initialDepositGco,
      targetDate,
      note,
    } = req.body ?? {};
    const normalizedType =
      treasuryType === 'vault' ? 'personal_budget' : String(treasuryType || 'personal_budget');
    if (!name || !['personal_budget', 'business_treasury'].includes(normalizedType)) {
      return res.status(400).json({ error: 'Valid name and treasury type required' });
    }

    const created = await db.transaction(async (tx) => {
      const gco = await getGcoCoin(tx);
      const selectedCoinId = coinId ? Number(coinId) : gco.id;
      const code = `TR-USR-${Date.now().toString(36).toUpperCase()}`;
      const [{ id: trId }] = await tx
        .insert(treasuries)
        .values({
          treasuryCode: code,
          name: String(name).trim(),
          treasuryType: normalizedType,
          coinId: selectedCoinId,
          balanceCoinId: selectedCoinId,
          ownerUserId: req.authUser!.id,
          monthlyBudget: formatUnits(parseUnits(monthlyBudget ?? 0)),
          financialGoal: formatUnits(parseUnits(financialGoal ?? 0)),
          targetDate: targetDate ? String(targetDate).trim() : null,
          note: note ? String(note).trim() : '',
          isShared: normalizedType === 'business_treasury',
        })
        .$returningId();
      const [tr] = await tx.select().from(treasuries).where(eq(treasuries.id, trId));

      const depositUnits = parseUnits(initialDepositGco ?? 0);
      if (depositUnits > 0n) {
        await executeLedgerTx(tx, {
          txType: 'treasury_fund',
          initiatorUserId: req.authUser!.id,
          coinId: selectedCoinId,
          description: `Fund ${tr.name} with ${formatUnits(depositUnits, 2)}`,
          postings: [
            {
              accountType: 'user_wallet',
              userId: req.authUser!.id,
              coinId: selectedCoinId,
              direction: 'debit',
              amountUnits: depositUnits,
              sourceLabel: 'fund_personal_treasury',
            },
            {
              accountType: 'treasury',
              treasuryId: tr.id,
              coinId: selectedCoinId,
              direction: 'credit',
              amountUnits: depositUnits,
              sourceLabel: 'fund_personal_treasury',
            },
          ],
        });
      }
      return tr;
    });

    res.status(201).json({ treasury: created });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to create treasury' });
  }
});

financeRouter.post('/treasuries/:id/deposit', async (req: AuthedRequest, res) => {
  try {
    const treasuryId = Number(req.params.id);
    const amountUnits = parseUnits(req.body?.amount);
    if (amountUnits <= 0n) return res.status(400).json({ error: 'Positive amount required' });

    const txRes = await db.transaction(async (tx) => {
      const [tr] = await tx.select().from(treasuries).where(eq(treasuries.id, treasuryId));
      if (!tr || tr.ownerUserId !== req.authUser!.id) throw new Error('Vault not found');
      const ledgerRes = await executeLedgerTx(tx, {
        txType: 'treasury_fund',
        initiatorUserId: req.authUser!.id,
        coinId: tr.balanceCoinId,
        referenceType: 'treasury',
        referenceId: String(tr.id),
        description: `Deposit into vault ${tr.name}`,
        postings: [
          {
            accountType: 'user_wallet',
            userId: req.authUser!.id,
            coinId: tr.balanceCoinId,
            direction: 'debit',
            amountUnits,
            sourceLabel: 'vault_deposit',
          },
          {
            accountType: 'treasury',
            treasuryId: tr.id,
            coinId: tr.balanceCoinId,
            direction: 'credit',
            amountUnits,
            sourceLabel: 'vault_deposit',
          },
        ],
      });
      return ledgerRes.transaction;
    });
    emitToUser(req.authUser!.id, 'wallet:updated', { vaultTx: txRes.txRef });
    res.json({ transaction: txRes });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Vault deposit failed' });
  }
});

financeRouter.post('/treasuries/:id/withdraw', async (req: AuthedRequest, res) => {
  try {
    const treasuryId = Number(req.params.id);
    const amountUnits = parseUnits(req.body?.amount);
    if (amountUnits <= 0n) return res.status(400).json({ error: 'Positive amount required' });

    const txRes = await db.transaction(async (tx) => {
      const [tr] = await tx.select().from(treasuries).where(eq(treasuries.id, treasuryId));
      if (!tr || tr.ownerUserId !== req.authUser!.id) throw new Error('Vault not found');
      const ledgerRes = await executeLedgerTx(tx, {
        txType: 'treasury_withdraw',
        initiatorUserId: req.authUser!.id,
        coinId: tr.balanceCoinId,
        referenceType: 'treasury',
        referenceId: String(tr.id),
        description: `Withdraw from vault ${tr.name}`,
        postings: [
          {
            accountType: 'treasury',
            treasuryId: tr.id,
            coinId: tr.balanceCoinId,
            direction: 'debit',
            amountUnits,
            sourceLabel: 'vault_withdraw',
          },
          {
            accountType: 'user_wallet',
            userId: req.authUser!.id,
            coinId: tr.balanceCoinId,
            direction: 'credit',
            amountUnits,
            sourceLabel: 'vault_withdraw',
          },
        ],
      });
      return ledgerRes.transaction;
    });
    emitToUser(req.authUser!.id, 'wallet:updated', { vaultTx: txRes.txRef });
    res.json({ transaction: txRes });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Vault withdrawal failed' });
  }
});

financeRouter.post('/treasuries/:id/withdraw-earnings', async (req: AuthedRequest, res) => {
  try {
    const tx = await withdrawCreatorEarningsToWallet({
      userId: req.authUser!.id,
      treasuryId: Number(req.params.id),
      amount: req.body?.amount,
    });
    res.json({ transaction: tx });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Earnings withdrawal failed' });
  }
});

financeRouter.post('/treasuries/:id/approvals', async (req: AuthedRequest, res) => {
  try {
    const treasuryId = Number(req.params.id);
    const { recipientUsername, amount, purpose } = req.body ?? {};
    const gco = await getGcoCoin();
    const [recipient] = await db
      .select()
      .from(users)
      .where(eq(users.username, String(recipientUsername || '').trim()));
    if (!recipient) return res.status(404).json({ error: 'Recipient not found' });

    const [{ id: approvalId }] = await db
      .insert(treasuryApprovals)
      .values({
        treasuryId,
        requestedByUserId: req.authUser!.id,
        recipientUserId: recipient.id,
        coinId: gco.id,
        amount: formatUnits(parseUnits(amount)),
        purpose: String(purpose || 'Business Expense'),
      })
      .$returningId();
    const [created] = await db.select().from(treasuryApprovals).where(eq(treasuryApprovals.id, approvalId));

    res.status(201).json({ approval: created });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to request expense approval' });
  }
});

financeRouter.post('/treasury-approvals/:id/decide', async (req: AuthedRequest, res) => {
  try {
    const approvalId = Number(req.params.id);
    const { decision } = req.body ?? {};
    if (!['approved', 'rejected'].includes(decision)) {
      return res.status(400).json({ error: 'Invalid decision' });
    }

    const updated = await db.transaction(async (tx) => {
      const [appRow] = await tx
        .select()
        .from(treasuryApprovals)
        .where(eq(treasuryApprovals.id, approvalId));
      if (!appRow || appRow.status !== 'pending') throw new Error('Approval not pending');

      const [tr] = await tx.select().from(treasuries).where(eq(treasuries.id, appRow.treasuryId));
      if (!tr || tr.ownerUserId !== req.authUser!.id) {
        throw new Error('Only treasury owner can approve expenses');
      }

      if (decision === 'approved') {
        await executeLedgerTx(tx, {
          txType: 'treasury_expense',
          initiatorUserId: req.authUser!.id,
          coinId: appRow.coinId,
          referenceType: 'treasury_approval',
          referenceId: String(appRow.id),
          description: `Approved expense: ${appRow.purpose}`,
          postings: [
            {
              accountType: 'treasury',
              treasuryId: tr.id,
              coinId: appRow.coinId,
              direction: 'debit',
              amountUnits: parseUnits(appRow.amount),
              sourceLabel: 'approved_expense',
            },
            {
              accountType: 'user_wallet',
              userId: appRow.recipientUserId,
              coinId: appRow.coinId,
              direction: 'credit',
              amountUnits: parseUnits(appRow.amount),
              sourceLabel: 'approved_expense_payout',
            },
          ],
        });
      }

      await tx
        .update(treasuryApprovals)
        .set({ status: decision, approvedByUserId: req.authUser!.id })
        .where(eq(treasuryApprovals.id, appRow.id));
      const [saved] = await tx.select().from(treasuryApprovals).where(eq(treasuryApprovals.id, appRow.id));
      return saved;
    });

    await recordAndDispatchNotifications([
      {
        userId: updated.recipientUserId,
        targetRole: 'user',
        category: 'transfer',
        title: `مصروف خزينة (${decision === 'approved' ? 'مقبول' : 'مرفوض'})`,
        body: `طلب المصروف "${updated.purpose}" بمبلغ ${updated.amount} GCO تم ${decision === 'approved' ? 'اعتماده وصرفه' : 'رفضه'}.`,
      },
    ]);

    res.json({ approval: updated });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Approval decision failed' });
  }
});

financeRouter.post('/scheduled-transfers', async (req: AuthedRequest, res) => {
  try {
    const { recipientIdentifier, coinId, amount, intervalDays, note, nextRunAt } = req.body ?? {};
    const ident = String(recipientIdentifier || '').trim();
    const [recipient] = await db
      .select()
      .from(users)
      .where(sql`${users.uid} = ${ident} OR LOWER(${users.username}) = LOWER(${ident})`)
      .limit(1);
    if (!recipient) return res.status(404).json({ error: 'Recipient not found' });
    if (recipient.id === req.authUser!.id) {
      return res.status(400).json({ error: 'Cannot schedule transfer to yourself' });
    }

    const days = Math.max(1, Number(intervalDays || 30));
    const parsedNext = nextRunAt ? new Date(String(nextRunAt)) : new Date(Date.now() + days * 86400_000);
    const validNext = Number.isNaN(parsedNext.getTime())
      ? new Date(Date.now() + days * 86400_000)
      : parsedNext;

    const [{ id: schedId }] = await db
      .insert(scheduledTransfers)
      .values({
        userId: req.authUser!.id,
        recipientUserId: recipient.id,
        coinId: Number(coinId),
        amount: formatUnits(parseUnits(amount)),
        intervalDays: days,
        note: note ? String(note).trim() : '',
        nextRunAt: validNext,
      })
      .$returningId();
    const [created] = await db.select().from(scheduledTransfers).where(eq(scheduledTransfers.id, schedId));

    res.status(201).json({ scheduledTransfer: created });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to schedule transfer' });
  }
});

financeRouter.delete('/scheduled-transfers/:id', async (req: AuthedRequest, res) => {
  await db
    .delete(scheduledTransfers)
    .where(and(eq(scheduledTransfers.id, Number(req.params.id)), eq(scheduledTransfers.userId, req.authUser!.id)));
  res.json({ ok: true });
});

financeRouter.get('/ledger', async (req: AuthedRequest, res) => {
  const userId = req.authUser!.id;
  const userWallets = await db.select().from(wallets).where(eq(wallets.userId, userId));
  const walletIds = userWallets.map((w) => w.id);

  const txRows = await db
    .select()
    .from(ledgerTransactions)
    .where(eq(ledgerTransactions.initiatorUserId, userId))
    .orderBy(desc(ledgerTransactions.createdAt))
    .limit(50);

  const entryRows =
    walletIds.length > 0
      ? await db
          .select({
            entry: ledgerEntries,
            tx: ledgerTransactions,
            coinSymbol: coins.symbol,
          })
          .from(ledgerEntries)
          .innerJoin(ledgerTransactions, eq(ledgerEntries.transactionId, ledgerTransactions.id))
          .innerJoin(coins, eq(ledgerEntries.coinId, coins.id))
          .where(or(inArray(ledgerEntries.walletId, walletIds), eq(ledgerTransactions.initiatorUserId, userId)))
          .orderBy(desc(ledgerEntries.createdAt))
          .limit(120)
      : [];

  res.json({ transactions: txRows, entries: entryRows });
});

// Merchant Pay (الدفع التجاري)
financeRouter.get('/merchant-pay', async (req: AuthedRequest, res) => {
  const userId = req.authUser!.id;
  const myRequests = await db
    .select()
    .from(merchantPaymentRequests)
    .where(eq(merchantPaymentRequests.merchantUserId, userId))
    .orderBy(desc(merchantPaymentRequests.createdAt));

  const paidByMe = await db
    .select({
      request: merchantPaymentRequests,
      merchantUsername: users.username,
    })
    .from(merchantPaymentRequests)
    .innerJoin(users, eq(merchantPaymentRequests.merchantUserId, users.id))
    .where(eq(merchantPaymentRequests.payerUserId, userId))
    .orderBy(desc(merchantPaymentRequests.paidAt));

  let paidCount = 0;
  let openCount = 0;
  let totalReceivedUnits = 0n;
  for (const r of myRequests) {
    if (r.status === 'paid') {
      paidCount++;
      totalReceivedUnits += parseUnits(r.amountGco);
    } else if (r.status === 'open') {
      openCount++;
    }
  }

  res.json({
    requests: myRequests,
    paidByMe,
    stats: {
      paidCount,
      openCount,
      totalReceivedGco: formatUnits(totalReceivedUnits),
    },
  });
});

financeRouter.post('/merchant-pay', async (req: AuthedRequest, res) => {
  try {
    const amountUnits = parseUnits(req.body?.amountGco);
    if (amountUnits <= 0n) return res.status(400).json({ error: 'Amount must be positive' });
    const description = String(req.body?.description || '').trim();
    if (!description) return res.status(400).json({ error: 'Order description is required' });

    const requestCode = generateRef('PAY').slice(0, 14);
    const [{ id: reqCreatedId }] = await db
      .insert(merchantPaymentRequests)
      .values({
        requestCode,
        merchantUserId: req.authUser!.id,
        amountGco: formatUnits(amountUnits),
        description,
        status: 'open',
      })
      .$returningId();
    const [created] = await db.select().from(merchantPaymentRequests).where(eq(merchantPaymentRequests.id, reqCreatedId));

    res.status(201).json({ request: created });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to create payment request' });
  }
});

financeRouter.get('/merchant-pay/:code', async (req: AuthedRequest, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const rows = await db
    .select({
      request: merchantPaymentRequests,
      merchantUsername: users.username,
      merchantDisplayName: users.displayName,
    })
    .from(merchantPaymentRequests)
    .innerJoin(users, eq(merchantPaymentRequests.merchantUserId, users.id))
    .where(eq(merchantPaymentRequests.requestCode, code))
    .limit(1);

  if (rows.length === 0) return res.status(404).json({ error: 'Payment request not found' });
  const row = rows[0];
  res.json({
    request: row.request,
    merchantUsername: row.merchantUsername,
    merchantDisplayName: row.merchantDisplayName,
    isOwnRequest: row.request.merchantUserId === req.authUser!.id,
  });
});

financeRouter.post('/merchant-pay/:code/pay', async (req: AuthedRequest, res) => {
  try {
    const code = String(req.params.code || '').trim().toUpperCase();
    const payerId = req.authUser!.id;

    const paid = await db.transaction(async (tx) => {
      const [reqRow] = await tx
        .select()
        .from(merchantPaymentRequests)
        .where(eq(merchantPaymentRequests.requestCode, code))
        .limit(1);
      if (!reqRow) throw new Error('Payment request not found');
      if (reqRow.status !== 'open') throw new Error('Payment request is no longer open');
      if (reqRow.merchantUserId === payerId) {
        throw new Error('هذا طلبك — لا يمكنك دفعه لنفسك');
      }

      const gco = await getGcoCoin(tx);
      const amountUnits = parseUnits(reqRow.amountGco);

      const ledgerRes = await executeLedgerTx(tx, {
        txType: 'merchant_pay',
        initiatorUserId: payerId,
        coinId: gco.id,
        idempotencyKey: `MPAY:${reqRow.requestCode}`,
        referenceType: 'merchant_payment',
        referenceId: String(reqRow.id),
        description: `Merchant Payment ${reqRow.requestCode}: ${reqRow.description}`,
        postings: [
          {
            accountType: 'user_wallet',
            userId: payerId,
            coinId: gco.id,
            direction: 'debit',
            amountUnits,
            sourceLabel: `merchant_pay_out:${reqRow.requestCode}`,
          },
          {
            accountType: 'user_wallet',
            userId: reqRow.merchantUserId,
            coinId: gco.id,
            direction: 'credit',
            amountUnits,
            sourceLabel: `merchant_pay_in:${reqRow.requestCode}`,
          },
        ],
      });

      await tx
        .update(merchantPaymentRequests)
        .set({
          status: 'paid',
          payerUserId: payerId,
          ledgerTxId: ledgerRes.transaction.id,
          paidAt: new Date(),
        })
        .where(eq(merchantPaymentRequests.id, reqRow.id));
      const [updated] = await tx.select().from(merchantPaymentRequests).where(eq(merchantPaymentRequests.id, reqRow.id));

      return updated;
    });

    await recordAndDispatchNotifications([
      {
        userId: paid.merchantUserId,
        targetRole: 'user',
        category: 'transfer',
        title: `تم استلام دفع تجاري (${paid.requestCode})`,
        body: `تم سداد طلب "${paid.description}" بمبلغ ${paid.amountGco} GCO.`,
      },
    ]);
    emitToUser(paid.merchantUserId, 'wallet:updated', { merchantPay: paid.requestCode });
    emitToUser(payerId, 'wallet:updated', { merchantPay: paid.requestCode });

    res.json({ request: paid });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Merchant payment failed' });
  }
});

financeRouter.post('/merchant-pay/:id/cancel', async (req: AuthedRequest, res) => {
  const reqId = Number(req.params.id);
  const [existing] = await db
    .select()
    .from(merchantPaymentRequests)
    .where(
      and(
        eq(merchantPaymentRequests.id, reqId),
        eq(merchantPaymentRequests.merchantUserId, req.authUser!.id),
        eq(merchantPaymentRequests.status, 'open')
      )
    )
    .limit(1);
  if (!existing) return res.status(404).json({ error: 'Open payment request not found' });
  await db
    .update(merchantPaymentRequests)
    .set({ status: 'cancelled' })
    .where(eq(merchantPaymentRequests.id, reqId));
  const [updated] = await db.select().from(merchantPaymentRequests).where(eq(merchantPaymentRequests.id, reqId));
  res.json({ request: updated });
});

// Personal Budget (الميزانية الشخصية)
financeRouter.get('/budget', async (req: AuthedRequest, res) => {
  const userId = req.authUser!.id;
  const nowMonth = new Date().toISOString().slice(0, 7);
  const monthKey = String(req.query.month || nowMonth).slice(0, 7);

  const entries = await db
    .select()
    .from(budgetEntries)
    .where(and(eq(budgetEntries.userId, userId), eq(budgetEntries.monthKey, monthKey)))
    .orderBy(desc(budgetEntries.entryDate), desc(budgetEntries.createdAt));

  const limits = await db
    .select()
    .from(budgetLimits)
    .where(and(eq(budgetLimits.userId, userId), eq(budgetLimits.monthKey, monthKey)))
    .orderBy(desc(budgetLimits.createdAt));

  let incomeUnits = 0n;
  let expenseUnits = 0n;
  const spentByCategory = new Map<string, bigint>();

  for (const e of entries) {
    const amt = parseUnits(e.amountGco);
    if (e.type === 'income') {
      incomeUnits += amt;
    } else {
      expenseUnits += amt;
      spentByCategory.set(e.category, (spentByCategory.get(e.category) ?? 0n) + amt);
    }
  }

  const netUnits = incomeUnits - expenseUnits;
  const enrichedLimits = limits.map((l) => {
    const spent = spentByCategory.get(l.category) ?? 0n;
    return {
      ...l,
      spentGco: formatUnits(spent),
    };
  });

  res.json({
    monthKey,
    summary: {
      incomeGco: formatUnits(incomeUnits),
      expenseGco: formatUnits(expenseUnits),
      netGco: formatUnits(netUnits),
    },
    entries,
    limits: enrichedLimits,
  });
});

financeRouter.post('/budget/entries', async (req: AuthedRequest, res) => {
  try {
    const userId = req.authUser!.id;
    const { type, category, amountGco, note, entryDate } = req.body ?? {};
    const cleanType = type === 'income' ? 'income' : 'expense';
    const cleanCat = String(category || 'أخرى').trim();
    const amtUnits = parseUnits(amountGco);
    if (amtUnits <= 0n) return res.status(400).json({ error: 'Amount must be positive' });

    const cleanDate = String(entryDate || new Date().toISOString().slice(0, 10)).slice(0, 10);
    const monthKey = cleanDate.slice(0, 7);

    const [{ id: createdEntryId }] = await db
      .insert(budgetEntries)
      .values({
        userId,
        type: cleanType,
        category: cleanCat,
        amountGco: formatUnits(amtUnits),
        note: note ? String(note).trim() : '',
        monthKey,
        entryDate: cleanDate,
      })
      .$returningId();
    const [created] = await db.select().from(budgetEntries).where(eq(budgetEntries.id, createdEntryId));

    // Notify if spending limit exceeded
    if (cleanType === 'expense') {
      const [lim] = await db
        .select()
        .from(budgetLimits)
        .where(
          and(
            eq(budgetLimits.userId, userId),
            eq(budgetLimits.category, cleanCat),
            eq(budgetLimits.monthKey, monthKey)
          )
        )
        .limit(1);

      if (lim) {
        const catEntries = await db
          .select()
          .from(budgetEntries)
          .where(
            and(
              eq(budgetEntries.userId, userId),
              eq(budgetEntries.monthKey, monthKey),
              eq(budgetEntries.category, cleanCat),
              eq(budgetEntries.type, 'expense')
            )
          );
        const totalCatSpent = catEntries.reduce((acc, r) => acc + parseUnits(r.amountGco), 0n);
        if (totalCatSpent > parseUnits(lim.limitGco)) {
          await recordAndDispatchNotifications([
            {
              userId,
              targetRole: 'user',
              category: 'system',
              title: `تنبيه تجاوز حد الميزانية (${cleanCat})`,
              body: `تجاوز إنفاقك في "${cleanCat}" (${formatUnits(totalCatSpent, 2)} GCO) الحد الشهري (${lim.limitGco} GCO).`,
            },
          ]);
        }
      }
    }

    res.status(201).json({ entry: created });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to add budget entry' });
  }
});

financeRouter.delete('/budget/entries/:id', async (req: AuthedRequest, res) => {
  await db
    .delete(budgetEntries)
    .where(and(eq(budgetEntries.id, Number(req.params.id)), eq(budgetEntries.userId, req.authUser!.id)));
  res.json({ ok: true });
});

financeRouter.post('/budget/limits', async (req: AuthedRequest, res) => {
  try {
    const userId = req.authUser!.id;
    const category = String(req.body?.category || '').trim();
    const limitUnits = parseUnits(req.body?.limitGco);
    const monthKey = String(req.body?.monthKey || new Date().toISOString().slice(0, 7)).slice(0, 7);
    if (!category || limitUnits <= 0n) {
      return res.status(400).json({ error: 'Category and positive monthly limit required' });
    }

    const existing = await db
      .select()
      .from(budgetLimits)
      .where(
        and(
          eq(budgetLimits.userId, userId),
          eq(budgetLimits.category, category),
          eq(budgetLimits.monthKey, monthKey)
        )
      )
      .limit(1);

    if (existing.length > 0) {
      await db
        .update(budgetLimits)
        .set({ limitGco: formatUnits(limitUnits) })
        .where(eq(budgetLimits.id, existing[0].id));
      const [updated] = await db.select().from(budgetLimits).where(eq(budgetLimits.id, existing[0].id));
      return res.json({ limit: updated });
    }

    const [{ id: createdLimId }] = await db
      .insert(budgetLimits)
      .values({
        userId,
        category,
        limitGco: formatUnits(limitUnits),
        monthKey,
      })
      .$returningId();
    const [created] = await db.select().from(budgetLimits).where(eq(budgetLimits.id, createdLimId));
    res.status(201).json({ limit: created });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to set budget limit' });
  }
});

financeRouter.delete('/budget/limits/:id', async (req: AuthedRequest, res) => {
  await db
    .delete(budgetLimits)
    .where(and(eq(budgetLimits.id, Number(req.params.id)), eq(budgetLimits.userId, req.authUser!.id)));
  res.json({ ok: true });
});

// Portfolio Analysis (تحليل المحفظة)
financeRouter.get('/portfolio/analysis', async (req: AuthedRequest, res) => {
  const userId = req.authUser!.id;
  const userWallets = await db
    .select({
      wallet: wallets,
      coin: coins,
    })
    .from(wallets)
    .innerJoin(coins, eq(wallets.coinId, coins.id))
    .where(eq(wallets.userId, userId));

  let totalUsdUnits = 0n;
  let unrealizedPnlUnits = 0n;
  const assets = userWallets
    .map(({ wallet, coin }) => {
      const avail = parseUnits(wallet.availableBalance);
      const reserved = parseUnits(wallet.reservedBalance);
      const frozen = parseUnits(wallet.frozenBalance);
      const total = avail + reserved + frozen;
      const price = coin.isNative ? parseUnits('1') : parseUnits(coin.priceGco);
      const usdValue = mulUnits(total, price);
      const costBasis = parseUnits(wallet.totalCostBasisGco);
      const unrealized = coin.isNative ? 0n : usdValue - costBasis;
      totalUsdUnits += usdValue;
      unrealizedPnlUnits += unrealized;
      return {
        coinId: coin.id,
        symbol: coin.symbol,
        name: coin.name,
        logoUrl: coin.logoUrl,
        isNative: coin.isNative,
        balance: formatUnits(total),
        priceGco: formatUnits(price),
        usdValue: formatUnits(usdValue),
        unrealizedPnlGco: formatUnits(unrealized),
      };
    })
    .filter((a) => parseUnits(a.balance) > 0n);

  const userSellTrades = await db
    .select()
    .from(trades)
    .where(eq(trades.sellerId, userId));
  const userBuyTrades = await db
    .select()
    .from(trades)
    .where(eq(trades.buyerId, userId));

  const soldGco = userSellTrades.reduce((acc, t) => acc + parseUnits(t.totalGco) - parseUnits(t.feeGco), 0n);
  const boughtGco = userBuyTrades.reduce((acc, t) => acc + parseUnits(t.totalGco), 0n);
  const realizedPnlUnits = userSellTrades.length > 0 ? soldGco - boughtGco : 0n;

  res.json({
    totalUsd: formatUnits(totalUsdUnits),
    realizedProfitGco: formatUnits(realizedPnlUnits),
    unrealizedProfitGco: formatUnits(unrealizedPnlUnits),
    assets,
  });
});
