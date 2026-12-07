import { and, eq, inArray, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  auditLogs,
  coins,
  depositsWithdrawals,
  earnProducts,
  earnSubscriptions,
  icoCampaigns,
  icoContributions,
  liquidityPools,
  liquidityPositions,
  p2pAds,
  p2pMessages,
  p2pTrades,
  projectContributions,
  projectMembers,
  projects,
  scheduledTransfers,
  treasuries,
  treasuryApprovals,
  users,
} from '../../db/schema.ts';
import {
  buildFeeSplitPostings,
  executeLedgerTx,
  generateRef,
  getCoinTreasuries,
  getGcoCoin,
  getPlatformSettingsRow,
  PendingWsNotification,
  recordAndDispatchNotifications,
} from '../ledger.ts';
import { divUnits, formatUnits, mulUnits, parseUnits, pctOf, sqrtBigInt } from '../math.ts';
import { emitToAdmins, emitToUser } from '../realtime.ts';
import { evaluatePriceAlertsForCoin } from './priceAlertHelper.ts';

// 1. Internal Transfer (default 0.5 GCO fee distributed to Platform & Creator Earnings)
export async function executeUserTransfer(params: {
  senderUserId: number;
  recipientIdentifier: string; // username or uid
  coinId: number;
  amount: string | number;
  note?: string;
  idempotencyKey?: string;
}) {
  const amountUnits = parseUnits(params.amount);
  if (amountUnits <= 0n) throw new Error('Transfer amount must be positive');

  const notificationsToSend: PendingWsNotification[] = [];

  const result = await db.transaction(async (tx) => {
    const [sender] = await tx.select().from(users).where(eq(users.id, params.senderUserId));
    if (!sender) throw new Error('Sender not found');
    if (sender.isBanned) throw new Error('Account suspended');
    if (sender.walletLocked) throw new Error('Wallet is currently locked in Security Center');

    const ident = params.recipientIdentifier.trim();
    const recipientRows = await tx
      .select()
      .from(users)
      .where(sql`${users.uid} = ${ident} OR LOWER(${users.username}) = LOWER(${ident})`)
      .limit(1);
    if (recipientRows.length === 0) {
      throw new Error('Recipient user ID or username not found');
    }
    const recipient = recipientRows[0];
    if (recipient.id === sender.id) {
      throw new Error('Cannot transfer to your own account');
    }

    const gcoCoin = await getGcoCoin(tx);
    const [coin] = await tx.select().from(coins).where(eq(coins.id, params.coinId));
    if (!coin) throw new Error('Coin not found');

    const settings = await getPlatformSettingsRow(tx);
    const feeGcoUnits = parseUnits(settings.defaultTransferFeeGco); // 0.5 GCO default
    const dailyLimitUnits = parseUnits(settings.dailyTransferLimitGco);

    const gcoEquiv = coin.isNative ? amountUnits : mulUnits(amountUnits, parseUnits(coin.priceGco));
    if (gcoEquiv > dailyLimitUnits) {
      throw new Error(`Exceeds platform transfer limit (${formatUnits(dailyLimitUnits, 2)} GCO)`);
    }

    const feeSplit = await buildFeeSplitPostings(
      tx,
      coin.id,
      gcoCoin.id,
      feeGcoUnits,
      `transfer:${coin.symbol}`
    );
    notificationsToSend.push(...feeSplit.pendingNotifications);

    const postings = [
      {
        accountType: 'user_wallet' as const,
        userId: sender.id,
        coinId: coin.id,
        direction: 'debit' as const,
        amountUnits,
        sourceLabel: `transfer_out_to_${recipient.username}`,
        costBasisDeltaUnits: -gcoEquiv,
      },
      {
        accountType: 'user_wallet' as const,
        userId: recipient.id,
        coinId: coin.id,
        direction: 'credit' as const,
        amountUnits,
        sourceLabel: `transfer_in_from_${sender.username}`,
        costBasisDeltaUnits: gcoEquiv,
      },
    ];

    if (feeGcoUnits > 0n) {
      postings.push({
        accountType: 'user_wallet',
        userId: sender.id,
        coinId: gcoCoin.id,
        direction: 'debit',
        amountUnits: feeGcoUnits,
        sourceLabel: 'transfer_fee_gco',
        costBasisDeltaUnits: 0n,
      });
      for (const fp of feeSplit.postings) {
        postings.push({ ...fp, costBasisDeltaUnits: 0n } as typeof postings[number]);
      }
    }

    const ledgerRes = await executeLedgerTx(tx, {
      txType: 'transfer',
      initiatorUserId: sender.id,
      coinId: coin.id,
      idempotencyKey: params.idempotencyKey,
      referenceType: 'user',
      referenceId: String(recipient.id),
      description:
        params.note?.trim() ||
        `Transfer ${formatUnits(amountUnits, 4)} ${coin.symbol} from @${sender.username} to @${recipient.username}`,
      feeTotalGco: feeGcoUnits,
      platformShareGco: feeSplit.platformShareGco,
      creatorShareGco: feeSplit.creatorShareGco,
      postings,
    });

    notificationsToSend.push(
      {
        userId: sender.id,
        targetRole: 'user',
        category: 'transfer',
        title: `تم إرسال ${formatUnits(amountUnits, 4)} ${coin.symbol}`,
        body: `تم تحويل ${formatUnits(amountUnits, 4)} ${coin.symbol} إلى @${recipient.username} (الرسوم: ${formatUnits(feeGcoUnits, 2)} GCO).`,
        metadata: { txRef: ledgerRes.transaction.txRef },
      },
      {
        userId: recipient.id,
        targetRole: 'user',
        category: 'transfer',
        title: `تم استلام ${formatUnits(amountUnits, 4)} ${coin.symbol}`,
        body: `استلمت ${formatUnits(amountUnits, 4)} ${coin.symbol} من @${sender.username}.`,
        metadata: { txRef: ledgerRes.transaction.txRef },
      }
    );

    return {
      txRef: ledgerRes.transaction.txRef,
      recipientId: recipient.id,
      recipientUsername: recipient.username,
      amount: formatUnits(amountUnits),
      feeGco: formatUnits(feeGcoUnits),
    };
  });

  await recordAndDispatchNotifications(notificationsToSend);
  emitToUser(params.senderUserId, 'wallet:updated', { txRef: result.txRef });
  emitToUser(result.recipientId, 'wallet:updated', { txRef: result.txRef });

  return result;
}

