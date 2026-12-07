import { Router } from 'express';
import { and, asc, desc, eq, inArray, or } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  coins,
  exchangeOrders,
  icoCampaigns,
  icoContributions,
  liquidityPools,
  liquidityPositions,
  p2pAds,
  p2pMessages,
  p2pTrades,
  trades,
  userWatchlists,
  users,
} from '../../db/schema.ts';
import { AuthedRequest, requireAuth } from '../auth.ts';
import { buildCoinCandles, buildCoinSparkline } from '../chartHelper.ts';
import { formatUnits, parseUnits } from '../math.ts';
import { emitToUser } from '../realtime.ts';
import {
  acceptOtcOfferInstant,
  addLiquidityToPool,
  cancelP2pTrade,
  finalizeIcoCampaign,
  initiateP2pTrade,
  releaseP2pEscrow,
  removeLiquidityFromPool,
  subscribeToIco,
} from '../services/ecosystemService.ts';
import {
  cancelExchangeOrder,
  convertCoinsInstant,
  placeExchangeOrder,
} from '../services/exchangeService.ts';

export const marketRouter = Router();
marketRouter.use(requireAuth);

// Exchange Pro Order Book, Trades, User Orders & Real/Deterministic OHLCV Candles
marketRouter.get('/exchange/:coinId', async (req: AuthedRequest, res) => {
  try {
    const coinId = Number(req.params.coinId);
    const timeframe = String(req.query.timeframe || '1h');

    const [coin] = await db.select().from(coins).where(eq(coins.id, coinId));
    if (!coin) return res.status(404).json({ error: 'العملة غير موجودة' });

    const openOrders = await db
      .select()
      .from(exchangeOrders)
      .where(
        and(
          eq(exchangeOrders.baseCoinId, coinId),
          inArray(exchangeOrders.status, ['open', 'partial'])
        )
      )
      .orderBy(asc(exchangeOrders.price));

    const bidsMap = new Map<string, bigint>();
    const asksMap = new Map<string, bigint>();

    for (const o of openOrders) {
      const rem = parseUnits(o.remainingQuantity);
      if (o.side === 'buy') {
        bidsMap.set(o.price, (bidsMap.get(o.price) ?? 0n) + rem);
      } else {
        asksMap.set(o.price, (asksMap.get(o.price) ?? 0n) + rem);
      }
    }

    const bids = Array.from(bidsMap.entries())
      .map(([price, qty]) => ({ price, quantity: formatUnits(qty) }))
      .sort((a, b) => Number(b.price) - Number(a.price))
      .slice(0, 15);

    const asks = Array.from(asksMap.entries())
      .map(([price, qty]) => ({ price, quantity: formatUnits(qty) }))
      .sort((a, b) => Number(a.price) - Number(b.price))
      .slice(0, 15);

    const recentTrades = await db
      .select()
      .from(trades)
      .where(eq(trades.baseCoinId, coinId))
      .orderBy(desc(trades.createdAt))
      .limit(100);

    const userOrders = await db
      .select()
      .from(exchangeOrders)
      .where(
        and(
          eq(exchangeOrders.baseCoinId, coinId),
          eq(exchangeOrders.userId, req.authUser!.id)
        )
      )
      .orderBy(desc(exchangeOrders.createdAt))
      .limit(30);

    const { candles, hasRealTrades } = buildCoinCandles(coin, recentTrades, timeframe);

    res.json({
      coin,
      bids,
      asks,
      recentTrades: recentTrades.slice(0, 30),
      userOrders,
      candles,
      hasRealTrades,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'تعذر تحميل بيانات السوق' });
  }
});

marketRouter.post('/exchange/orders', async (req: AuthedRequest, res) => {
  try {
    const result = await placeExchangeOrder({
      userId: req.authUser!.id,
      baseCoinId: Number(req.body?.baseCoinId),
      side: req.body?.side,
      orderType: req.body?.orderType,
      price: req.body?.price,
      stopPrice: req.body?.stopPrice,
      takeProfitPrice: req.body?.takeProfitPrice,
      quantity: req.body?.quantity,
    });
    res.status(201).json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'فشل إرسال أمر التداول' });
  }
});

