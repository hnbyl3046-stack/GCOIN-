import { and, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { coins, priceAlerts } from '../../db/schema.ts';
import { recordAndDispatchNotifications } from '../ledger.ts';
import { parseUnits } from '../math.ts';
import { emitToUser } from '../realtime.ts';

export async function evaluatePriceAlertsForCoin(coinId: number, currentPriceStr?: string) {
  try {
    const [coin] = await db.select().from(coins).where(eq(coins.id, coinId)).limit(1);
    if (!coin) return 0;

    const currentPrice = parseUnits(currentPriceStr ?? coin.priceGco);
    const activeAlerts = await db
      .select()
      .from(priceAlerts)
      .where(and(eq(priceAlerts.coinId, coinId), eq(priceAlerts.isActive, true)));

    if (activeAlerts.length === 0) return 0;

    let triggeredCount = 0;
    const notificationsToSend = [];

    for (const alert of activeAlerts) {
      const target = parseUnits(alert.targetPriceGco);
      const hit =
        alert.condition === 'above_or_equal'
          ? currentPrice >= target
          : currentPrice <= target;

      if (hit) {
        await db
          .update(priceAlerts)
          .set({
            isTriggered: true,
            isActive: false,
            triggeredAt: new Date(),
          })
          .where(eq(priceAlerts.id, alert.id));

        triggeredCount++;
        notificationsToSend.push({
          userId: alert.userId,
          targetRole: 'user' as const,
          category: 'market',
          title: `تنبيه سعر ${coin.symbol}`,
          body: `وصل سعر ${coin.name} (${coin.symbol}) إلى ${coin.priceGco} GCO (الهدف: ${alert.targetPriceGco} GCO).`,
          metadata: { coinId: coin.id, symbol: coin.symbol, priceGco: coin.priceGco },
        });
        emitToUser(alert.userId, 'market:alert_triggered', {
          alertId: alert.id,
          symbol: coin.symbol,
          priceGco: coin.priceGco,
        });
      }
    }

    if (notificationsToSend.length > 0) {
      await recordAndDispatchNotifications(notificationsToSend);
    }

    return triggeredCount;
  } catch (err) {
    console.error('Price alert evaluation error:', err);
    return 0;
  }
}