// 2. Liquidity Add / Remove (GCO never burned!)
export async function addLiquidityToPool(params: {
  userId: number;
  coinId: number;
  amountCoin: string | number;
  amountGco: string | number;
}) {
  const coinUnits = parseUnits(params.amountCoin);
  const gcoUnits = parseUnits(params.amountGco);
  if (coinUnits <= 0n || gcoUnits <= 0n) {
    throw new Error('Both coin and GCO liquidity amounts must be positive');
  }

  const res = await db.transaction(async (tx) => {
    const gcoCoin = await getGcoCoin(tx);
    const [coin] = await tx.select().from(coins).where(eq(coins.id, params.coinId));
    if (!coin || coin.isNative) throw new Error('Invalid pool coin');

    const coinTreasuries = await getCoinTreasuries(tx, coin.id);
    if (!coinTreasuries.coinTreasury || !coinTreasuries.liquidityReserve) {
      throw new Error('Coin treasuries missing');
    }

    let [pool] = await tx.select().from(liquidityPools).where(eq(liquidityPools.coinId, coin.id));
    if (!pool) {
      const [{ id: createdPoolId }] = await tx
        .insert(liquidityPools)
        .values({ coinId: coin.id, quoteCoinId: gcoCoin.id })
        .$returningId();
      const [created] = await tx.select().from(liquidityPools).where(eq(liquidityPools.id, createdPoolId));
      pool = created;
    }

    const resCoin = parseUnits(pool.reserveCoin);
    const resGco = parseUnits(pool.reserveGco);
    const totalLp = parseUnits(pool.totalLpShares);

    let mintedShares = 0n;
    if (totalLp === 0n || resCoin === 0n || resGco === 0n) {
      mintedShares = sqrtBigInt(mulUnits(coinUnits, gcoUnits));
    } else {
      const shareByCoin = (coinUnits * totalLp) / resCoin;
      const shareByGco = (gcoUnits * totalLp) / resGco;
      mintedShares = shareByCoin < shareByGco ? shareByCoin : shareByGco;
    }
    if (mintedShares <= 0n) throw new Error('Liquidity amount too small to mint LP shares');

    await executeLedgerTx(tx, {
      txType: 'liquidity_add',
      initiatorUserId: params.userId,
      coinId: coin.id,
      referenceType: 'liquidity_pool',
      referenceId: String(pool.id),
      description: `Add liquidity ${formatUnits(coinUnits, 4)} ${coin.symbol} + ${formatUnits(gcoUnits, 4)} GCO`,
      postings: [
        {
          accountType: 'user_wallet',
          userId: params.userId,
          coinId: gcoCoin.id,
          direction: 'debit',
          amountUnits: gcoUnits,
          sourceLabel: 'liquidity_add_gco',
        },
        {
          accountType: 'treasury',
          treasuryId: coinTreasuries.liquidityReserve.id,
          coinId: gcoCoin.id,
          direction: 'credit',
          amountUnits: gcoUnits,
          sourceLabel: 'liquidity_reserve_gco',
        },
        {
          accountType: 'user_wallet',
          userId: params.userId,
          coinId: coin.id,
          direction: 'debit',
          amountUnits: coinUnits,
          sourceLabel: 'liquidity_add_coin',
        },
        {
          accountType: 'treasury',
          treasuryId: coinTreasuries.coinTreasury.id,
          bucket: 'reserved',
          coinId: coin.id,
          direction: 'credit',
          amountUnits: coinUnits,
          sourceLabel: 'liquidity_reserve_coin',
        },
      ],
    });

    const newResCoin = resCoin + coinUnits;
    const newResGco = resGco + gcoUnits;
    const newTotalLp = totalLp + mintedShares;

    await tx
      .update(liquidityPools)
      .set({
        reserveCoin: formatUnits(newResCoin),
        reserveGco: formatUnits(newResGco),
        totalLpShares: formatUnits(newTotalLp),
        updatedAt: new Date(),
      })
      .where(eq(liquidityPools.id, pool.id));

    const updatedPrice = formatUnits(divUnits(newResGco, newResCoin));
    await tx
      .update(coins)
      .set({ priceGco: updatedPrice })
      .where(eq(coins.id, coin.id));

    const existingPos = await tx
      .select()
      .from(liquidityPositions)
      .where(and(eq(liquidityPositions.poolId, pool.id), eq(liquidityPositions.userId, params.userId)));

    if (existingPos.length > 0) {
      const p = existingPos[0];
      await tx
        .update(liquidityPositions)
        .set({
          lpShares: formatUnits(parseUnits(p.lpShares) + mintedShares),
          depositedCoin: formatUnits(parseUnits(p.depositedCoin) + coinUnits),
          depositedGco: formatUnits(parseUnits(p.depositedGco) + gcoUnits),
          updatedAt: new Date(),
        })
        .where(eq(liquidityPositions.id, p.id));
    } else {
      await tx.insert(liquidityPositions).values({
        poolId: pool.id,
        userId: params.userId,
        lpShares: formatUnits(mintedShares),
        depositedCoin: formatUnits(coinUnits),
        depositedGco: formatUnits(gcoUnits),
      });
    }

    return { mintedShares: formatUnits(mintedShares), symbol: coin.symbol, coinId: coin.id, updatedPrice };
  });

  emitToUser(params.userId, 'wallet:updated', { liquidityAdded: true });
  await evaluatePriceAlertsForCoin(res.coinId, res.updatedPrice);
  return res;
}

export async function removeLiquidityFromPool(params: {
  userId: number;
  poolId: number;
  lpShares: string | number;
}) {
  const sharesToBurn = parseUnits(params.lpShares);
  if (sharesToBurn <= 0n) throw new Error('LP shares to withdraw must be positive');

  const res = await db.transaction(async (tx) => {
    const gcoCoin = await getGcoCoin(tx);
    const [pool] = await tx.select().from(liquidityPools).where(eq(liquidityPools.id, params.poolId));
    if (!pool) throw new Error('Liquidity pool not found');

    const [pos] = await tx
      .select()
      .from(liquidityPositions)
      .where(and(eq(liquidityPositions.poolId, pool.id), eq(liquidityPositions.userId, params.userId)));
    if (!pos || parseUnits(pos.lpShares) < sharesToBurn) {
      throw new Error('Insufficient LP shares owned');
    }

    const totalLp = parseUnits(pool.totalLpShares);
    const resCoin = parseUnits(pool.reserveCoin);
    const resGco = parseUnits(pool.reserveGco);

    const outCoin = (resCoin * sharesToBurn) / totalLp;
    const outGco = (resGco * sharesToBurn) / totalLp;

    const coinTreasuries = await getCoinTreasuries(tx, pool.coinId);
    if (!coinTreasuries.coinTreasury || !coinTreasuries.liquidityReserve) {
      throw new Error('Coin treasuries missing');
    }

    await executeLedgerTx(tx, {
      txType: 'liquidity_remove',
      initiatorUserId: params.userId,
      coinId: pool.coinId,
      referenceType: 'liquidity_pool',
      referenceId: String(pool.id),
      description: `Withdraw liquidity: ${formatUnits(outCoin, 4)} tokens + ${formatUnits(outGco, 4)} GCO`,
      postings: [
        {
          accountType: 'treasury',
          treasuryId: coinTreasuries.liquidityReserve.id,
          coinId: gcoCoin.id,
          direction: 'debit',
          amountUnits: outGco,
          sourceLabel: 'liquidity_withdraw_gco',
        },
        {
          accountType: 'user_wallet',
          userId: params.userId,
          coinId: gcoCoin.id,
          direction: 'credit',
          amountUnits: outGco,
          sourceLabel: 'liquidity_withdraw_gco',
        },
        {
          accountType: 'treasury',
          treasuryId: coinTreasuries.coinTreasury.id,
          bucket: 'reserved',
          coinId: pool.coinId,
          direction: 'debit',
          amountUnits: outCoin,
          sourceLabel: 'liquidity_withdraw_coin',
        },
        {
          accountType: 'user_wallet',
          userId: params.userId,
          coinId: pool.coinId,
          direction: 'credit',
          amountUnits: outCoin,
          sourceLabel: 'liquidity_withdraw_coin',
        },
      ],
    });

    await tx
      .update(liquidityPools)
      .set({
        reserveCoin: formatUnits(resCoin - outCoin),
        reserveGco: formatUnits(resGco - outGco),
        totalLpShares: formatUnits(totalLp - sharesToBurn),
        updatedAt: new Date(),
      })
      .where(eq(liquidityPools.id, pool.id));

    await tx
      .update(liquidityPositions)
      .set({
        lpShares: formatUnits(parseUnits(pos.lpShares) - sharesToBurn),
        updatedAt: new Date(),
      })
      .where(eq(liquidityPositions.id, pos.id));

    return { outCoin: formatUnits(outCoin), outGco: formatUnits(outGco) };
  });

  emitToUser(params.userId, 'wallet:updated', { liquidityRemoved: true });
  return res;
}