marketRouter.delete('/exchange/orders/:id', async (req: AuthedRequest, res) => {
  try {
    const cancelled = await cancelExchangeOrder(req.authUser!.id, Number(req.params.id));
    res.json({ order: cancelled });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'فشل إلغاء الأمر' });
  }
});

marketRouter.patch('/exchange/orders/:id', async (req: AuthedRequest, res) => {
  try {
    const oldOrder = await cancelExchangeOrder(req.authUser!.id, Number(req.params.id));
    const replaced = await placeExchangeOrder({
      userId: req.authUser!.id,
      baseCoinId: oldOrder.baseCoinId,
      side: oldOrder.side as 'buy' | 'sell',
      orderType: oldOrder.orderType as 'limit' | 'market' | 'stop_loss' | 'take_profit' | 'oco',
      price: req.body?.price ?? oldOrder.price,
      quantity: req.body?.quantity ?? oldOrder.quantity,
    });
    res.json(replaced);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'فشل تعديل الأمر' });
  }
});

// Instant Convert
marketRouter.post('/convert', async (req: AuthedRequest, res) => {
  try {
    const result = await convertCoinsInstant({
      userId: req.authUser!.id,
      fromCoinId: Number(req.body?.fromCoinId),
      toCoinId: Number(req.body?.toCoinId),
      amount: req.body?.amount,
    });
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'فشل التحويل الفوري' });
  }
});

// Liquidity Pools
marketRouter.get('/liquidity', async (req: AuthedRequest, res) => {
  const pools = await db
    .select({
      pool: liquidityPools,
      coinSymbol: coins.symbol,
      coinName: coins.name,
      priceGco: coins.priceGco,
      coinIsVerified: coins.isVerified,
      coinIsNative: coins.isNative,
    })
    .from(liquidityPools)
    .innerJoin(coins, eq(liquidityPools.coinId, coins.id));

  const positions = await db
    .select()
    .from(liquidityPositions)
    .where(eq(liquidityPositions.userId, req.authUser!.id));

  res.json({ pools, positions });
});

marketRouter.post('/liquidity/add', async (req: AuthedRequest, res) => {
  try {
    const result = await addLiquidityToPool({
      userId: req.authUser!.id,
      coinId: Number(req.body?.coinId),
      amountCoin: req.body?.amountCoin,
      amountGco: req.body?.amountGco,
    });
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'فشلت إضافة السيولة' });
  }
});

marketRouter.post('/liquidity/remove', async (req: AuthedRequest, res) => {
  try {
    const result = await removeLiquidityFromPool({
      userId: req.authUser!.id,
      poolId: Number(req.body?.poolId),
      lpShares: req.body?.lpShares,
    });
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'فشل سحب السيولة' });
  }
});

// ICO / Launchpad
marketRouter.get('/ico', async (req: AuthedRequest, res) => {
  const campaigns = await db
    .select({
      campaign: icoCampaigns,
      coinSymbol: coins.symbol,
      coinName: coins.name,
      coinIsVerified: coins.isVerified,
      coinIsNative: coins.isNative,
    })
    .from(icoCampaigns)
    .innerJoin(coins, eq(icoCampaigns.coinId, coins.id))
    .orderBy(desc(icoCampaigns.createdAt));

  const myContributions = await db
    .select()
    .from(icoContributions)
    .where(eq(icoContributions.userId, req.authUser!.id))
    .orderBy(desc(icoContributions.createdAt));

  res.json({ campaigns, myContributions });
});

marketRouter.post('/ico/subscribe', async (req: AuthedRequest, res) => {
  try {
    const contribution = await subscribeToIco({
      userId: req.authUser!.id,
      campaignId: Number(req.body?.campaignId),
      amountGco: req.body?.amountGco,
    });
    res.status(201).json({ contribution });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'فشل الاشتراك في الاكتتاب' });
  }
});

