import crypto from 'crypto';
import { eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  auditLogs,
  coins,
  icoCampaigns,
  liquidityPools,
  liquidityPositions,
  treasuries,
} from '../../db/schema.ts';
import {
  buildFeeSplitPostings,
  executeLedgerTx,
  generateRef,
  getGcoCoin,
  getPlatformSettingsRow,
  PendingWsNotification,
  recordAndDispatchNotifications,
} from '../ledger.ts';
import { divUnits, formatUnits, mulUnits, parseUnits, pctOf, sqrtBigInt } from '../math.ts';
import { emitToUser } from '../realtime.ts';

export interface CreateCoinInput {
  creatorUserId: number;
  symbol: string;
  name: string;
  description?: string;
  logoUrl?: string;
  totalSupply: string | number;
  burnedAmount?: string | number;
  telegramUrl?: string;
  twitterUrl?: string;
  websiteUrl?: string;
  socialLinks?: Record<string, string>;
  initialLiquidityGco?: string | number;
  initialLiquidityCoin?: string | number;
  icoOptions?: {
    enabled: boolean;
    title?: string;
    priceGco: string | number;
    targetSupply: string | number;
    minContributionGco?: string | number;
    maxContributionGco?: string | number;
    softCapGco: string | number;
    hardCapGco: string | number;
    durationDays?: number;
  };
  idempotencyKey?: string;
}