// 3. ICO / Launchpad Campaigns (Freeze GCO -> Release Coins on Success OR Refund on Fail)
export async function subscribeToIco(params: {
  userId: number;
  campaignId: number;
  amountGco: string | number;
}) {
  const amountGcoUnits = parseUnits(params.amountGco);
  if (amountGcoUnits <= 0n) throw new Error('Contribution must be positive');

  const res = await db.transaction(async (tx) => {
    const gcoCoin = await getGcoCoin(tx);
    const [campaign] = await tx
      .select()
      .from(icoCampaigns)
      .where(eq(icoCampaigns.id, params.campaignId));
    if (!campaign) throw new Error('ICO campaign not found');
    if (campaign.status !== 'active') throw new Error('ICO campaign is not active');
    if (campaign.endsAt < new Date()) throw new Error('ICO campaign has ended');

    if (amountGcoUnits < parseUnits(campaign.minContributionGco)) {
      throw new Error(`Minimum contribution is ${campaign.minContributionGco} GCO`);
    }
    if (amountGcoUnits > parseUnits(campaign.maxContributionGco)) {
      throw new Error(`Maximum contribution is ${campaign.maxContributionGco} GCO`);
    }

    const nextRaised = parseUnits(campaign.raisedGco) + amountGcoUnits;
    if (nextRaised > parseUnits(campaign.hardCapGco)) {
      throw new Error('Contribution exceeds ICO hard cap');
    }

    const allocatedCoinUnits = divUnits(amountGcoUnits, parseUnits(campaign.priceGco));
    const nextSold = parseUnits(campaign.soldAmount) + allocatedCoinUnits;
    if (nextSold > parseUnits(campaign.targetSupply)) {
      throw new Error('Insufficient ICO token allocation remaining');
    }

    // Freeze GCO inside user wallet (never burned!)
    await executeLedgerTx(tx, {
      txType: 'ico_subscribe',
      initiatorUserId: params.userId,
      coinId: campaign.coinId,
      referenceType: 'ico_campaign',
      referenceId: String(campaign.id),
      description: `Freeze ${formatUnits(amountGcoUnits, 2)} GCO for ICO #${campaign.id}`,
      postings: [
        {
          accountType: 'user_wallet',
          userId: params.userId,
          coinId: gcoCoin.id,
          bucket: 'available',
          direction: 'debit',
          amountUnits: amountGcoUnits,
          sourceLabel: 'ico_freeze_gco',
        },
        {
          accountType: 'user_wallet',
          userId: params.userId,
          coinId: gcoCoin.id,
          bucket: 'frozen',
          direction: 'credit',
          amountUnits: amountGcoUnits,
          sourceLabel: 'ico_freeze_gco',
        },
      ],
    });

    const [{ id: contribId }] = await tx
      .insert(icoContributions)
      .values({
        campaignId: campaign.id,
        userId: params.userId,
        amountGco: formatUnits(amountGcoUnits),
        allocatedCoin: formatUnits(allocatedCoinUnits),
        status: 'frozen',
      })
      .$returningId();
    const [contribution] = await tx.select().from(icoContributions).where(eq(icoContributions.id, contribId));

    await tx
      .update(icoCampaigns)
      .set({
        raisedGco: formatUnits(nextRaised),
        soldAmount: formatUnits(nextSold),
      })
      .where(eq(icoCampaigns.id, campaign.id));

    return contribution;
  });

  emitToUser(params.userId, 'wallet:updated', { icoSubscribed: true });
  return res;
}

export async function finalizeIcoCampaign(params: {
  actorUserId: number;
  campaignId: number;
  outcome: 'succeed' | 'fail';
}) {
  const affected = new Set<number>();
  const res = await db.transaction(async (tx) => {
    const gcoCoin = await getGcoCoin(tx);
    const [campaign] = await tx
      .select()
      .from(icoCampaigns)
      .where(eq(icoCampaigns.id, params.campaignId));
    if (!campaign) throw new Error('Campaign not found');
    if (campaign.status !== 'active') throw new Error('Campaign already finalized');

    const contribs = await tx
      .select()
      .from(icoContributions)
      .where(and(eq(icoContributions.campaignId, campaign.id), eq(icoContributions.status, 'frozen')));

    const coinTreasuries = await getCoinTreasuries(tx, campaign.coinId);
    if (!coinTreasuries.coinTreasury) throw new Error('Coin treasury missing');

    if (params.outcome === 'succeed') {
      if (parseUnits(campaign.raisedGco) < parseUnits(campaign.softCapGco)) {
        throw new Error('Cannot finalize as succeeded before reaching soft cap');
      }
      for (const c of contribs) {
        affected.add(c.userId);
        const gcoUnits = parseUnits(c.amountGco);
        const tokenUnits = parseUnits(c.allocatedCoin);
        await executeLedgerTx(tx, {
          txType: 'ico_release',
          initiatorUserId: params.actorUserId,
          coinId: campaign.coinId,
          referenceType: 'ico_contribution',
          referenceId: String(c.id),
          description: `ICO #${campaign.id} succeeded: release ${formatUnits(tokenUnits, 4)} tokens`,
          postings: [
            {
              accountType: 'user_wallet',
              userId: c.userId,
              coinId: gcoCoin.id,
              bucket: 'frozen',
              direction: 'debit',
              amountUnits: gcoUnits,
              sourceLabel: 'ico_settle_gco',
            },
            {
              accountType: 'user_wallet',
              userId: campaign.creatorUserId,
              coinId: gcoCoin.id,
              bucket: 'available',
              direction: 'credit',
              amountUnits: gcoUnits,
              sourceLabel: 'ico_creator_proceeds',
            },
            {
              accountType: 'treasury',
              treasuryId: coinTreasuries.coinTreasury.id,
              coinId: campaign.coinId,
              direction: 'debit',
              amountUnits: tokenUnits,
              sourceLabel: 'ico_token_distribution',
            },
            {
              accountType: 'user_wallet',
              userId: c.userId,
              coinId: campaign.coinId,
              direction: 'credit',
              amountUnits: tokenUnits,
              sourceLabel: 'ico_token_received',
              costBasisDeltaUnits: gcoUnits,
            },
          ],
        });
        await tx
          .update(icoContributions)
          .set({ status: 'released' })
          .where(eq(icoContributions.id, c.id));
      }
      affected.add(campaign.creatorUserId);
      await tx
        .update(icoCampaigns)
        .set({ status: 'succeeded' })
        .where(eq(icoCampaigns.id, campaign.id));
    } else {
      for (const c of contribs) {
        affected.add(c.userId);
        const gcoUnits = parseUnits(c.amountGco);
        await executeLedgerTx(tx, {
          txType: 'ico_refund',
          initiatorUserId: params.actorUserId,
          coinId: gcoCoin.id,
          referenceType: 'ico_contribution',
          referenceId: String(c.id),
          description: `ICO #${campaign.id} refunded: unfreeze ${formatUnits(gcoUnits, 2)} GCO`,
          postings: [
            {
              accountType: 'user_wallet',
              userId: c.userId,
              coinId: gcoCoin.id,
              bucket: 'frozen',
              direction: 'debit',
              amountUnits: gcoUnits,
              sourceLabel: 'ico_refund',
            },
            {
              accountType: 'user_wallet',
              userId: c.userId,
              coinId: gcoCoin.id,
              bucket: 'available',
              direction: 'credit',
              amountUnits: gcoUnits,
              sourceLabel: 'ico_refund',
            },
          ],
        });
        await tx
          .update(icoContributions)
          .set({ status: 'refunded' })
          .where(eq(icoContributions.id, c.id));
      }
      await tx
        .update(icoCampaigns)
        .set({ status: 'failed' })
        .where(eq(icoCampaigns.id, campaign.id));
    }
    return { status: params.outcome === 'succeed' ? 'succeeded' : 'failed', count: contribs.length };
  });

  for (const uid of affected) {
    emitToUser(uid, 'wallet:updated', { icoFinalized: true });
  }
  return res;
}

