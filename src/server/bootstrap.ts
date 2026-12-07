import crypto from 'crypto';
import { eq, sql } from 'drizzle-orm';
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
import { ensureDatabaseSchema, resetSchemaReadyFlag } from './autoMigrate.ts';
import { executeLedgerTx, generateRef } from './ledger.ts';
import { parseUnits } from './math.ts';

let initPromise: Promise<void> | null = null;
let initialized = false;

export function resetSystemInitializedFlag() {
  initialized = false;
  initPromise = null;
  resetSchemaReadyFlag();
}

function hashSeedPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export async function ensureSystemInitialized() {
  if (initialized) return;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      // Step 0: Auto-create all MySQL tables & indexes if deploying on a blank MySQL DB
      await ensureDatabaseSchema();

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

          await tx
            .insert(coins)
            .values({
              internalCoinId,
              symbol: 'GCO',
              name: 'جي كوين',
              description: 'العملة الأساسية لمنظومة محفظة جي كوين بقيمة ثابتة 1 GCO = 1 دولار.',
              logoUrl: '/src/assets/images/gcoin_logo_emblem_1796506368969.jpg',
              creatorUserId: null,
              totalSupply: '100000000.00000000',
              circulatingSupply: '100000000.00000000',
              creatorAllocationAmount: '0.00000000',
              creatorAllocationDistributed: true,
              priceGco: '1.00000000',
              isNative: true,
              isVerified: true,
              isFeatured: true,
              tradingSuspended: false,
              fingerprintHash,
            })
            .onDuplicateKeyUpdate({ set: { id: sql`${coins.id}` } });

          gcoCoin = (await tx.select().from(coins).where(eq(coins.symbol, 'GCO')).limit(1))[0];
        } else if (!gcoCoin.isVerified) {
          await tx.update(coins).set({ isVerified: true }).where(eq(coins.id, gcoCoin.id));
          gcoCoin = (await tx.select().from(coins).where(eq(coins.id, gcoCoin.id)).limit(1))[0];
        }

        // 3. System GCO Treasuries
        const existingTreasuries = await tx.select().from(treasuries).where(eq(treasuries.coinId, gcoCoin.id));
        const hasType = (t: string) => existingTreasuries.some((tr) => tr.treasuryType === t);

        if (!hasType('coin_treasury')) {
          await tx.insert(treasuries).values({
            treasuryCode: 'TR-GCO-MAIN',
            name: 'خزينة GCO الرئيسية',
            treasuryType: 'coin_treasury',
            coinId: gcoCoin.id,
            balanceCoinId: gcoCoin.id,
          });
        }
        if (!hasType('platform_earnings')) {
          await tx.insert(treasuries).values({
            treasuryCode: 'TR-GCO-PLATFORM',
            name: 'خزينة أرباح المنصة',
            treasuryType: 'platform_earnings',
            coinId: gcoCoin.id,
            balanceCoinId: gcoCoin.id,
          });
        }
        if (!hasType('liquidity_reserve')) {
          await tx.insert(treasuries).values({
            treasuryCode: 'TR-GCO-LIQ',
            name: 'احتياطي سيولة GCO',
            treasuryType: 'liquidity_reserve',
            coinId: gcoCoin.id,
            balanceCoinId: gcoCoin.id,
          });
        }

        // Rewards pool treasury backed by real balance for Earn & Referrals
        let rewardsTreasury = existingTreasuries.find((tr) => tr.treasuryCode === 'TR-GCO-REWARDS');
        if (!rewardsTreasury) {
          const [{ id: rewardsId }] = await tx
            .insert(treasuries)
            .values({
              treasuryCode: 'TR-GCO-REWARDS',
              name: 'خزينة مكافآت المنظومة',
              treasuryType: 'business_treasury',
              coinId: gcoCoin.id,
              balanceCoinId: gcoCoin.id,
            })
            .$returningId();

          rewardsTreasury = (await tx.select().from(treasuries).where(eq(treasuries.id, rewardsId)))[0];

          await executeLedgerTx(tx, {
            txType: 'system_genesis_rewards',
            coinId: gcoCoin.id,
            idempotencyKey: 'GENESIS_REWARDS_POOL_V1',
            description: 'التمويل الأولي لخزينة مكافآت الادخار والإحالات',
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

        // 4. Real funded Earn products
        const existingEarn = await tx.select().from(earnProducts).limit(1);
        if (existingEarn.length === 0 && rewardsTreasury) {
          await tx.insert(earnProducts).values([
            {
              title: 'ادخار GCO المرن',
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
              title: 'خزينة GCO الثابتة 30 يوماً',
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
              title: 'مجمع إطلاق GCO',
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

        // 6. Optional env-based Admin bootstrap for automated Hostinger deployments
        const { cleanEnv } = await import('../db/index.ts');
        const envAdminEmail = cleanEnv(process.env.ADMIN_EMAIL).toLowerCase();
        const envAdminPassword = cleanEnv(process.env.ADMIN_PASSWORD);
        if (envAdminEmail && envAdminPassword && envAdminPassword.length >= 6) {
          const adminCheck = await tx
            .select({ id: users.id })
            .from(users)
            .where(eq(users.role, 'super_admin'))
            .limit(1);

          if (adminCheck.length === 0) {
            const existingByEmail = await tx
              .select({ id: users.id })
              .from(users)
              .where(sql`LOWER(${users.email}) = LOWER(${envAdminEmail})`)
              .limit(1);

            if (existingByEmail.length === 0) {
              const uid = generateUid();
              const username = 'gcoin_admin';
              const recovery = `REC-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
              const [{ id: createdAdminId }] = await tx
                .insert(users)
                .values({
                  uid,
                  username,
                  email: envAdminEmail,
                  passwordHash: hashSeedPassword(envAdminPassword),
                  displayName: cleanEnv(process.env.ADMIN_DISPLAY_NAME) || 'مسؤول المنصة',
                  avatarUrl: '/src/assets/images/avatar_user_default_1796506369211.jpg',
                  role: 'super_admin',
                  isVerified: true,
                  recoveryCodeHash: hashSeedPassword(recovery),
                  referralCode: generateReferralCode(username),
                })
                .$returningId();

              await tx
                .insert(wallets)
                .values({
                  userId: createdAdminId,
                  coinId: gcoCoin.id,
                  availableBalance: '0.00000000',
                })
                .onDuplicateKeyUpdate({ set: { id: sql`${wallets.id}` } });
            }
          }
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
    .onDuplicateKeyUpdate({ set: { id: sql`${wallets.id}` } });
}

export function generateUid(): string {
  return `GC-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
}

export function generateReferralCode(username: string): string {
  const prefix = username.replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase() || 'GC';
  return `${prefix}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

export { generateRef };