marketRouter.post('/ico/:id/finalize', async (req: AuthedRequest, res) => {
  try {
    const campaignId = Number(req.params.id);
    const [campaign] = await db
      .select()
      .from(icoCampaigns)
      .where(eq(icoCampaigns.id, campaignId));
    if (!campaign) return res.status(404).json({ error: 'الحملة غير موجودة' });
    const isAdmin = ['admin', 'super_admin'].includes(req.authUser!.role);
    if (!isAdmin && campaign.creatorUserId !== req.authUser!.id) {
      return res.status(403).json({ error: 'يمكن فقط لمنشئ الحملة أو المسؤول إنهاؤها' });
    }
    const result = await finalizeIcoCampaign({
      actorUserId: req.authUser!.id,
      campaignId,
      outcome: req.body?.outcome === 'fail' ? 'fail' : 'succeed',
    });
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'فشل إنهاء الحملة' });
  }
});

// P2P & OTC Marketplace
marketRouter.get('/p2p/ads', async (_req, res) => {
  const rows = await db
    .select({
      ad: p2pAds,
      username: users.username,
      displayName: users.displayName,
      isVerified: users.isVerified,
      coinSymbol: coins.symbol,
      coinIsVerified: coins.isVerified,
      coinIsNative: coins.isNative,
    })
    .from(p2pAds)
    .innerJoin(users, eq(p2pAds.userId, users.id))
    .innerJoin(coins, eq(p2pAds.coinId, coins.id))
    .where(eq(p2pAds.isActive, true))
    .orderBy(desc(p2pAds.createdAt));

  res.json({ ads: rows });
});

marketRouter.post('/p2p/ads', async (req: AuthedRequest, res) => {
  try {
    const { coinId, side, adType, priceUsd, minAmount, maxAmount, availableAmount, paymentMethods, terms } =
      req.body ?? {};
    const [{ id: adId }] = await db
      .insert(p2pAds)
      .values({
        userId: req.authUser!.id,
        coinId: Number(coinId),
        side: side === 'buy' ? 'buy' : 'sell',
        adType: adType === 'otc' ? 'otc' : 'p2p',
        priceUsd: formatUnits(parseUnits(priceUsd)),
        minAmount: formatUnits(parseUnits(minAmount)),
        maxAmount: formatUnits(parseUnits(maxAmount)),
        availableAmount: formatUnits(parseUnits(availableAmount)),
        paymentMethodsJson: JSON.stringify(
          Array.isArray(paymentMethods) && paymentMethods.length > 0
            ? paymentMethods
            : ['تحويل بنكي']
        ),
        terms: String(terms || ''),
      })
      .$returningId();
    const [created] = await db.select().from(p2pAds).where(eq(p2pAds.id, adId));
    res.status(201).json({ ad: created });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'تعذر نشر الإعلان' });
  }
});

marketRouter.get('/p2p/trades', async (req: AuthedRequest, res) => {
  const userId = req.authUser!.id;
  const rows = await db
    .select({
      trade: p2pTrades,
      coinSymbol: coins.symbol,
    })
    .from(p2pTrades)
    .innerJoin(coins, eq(p2pTrades.coinId, coins.id))
    .where(or(eq(p2pTrades.buyerId, userId), eq(p2pTrades.sellerId, userId)))
    .orderBy(desc(p2pTrades.createdAt));
  res.json({ trades: rows });
});

marketRouter.post('/p2p/trades', async (req: AuthedRequest, res) => {
  try {
    const trade = await initiateP2pTrade({
      takerUserId: req.authUser!.id,
      adId: Number(req.body?.adId),
      amount: req.body?.amount,
      paymentMethod: String(req.body?.paymentMethod || 'تحويل بنكي'),
    });
    res.status(201).json({ trade });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'تعذر بدء الصفقة' });
  }
});