// 4. Deposits & Withdrawals (Admin-reviewed + Atomic Reserve on Withdrawal)
export async function createDepositOrWithdrawal(params: {
  userId: number;
  type: 'deposit' | 'withdrawal';
  amount: string | number;
  paymentMethod: string;
  paymentDetails: string;
  proofReference?: string;
}) {
  const amountUnits = parseUnits(params.amount);
  if (amountUnits <= 0n) throw new Error('Amount must be positive');

  const result = await db.transaction(async (tx) => {
    const gcoCoin = await getGcoCoin(tx);
    const requestRef = generateRef(params.type === 'deposit' ? 'DEP' : 'WDR');

    const [{ id: reqRowId }] = await tx
      .insert(depositsWithdrawals)
      .values({
        requestRef,
        userId: params.userId,
        coinId: gcoCoin.id,
        type: params.type,
        amount: formatUnits(amountUnits),
        paymentMethod: params.paymentMethod.trim(),
        paymentDetails: params.paymentDetails.trim(),
        proofReference: params.proofReference?.trim() || null,
        status: 'pending',
      })
      .$returningId();
    const [reqRow] = await tx.select().from(depositsWithdrawals).where(eq(depositsWithdrawals.id, reqRowId));

    if (params.type === 'withdrawal') {
      await executeLedgerTx(tx, {
        txType: 'withdrawal_reserve',
        initiatorUserId: params.userId,
        coinId: gcoCoin.id,
        referenceType: 'deposit_withdrawal',
        referenceId: String(reqRow.id),
        description: `Reserve ${formatUnits(amountUnits, 2)} GCO for withdrawal ${requestRef}`,
        postings: [
          {
            accountType: 'user_wallet',
            userId: params.userId,
            coinId: gcoCoin.id,
            bucket: 'available',
            direction: 'debit',
            amountUnits,
            sourceLabel: 'withdrawal_reserve',
          },
          {
            accountType: 'user_wallet',
            userId: params.userId,
            coinId: gcoCoin.id,
            bucket: 'reserved',
            direction: 'credit',
            amountUnits,
            sourceLabel: 'withdrawal_reserve',
          },
        ],
      });
    }

    return reqRow;
  });

  await recordAndDispatchNotifications([
    {
      userId: null,
      targetRole: 'admin',
      category: params.type,
      title: `طلب ${params.type === 'deposit' ? 'إيداع' : 'سحب'} جديد (${result.requestRef})`,
      body: `طلب بمبلغ ${formatUnits(amountUnits, 2)} GCO عبر ${params.paymentMethod}.`,
      metadata: { requestId: result.id },
    },
  ]);

  if (params.type === 'withdrawal') {
    emitToUser(params.userId, 'wallet:updated', { withdrawalReserved: true });
  }
  return result;
}

export async function reviewDepositOrWithdrawal(params: {
  adminUserId: number;
  requestId: number;
  decision: 'approved' | 'rejected';
  reviewNote?: string;
}) {
  const pendingNotifications: PendingWsNotification[] = [];

  const updated = await db.transaction(async (tx) => {
    const [reqRow] = await tx
      .select()
      .from(depositsWithdrawals)
      .where(eq(depositsWithdrawals.id, params.requestId));
    if (!reqRow) throw new Error('Request not found');
    if (reqRow.status !== 'pending') throw new Error('Request already processed');

    const amountUnits = parseUnits(reqRow.amount);
    let ledgerTxId: number | null = null;

    if (reqRow.type === 'deposit' && params.decision === 'approved') {
      const ledgerRes = await executeLedgerTx(tx, {
        txType: 'deposit',
        initiatorUserId: params.adminUserId,
        coinId: reqRow.coinId,
        referenceType: 'deposit_withdrawal',
        referenceId: String(reqRow.id),
        description: `Approved GCO deposit ${reqRow.requestRef} (${reqRow.paymentMethod})`,
        postings: [
          {
            accountType: 'system_issuance',
            coinId: reqRow.coinId,
            direction: 'debit',
            amountUnits,
            sourceLabel: 'fiat_deposit_settlement',
          },
          {
            accountType: 'user_wallet',
            userId: reqRow.userId,
            coinId: reqRow.coinId,
            bucket: 'available',
            direction: 'credit',
            amountUnits,
            sourceLabel: 'deposit_approved',
            costBasisDeltaUnits: amountUnits,
          },
        ],
      });
      ledgerTxId = ledgerRes.transaction.id;
    } else if (reqRow.type === 'withdrawal') {
      if (params.decision === 'approved') {
        const ledgerRes = await executeLedgerTx(tx, {
          txType: 'withdrawal',
          initiatorUserId: params.adminUserId,
          coinId: reqRow.coinId,
          referenceType: 'deposit_withdrawal',
          referenceId: String(reqRow.id),
          description: `Approved GCO withdrawal ${reqRow.requestRef}`,
          postings: [
            {
              accountType: 'user_wallet',
              userId: reqRow.userId,
              coinId: reqRow.coinId,
              bucket: 'reserved',
              direction: 'debit',
              amountUnits,
              sourceLabel: 'withdrawal_payout',
            },
            {
              accountType: 'system_issuance',
              coinId: reqRow.coinId,
              direction: 'credit',
              amountUnits,
              sourceLabel: 'fiat_withdrawal_settlement',
            },
          ],
        });
        ledgerTxId = ledgerRes.transaction.id;
      } else {
        // Rejected -> release reserved back to available
        const ledgerRes = await executeLedgerTx(tx, {
          txType: 'withdrawal_rejected',
          initiatorUserId: params.adminUserId,
          coinId: reqRow.coinId,
          referenceType: 'deposit_withdrawal',
          referenceId: String(reqRow.id),
          description: `Rejected withdrawal ${reqRow.requestRef}: funds returned to available balance`,
          postings: [
            {
              accountType: 'user_wallet',
              userId: reqRow.userId,
              coinId: reqRow.coinId,
              bucket: 'reserved',
              direction: 'debit',
              amountUnits,
              sourceLabel: 'withdrawal_refund',
            },
            {
              accountType: 'user_wallet',
              userId: reqRow.userId,
              coinId: reqRow.coinId,
              bucket: 'available',
              direction: 'credit',
              amountUnits,
              sourceLabel: 'withdrawal_refund',
            },
          ],
        });
        ledgerTxId = ledgerRes.transaction.id;
      }
    }

    await tx
      .update(depositsWithdrawals)
      .set({
        status: params.decision,
        reviewedByUserId: params.adminUserId,
        reviewNote: params.reviewNote?.trim() || null,
        ledgerTxId,
        updatedAt: new Date(),
      })
      .where(eq(depositsWithdrawals.id, reqRow.id));
    const [saved] = await tx.select().from(depositsWithdrawals).where(eq(depositsWithdrawals.id, reqRow.id));

    await tx.insert(auditLogs).values({
      actorUserId: params.adminUserId,
      action: `FINANCE_REQUEST_${params.decision.toUpperCase()}`,
      targetType: 'deposit_withdrawal',
      targetId: String(reqRow.id),
      detailsJson: JSON.stringify({ requestRef: reqRow.requestRef, amount: reqRow.amount }),
    });

    pendingNotifications.push({
      userId: reqRow.userId,
      targetRole: 'user',
      category: reqRow.type,
      title: `${reqRow.type === 'deposit' ? 'الإيداع' : 'السحب'} ${params.decision === 'approved' ? 'مقبول' : 'مرفوض'} (${reqRow.requestRef})`,
      body: `تمت مراجعة طلبك بمبلغ ${reqRow.amount} GCO: ${params.decision === 'approved' ? 'تم التنفيذ' : params.reviewNote || 'مرفوض'}.`,
    });

    return saved;
  });

  await recordAndDispatchNotifications(pendingNotifications);
  emitToUser(updated.userId, 'wallet:updated', { requestId: updated.id });
  return updated;
}

