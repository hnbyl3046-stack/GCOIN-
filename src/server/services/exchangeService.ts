import { and, asc, desc, eq, gte, inArray, lte, ne } from 'drizzle-orm';
import { db, type DbOrTx } from '../../db/index.ts';
import {
  coins,
  exchangeOrders,
  liquidityPools,
  trades,
  treasuries,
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
import { divUnits, formatUnits, mulUnits, parseUnits, pctOf } from '../math.ts';
import { broadcastEvent, emitToUser } from '../realtime.ts';
import { evaluatePriceAlertsForCoin } from './priceAlertHelper.ts';

export interface PlaceOrderInput {
  userId: number;
  baseCoinId: number;
  side: 'buy' | 'sell';
  orderType: 'market' | 'limit' | 'stop_loss' | 'take_profit' | 'oco';
  price?: string | number;
  stopPrice?: string | number;
  takeProfitPrice?: string | number;
  quantity: string | number;
}

export async function placeExchangeOrder(input: PlaceOrderInput) {
  const quantityUnits = parseUnits(input.quantity);
  if (quantityUnits <= 0n) throw new Error('Order quantity must be positive');

  const pendingNotifications: PendingWsNotification[] = [];
  const affectedUsers = new Set<number>([input.userId]);
  const executedTrades: Array<typeof trades.$inferSelect> = [];

  const result = await db.transaction(async (tx) => {
    const gcoCoin = await getGcoCoin(tx);
    const [baseCoin] = await tx.select().from(coins).where(eq(coins.id, input.baseCoinId));
    if (!baseCoin || baseCoin.isNative) {
      throw new Error('Select a valid tradeable token paired with GCO');
    }
    if (baseCoin.tradingSuspended) {
      throw new Error(`Trading for ${baseCoin.symbol} is currently suspended by administration`);
    }

    const settings = await getPlatformSettingsRow(tx);
    const feePct = settings.tradingFeePct;

    let priceUnits = parseUnits(input.price ?? baseCoin.priceGco);
    if (input.orderType === 'market') {
      // Find best opposite limit price, or fallback to current coin price
      const oppSide = input.side === 'buy' ? 'sell' : 'buy';
      const oppBest = await tx
        .select()
        .from(exchangeOrders)
        .where(
          and(
            eq(exchangeOrders.baseCoinId, baseCoin.id),
            eq(exchangeOrders.side, oppSide),
            inArray(exchangeOrders.status, ['open', 'partial'])
          )
        )
        .orderBy(
          oppSide === 'sell' ? asc(exchangeOrders.price) : desc(exchangeOrders.price),
          asc(exchangeOrders.createdAt)
        )
        .limit(1);

      priceUnits = oppBest.length > 0 ? parseUnits(oppBest[0].price) : parseUnits(baseCoin.priceGco);
      // For market buy, add 10% slippage buffer when reserving GCO (refunded if unused)
      if (input.side === 'buy') {
        priceUnits = mulUnits(priceUnits, parseUnits('1.1'));
      }
    }

    if (priceUnits <= 0n) throw new Error('Order price must be positive');

    const isConditional =
      input.orderType === 'stop_loss' ||
      input.orderType === 'take_profit' ||
      input.orderType === 'oco';

    // Reserve required funds upfront via Ledger!
    let reservedUnits = 0n;
    const reserveCoinId = input.side === 'buy' ? gcoCoin.id : baseCoin.id;

    if (input.side === 'buy') {
      const grossGco = mulUnits(quantityUnits, priceUnits);
      const maxFeeGco = pctOf(grossGco, feePct);
      reservedUnits = grossGco + maxFeeGco;
    } else {
      reservedUnits = quantityUnits;
    }

    const orderRef = generateRef('ORD');
    const [{ id: orderId }] = await tx
      .insert(exchangeOrders)
      .values({
        orderRef,
        userId: input.userId,
        baseCoinId: baseCoin.id,
        quoteCoinId: gcoCoin.id,
        side: input.side,
        orderType: input.orderType,
        price: formatUnits(priceUnits),
        stopPrice: input.stopPrice ? formatUnits(parseUnits(input.stopPrice)) : null,
        takeProfitPrice: input.takeProfitPrice ? formatUnits(parseUnits(input.takeProfitPrice)) : null,
        quantity: formatUnits(quantityUnits),
        filledQuantity: '0.00000000',
        remainingQuantity: formatUnits(quantityUnits),
        reservedAmount: formatUnits(reservedUnits),
        status: isConditional ? 'pending_trigger' : 'open',
      })
      .$returningId();
    const [order] = await tx.select().from(exchangeOrders).where(eq(exchangeOrders.id, orderId));

    await executeLedgerTx(tx, {
      txType: 'order_reserve',
      initiatorUserId: input.userId,
      coinId: reserveCoinId,
      referenceType: 'exchange_order',
      referenceId: String(order.id),
      description: `Reserve ${formatUnits(reservedUnits)} ${input.side === 'buy' ? 'GCO' : baseCoin.symbol} for ${input.side.toUpperCase()} ${orderRef}`,
      postings: [
        {
          accountType: 'user_wallet',
          userId: input.userId,
          coinId: reserveCoinId,
          bucket: 'available',
          direction: 'debit',
          amountUnits: reservedUnits,
          sourceLabel: 'order_reserve',
        },
        {
          accountType: 'user_wallet',
          userId: input.userId,
          coinId: reserveCoinId,
          bucket: 'reserved',
          direction: 'credit',
          amountUnits: reservedUnits,
          sourceLabel: 'order_reserve',
        },
      ],
    });

    if (!isConditional) {
      await matchOrderAgainstBook(
        tx,
        order,
        baseCoin,
        gcoCoin,
        feePct,
        pendingNotifications,
        affectedUsers,
        executedTrades
      );
    }

    // Return refreshed order
    const [finalOrder] = await tx
      .select()
      .from(exchangeOrders)
      .where(eq(exchangeOrders.id, order.id));
    return { order: finalOrder, trades: executedTrades };
  });

  await recordAndDispatchNotifications(pendingNotifications);
  for (const uid of affectedUsers) {
    emitToUser(uid, 'wallet:updated', { baseCoinId: input.baseCoinId });
  }
  if (executedTrades.length > 0) {
    broadcastEvent('market:trade', {
      baseCoinId: input.baseCoinId,
      trades: executedTrades,
    });
    const lastPrice = executedTrades[executedTrades.length - 1].price;
    await evaluatePriceAlertsForCoin(input.baseCoinId, lastPrice);
  }
  broadcastEvent('market:orderbook', { baseCoinId: input.baseCoinId });

  return result;
}

async function matchOrderAgainstBook(
  tx: DbOrTx,
  incomingInit: typeof exchangeOrders.$inferSelect,
  baseCoin: typeof coins.$inferSelect,
  gcoCoin: typeof coins.$inferSelect,
  feePct: string,
  pendingNotifications: PendingWsNotification[],
  affectedUsers: Set<number>,
  executedTrades: Array<typeof trades.$inferSelect>
) {
  let incoming = incomingInit;
  let remainingUnits = parseUnits(incoming.remainingQuantity);
  let filledUnits = parseUnits(incoming.filledQuantity);
  let reservedRemaining = parseUnits(incoming.reservedAmount);
  const incomingLimitPrice = parseUnits(incoming.price);

  const oppSide = incoming.side === 'buy' ? 'sell' : 'buy';
  const restingOrders = await tx
    .select()
    .from(exchangeOrders)
    .where(
      and(
        eq(exchangeOrders.baseCoinId, baseCoin.id),
        eq(exchangeOrders.side, oppSide),
        inArray(exchangeOrders.status, ['open', 'partial']),
        ne(exchangeOrders.userId, incoming.userId),
        incoming.orderType === 'market'
          ? undefined
          : incoming.side === 'buy'
            ? lte(exchangeOrders.price, incoming.price)
            : gte(exchangeOrders.price, incoming.price)
      )
    )
    .orderBy(
      oppSide === 'sell' ? asc(exchangeOrders.price) : desc(exchangeOrders.price),
      asc(exchangeOrders.createdAt)
    );

  let lastTradePriceUnits = parseUnits(baseCoin.priceGco);

  for (const maker of restingOrders) {
    if (remainingUnits <= 0n) break;
    const makerRemaining = parseUnits(maker.remainingQuantity);
    if (makerRemaining <= 0n) continue;

    const matchQty = remainingUnits < makerRemaining ? remainingUnits : makerRemaining;
    const matchPrice = parseUnits(maker.price); // Price-time priority: resting maker's price!
    if (incoming.orderType !== 'market') {
      if (incoming.side === 'buy' && matchPrice > incomingLimitPrice) break;
      if (incoming.side === 'sell' && matchPrice < incomingLimitPrice) break;
    }

    const totalGco = mulUnits(matchQty, matchPrice);
    if (totalGco <= 0n) continue;

    // Buyer pays fee in GCO, Seller pays fee deducted from GCO proceeds (or split evenly)
    const buyerFeeGco = pctOf(totalGco, feePct);
    const sellerFeeGco = pctOf(totalGco, feePct);
    const totalFeeGco = buyerFeeGco + sellerFeeGco;

    const buyerId = incoming.side === 'buy' ? incoming.userId : maker.userId;
    const sellerId = incoming.side === 'sell' ? incoming.userId : maker.userId;
    const buyOrderId = incoming.side === 'buy' ? incoming.id : maker.id;
    const sellOrderId = incoming.side === 'sell' ? incoming.id : maker.id;

    affectedUsers.add(buyerId);
    affectedUsers.add(sellerId);

    const feeSplit = await buildFeeSplitPostings(
      tx,
      baseCoin.id,
      gcoCoin.id,
      totalFeeGco,
      `exchange_trade:${baseCoin.symbol}/GCO`
    );
    pendingNotifications.push(...feeSplit.pendingNotifications);

    const sellerProceedsGco = totalGco - sellerFeeGco;

    const ledgerRes = await executeLedgerTx(tx, {
      txType: 'trade_match',
      initiatorUserId: incoming.userId,
      coinId: baseCoin.id,
      referenceType: 'trade',
      referenceId: `${buyOrderId}-${sellOrderId}`,
      description: `Matched ${formatUnits(matchQty)} ${baseCoin.symbol} @ ${formatUnits(matchPrice)} GCO`,
      feeTotalGco: totalFeeGco,
      platformShareGco: feeSplit.platformShareGco,
      creatorShareGco: feeSplit.creatorShareGco,
      postings: [
        // 1. Debit buyer's reserved GCO (totalGco + buyerFeeGco)
        {
          accountType: 'user_wallet',
          userId: buyerId,
          coinId: gcoCoin.id,
          bucket: 'reserved',
          direction: 'debit',
          amountUnits: totalGco + buyerFeeGco,
          sourceLabel: 'trade_settlement_gco',
        },
        // 2. Credit seller's available GCO (totalGco - sellerFeeGco)
        {
          accountType: 'user_wallet',
          userId: sellerId,
          coinId: gcoCoin.id,
          bucket: 'available',
          direction: 'credit',
          amountUnits: sellerProceedsGco,
          sourceLabel: 'trade_proceeds_gco',
        },
        // 3. Distribute fees to Platform & Creator Earnings treasuries
        ...feeSplit.postings,
        // 4. Debit seller's reserved base coin
        {
          accountType: 'user_wallet',
          userId: sellerId,
          coinId: baseCoin.id,
          bucket: 'reserved',
          direction: 'debit',
          amountUnits: matchQty,
          sourceLabel: 'trade_settlement_base',
          costBasisDeltaUnits: -totalGco,
        },
        // 5. Credit buyer's available base coin
        {
          accountType: 'user_wallet',
          userId: buyerId,
          coinId: baseCoin.id,
          bucket: 'available',
          direction: 'credit',
          amountUnits: matchQty,
          sourceLabel: 'trade_received_base',
          costBasisDeltaUnits: totalGco + buyerFeeGco,
        },
      ],
    });

    const [{ id: tradeId }] = await tx
      .insert(trades)
      .values({
        tradeRef: generateRef('TRD'),
        baseCoinId: baseCoin.id,
        quoteCoinId: gcoCoin.id,
        buyOrderId,
        sellOrderId,
        buyerId,
        sellerId,
        price: formatUnits(matchPrice),
        quantity: formatUnits(matchQty),
        totalGco: formatUnits(totalGco),
        feeGco: formatUnits(totalFeeGco),
        ledgerTxId: ledgerRes.transaction.id,
      })
      .$returningId();
    const [createdTrade] = await tx.select().from(trades).where(eq(trades.id, tradeId));

    executedTrades.push(createdTrade);
    lastTradePriceUnits = matchPrice;

    // Update maker order
    const newMakerFilled = parseUnits(maker.filledQuantity) + matchQty;
    const newMakerRem = makerRemaining - matchQty;
    const makerSpentReserved =
      maker.side === 'buy' ? totalGco + buyerFeeGco : matchQty;
    const newMakerReserved = parseUnits(maker.reservedAmount) - makerSpentReserved;

    await tx
      .update(exchangeOrders)
      .set({
        filledQuantity: formatUnits(newMakerFilled),
        remainingQuantity: formatUnits(newMakerRem),
        reservedAmount: formatUnits(newMakerReserved > 0n ? newMakerReserved : 0n),
        status: newMakerRem === 0n ? 'filled' : 'partial',
        updatedAt: new Date(),
      })
      .where(eq(exchangeOrders.id, maker.id));

    // Update incoming tracking
    remainingUnits -= matchQty;
    filledUnits += matchQty;
    const incomingSpentReserved =
      incoming.side === 'buy' ? totalGco + buyerFeeGco : matchQty;
    reservedRemaining -= incomingSpentReserved;
  }

  // If market order had unused reserved funds or unfilled remainder, cancel remainder & unreserve
  let finalStatus =
    remainingUnits === 0n ? 'filled' : filledUnits > 0n ? 'partial' : 'open';

  if (incoming.orderType === 'market' && remainingUnits > 0n) {
    // Market order fills what's available and refunds remaining reserved balance
    finalStatus = filledUnits > 0n ? 'filled' : 'cancelled';
  }

  if ((finalStatus === 'filled' || finalStatus === 'cancelled') && reservedRemaining > 0n) {
    const refundCoinId = incoming.side === 'buy' ? gcoCoin.id : baseCoin.id;
    await executeLedgerTx(tx, {
      txType: 'order_unreserve',
      initiatorUserId: incoming.userId,
      coinId: refundCoinId,
      referenceType: 'exchange_order',
      referenceId: String(incoming.id),
      description: `Release unused reserved balance for order ${incoming.orderRef}`,
      postings: [
        {
          accountType: 'user_wallet',
          userId: incoming.userId,
          coinId: refundCoinId,
          bucket: 'reserved',
          direction: 'debit',
          amountUnits: reservedRemaining,
          sourceLabel: 'order_unreserve',
        },
        {
          accountType: 'user_wallet',
          userId: incoming.userId,
          coinId: refundCoinId,
          bucket: 'available',
          direction: 'credit',
          amountUnits: reservedRemaining,
          sourceLabel: 'order_unreserve',
        },
      ],
    });
    reservedRemaining = 0n;
  }

  await tx
    .update(exchangeOrders)
    .set({
      filledQuantity: formatUnits(filledUnits),
      remainingQuantity: incoming.orderType === 'market' ? '0.00000000' : formatUnits(remainingUnits),
      reservedAmount: formatUnits(reservedRemaining > 0n ? reservedRemaining : 0n),
      status: finalStatus,
      updatedAt: new Date(),
    })
    .where(eq(exchangeOrders.id, incoming.id));

  if (executedTrades.length > 0) {
    await tx
      .update(coins)
      .set({ priceGco: formatUnits(lastTradePriceUnits) })
      .where(eq(coins.id, baseCoin.id));

    pendingNotifications.push({
      userId: incoming.userId,
      targetRole: 'user',
      category: 'trade',
      title: `تم تنفيذ صفقة ${baseCoin.symbol}/GCO`,
      body: `تم تنفيذ ${formatUnits(filledUnits, 4)} ${baseCoin.symbol} بسعر ${formatUnits(lastTradePriceUnits, 4)} GCO.`,
      metadata: { orderRef: incoming.orderRef, symbol: baseCoin.symbol },
    });

    // Check conditional triggers (Stop Loss / Take Profit / OCO)
    const triggered = await tx
      .select()
      .from(exchangeOrders)
      .where(
        and(
          eq(exchangeOrders.baseCoinId, baseCoin.id),
          eq(exchangeOrders.status, 'pending_trigger')
        )
      );

    for (const cond of triggered) {
      const stopP = cond.stopPrice ? parseUnits(cond.stopPrice) : null;
      const tpP = cond.takeProfitPrice ? parseUnits(cond.takeProfitPrice) : null;
      let shouldTrigger = false;

      if (cond.orderType === 'stop_loss' && stopP) {
        shouldTrigger =
          cond.side === 'sell' ? lastTradePriceUnits <= stopP : lastTradePriceUnits >= stopP;
      } else if (cond.orderType === 'take_profit' && tpP) {
        shouldTrigger =
          cond.side === 'sell' ? lastTradePriceUnits >= tpP : lastTradePriceUnits <= tpP;
      } else if (cond.orderType === 'oco') {
        if (stopP && (cond.side === 'sell' ? lastTradePriceUnits <= stopP : lastTradePriceUnits >= stopP)) {
          shouldTrigger = true;
        }
        if (tpP && (cond.side === 'sell' ? lastTradePriceUnits >= tpP : lastTradePriceUnits <= tpP)) {
          shouldTrigger = true;
        }
      }

      if (shouldTrigger) {
        await tx
          .update(exchangeOrders)
          .set({ status: 'open', orderType: 'limit', price: formatUnits(lastTradePriceUnits), updatedAt: new Date() })
          .where(eq(exchangeOrders.id, cond.id));
        const [reloaded] = await tx.select().from(exchangeOrders).where(eq(exchangeOrders.id, cond.id));
        await matchOrderAgainstBook(
          tx,
          reloaded,
          baseCoin,
          gcoCoin,
          feePct,
          pendingNotifications,
          affectedUsers,
          executedTrades
        );
      }
    }
  }
}

export async function cancelExchangeOrder(userId: number, orderId: number, isAdmin = false) {
  const result = await db.transaction(async (tx) => {
    const [order] = await tx.select().from(exchangeOrders).where(eq(exchangeOrders.id, orderId));
    if (!order) throw new Error('Order not found');
    if (!isAdmin && order.userId !== userId) throw new Error('Forbidden');
    if (order.status !== 'open' && order.status !== 'partial' && order.status !== 'pending_trigger') {
      throw new Error('Only active orders can be cancelled');
    }

    const reservedUnits = parseUnits(order.reservedAmount);
    const refundCoinId = order.side === 'buy' ? order.quoteCoinId : order.baseCoinId;

    if (reservedUnits > 0n) {
      await executeLedgerTx(tx, {
        txType: 'order_cancel',
        initiatorUserId: userId,
        coinId: refundCoinId,
        referenceType: 'exchange_order',
        referenceId: String(order.id),
        description: `Cancel order ${order.orderRef} and release reserved balance`,
        postings: [
          {
            accountType: 'user_wallet',
            userId: order.userId,
            coinId: refundCoinId,
            bucket: 'reserved',
            direction: 'debit',
            amountUnits: reservedUnits,
            sourceLabel: 'order_cancel',
          },
          {
            accountType: 'user_wallet',
            userId: order.userId,
            coinId: refundCoinId,
            bucket: 'available',
            direction: 'credit',
            amountUnits: reservedUnits,
            sourceLabel: 'order_cancel',
          },
        ],
      });
    }

    await tx
      .update(exchangeOrders)
      .set({ status: 'cancelled', reservedAmount: '0.00000000', updatedAt: new Date() })
      .where(eq(exchangeOrders.id, order.id));
    const [updated] = await tx.select().from(exchangeOrders).where(eq(exchangeOrders.id, order.id));

    return updated;
  });

  emitToUser(result.userId, 'wallet:updated', { baseCoinId: result.baseCoinId });
  broadcastEvent('market:orderbook', { baseCoinId: result.baseCoinId });
  return result;
}

/**
 * Instant Convert via Liquidity Pool AMM (x * y = k) with real ledger & fee distribution
 */
export async function convertCoinsInstant(params: {
  userId: number;
  fromCoinId: number;
  toCoinId: number;
  amount: string | number;
}) {
  const amountInUnits = parseUnits(params.amount);
  if (amountInUnits <= 0n) throw new Error('Amount must be positive');
  if (params.fromCoinId === params.toCoinId) throw new Error('Source and target coins must differ');

  const pendingNotifications: PendingWsNotification[] = [];

  const result = await db.transaction(async (tx) => {
    const gcoCoin = await getGcoCoin(tx);
    const settings = await getPlatformSettingsRow(tx);
    const [fromCoin] = await tx.select().from(coins).where(eq(coins.id, params.fromCoinId));
    const [toCoin] = await tx.select().from(coins).where(eq(coins.id, params.toCoinId));
    if (!fromCoin || !toCoin) throw new Error('Invalid coins selected');

    // Support direct pair with GCO via Liquidity Pool AMM
    const targetToken = fromCoin.isNative ? toCoin : fromCoin;
    if (!fromCoin.isNative && !toCoin.isNative) {
      throw new Error('Convert supports GCO <-> Token pairs directly; route via GCO first');
    }
    if (targetToken.tradingSuspended) {
      throw new Error(`Trading for ${targetToken.symbol} is suspended`);
    }

    const [pool] = await tx
      .select()
      .from(liquidityPools)
      .where(eq(liquidityPools.coinId, targetToken.id));
    if (!pool || parseUnits(pool.reserveCoin) <= 0n || parseUnits(pool.reserveGco) <= 0n) {
      throw new Error(`No active liquidity pool for ${targetToken.symbol}/GCO. Add liquidity first.`);
    }

    const tokenTreasuries = await getCoinTreasuries(tx, targetToken.id);
    if (!tokenTreasuries.coinTreasury || !tokenTreasuries.liquidityReserve) {
      throw new Error('Coin liquidity treasuries missing');
    }

    const reserveCoinUnits = parseUnits(pool.reserveCoin);
    const reserveGcoUnits = parseUnits(pool.reserveGco);

    let amountOutUnits = 0n;
    let feeGcoUnits = 0n;
    let nextReserveCoin = reserveCoinUnits;
    let nextReserveGco = reserveGcoUnits;

    if (fromCoin.isNative) {
      // Buying Token with GCO
      feeGcoUnits = pctOf(amountInUnits, settings.tradingFeePct);
      const netInGco = amountInUnits - feeGcoUnits;
      // AMM constant product: dy = (y * dx) / (x + dx)
      amountOutUnits = (reserveCoinUnits * netInGco) / (reserveGcoUnits + netInGco);
      if (amountOutUnits <= 0n || amountOutUnits >= reserveCoinUnits) {
        throw new Error('Insufficient pool liquidity for this swap size');
      }
      nextReserveGco = reserveGcoUnits + netInGco;
      nextReserveCoin = reserveCoinUnits - amountOutUnits;

      const feeSplit = await buildFeeSplitPostings(
        tx,
        targetToken.id,
        gcoCoin.id,
        feeGcoUnits,
        `instant_convert:${fromCoin.symbol}->${toCoin.symbol}`
      );
      pendingNotifications.push(...feeSplit.pendingNotifications);

      await executeLedgerTx(tx, {
        txType: 'convert',
        initiatorUserId: params.userId,
        coinId: targetToken.id,
        description: `Convert ${formatUnits(amountInUnits)} GCO -> ${formatUnits(amountOutUnits)} ${targetToken.symbol}`,
        feeTotalGco: feeGcoUnits,
        platformShareGco: feeSplit.platformShareGco,
        creatorShareGco: feeSplit.creatorShareGco,
        postings: [
          {
            accountType: 'user_wallet',
            userId: params.userId,
            coinId: gcoCoin.id,
            direction: 'debit',
            amountUnits: amountInUnits,
            sourceLabel: 'convert_in_gco',
          },
          {
            accountType: 'treasury',
            treasuryId: tokenTreasuries.liquidityReserve.id,
            coinId: gcoCoin.id,
            direction: 'credit',
            amountUnits: netInGco,
            sourceLabel: 'amm_pool_gco_in',
          },
          ...feeSplit.postings,
          {
            accountType: 'treasury',
            treasuryId: tokenTreasuries.coinTreasury.id,
            bucket: 'reserved',
            coinId: targetToken.id,
            direction: 'debit',
            amountUnits: amountOutUnits,
            sourceLabel: 'amm_pool_coin_out',
          },
          {
            accountType: 'user_wallet',
            userId: params.userId,
            coinId: targetToken.id,
            direction: 'credit',
            amountUnits: amountOutUnits,
            sourceLabel: 'convert_out_coin',
            costBasisDeltaUnits: amountInUnits,
          },
        ],
      });
    } else {
      // Selling Token for GCO
      const grossOutGco = (reserveGcoUnits * amountInUnits) / (reserveCoinUnits + amountInUnits);
      feeGcoUnits = pctOf(grossOutGco, settings.tradingFeePct);
      amountOutUnits = grossOutGco - feeGcoUnits;
      if (amountOutUnits <= 0n || grossOutGco >= reserveGcoUnits) {
        throw new Error('Insufficient pool liquidity for this swap size');
      }
      nextReserveCoin = reserveCoinUnits + amountInUnits;
      nextReserveGco = reserveGcoUnits - grossOutGco;

      const feeSplit = await buildFeeSplitPostings(
        tx,
        targetToken.id,
        gcoCoin.id,
        feeGcoUnits,
        `instant_convert:${fromCoin.symbol}->${toCoin.symbol}`
      );
      pendingNotifications.push(...feeSplit.pendingNotifications);

      await executeLedgerTx(tx, {
        txType: 'convert',
        initiatorUserId: params.userId,
        coinId: targetToken.id,
        description: `Convert ${formatUnits(amountInUnits)} ${targetToken.symbol} -> ${formatUnits(amountOutUnits)} GCO`,
        feeTotalGco: feeGcoUnits,
        platformShareGco: feeSplit.platformShareGco,
        creatorShareGco: feeSplit.creatorShareGco,
        postings: [
          {
            accountType: 'user_wallet',
            userId: params.userId,
            coinId: targetToken.id,
            direction: 'debit',
            amountUnits: amountInUnits,
            sourceLabel: 'convert_in_coin',
            costBasisDeltaUnits: -grossOutGco,
          },
          {
            accountType: 'treasury',
            treasuryId: tokenTreasuries.coinTreasury.id,
            bucket: 'reserved',
            coinId: targetToken.id,
            direction: 'credit',
            amountUnits: amountInUnits,
            sourceLabel: 'amm_pool_coin_in',
          },
          {
            accountType: 'treasury',
            treasuryId: tokenTreasuries.liquidityReserve.id,
            coinId: gcoCoin.id,
            direction: 'debit',
            amountUnits: grossOutGco,
            sourceLabel: 'amm_pool_gco_out',
          },
          {
            accountType: 'user_wallet',
            userId: params.userId,
            coinId: gcoCoin.id,
            direction: 'credit',
            amountUnits: amountOutUnits,
            sourceLabel: 'convert_out_gco',
          },
          ...feeSplit.postings,
        ],
      });
    }

    const newPriceUnits = divUnits(nextReserveGco, nextReserveCoin);
    await tx
      .update(liquidityPools)
      .set({
        reserveCoin: formatUnits(nextReserveCoin),
        reserveGco: formatUnits(nextReserveGco),
        updatedAt: new Date(),
      })
      .where(eq(liquidityPools.id, pool.id));

    await tx
      .update(coins)
      .set({ priceGco: formatUnits(newPriceUnits) })
      .where(eq(coins.id, targetToken.id));

    return {
      targetCoinId: targetToken.id,
      fromSymbol: fromCoin.symbol,
      toSymbol: toCoin.symbol,
      amountIn: formatUnits(amountInUnits),
      amountOut: formatUnits(amountOutUnits),
      feeGco: formatUnits(feeGcoUnits),
      newPriceGco: formatUnits(newPriceUnits),
    };
  });

  await recordAndDispatchNotifications(pendingNotifications);
  emitToUser(params.userId, 'wallet:updated', { converted: true });
  await evaluatePriceAlertsForCoin(result.targetCoinId, result.newPriceGco);
  return result;
}