marketRouter.post('/p2p/trades/:id/mark-paid', async (req: AuthedRequest, res) => {
  const tradeId = Number(req.params.id);
  const [trade] = await db.select().from(p2pTrades).where(eq(p2pTrades.id, tradeId));
  if (!trade || trade.buyerId !== req.authUser!.id) {
    return res.status(403).json({ error: 'فقط المشتري يمكنه تأكيد الدفع' });
  }
  await db
    .update(p2pTrades)
    .set({
      status: 'paid',
      proofNote: String(req.body?.proofNote || 'تم إرسال الدفع'),
      updatedAt: new Date(),
    })
    .where(eq(p2pTrades.id, tradeId));
  const [updated] = await db.select().from(p2pTrades).where(eq(p2pTrades.id, tradeId));

  await db.insert(p2pMessages).values({
    p2pTradeId: tradeId,
    senderId: req.authUser!.id,
    message: `قام المشتري بتأكيد الدفع. الإثبات: ${updated.proofNote}`,
    isSystem: true,
  });

  emitToUser(trade.sellerId, 'p2p:trade_updated', updated);
  res.json({ trade: updated });
});

marketRouter.post('/p2p/trades/:id/release', async (req: AuthedRequest, res) => {
  try {
    const updated = await releaseP2pEscrow({
      actorUserId: req.authUser!.id,
      tradeId: Number(req.params.id),
    });
    res.json({ trade: updated });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'فشل تحرير الضمان المالي' });
  }
});

marketRouter.post('/p2p/trades/:id/cancel', async (req: AuthedRequest, res) => {
  try {
    const updated = await cancelP2pTrade({
      actorUserId: req.authUser!.id,
      tradeId: Number(req.params.id),
    });
    res.json({ trade: updated });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'فشل إلغاء الصفقة' });
  }
});

marketRouter.post('/p2p/trades/:id/dispute', async (req: AuthedRequest, res) => {
  const tradeId = Number(req.params.id);
  const [trade] = await db.select().from(p2pTrades).where(eq(p2pTrades.id, tradeId));
  if (!trade || (trade.buyerId !== req.authUser!.id && trade.sellerId !== req.authUser!.id)) {
    return res.status(403).json({ error: 'غير مصرح' });
  }
  await db
    .update(p2pTrades)
    .set({
      status: 'disputed',
      disputeReason: String(req.body?.reason || 'نزاع على الدفع أو التحرير'),
      updatedAt: new Date(),
    })
    .where(eq(p2pTrades.id, tradeId));
  const [updated] = await db.select().from(p2pTrades).where(eq(p2pTrades.id, tradeId));
  res.json({ trade: updated });
});

marketRouter.post('/p2p/trades/:id/rate', async (req: AuthedRequest, res) => {
  const tradeId = Number(req.params.id);
  const rating = Math.min(5, Math.max(1, Number(req.body?.rating || 5)));
  await db
    .update(p2pTrades)
    .set({ rating })
    .where(and(eq(p2pTrades.id, tradeId), eq(p2pTrades.buyerId, req.authUser!.id)));
  const [updated] = await db.select().from(p2pTrades).where(eq(p2pTrades.id, tradeId));
  res.json({ trade: updated });
});

marketRouter.get('/p2p/trades/:id/messages', async (req: AuthedRequest, res) => {
  const tradeId = Number(req.params.id);
  const [trade] = await db.select().from(p2pTrades).where(eq(p2pTrades.id, tradeId));
  const isAdmin = ['admin', 'super_admin'].includes(req.authUser!.role);
  if (!trade || (!isAdmin && trade.buyerId !== req.authUser!.id && trade.sellerId !== req.authUser!.id)) {
    return res.status(403).json({ error: 'غير مصرح' });
  }
  const msgs = await db
    .select({
      msg: p2pMessages,
      senderUsername: users.username,
    })
    .from(p2pMessages)
    .innerJoin(users, eq(p2pMessages.senderId, users.id))
    .where(eq(p2pMessages.p2pTradeId, tradeId))
    .orderBy(asc(p2pMessages.createdAt));
  res.json({ messages: msgs });
});

