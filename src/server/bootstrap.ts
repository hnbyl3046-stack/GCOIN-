import crypto from 'crypto';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  coins,
  earnProducts,
  learnArticles,
  platformSettings,
  treasuries,
  users,
  wallets,
} from '../db/schema.ts';
import { executeLedgerTx, generateRef } from './ledger.ts';
import { parseUnits } from './math.ts';

let initPromise: Promise<void> | null = null;
let initialized = false;

export async function ensureSystemInitialized() {
  if (initialized) return;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      await db.transaction(async (tx) => {
        // 1. Platform settings singleton
        const existingSettings = await tx.select().from(platformSettings).limit(1);
        if (existingSettings.length === 0) {
          await tx.insert(platformSettings).values({});
        } else if (existingSettings[0].p2pFeePct === '0.5000') {
          await tx
            .update(platformSettings)
            .set({ p2pFeePct: '0.2000' })
            .where(eq(platformSettings.id, existingSettings[0].id));
        }

        // 2. Native GCO Coin (1 GCO = 1 USD fixed)
        let gcoCoin = (await tx.select().from(coins).where(eq(coins.symbol, 'GCO')).limit(1))[0];
        if (!gcoCoin) {
          const internalCoinId = 'GCO-NATIVE-0001';
          const fingerprintHash = crypto
            .createHash('sha256')
            .update(`${internalCoinId}:GCO:NATIVE_1_USD`)
            .digest('hex');

          const [created] = await tx
            .insert(coins)
            .values({
              internalCoinId,
              symbol: 'GCO',
              name: 'Gcoin',
              description: 'العملة الأساسية لمنظومة Gcoin Wallet بقيمة ثابتة 1 GCO = 1 USD.',
              logoUrl: '/src/assets/images/gcoin_logo_emblem_1796506368969.jpg',
              creatorUserId: null,
              totalSupply: '100000000.00000000',
              circulatingSupply: '100000000.00000000',
              creatorAllocationAmount: '0.00000000',
              creatorAllocationDistributed: true,
              priceGco: '1.00000000',
              isNative: true,
              isFeatured: true,
              tradingSuspended: false,
              fingerprintHash,
            })
            .onConflictDoNothing()
            .returning();

          gcoCoin = created ?? (await tx.select().from(coins).where(eq(coins.symbol, 'GCO')).limit(1))[0];
        }

        // 3. System GCO Treasuries
        const existingTreasuries = await tx.select().from(treasuries).where(eq(treasuries.coinId, gcoCoin.id));
        const hasType = (t: string) => existingTreasuries.some((tr) => tr.treasuryType === t);

        if (!hasType('coin_treasury')) {
          await tx.insert(treasuries).values({
            treasuryCode: 'TR-GCO-MAIN',
            name: 'GCO – Treasury',
            treasuryType: 'coin_treasury',
            coinId: gcoCoin.id,
            balanceCoinId: gcoCoin.id,
          });
        }
        if (!hasType('platform_earnings')) {
          await tx.insert(treasuries).values({
            treasuryCode: 'TR-GCO-PLATFORM',
            name: 'GCO – Platform Earnings',
            treasuryType: 'platform_earnings',
            coinId: gcoCoin.id,
            balanceCoinId: gcoCoin.id,
          });
        }
        if (!hasType('liquidity_reserve')) {
          await tx.insert(treasuries).values({
            treasuryCode: 'TR-GCO-LIQ',
            name: 'GCO – Liquidity Reserve',
            treasuryType: 'liquidity_reserve',
            coinId: gcoCoin.id,
            balanceCoinId: gcoCoin.id,
          });
        }

        // Rewards pool treasury backed by real balance for Earn & Referrals
        let rewardsTreasury = existingTreasuries.find((tr) => tr.treasuryCode === 'TR-GCO-REWARDS');
        if (!rewardsTreasury) {
          const [createdRewards] = await tx
            .insert(treasuries)
            .values({
              treasuryCode: 'TR-GCO-REWARDS',
              name: 'GCO – Ecosystem Rewards Pool',
              treasuryType: 'business_treasury',
              coinId: gcoCoin.id,
              balanceCoinId: gcoCoin.id,
            })
            .returning();
          rewardsTreasury = createdRewards;

          await executeLedgerTx(tx, {
            txType: 'system_genesis_rewards',
            coinId: gcoCoin.id,
            idempotencyKey: 'GENESIS_REWARDS_POOL_V1',
            description: 'Initial funded GCO Ecosystem Rewards Treasury for Earn & Referral rewards',
            postings: [
              {
                accountType: 'system_issuance',
                coinId: gcoCoin.id,
                direction: 'debit',
                amountUnits: parseUnits('500000'),
                sourceLabel: 'genesis_issuance',
              },
              {
                accountType: 'treasury',
                treasuryId: rewardsTreasury.id,
                coinId: gcoCoin.id,
                direction: 'credit',
                amountUnits: parseUnits('500000'),
                sourceLabel: 'ecosystem_rewards_funding',
              },
            ],
          });
        }

        // 4. Real funded Earn products (no guaranteed yield without funded reward treasury)
        const existingEarn = await tx.select().from(earnProducts).limit(1);
        if (existingEarn.length === 0 && rewardsTreasury) {
          await tx.insert(earnProducts).values([
            {
              title: 'GCO Flexible Savings',
              coinId: gcoCoin.id,
              rewardCoinId: gcoCoin.id,
              type: 'flexible',
              durationDays: 0,
              aprPct: '4.5000',
              rewardSourceTreasuryId: rewardsTreasury.id,
              rewardBudgetRemaining: '100000.00000000',
              minAmount: '10.00000000',
            },
            {
              title: 'GCO 30-Day Fixed Vault',
              coinId: gcoCoin.id,
              rewardCoinId: gcoCoin.id,
              type: 'fixed',
              durationDays: 30,
              aprPct: '8.2000',
              rewardSourceTreasuryId: rewardsTreasury.id,
              rewardBudgetRemaining: '150000.00000000',
              minAmount: '50.00000000',
            },
            {
              title: 'GCO Ecosystem Launchpool',
              coinId: gcoCoin.id,
              rewardCoinId: gcoCoin.id,
              type: 'launchpool',
              durationDays: 14,
              aprPct: '12.0000',
              rewardSourceTreasuryId: rewardsTreasury.id,
              rewardBudgetRemaining: '100000.00000000',
              minAmount: '25.00000000',
            },
          ]);
        }

        // 5. Learn & News initial guides & FAQ
        const existingArticles = await tx.select().from(learnArticles).limit(1);
        if (existingArticles.length === 0) {
          await tx.insert(learnArticles).values([
            {
              category: 'news',
              title: 'نظام التسوية المستقر 1 GCO = 1 USD',
              summary: 'تعمل عملة GCO كعملة التسوية الأساسية الثابتة لجميع الأسواق والتحويلات والسيولة داخل المنصة.',
              content:
                'تم تصميم GCO لتكون وحدة حساب مستقرة داخل منظومة Gcoin Wallet بقيمة ثابتة تعادل 1 دولار أمريكي، مما يتيح تداول العملات المنشأة، إضافة السيولة، الدفع التجاري، وحساب أرباح المحفظة بدقة تامة.',
              isPublished: true,
            },
            {
              category: 'tutorials',
              title: 'دليل إنشاء عملتك الرقمية وتخصيص السيولة',
              summary: 'تعرّف على خطوات إصدار عملة جديدة، تخصيص 10% للمنشئ، وربطها ببركة سيولة أو حملة اكتتاب.',
              content:
                'عند إنشاء عملة جديدة برسوم 5 GCO، يتم تخصيص 10% تلقائياً لمحفظتك و90% في خزينة العملة، مع إمكانية ضبط السيولة الابتدائية لتحديد السعر الفوري أو إطلاق حملة اكتتاب ICO.',
              isPublished: true,
            },
            {
              category: 'faq',
              title: 'ما هي رسوم التحويل وتداول P2P و OTC؟',
              summary: 'رسوم التحويل 0.5 GCO، رسوم P2P 0.2% للمنصة + 0.1% لمنشئ العملة، ورسوم صفقات OTC 0.3%.',
              content:
                'جميع الرسوم محوكمة داخل دفتر الأستاذ المزدوج (Double-Entry Ledger) ويتم توزيع حصة المنصة وحصة منشئي العملات بشكل آلي وفوري عند إتمام كل عملية.',
              isPublished: true,
            },
          ]);
        }
      });
      initialized = true;
    } catch (err) {
      initPromise = null;
      throw err;
    }
  })();

  return initPromise;
}

export async function ensureUserDefaultWallets(userId: number) {
  const gco = (await db.select().from(coins).where(eq(coins.symbol, 'GCO')).limit(1))[0];
  if (!gco) return;
  await db
    .insert(wallets)
    .values({
      userId,
      coinId: gco.id,
      availableBalance: '0.00000000',
    })
    .onConflictDoNothing();
}

export function generateUid(): string {
  return `GC-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
}

export function generateReferralCode(username: string): string {
  const prefix = username.replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase() || 'GC';
  return `${prefix}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

export { generateRef };