// 5. P2P & OTC Escrow Marketplace
export async function initiateP2pTrade(params: {
  takerUserId: number;
  adId: number;
  amount: string | number;
  paymentMethod: string;
}) {
  const amountUnits = parseUnits(params.amount);
  if (amountUnits <= 0n) throw new Error('Trade amount must be positive');

  const notificationsToSend: PendingWsNotification[] = [];

  const trade = await db.transaction(async (tx) => {
    const [ad] = await tx.select().from(p2pAds).where(eq(p2pAds.id, params.adId));
    if (!ad || !ad.isActive) throw new Error('P2P advertisement is unavailable');
    if (ad.userId === params.takerUserId) throw new Error('Cannot trade with your own ad');

    if (amountUnits < parseUnits(ad.minAmount) || amountUnits > parseUnits(ad.maxAmount)) {
      throw new Error(`Amount must be between ${ad.minAmount} and ${ad.maxAmount}`);
    }
    if (amountUnits > parseUnits(ad.availableAmount)) {
      throw new Error('Insufficient ad liquidity available');
    }

    const buyerId = ad.side === 'sell' ? params.takerUserId : ad.userId;
    const sellerId = ad.side === 'sell' ? ad.userId : params.takerUserId;
    const totalUsdUnits = mulUnits(amountUnits, parseUnits(ad.priceUsd));
    const tradeRef = generateRef('P2P');

    // Lock seller's coins into Reserved Escrow!
    await executeLedgerTx(tx, {
      txType: 'p2p_escrow',
      initiatorUserId: params.takerUserId,
      coinId: ad.coinId,
      referenceType: 'p2p_trade',
      referenceId: tradeRef,
      description: `Lock ${formatUnits(amountUnits, 4)} in P2P Escrow for ${tradeRef}`,
      postings: [
        {
          accountType: 'user_wallet',
          userId: sellerId,
          coinId: ad.coinId,
          bucket: 'available',
          direction: 'debit',
          amountUnits,
          sourceLabel: 'p2p_escrow_lock',
        },
        {
          accountType: 'user_wallet',
          userId: sellerId,
          coinId: ad.coinId,
          bucket: 'reserved',
          direction: 'credit',
          amountUnits,
          sourceLabel: 'p2p_escrow_lock',
        },
      ],
    });

    await tx
      .update(p2pAds)
      .set({ availableAmount: formatUnits(parseUnits(ad.availableAmount) - amountUnits) })
      .where(eq(p2pAds.id, ad.id));

    const [{ id: createdTradeId }] = await tx
      .insert(p2pTrades)
      .values({
        tradeRef,
        adId: ad.id,
        buyerId,
        sellerId,
        coinId: ad.coinId,
        amount: formatUnits(amountUnits),
        priceUsd: ad.priceUsd,
        totalUsd: formatUnits(totalUsdUnits),
        paymentMethod: params.paymentMethod,
        escrowAmount: formatUnits(amountUnits),
        status: 'pending_payment',
      })
      .$returningId();
    const [createdTrade] = await tx.select().from(p2pTrades).where(eq(p2pTrades.id, createdTradeId));

    await tx.insert(p2pMessages).values({
      p2pTradeId: createdTrade.id,
      senderId: params.takerUserId,
      message: `تم حجز ${formatUnits(amountUnits, 4)} وحدة في الضمان المالي. يمكن للمشتري الآن إرسال ${formatUnits(totalUsdUnits, 2)} دولار عبر ${params.paymentMethod}.`,
      isSystem: true,
    });

    notificationsToSend.push({
      userId: ad.userId,
      targetRole: 'user',
      category: 'p2p',
      title: `صفقة تداول مباشر جديدة (${tradeRef})`,
      body: `تم حجز ${formatUnits(amountUnits, 4)} في الضمان المالي.`,
      metadata: { tradeId: createdTrade.id },
    });

    return createdTrade;
  });

  await recordAndDispatchNotifications(notificationsToSend);
  emitToUser(trade.sellerId, 'wallet:updated', { p2pEscrow: trade.tradeRef });
  emitToUser(trade.buyerId, 'p2p:trade_updated', trade);
  emitToUser(trade.sellerId, 'p2p:trade_updated', trade);
  return trade;
}

export async function releaseP2pEscrow(params: {
  actorUserId: number;
  tradeId: number;
  isAdmin?: boolean;
}) {
  const notificationsToSend: PendingWsNotification[] = [];

  const updated = await db.transaction(async (tx) => {
    const [trade] = await tx.select().from(p2pTrades).where(eq(p2pTrades.id, params.tradeId));
    if (!trade) throw new Error('صفقة التداول غير موجودة');
    if (!params.isAdmin && trade.sellerId !== params.actorUserId) {
      throw new Error('فقط البائع أو المسؤول يمكنه تحرير الضمان المالي');
    }
    if (!['pending_payment', 'paid', 'disputed'].includes(trade.status)) {
      throw new Error('لا يمكن تحرير الصفقة في حالتها الحالية');
    }

    const gcoCoin = await getGcoCoin(tx);
    const [coin] = await tx.select().from(coins).where(eq(coins.id, trade.coinId));
    const [ad] = await tx.select().from(p2pAds).where(eq(p2pAds.id, trade.adId));
    const settings = await getPlatformSettingsRow(tx);

    const escrowUnits = parseUnits(trade.escrowAmount);
    const isOtc = ad?.adType === 'otc';

    // Exact fee rules:
    // OTC: 0.3% platform fee
    // P2P: 0.2% platform fee + 0.1% coin creator earnings (if non-native coin)
    const platformPct = isOtc ? '0.3000' : settings.p2pFeePct || '0.2000';
    const creatorPct = !isOtc && !coin.isNative ? '0.1000' : '0.0000';

    const platformFeeCoinUnits = pctOf(escrowUnits, platformPct);
    const creatorFeeCoinUnits = pctOf(escrowUnits, creatorPct);
    const totalFeeInCoinUnits = platformFeeCoinUnits + creatorFeeCoinUnits;
    const buyerNetUnits = escrowUnits - totalFeeInCoinUnits;

    const feeGcoEquiv = coin.isNative
      ? totalFeeInCoinUnits
      : mulUnits(totalFeeInCoinUnits, parseUnits(coin.priceGco));
    const platformFeeGcoEquiv = coin.isNative
      ? platformFeeCoinUnits
      : mulUnits(platformFeeCoinUnits, parseUnits(coin.priceGco));
    const creatorFeeGcoEquiv = coin.isNative
      ? creatorFeeCoinUnits
      : mulUnits(creatorFeeCoinUnits, parseUnits(coin.priceGco));

    const postings: Array<Parameters<typeof executeLedgerTx>[1]['postings'][number]> = [
      {
        accountType: 'user_wallet',
        userId: trade.sellerId,
        coinId: trade.coinId,
        bucket: 'reserved',
        direction: 'debit',
        amountUnits: escrowUnits,
        sourceLabel: 'p2p_escrow_release',
      },
      {
        accountType: 'user_wallet',
        userId: trade.buyerId,
        coinId: trade.coinId,
        bucket: 'available',
        direction: 'credit',
        amountUnits: buyerNetUnits,
        sourceLabel: 'p2p_trade_received',
      },
    ];

    const coinTreasuries = await getCoinTreasuries(tx, trade.coinId);
    const gcoTreasuries = await getCoinTreasuries(tx, gcoCoin.id);

    if (platformFeeCoinUnits > 0n) {
      const targetPlatformTreasury =
        coin.isNative
          ? gcoTreasuries.platformEarnings
          : coinTreasuries.coinTreasury ?? gcoTreasuries.platformEarnings;

      if (targetPlatformTreasury) {
        postings.push({
          accountType: 'treasury',
          treasuryId: targetPlatformTreasury.id,
          coinId: trade.coinId,
          direction: 'credit',
          amountUnits: platformFeeCoinUnits,
          sourceLabel: `${isOtc ? 'otc' : 'p2p'}_platform_fee:${trade.tradeRef}`,
        });
        notificationsToSend.push({
          userId: null,
          targetRole: 'admin',
          category: 'platform_earnings',
          title: `رسوم المنصة ${isOtc ? 'للتداول الفوري' : 'للتداول المباشر'} (${trade.tradeRef})`,
          body: `استلمت ${targetPlatformTreasury.name} مبلغ ${formatUnits(platformFeeCoinUnits, 4)} ${coin.symbol}.`,
        });
      }
    }

    if (creatorFeeCoinUnits > 0n) {
      const targetCreatorTreasury = coinTreasuries.coinTreasury ?? gcoTreasuries.platformEarnings;
      if (targetCreatorTreasury) {
        postings.push({
          accountType: 'treasury',
          treasuryId: targetCreatorTreasury.id,
          coinId: trade.coinId,
          direction: 'credit',
          amountUnits: creatorFeeCoinUnits,
          sourceLabel: `p2p_creator_fee:${trade.tradeRef}`,
        });
      }
    }

    await executeLedgerTx(tx, {
      txType: isOtc ? 'otc_release' : 'p2p_release',
      initiatorUserId: params.actorUserId,
      coinId: trade.coinId,
      referenceType: 'p2p_trade',
      referenceId: String(trade.id),
      description: `Release ${isOtc ? 'OTC' : 'P2P'} Escrow ${trade.tradeRef} (${formatUnits(buyerNetUnits, 4)} ${coin.symbol} to buyer)`,
      feeTotalGco: feeGcoEquiv,
      platformShareGco: platformFeeGcoEquiv,
      creatorShareGco: creatorFeeGcoEquiv,
      postings,
    });

    await tx
      .update(p2pTrades)
      .set({
        status: 'released',
        resolvedByAdminId: params.isAdmin ? params.actorUserId : null,
        updatedAt: new Date(),
      })
      .where(eq(p2pTrades.id, trade.id));
    const [saved] = await tx.select().from(p2pTrades).where(eq(p2pTrades.id, trade.id));

    notificationsToSend.push({
      userId: trade.buyerId,
      targetRole: 'user',
      category: 'p2p',
      title: `تم تحرير عملات P2P (${trade.tradeRef})`,
      body: `تم إيداع ${formatUnits(buyerNetUnits, 4)} ${coin.symbol} في محفظتك المتاحة.`,
    });

    return saved;
  });

  await recordAndDispatchNotifications(notificationsToSend);
  emitToUser(updated.buyerId, 'wallet:updated', { p2pReleased: updated.tradeRef });
  emitToUser(updated.sellerId, 'wallet:updated', { p2pReleased: updated.tradeRef });
  emitToUser(updated.buyerId, 'p2p:trade_updated', updated);
  emitToUser(updated.sellerId, 'p2p:trade_updated', updated);
  return updated;
}