marketRouter.post('/p2p/trades/:id/messages', async (req: AuthedRequest, res) => {
  const tradeId = Number(req.params.id);
  const [trade] = await db.select().from(p2pTrades).where(eq(p2pTrades.id, tradeId));
  if (!trade || (trade.buyerId !== req.authUser!.id && trade.sellerId !== req.authUser!.id)) {
    return res.status(403).json({ error: 'غير مصرح' });
  }
  const [{ id: msgId }] = await db
    .insert(p2pMessages)
    .values({
      p2pTradeId: tradeId,
      senderId: req.authUser!.id,
      message: String(req.body?.message || '').trim(),
    })
    .$returningId();
  const [created] = await db.select().from(p2pMessages).where(eq(p2pMessages.id, msgId));
  const peerId = trade.buyerId === req.authUser!.id ? trade.sellerId : trade.buyerId;
  emitToUser(peerId, 'p2p:message', created);
  res.status(201).json({ message: created });
});

// OTC Instant Offer Acceptance (0.3% fee)
marketRouter.post('/otc/offers/:id/accept', async (req: AuthedRequest, res) => {
  try {
    const trade = await acceptOtcOfferInstant({
      takerUserId: req.authUser!.id,
      adId: Number(req.params.id),
      amount: req.body?.amount,
    });
    res.status(201).json({ trade });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'فشلت تسوية الصفقة الفورية' });
  }
});

// Market Watch (متابعة السوق + المفضلة)
marketRouter.get('/market/watch', async (req: AuthedRequest, res) => {
  const allCoins = await db.select().from(coins);
  const pools = await db.select().from(liquidityPools);
  const since24h = new Date(Date.now() - 86400_000);
  const recentTrades = await db.select().from(trades).orderBy(desc(trades.createdAt)).limit(500);
  const watches = await db
    .select({ coinId: userWatchlists.coinId })
    .from(userWatchlists)
    .where(eq(userWatchlists.userId, req.authUser!.id));
  const watchSet = new Set(watches.map((w) => w.coinId));
  const poolByCoin = new Map(pools.map((p) => [p.coinId, p]));

  const items = allCoins
    .map((coin) => {
      const coinTradesAll = recentTrades.filter((t) => t.baseCoinId === coin.id);
      const coinTrades24 = coinTradesAll.filter((t) => new Date(t.createdAt) >= since24h);
      const currentPrice = Number(coin.priceGco);
      let volume24h = 0;
      let high24h = currentPrice;
      let low24h = currentPrice;
      let changePct = 0;

      if (coinTrades24.length > 0) {
        for (const t of coinTrades24) {
          const p = Number(t.price);
          volume24h += Number(t.totalGco);
          if (p > high24h) high24h = p;
          if (p < low24h) low24h = p;
        }
        const oldest = Number(coinTrades24[coinTrades24.length - 1].price);
        if (oldest > 0) {
          changePct = ((currentPrice - oldest) / oldest) * 100;
        }
      }

      const pool = poolByCoin.get(coin.id);
      return {
        ...coin,
        volume24h: volume24h.toFixed(4),
        high24h: high24h.toFixed(6),
        low24h: low24h.toFixed(6),
        change24hPct: Number(changePct.toFixed(2)),
        liquidityGco: pool ? pool.reserveGco : '0.00000000',
        isWatched: watchSet.has(coin.id),
        sparkline: buildCoinSparkline(coin, coinTradesAll),
      };
    })
    .sort((a, b) => {
      if (a.isNative && !b.isNative) return -1;
      if (!a.isNative && b.isNative) return 1;
      return Number(b.volume24h) - Number(a.volume24h);
    });

  res.json({ coins: items, watchlistCoinIds: Array.from(watchSet) });
});

marketRouter.post('/market/watchlist/:coinId', async (req: AuthedRequest, res) => {
  const coinId = Number(req.params.coinId);
  const userId = req.authUser!.id;
  const existing = await db
    .select()
    .from(userWatchlists)
    .where(and(eq(userWatchlists.userId, userId), eq(userWatchlists.coinId, coinId)))
    .limit(1);

  if (existing.length > 0) {
    await db
      .delete(userWatchlists)
      .where(and(eq(userWatchlists.userId, userId), eq(userWatchlists.coinId, coinId)));
    return res.json({ watched: false });
  }

  await db.insert(userWatchlists).values({ userId, coinId });
  res.json({ watched: true });
});