export async function createCoinWithEcosystem(input: CreateCoinInput) {
  const symbol = input.symbol.trim().toUpperCase();
  if (!/^[A-Z0-9]{2,12}$/.test(symbol)) {
    throw new Error('Coin symbol must be 2-12 alphanumeric characters');
  }
  if (symbol === 'GCO') {
    throw new Error('GCO is the native system currency and cannot be recreated');
  }

  const totalSupplyUnits = parseUnits(input.totalSupply);
  if (totalSupplyUnits <= 0n) {
    throw new Error('Total supply must be greater than zero');
  }

  const initLiqGcoUnits = parseUnits(input.initialLiquidityGco ?? 0);
  const initLiqCoinUnits = parseUnits(input.initialLiquidityCoin ?? 0);
  if ((initLiqGcoUnits > 0n && initLiqCoinUnits <= 0n) || (initLiqCoinUnits > 0n && initLiqGcoUnits <= 0n)) {
    throw new Error('Both initial GCO liquidity and initial coin liquidity must be positive');
  }

  const notificationsToSend: PendingWsNotification[] = [];

  const result = await db.transaction(async (tx) => {
    const existingSymbol = await tx.select().from(coins).where(eq(coins.symbol, symbol)).limit(1);
    if (existingSymbol.length > 0) {
      throw new Error(`Coin symbol ${symbol} already exists`);
    }

    const settings = await getPlatformSettingsRow(tx);
    const gcoCoin = await getGcoCoin(tx);
    const creationFeeUnits = parseUnits(settings.coinCreationFeeGco); // Default 5 GCO
    const creatorPct = settings.creatorAllocationPct; // Default 10%

    const creatorAllocUnits = pctOf(totalSupplyUnits, creatorPct);
    const treasuryReserveUnits = totalSupplyUnits - creatorAllocUnits;
    if (creatorAllocUnits <= 0n || treasuryReserveUnits < 0n) {
      throw new Error('Invalid supply or allocation percentage');
    }

    if (initLiqCoinUnits > creatorAllocUnits) {
      throw new Error('Initial coin liquidity cannot exceed creator 10% allocation');
    }

    const opRef = generateRef('COINOP');
    const internalCoinId = `GC-COIN-${symbol}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const fingerprintSecret = process.env.SESSION_SECRET || 'gcoin-internal-fingerprint-salt';
    const fingerprintHash = crypto
      .createHmac('sha256', fingerprintSecret)
      .update(`${internalCoinId}:${input.creatorUserId}:${opRef}:${formatUnits(totalSupplyUnits)}`)
      .digest('hex');

    // Initial price derived from initial liquidity if provided, else 1.00000000 GCO (or ICO price)
    let initialPriceUnits = parseUnits('1');
    if (initLiqGcoUnits > 0n && initLiqCoinUnits > 0n) {
      initialPriceUnits = divUnits(initLiqGcoUnits, initLiqCoinUnits);
    } else if (input.icoOptions?.enabled && parseUnits(input.icoOptions.priceGco) > 0n) {
      initialPriceUnits = parseUnits(input.icoOptions.priceGco);
    }

    const burnedUnits = parseUnits(input.burnedAmount ?? 0);
    if (burnedUnits < 0n || burnedUnits >= totalSupplyUnits) {
      throw new Error('Burned amount must be zero or less than total supply');
    }

    // 1. Insert the coin record
    const [{ id: coinId }] = await tx
      .insert(coins)
      .values({
        internalCoinId,
        symbol,
        name: input.name.trim(),
        description: input.description?.trim() ?? '',
        logoUrl: input.logoUrl?.trim() || null,
        creatorUserId: input.creatorUserId,
        totalSupply: formatUnits(totalSupplyUnits),
        circulatingSupply: formatUnits(creatorAllocUnits),
        burnedAmount: formatUnits(burnedUnits),
        creatorAllocationAmount: formatUnits(creatorAllocUnits),
        creatorAllocationDistributed: false,
        priceGco: formatUnits(initialPriceUnits),
        isNative: false,
        isFeatured: false,
        tradingSuspended: false,
        telegramUrl: input.telegramUrl?.trim() || null,
        twitterUrl: input.twitterUrl?.trim() || null,
        websiteUrl: input.websiteUrl?.trim() || null,
        socialLinksJson: input.socialLinks ? JSON.stringify(input.socialLinks) : null,
        initialLiquidityGco: formatUnits(initLiqGcoUnits),
        initialLiquidityCoin: formatUnits(initLiqCoinUnits),
        fingerprintHash,
      })
      .$returningId();
    const [coin] = await tx.select().from(coins).where(eq(coins.id, coinId));

    // 2. Automatically create the 4 mandatory treasuries for this coin
    const [{ id: coinTrId }] = await tx
      .insert(treasuries)
      .values({
        treasuryCode: `TR-${symbol}-MAIN`,
        name: `${symbol} – Treasury`,
        treasuryType: 'coin_treasury',
        coinId: coin.id,
        balanceCoinId: coin.id,
        ownerUserId: input.creatorUserId,
      })
      .$returningId();
    const [coinTreasury] = await tx.select().from(treasuries).where(eq(treasuries.id, coinTrId));

    const [{ id: creatorTrId }] = await tx
      .insert(treasuries)
      .values({
        treasuryCode: `TR-${symbol}-CREATOR`,
        name: `${symbol} – Creator Earnings`,
        treasuryType: 'creator_earnings',
        coinId: coin.id,
        balanceCoinId: gcoCoin.id,
        ownerUserId: input.creatorUserId,
      })
      .$returningId();
    const [creatorEarningsTreasury] = await tx.select().from(treasuries).where(eq(treasuries.id, creatorTrId));

    const [{ id: platformTrId }] = await tx
      .insert(treasuries)
      .values({
        treasuryCode: `TR-${symbol}-PLATFORM`,
        name: `${symbol} – Platform Earnings`,
        treasuryType: 'platform_earnings',
        coinId: coin.id,
        balanceCoinId: gcoCoin.id,
        ownerUserId: null,
      })
      .$returningId();
    const [platformEarningsTreasury] = await tx.select().from(treasuries).where(eq(treasuries.id, platformTrId));

    const [{ id: liqTrId }] = await tx
      .insert(treasuries)
      .values({
        treasuryCode: `TR-${symbol}-LIQ`,
        name: `${symbol} – Liquidity Reserve`,
        treasuryType: 'liquidity_reserve',
        coinId: coin.id,
        balanceCoinId: gcoCoin.id,
        ownerUserId: null,
      })
      .$returningId();
    const [liquidityReserveTreasury] = await tx.select().from(treasuries).where(eq(treasuries.id, liqTrId));

    // 3. Charge creation fee (5 GCO) from creator -> GCO Platform Earnings
    const gcoPlatformSplit = await buildFeeSplitPostings(
      tx,
      gcoCoin.id,
      gcoCoin.id,
      creationFeeUnits,
      `coin_creation_fee:${symbol}`
    );

    const feeTx = await executeLedgerTx(tx, {
      txType: 'coin_creation',
      initiatorUserId: input.creatorUserId,
      coinId: coin.id,
      idempotencyKey: input.idempotencyKey ? `${input.idempotencyKey}:fee` : undefined,
      referenceType: 'coin',
      referenceId: String(coin.id),
      description: `Coin creation fee for ${symbol} (${input.name})`,
      feeTotalGco: creationFeeUnits,
      platformShareGco: gcoPlatformSplit.platformShareGco,
      creatorShareGco: 0n,
      postings: [
        {
          accountType: 'user_wallet',
          userId: input.creatorUserId,
          coinId: gcoCoin.id,
          direction: 'debit',
          amountUnits: creationFeeUnits,
          sourceLabel: 'coin_creation_fee',
        },
        ...gcoPlatformSplit.postings,
      ],
    });
    notificationsToSend.push(...gcoPlatformSplit.pendingNotifications);

    // 4. Execute One-Time 10% Creator Allocation + 90% Coin Treasury Issuance via Ledger
    const allocTx = await executeLedgerTx(tx, {
      txType: 'creator_allocation_10pct',
      initiatorUserId: input.creatorUserId,
      coinId: coin.id,
      idempotencyKey: input.idempotencyKey ? `${input.idempotencyKey}:alloc` : `ALLOC10:${coin.id}`,
      referenceType: 'coin',
      referenceId: String(coin.id),
      description: `Automatic 10% creator allocation (${formatUnits(creatorAllocUnits)} ${symbol}) & 90% treasury reserve (${formatUnits(treasuryReserveUnits)} ${symbol})`,
      postings: [
        {
          accountType: 'system_issuance',
          coinId: coin.id,
          direction: 'debit',
          amountUnits: totalSupplyUnits,
          sourceLabel: `issuance_${symbol}`,
        },
        {
          accountType: 'user_wallet',
          userId: input.creatorUserId,
          coinId: coin.id,
          direction: 'credit',
          amountUnits: creatorAllocUnits,
          sourceLabel: 'creator_allocation_10pct',
        },
        {
          accountType: 'treasury',
          treasuryId: coinTreasury.id,
          coinId: coin.id,
          direction: 'credit',
          amountUnits: treasuryReserveUnits,
          sourceLabel: 'coin_treasury_90pct',
        },
      ],
    });

    // Mark allocation immutable
    await tx
      .update(coins)
      .set({
        creatorAllocationDistributed: true,
        creatorAllocationTxId: allocTx.transaction.txRef,
        creatorAllocatedAt: new Date(),
      })
      .where(eq(coins.id, coin.id));

    // 5. Optional Initial Liquidity Pool setup
    let pool = null;
    if (initLiqGcoUnits > 0n && initLiqCoinUnits > 0n) {
      const lpShares = sqrtBigInt(mulUnits(initLiqGcoUnits, initLiqCoinUnits));
      const [{ id: createdPoolId }] = await tx
        .insert(liquidityPools)
        .values({
          coinId: coin.id,
          quoteCoinId: gcoCoin.id,
          reserveCoin: formatUnits(initLiqCoinUnits),
          reserveGco: formatUnits(initLiqGcoUnits),
          totalLpShares: formatUnits(lpShares),
        })
        .$returningId();
      const [createdPool] = await tx.select().from(liquidityPools).where(eq(liquidityPools.id, createdPoolId));
      pool = createdPool;

      await tx.insert(liquidityPositions).values({
        poolId: createdPool.id,
        userId: input.creatorUserId,
        lpShares: formatUnits(lpShares),
        depositedCoin: formatUnits(initLiqCoinUnits),
        depositedGco: formatUnits(initLiqGcoUnits),
      });

      await executeLedgerTx(tx, {
        txType: 'liquidity_add',
        initiatorUserId: input.creatorUserId,
        coinId: coin.id,
        referenceType: 'liquidity_pool',
        referenceId: String(createdPool.id),
        description: `Initial liquidity pool funding for ${symbol}/GCO`,
        postings: [
          {
            accountType: 'user_wallet',
            userId: input.creatorUserId,
            coinId: gcoCoin.id,
            direction: 'debit',
            amountUnits: initLiqGcoUnits,
            sourceLabel: 'initial_liquidity_gco',
          },
          {
            accountType: 'treasury',
            treasuryId: liquidityReserveTreasury.id,
            coinId: gcoCoin.id,
            direction: 'credit',
            amountUnits: initLiqGcoUnits,
            sourceLabel: 'initial_liquidity_gco',
          },
          {
            accountType: 'user_wallet',
            userId: input.creatorUserId,
            coinId: coin.id,
            direction: 'debit',
            amountUnits: initLiqCoinUnits,
            sourceLabel: 'initial_liquidity_coin',
          },
          {
            accountType: 'treasury',
            treasuryId: coinTreasury.id,
            bucket: 'reserved',
            coinId: coin.id,
            direction: 'credit',
            amountUnits: initLiqCoinUnits,
            sourceLabel: 'initial_liquidity_coin_pool',
          },
        ],
      });
    } else {
      // Create empty pool ready for liquidity providers
      const [{ id: createdPoolId }] = await tx
        .insert(liquidityPools)
        .values({
          coinId: coin.id,
          quoteCoinId: gcoCoin.id,
          reserveCoin: '0.00000000',
          reserveGco: '0.00000000',
          totalLpShares: '0.00000000',
        })
        .$returningId();
      const [createdPool] = await tx.select().from(liquidityPools).where(eq(liquidityPools.id, createdPoolId));
      pool = createdPool;
    }

    // 6. Optional ICO Campaign
    let ico = null;
    if (input.icoOptions?.enabled) {
      const targetSupplyUnits = parseUnits(input.icoOptions.targetSupply);
      if (targetSupplyUnits <= 0n || targetSupplyUnits > treasuryReserveUnits) {
        throw new Error('ICO target supply must be positive and within coin treasury balance');
      }
      const endsAt = new Date(
        Date.now() + Math.max(1, Number(input.icoOptions.durationDays ?? 14)) * 86400_000
      );
      const [{ id: createdIcoId }] = await tx
        .insert(icoCampaigns)
        .values({
          coinId: coin.id,
          creatorUserId: input.creatorUserId,
          title: input.icoOptions.title?.trim() || `${coin.name} (${symbol}) Launchpad ICO`,
          description: coin.description,
          priceGco: formatUnits(parseUnits(input.icoOptions.priceGco)),
          targetSupply: formatUnits(targetSupplyUnits),
          minContributionGco: formatUnits(parseUnits(input.icoOptions.minContributionGco ?? 1)),
          maxContributionGco: formatUnits(parseUnits(input.icoOptions.maxContributionGco ?? 10000)),
          softCapGco: formatUnits(parseUnits(input.icoOptions.softCapGco)),
          hardCapGco: formatUnits(parseUnits(input.icoOptions.hardCapGco)),
          endsAt,
        })
        .$returningId();
      const [createdIco] = await tx.select().from(icoCampaigns).where(eq(icoCampaigns.id, createdIcoId));
      ico = createdIco;
    }

    // 7. Audit Log
    await tx.insert(auditLogs).values({
      actorUserId: input.creatorUserId,
      action: 'COIN_CREATED_WITH_ECOSYSTEM',
      targetType: 'coin',
      targetId: String(coin.id),
      detailsJson: JSON.stringify({
        symbol,
        internalCoinId,
        totalSupply: formatUnits(totalSupplyUnits),
        creatorAllocation10Pct: formatUnits(creatorAllocUnits),
        allocTxRef: allocTx.transaction.txRef,
        feeTxRef: feeTx.transaction.txRef,
        treasuries: [
          coinTreasury.treasuryCode,
          creatorEarningsTreasury.treasuryCode,
          platformEarningsTreasury.treasuryCode,
          liquidityReserveTreasury.treasuryCode,
        ],
      }),
    });

    notificationsToSend.push({
      userId: input.creatorUserId,
      targetRole: 'user',
      category: 'coin_created',
      title: `تم إنشاء عملة ${symbol} وتخصيص 10% لك بنجاح`,
      body: `تم إنشاء ${coin.name} (${symbol}) بإجمالي معروض ${formatUnits(totalSupplyUnits, 2)}. تم إضافة ${formatUnits(creatorAllocUnits, 4)} ${symbol} (10%) إلى محفظتك. رسوم الإنشاء: ${formatUnits(creationFeeUnits, 2)} GCO. رقم العملية: ${allocTx.transaction.txRef}`,
      metadata: {
        coinId: coin.id,
        symbol,
        name: coin.name,
        totalSupply: formatUnits(totalSupplyUnits),
        creatorAllocation10Pct: formatUnits(creatorAllocUnits),
        creationFeeGco: formatUnits(creationFeeUnits),
        txRef: allocTx.transaction.txRef,
      },
    });

    return {
      coin,
      treasuries: {
        coinTreasury,
        creatorEarningsTreasury,
        platformEarningsTreasury,
        liquidityReserveTreasury,
      },
      pool,
      ico,
      allocationTxRef: allocTx.transaction.txRef,
      feeTxRef: feeTx.transaction.txRef,
    };
  });

  // Post-commit WebSocket notifications & wallet refresh
  await recordAndDispatchNotifications(notificationsToSend);
  emitToUser(input.creatorUserId, 'wallet:updated', { coinSymbol: symbol });

  return result;
}