export async function cancelP2pTrade(params: {
  actorUserId: number;
  tradeId: number;
  isAdmin?: boolean;
}) {
  const updated = await db.transaction(async (tx) => {
    const [trade] = await tx.select().from(p2pTrades).where(eq(p2pTrades.id, params.tradeId));
    if (!trade) throw new Error('Trade not found');
    if (!params.isAdmin && trade.buyerId !== params.actorUserId && trade.sellerId !== params.actorUserId) {
      throw new Error('Forbidden');
    }
    if (!['pending_payment', 'paid', 'disputed'].includes(trade.status)) {
      throw new Error('Trade already closed');
    }
    if (!params.isAdmin && trade.status !== 'pending_payment' && params.actorUserId === trade.sellerId) {
      throw new Error('Seller cannot cancel after buyer marked paid; open a dispute instead');
    }

    const escrowUnits = parseUnits(trade.escrowAmount);
    await executeLedgerTx(tx, {
      txType: 'p2p_cancel',
      initiatorUserId: params.actorUserId,
      coinId: trade.coinId,
      referenceType: 'p2p_trade',
      referenceId: String(trade.id),
      description: `Cancel P2P trade ${trade.tradeRef} and unlock seller Escrow`,
      postings: [
        {
          accountType: 'user_wallet',
          userId: trade.sellerId,
          coinId: trade.coinId,
          bucket: 'reserved',
          direction: 'debit',
          amountUnits: escrowUnits,
          sourceLabel: 'p2p_escrow_refund',
        },
        {
          accountType: 'user_wallet',
          userId: trade.sellerId,
          coinId: trade.coinId,
          bucket: 'available',
          direction: 'credit',
          amountUnits: escrowUnits,
          sourceLabel: 'p2p_escrow_refund',
        },
      ],
    });

    const [ad] = await tx.select().from(p2pAds).where(eq(p2pAds.id, trade.adId));
    if (ad) {
      await tx
        .update(p2pAds)
        .set({ availableAmount: formatUnits(parseUnits(ad.availableAmount) + escrowUnits) })
        .where(eq(p2pAds.id, ad.id));
    }

    await tx
      .update(p2pTrades)
      .set({ status: 'cancelled', updatedAt: new Date() })
      .where(eq(p2pTrades.id, trade.id));
    const [saved] = await tx.select().from(p2pTrades).where(eq(p2pTrades.id, trade.id));
    return saved;
  });

  emitToUser(updated.sellerId, 'wallet:updated', { p2pCancelled: updated.tradeRef });
  emitToUser(updated.buyerId, 'p2p:trade_updated', updated);
  emitToUser(updated.sellerId, 'p2p:trade_updated', updated);
  return updated;
}

// 6. Creator Earnings Withdrawal to Creator's Personal Wallet
export async function withdrawCreatorEarningsToWallet(params: {
  userId: number;
  treasuryId: number;
  amount: string | number;
}) {
  const amountUnits = parseUnits(params.amount);
  if (amountUnits <= 0n) throw new Error('Withdrawal amount must be positive');

  const res = await db.transaction(async (tx) => {
    const [tr] = await tx.select().from(treasuries).where(eq(treasuries.id, params.treasuryId));
    if (!tr) throw new Error('Treasury not found');
    if (tr.treasuryType !== 'creator_earnings') {
      throw new Error('Only Creator Earnings treasuries can be withdrawn via this action');
    }
    if (tr.ownerUserId !== params.userId) {
      throw new Error('Forbidden: not treasury owner');
    }

    const ledgerRes = await executeLedgerTx(tx, {
      txType: 'treasury_withdraw',
      initiatorUserId: params.userId,
      coinId: tr.balanceCoinId,
      referenceType: 'treasury',
      referenceId: String(tr.id),
      description: `Creator earnings withdrawal from ${tr.name} to personal wallet`,
      postings: [
        {
          accountType: 'treasury',
          treasuryId: tr.id,
          coinId: tr.balanceCoinId,
          direction: 'debit',
          amountUnits,
          sourceLabel: 'creator_earnings_payout',
        },
        {
          accountType: 'user_wallet',
          userId: params.userId,
          coinId: tr.balanceCoinId,
          bucket: 'available',
          direction: 'credit',
          amountUnits,
          sourceLabel: 'creator_earnings_payout',
        },
      ],
    });
    return ledgerRes.transaction;
  });

  emitToUser(params.userId, 'wallet:updated', { creatorPayout: res.txRef });
  return res;
}

// 7. Earn & Launchpool Subscribe / Redeem (Strictly backed by funded Reward Treasury)
export async function subscribeEarnProduct(params: {
  userId: number;
  productId: number;
  amount: string | number;
}) {
  const amountUnits = parseUnits(params.amount);
  if (amountUnits <= 0n) throw new Error('Amount must be positive');

  const sub = await db.transaction(async (tx) => {
    const [prod] = await tx.select().from(earnProducts).where(eq(earnProducts.id, params.productId));
    if (!prod || !prod.isActive) throw new Error('Earn product unavailable');
    if (amountUnits < parseUnits(prod.minAmount)) {
      throw new Error(`Minimum subscription is ${prod.minAmount}`);
    }
    if (!prod.rewardSourceTreasuryId || parseUnits(prod.rewardBudgetRemaining) <= 0n) {
      throw new Error('Product reward treasury has no remaining funded budget');
    }

    await executeLedgerTx(tx, {
      txType: 'earn_stake',
      initiatorUserId: params.userId,
      coinId: prod.coinId,
      referenceType: 'earn_product',
      referenceId: String(prod.id),
      description: `Lock ${formatUnits(amountUnits, 4)} in ${prod.title}`,
      postings: [
        {
          accountType: 'user_wallet',
          userId: params.userId,
          coinId: prod.coinId,
          bucket: 'available',
          direction: 'debit',
          amountUnits,
          sourceLabel: 'earn_stake',
        },
        {
          accountType: 'user_wallet',
          userId: params.userId,
          coinId: prod.coinId,
          bucket: 'frozen',
          direction: 'credit',
          amountUnits,
          sourceLabel: 'earn_stake',
        },
      ],
    });

    const maturesAt =
      prod.durationDays > 0 ? new Date(Date.now() + prod.durationDays * 86400_000) : null;

    const [{ id: createdSubId }] = await tx
      .insert(earnSubscriptions)
      .values({
        productId: prod.id,
        userId: params.userId,
        amount: formatUnits(amountUnits),
        status: 'active',
        maturesAt,
      })
      .$returningId();
    const [created] = await tx.select().from(earnSubscriptions).where(eq(earnSubscriptions.id, createdSubId));

    return created;
  });

  emitToUser(params.userId, 'wallet:updated', { earnSubscribed: true });
  return sub;
}

export async function redeemEarnSubscription(params: { userId: number; subscriptionId: number }) {
  const res = await db.transaction(async (tx) => {
    const [sub] = await tx
      .select()
      .from(earnSubscriptions)
      .where(eq(earnSubscriptions.id, params.subscriptionId));
    if (!sub || sub.userId !== params.userId) throw new Error('Subscription not found');
    if (sub.status !== 'active') throw new Error('Already redeemed');

    const [prod] = await tx.select().from(earnProducts).where(eq(earnProducts.id, sub.productId));
    if (!prod) throw new Error('Product missing');

    const principalUnits = parseUnits(sub.amount);
    const elapsedDays = Math.max(
      1,
      Math.floor((Date.now() - new Date(sub.createdAt).getTime()) / 86400_000)
    );
    // Calculate real pro-rata APR yield capped by funded reward budget
    const annualYield = pctOf(principalUnits, prod.aprPct);
    let rewardUnits = (annualYield * BigInt(elapsedDays)) / 365n;
    const budgetRem = parseUnits(prod.rewardBudgetRemaining);
    if (rewardUnits > budgetRem) rewardUnits = budgetRem;

    const postings: Array<Parameters<typeof executeLedgerTx>[1]['postings'][number]> = [
      {
        accountType: 'user_wallet',
        userId: params.userId,
        coinId: prod.coinId,
        bucket: 'frozen',
        direction: 'debit',
        amountUnits: principalUnits,
        sourceLabel: 'earn_principal_unlock',
      },
      {
        accountType: 'user_wallet',
        userId: params.userId,
        coinId: prod.coinId,
        bucket: 'available',
        direction: 'credit',
        amountUnits: principalUnits,
        sourceLabel: 'earn_principal_unlock',
      },
    ];

    if (rewardUnits > 0n && prod.rewardSourceTreasuryId) {
      postings.push(
        {
          accountType: 'treasury',
          treasuryId: prod.rewardSourceTreasuryId,
          coinId: prod.rewardCoinId,
          direction: 'debit',
          amountUnits: rewardUnits,
          sourceLabel: `earn_yield:${prod.title}`,
        },
        {
          accountType: 'user_wallet',
          userId: params.userId,
          coinId: prod.rewardCoinId,
          bucket: 'available',
          direction: 'credit',
          amountUnits: rewardUnits,
          sourceLabel: `earn_yield:${prod.title}`,
        }
      );

      await tx
        .update(earnProducts)
        .set({ rewardBudgetRemaining: formatUnits(budgetRem - rewardUnits) })
        .where(eq(earnProducts.id, prod.id));
    }

    await executeLedgerTx(tx, {
      txType: 'earn_redeem',
      initiatorUserId: params.userId,
      coinId: prod.coinId,
      referenceType: 'earn_subscription',
      referenceId: String(sub.id),
      description: `Redeem ${prod.title} principal + ${formatUnits(rewardUnits, 6)} reward`,
      postings,
    });

    await tx
      .update(earnSubscriptions)
      .set({ status: 'redeemed', earnedReward: formatUnits(rewardUnits) })
      .where(eq(earnSubscriptions.id, sub.id));
    const [saved] = await tx.select().from(earnSubscriptions).where(eq(earnSubscriptions.id, sub.id));

    return saved;
  });

  emitToUser(params.userId, 'wallet:updated', { earnRedeemed: true });
  return res;
}

// 8. Projects, Shared Treasuries, Equity Funding & Realized Profit Distribution
export async function createProjectWithTreasury(params: {
  ownerUserId: number;
  name: string;
  description: string;
  category: string;
  fundingGoalGco: string | number;
  equityOfferedPct: string | number;
  monthlyBudgetGco?: string | number;
}) {
  const goalUnits = parseUnits(params.fundingGoalGco);
  if (goalUnits <= 0n) throw new Error('Funding goal must be positive');

  return db.transaction(async (tx) => {
    const gcoCoin = await getGcoCoin(tx);
    const slug = `${params.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24)}-${Date.now().toString(36)}`;
    const treasuryCode = `TR-PROJ-${Date.now().toString(36).toUpperCase()}`;

    const [{ id: projTreasuryId }] = await tx
      .insert(treasuries)
      .values({
        treasuryCode,
        name: `${params.name} – Project Treasury`,
        treasuryType: 'project_treasury',
        coinId: gcoCoin.id,
        balanceCoinId: gcoCoin.id,
        ownerUserId: params.ownerUserId,
        monthlyBudget: formatUnits(parseUnits(params.monthlyBudgetGco ?? 0)),
        financialGoal: formatUnits(goalUnits),
        isShared: true,
      })
      .$returningId();
    const [projTreasury] = await tx.select().from(treasuries).where(eq(treasuries.id, projTreasuryId));

    const [{ id: projectId }] = await tx
      .insert(projects)
      .values({
        slug,
        name: params.name.trim(),
        description: params.description.trim(),
        category: params.category.trim(),
        ownerUserId: params.ownerUserId,
        treasuryId: projTreasury.id,
        fundingGoalGco: formatUnits(goalUnits),
        equityOfferedPct: formatUnits(parseUnits(params.equityOfferedPct), 4),
        coverImage: '/src/assets/images/project_showcase_card_1796506369582.jpg',
      })
      .$returningId();
    const [project] = await tx.select().from(projects).where(eq(projects.id, projectId));

    await tx
      .update(treasuries)
      .set({ projectId: project.id })
      .where(eq(treasuries.id, projTreasury.id));

    await tx.insert(projectMembers).values({
      projectId: project.id,
      userId: params.ownerUserId,
      role: 'owner',
      canApproveExpense: true,
    });

    return { project, treasury: projTreasury };
  });
}

export async function fundProject(params: {
  userId: number;
  projectId: number;
  amountGco: string | number;
}) {
  const amountUnits = parseUnits(params.amountGco);
  if (amountUnits <= 0n) throw new Error('Contribution must be positive');

  const res = await db.transaction(async (tx) => {
    const gcoCoin = await getGcoCoin(tx);
    const [project] = await tx.select().from(projects).where(eq(projects.id, params.projectId));
    if (!project || !project.treasuryId) throw new Error('Project not found');

    await executeLedgerTx(tx, {
      txType: 'project_fund',
      initiatorUserId: params.userId,
      coinId: gcoCoin.id,
      referenceType: 'project',
      referenceId: String(project.id),
      description: `Fund project ${project.name} with ${formatUnits(amountUnits, 2)} GCO`,
      postings: [
        {
          accountType: 'user_wallet',
          userId: params.userId,
          coinId: gcoCoin.id,
          direction: 'debit',
          amountUnits,
          sourceLabel: `project_fund:${project.slug}`,
        },
        {
          accountType: 'treasury',
          treasuryId: project.treasuryId,
          coinId: gcoCoin.id,
          direction: 'credit',
          amountUnits,
          sourceLabel: `project_fund:${project.slug}`,
        },
      ],
    });

    const newRaised = parseUnits(project.raisedGco) + amountUnits;
    const goal = parseUnits(project.fundingGoalGco);
    const sharePct =
      goal > 0n ? (amountUnits * parseUnits(project.equityOfferedPct)) / goal : 0n;

    const [{ id: contribId }] = await tx
      .insert(projectContributions)
      .values({
        projectId: project.id,
        userId: params.userId,
        amountGco: formatUnits(amountUnits),
        sharePct: formatUnits(sharePct, 4),
      })
      .$returningId();
    const [contrib] = await tx.select().from(projectContributions).where(eq(projectContributions.id, contribId));

    await tx
      .update(projects)
      .set({
        raisedGco: formatUnits(newRaised),
        status: newRaised >= goal ? 'funded' : project.status,
      })
      .where(eq(projects.id, project.id));

    return contrib;
  });

  emitToUser(params.userId, 'wallet:updated', { projectFunded: true });
  return res;
}

export async function processDueScheduledTransfers() {
  const now = new Date();
  const due = await db
    .select()
    .from(scheduledTransfers)
    .where(and(eq(scheduledTransfers.isActive, true), sql`${scheduledTransfers.nextRunAt} <= ${now}`));

  for (const sched of due) {
    try {
      await db.transaction(async (tx) => {
        await executeLedgerTx(tx, {
          txType: 'scheduled_transfer',
          initiatorUserId: sched.userId,
          coinId: sched.coinId,
          referenceType: 'scheduled_transfer',
          referenceId: String(sched.id),
          description: sched.note?.trim() || `Scheduled recurring transfer #${sched.id}`,
          postings: [
            {
              accountType: 'user_wallet',
              userId: sched.userId,
              coinId: sched.coinId,
              direction: 'debit',
              amountUnits: parseUnits(sched.amount),
              sourceLabel: 'scheduled_transfer_out',
            },
            {
              accountType: 'user_wallet',
              userId: sched.recipientUserId,
              coinId: sched.coinId,
              direction: 'credit',
              amountUnits: parseUnits(sched.amount),
              sourceLabel: 'scheduled_transfer_in',
            },
          ],
        });
        const nextDate = new Date(Date.now() + sched.intervalDays * 86400_000);
        await tx
          .update(scheduledTransfers)
          .set({ nextRunAt: nextDate })
          .where(eq(scheduledTransfers.id, sched.id));
      });
    } catch (err) {
      console.error(`Scheduled transfer #${sched.id} failed:`, err);
    }
  }
}

// 9. Direct Atomic OTC Swap Offer Settlement (0.3% platform fee)
export async function acceptOtcOfferInstant(params: {
  takerUserId: number;
  adId: number;
  amount: string | number;
}) {
  const amountUnits = parseUnits(params.amount);
  if (amountUnits <= 0n) throw new Error('OTC amount must be positive');

  const notificationsToSend: PendingWsNotification[] = [];

  const result = await db.transaction(async (tx) => {
    const [ad] = await tx.select().from(p2pAds).where(eq(p2pAds.id, params.adId));
    if (!ad || !ad.isActive || ad.adType !== 'otc') {
      throw new Error('OTC offer not available');
    }
    if (ad.userId === params.takerUserId) {
      throw new Error('Cannot accept your own OTC offer');
    }
    if (amountUnits < parseUnits(ad.minAmount) || amountUnits > parseUnits(ad.maxAmount)) {
      throw new Error(`Amount must be between ${ad.minAmount} and ${ad.maxAmount}`);
    }
    if (amountUnits > parseUnits(ad.availableAmount)) {
      throw new Error('Insufficient OTC offer liquidity');
    }

    const gcoCoin = await getGcoCoin(tx);
    const [coin] = await tx.select().from(coins).where(eq(coins.id, ad.coinId));
    if (!coin || coin.isNative) throw new Error('OTC token pair must be non-native token vs GCO');

    const buyerId = ad.side === 'sell' ? params.takerUserId : ad.userId;
    const sellerId = ad.side === 'sell' ? ad.userId : params.takerUserId;
    const totalGcoUnits = mulUnits(amountUnits, parseUnits(ad.priceUsd));
    const otcFeeGcoUnits = pctOf(totalGcoUnits, '0.3000'); // 0.3% platform fee
    const sellerProceedsGco = totalGcoUnits - otcFeeGcoUnits;

    const gcoTreasuries = await getCoinTreasuries(tx, gcoCoin.id);
    if (!gcoTreasuries.platformEarnings) throw new Error('Platform earnings treasury missing');

    const tradeRef = generateRef('OTC');
    const postings: Array<Parameters<typeof executeLedgerTx>[1]['postings'][number]> = [
      {
        accountType: 'user_wallet',
        userId: buyerId,
        coinId: gcoCoin.id,
        direction: 'debit',
        amountUnits: totalGcoUnits,
        sourceLabel: `otc_pay_gco:${tradeRef}`,
      },
      {
        accountType: 'user_wallet',
        userId: sellerId,
        coinId: gcoCoin.id,
        direction: 'credit',
        amountUnits: sellerProceedsGco,
        sourceLabel: `otc_proceeds_gco:${tradeRef}`,
      },
      {
        accountType: 'user_wallet',
        userId: sellerId,
        coinId: coin.id,
        direction: 'debit',
        amountUnits,
        sourceLabel: `otc_deliver_coin:${tradeRef}`,
        costBasisDeltaUnits: -totalGcoUnits,
      },
      {
        accountType: 'user_wallet',
        userId: buyerId,
        coinId: coin.id,
        direction: 'credit',
        amountUnits,
        sourceLabel: `otc_receive_coin:${tradeRef}`,
        costBasisDeltaUnits: totalGcoUnits,
      },
    ];

    if (otcFeeGcoUnits > 0n) {
      postings.push({
        accountType: 'treasury',
        treasuryId: gcoTreasuries.platformEarnings.id,
        coinId: gcoCoin.id,
        direction: 'credit',
        amountUnits: otcFeeGcoUnits,
        sourceLabel: `otc_platform_fee:${tradeRef}`,
      });
    }

    await executeLedgerTx(tx, {
      txType: 'otc_settlement',
      initiatorUserId: params.takerUserId,
      coinId: coin.id,
      referenceType: 'otc_offer',
      referenceId: String(ad.id),
      description: `OTC Block Trade ${tradeRef}: ${formatUnits(amountUnits, 4)} ${coin.symbol} @ ${ad.priceUsd} GCO`,
      feeTotalGco: otcFeeGcoUnits,
      platformShareGco: otcFeeGcoUnits,
      creatorShareGco: 0n,
      postings,
    });

    const rem = parseUnits(ad.availableAmount) - amountUnits;
    await tx
      .update(p2pAds)
      .set({
        availableAmount: formatUnits(rem),
        isActive: rem > 0n,
      })
      .where(eq(p2pAds.id, ad.id));

    const [{ id: createdTradeId }] = await tx
      .insert(p2pTrades)
      .values({
        tradeRef,
        adId: ad.id,
        buyerId,
        sellerId,
        coinId: coin.id,
        amount: formatUnits(amountUnits),
        priceUsd: ad.priceUsd,
        totalUsd: formatUnits(totalGcoUnits),
        paymentMethod: 'GCO_INSTANT',
        escrowAmount: formatUnits(amountUnits),
        status: 'released',
      })
      .$returningId();
    const [createdTrade] = await tx.select().from(p2pTrades).where(eq(p2pTrades.id, createdTradeId));

    notificationsToSend.push({
      userId: ad.userId,
      targetRole: 'user',
      category: 'trade',
      title: `تم تنفيذ صفقة OTC (${tradeRef})`,
      body: `تمت تسوية ${formatUnits(amountUnits, 4)} ${coin.symbol} مقابل ${formatUnits(totalGcoUnits, 2)} GCO.`,
    });

    return createdTrade;
  });

  await recordAndDispatchNotifications(notificationsToSend);
  emitToUser(result.buyerId, 'wallet:updated', { otcRef: result.tradeRef });
  emitToUser(result.sellerId, 'wallet:updated', { otcRef: result.tradeRef });
  return result;
}
