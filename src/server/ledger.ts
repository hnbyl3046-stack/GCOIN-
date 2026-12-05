import crypto from 'crypto';
import { and, eq, sql } from 'drizzle-orm';
import { db, type DbOrTx } from '../db/index.ts';
import {
  coins,
  ledgerEntries,
  ledgerTransactions,
  notifications,
  platformSettings,
  treasuries,
  wallets,
} from '../db/schema.ts';
import { formatUnits, parseUnits, pctOf } from './math.ts';
import { emitToAdmins, emitToUser } from './realtime.ts';

export type WalletBucket = 'available' | 'reserved' | 'frozen';
export type AccountType = 'user_wallet' | 'treasury' | 'system_issuance';

export interface LedgerPosting {
  accountType: AccountType;
  userId?: number; // required when accountType === 'user_wallet'
  treasuryId?: number; // required when accountType === 'treasury'
  bucket?: WalletBucket; // default 'available'
  coinId: number;
  direction: 'debit' | 'credit';
  amountUnits: bigint;
  sourceLabel?: string;
  costBasisDeltaUnits?: bigint;
}

export interface ExecuteLedgerTxParams {
  txType: string;
  initiatorUserId?: number;
  coinId?: number;
  idempotencyKey?: string;
  referenceType?: string;
  referenceId?: string;
  description: string;
  feeTotalGco?: bigint;
  platformShareGco?: bigint;
  creatorShareGco?: bigint;
  postings: LedgerPosting[];
}

export interface PendingWsNotification {
  userId?: number | null;
  targetRole: 'user' | 'admin';
  category: string;
  title: string;
  body: string;
  metadata?: Record<string, unknown>;
}

export function generateRef(prefix: string): string {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

export async function ensureWalletRow(tx: DbOrTx, userId: number, coinId: number) {
  const existing = await tx
    .select()
    .from(wallets)
    .where(and(eq(wallets.userId, userId), eq(wallets.coinId, coinId)));
  if (existing.length > 0) return existing[0];

  const inserted = await tx
    .insert(wallets)
    .values({
      userId,
      coinId,
      availableBalance: '0.00000000',
      reservedBalance: '0.00000000',
      frozenBalance: '0.00000000',
      totalCostBasisGco: '0.00000000',
    })
    .onConflictDoNothing()
    .returning();

  if (inserted.length > 0) return inserted[0];
  const retry = await tx
    .select()
    .from(wallets)
    .where(and(eq(wallets.userId, userId), eq(wallets.coinId, coinId)));
  return retry[0];
}

/**
 * Executes an atomic double-entry ledger transaction inside an existing DB transaction.
 * Validates:
 * 1) Idempotency key deduplication
 * 2) Non-negative amounts
 * 3) Debits === Credits per coinId (balanced books!)
 * 4) No negative balances on user_wallet or treasury accounts
 */
export async function executeLedgerTx(tx: DbOrTx, params: ExecuteLedgerTxParams) {
  if (params.idempotencyKey) {
    const dup = await tx
      .select()
      .from(ledgerTransactions)
      .where(eq(ledgerTransactions.idempotencyKey, params.idempotencyKey));
    if (dup.length > 0) {
      return { transaction: dup[0], duplicate: true };
    }
  }

  // Validate postings & balance per coinId
  const netByCoin = new Map<number, bigint>();
  for (const p of params.postings) {
    if (p.amountUnits < 0n) {
      throw new Error('Ledger posting amount cannot be negative');
    }
    if (p.amountUnits === 0n) continue;
    const prev = netByCoin.get(p.coinId) ?? 0n;
    const delta = p.direction === 'credit' ? p.amountUnits : -p.amountUnits;
    netByCoin.set(p.coinId, prev + delta);
  }

  for (const [coinId, net] of netByCoin.entries()) {
    if (net !== 0n) {
      throw new Error(`Unbalanced double-entry ledger for coinId=${coinId}: net=${net.toString()}`);
    }
  }

  const txRef = generateRef('TX');
  const [createdTx] = await tx
    .insert(ledgerTransactions)
    .values({
      txRef,
      idempotencyKey: params.idempotencyKey ?? null,
      txType: params.txType,
      status: 'committed',
      initiatorUserId: params.initiatorUserId ?? null,
      coinId: params.coinId ?? null,
      referenceType: params.referenceType ?? null,
      referenceId: params.referenceId ?? null,
      description: params.description,
      feeTotalGco: formatUnits(params.feeTotalGco ?? 0n),
      platformShareGco: formatUnits(params.platformShareGco ?? 0n),
      creatorShareGco: formatUnits(params.creatorShareGco ?? 0n),
    })
    .returning();

  for (const p of params.postings) {
    if (p.amountUnits === 0n) continue;
    const bucket: WalletBucket = p.bucket ?? 'available';

    if (p.accountType === 'system_issuance') {
      await tx.insert(ledgerEntries).values({
        transactionId: createdTx.id,
        accountType: 'system_issuance',
        walletId: null,
        treasuryId: null,
        bucket,
        coinId: p.coinId,
        direction: p.direction,
        amount: formatUnits(p.amountUnits),
        balanceBefore: '0.00000000',
        balanceAfter: '0.00000000',
        sourceLabel: p.sourceLabel ?? 'system_issuance',
      });
      continue;
    }

    if (p.accountType === 'user_wallet') {
      if (!p.userId) throw new Error('userId required for user_wallet posting');
      await ensureWalletRow(tx, p.userId, p.coinId);
      // Row lock via FOR UPDATE
      const locked = await tx.execute(
        sql`SELECT * FROM wallets WHERE user_id = ${p.userId} AND coin_id = ${p.coinId} FOR UPDATE`
      );
      const row = locked.rows[0] as Record<string, string>;
      const col =
        bucket === 'available'
          ? 'available_balance'
          : bucket === 'reserved'
            ? 'reserved_balance'
            : 'frozen_balance';

      const beforeUnits = parseUnits(row[col]);
      const afterUnits =
        p.direction === 'credit' ? beforeUnits + p.amountUnits : beforeUnits - p.amountUnits;

      if (afterUnits < 0n) {
        throw new Error(`Insufficient ${bucket} balance in wallet (coinId=${p.coinId})`);
      }

      const currentCostBasis = parseUnits(row.total_cost_basis_gco);
      let nextCostBasis = currentCostBasis + (p.costBasisDeltaUnits ?? 0n);
      if (nextCostBasis < 0n) nextCostBasis = 0n;

      await tx
        .update(wallets)
        .set({
          ...(bucket === 'available' ? { availableBalance: formatUnits(afterUnits) } : {}),
          ...(bucket === 'reserved' ? { reservedBalance: formatUnits(afterUnits) } : {}),
          ...(bucket === 'frozen' ? { frozenBalance: formatUnits(afterUnits) } : {}),
          totalCostBasisGco: formatUnits(nextCostBasis),
          updatedAt: new Date(),
        })
        .where(eq(wallets.id, Number(row.id)));

      await tx.insert(ledgerEntries).values({
        transactionId: createdTx.id,
        accountType: 'user_wallet',
        walletId: Number(row.id),
        treasuryId: null,
        bucket,
        coinId: p.coinId,
        direction: p.direction,
        amount: formatUnits(p.amountUnits),
        balanceBefore: formatUnits(beforeUnits),
        balanceAfter: formatUnits(afterUnits),
        sourceLabel: p.sourceLabel ?? params.txType,
      });
      continue;
    }

    if (p.accountType === 'treasury') {
      if (!p.treasuryId) throw new Error('treasuryId required for treasury posting');
      const locked = await tx.execute(
        sql`SELECT * FROM treasuries WHERE id = ${p.treasuryId} FOR UPDATE`
      );
      const row = locked.rows[0] as Record<string, string>;
      if (!row) throw new Error(`Treasury ${p.treasuryId} not found`);

      const col = bucket === 'reserved' ? 'reserved_balance' : 'available_balance';
      const beforeUnits = parseUnits(row[col]);
      const afterUnits =
        p.direction === 'credit' ? beforeUnits + p.amountUnits : beforeUnits - p.amountUnits;

      if (afterUnits < 0n) {
        throw new Error(`Insufficient balance in treasury ${row.treasury_code}`);
      }

      const prevRev = parseUnits(row.total_revenue);
      const prevExp = parseUnits(row.total_expense);
      const isInternalTransfer = bucket === 'reserved';
      const nextRev =
        p.direction === 'credit' && !isInternalTransfer ? prevRev + p.amountUnits : prevRev;
      const nextExp =
        p.direction === 'debit' && !isInternalTransfer ? prevExp + p.amountUnits : prevExp;

      await tx
        .update(treasuries)
        .set({
          ...(bucket === 'reserved'
            ? { reservedBalance: formatUnits(afterUnits) }
            : { availableBalance: formatUnits(afterUnits) }),
          totalRevenue: formatUnits(nextRev),
          totalExpense: formatUnits(nextExp),
          updatedAt: new Date(),
        })
        .where(eq(treasuries.id, p.treasuryId));

      await tx.insert(ledgerEntries).values({
        transactionId: createdTx.id,
        accountType: 'treasury',
        walletId: null,
        treasuryId: p.treasuryId,
        bucket,
        coinId: p.coinId,
        direction: p.direction,
        amount: formatUnits(p.amountUnits),
        balanceBefore: formatUnits(beforeUnits),
        balanceAfter: formatUnits(afterUnits),
        sourceLabel: p.sourceLabel ?? params.txType,
      });
    }
  }

  return { transaction: createdTx, duplicate: false };
}

export async function getPlatformSettingsRow(tx: DbOrTx = db) {
  const rows = await tx.select().from(platformSettings).limit(1);
  if (rows.length > 0) return rows[0];
  const [created] = await tx.insert(platformSettings).values({}).returning();
  return created;
}

export async function getGcoCoin(tx: DbOrTx = db) {
  const rows = await tx.select().from(coins).where(eq(coins.symbol, 'GCO')).limit(1);
  if (rows.length === 0) throw new Error('Native GCO coin not initialized');
  return rows[0];
}

export async function getCoinTreasuries(tx: DbOrTx, coinId: number) {
  const rows = await tx.select().from(treasuries).where(eq(treasuries.coinId, coinId));
  return {
    coinTreasury: rows.find((r) => r.treasuryType === 'coin_treasury') ?? null,
    creatorEarnings: rows.find((r) => r.treasuryType === 'creator_earnings') ?? null,
    platformEarnings: rows.find((r) => r.treasuryType === 'platform_earnings') ?? null,
    liquidityReserve: rows.find((r) => r.treasuryType === 'liquidity_reserve') ?? null,
  };
}

/**
 * Computes fee split between Platform Earnings and Creator Earnings for a given coin,
 * builds the credit postings, and returns notification payloads to emit after commit.
 */
export async function buildFeeSplitPostings(
  tx: DbOrTx,
  subjectCoinId: number,
  gcoCoinId: number,
  feeTotalGco: bigint,
  sourceLabel: string
): Promise<{
  platformShareGco: bigint;
  creatorShareGco: bigint;
  postings: LedgerPosting[];
  pendingNotifications: PendingWsNotification[];
}> {
  if (feeTotalGco <= 0n) {
    return { platformShareGco: 0n, creatorShareGco: 0n, postings: [], pendingNotifications: [] };
  }

  const settings = await getPlatformSettingsRow(tx);
  const [subjectCoin] = await tx.select().from(coins).where(eq(coins.id, subjectCoinId));
  const coinTreasuries = await getCoinTreasuries(tx, subjectCoinId);
  const gcoTreasuries = await getCoinTreasuries(tx, gcoCoinId);

  const platformTreasury = coinTreasuries.platformEarnings ?? gcoTreasuries.platformEarnings;
  const creatorTreasury = coinTreasuries.creatorEarnings;

  if (!platformTreasury) {
    throw new Error('Platform earnings treasury missing');
  }

  let creatorShareGco = 0n;
  let platformShareGco = feeTotalGco;

  if (creatorTreasury && subjectCoin && !subjectCoin.isNative) {
    creatorShareGco = pctOf(feeTotalGco, settings.creatorFeeSharePct);
    platformShareGco = feeTotalGco - creatorShareGco;
  }

  const postings: LedgerPosting[] = [];
  const pendingNotifications: PendingWsNotification[] = [];

  if (platformShareGco > 0n) {
    postings.push({
      accountType: 'treasury',
      treasuryId: platformTreasury.id,
      coinId: gcoCoinId,
      direction: 'credit',
      amountUnits: platformShareGco,
      sourceLabel,
    });
    pendingNotifications.push({
      userId: null,
      targetRole: 'admin',
      category: 'platform_earnings',
      title: `Platform Fee Received (${subjectCoin?.symbol ?? 'GCO'})`,
      body: `Platform treasury ${platformTreasury.name} received ${formatUnits(platformShareGco)} GCO from ${sourceLabel}.`,
      metadata: {
        coinSymbol: subjectCoin?.symbol ?? 'GCO',
        amountGco: formatUnits(platformShareGco),
        source: sourceLabel,
        treasuryName: platformTreasury.name,
      },
    });
  }

  if (creatorShareGco > 0n && creatorTreasury) {
    postings.push({
      accountType: 'treasury',
      treasuryId: creatorTreasury.id,
      coinId: gcoCoinId,
      direction: 'credit',
      amountUnits: creatorShareGco,
      sourceLabel,
    });
    const newBalance = parseUnits(creatorTreasury.availableBalance) + creatorShareGco;
    pendingNotifications.push({
      userId: creatorTreasury.ownerUserId,
      targetRole: 'user',
      category: 'creator_earnings',
      title: `Creator Earnings Received (${subjectCoin?.symbol ?? ''})`,
      body: `Your ${creatorTreasury.name} treasury received ${formatUnits(creatorShareGco)} GCO (${sourceLabel}). New balance: ${formatUnits(newBalance)} GCO.`,
      metadata: {
        coinSymbol: subjectCoin?.symbol ?? '',
        amountGco: formatUnits(creatorShareGco),
        source: sourceLabel,
        newBalanceGco: formatUnits(newBalance),
        treasuryId: creatorTreasury.id,
      },
    });
  }

  return { platformShareGco, creatorShareGco, postings, pendingNotifications };
}

export async function recordAndDispatchNotifications(items: PendingWsNotification[]) {
  if (items.length === 0) return;
  const inserted = await db
    .insert(notifications)
    .values(
      items.map((n) => ({
        userId: n.userId ?? null,
        targetRole: n.targetRole,
        category: n.category,
        title: n.title,
        body: n.body,
        metadataJson: n.metadata ? JSON.stringify(n.metadata) : null,
      }))
    )
    .returning();

  for (const row of inserted) {
    if (row.targetRole === 'admin') {
      emitToAdmins('notification:new', row);
    } else if (row.userId) {
      emitToUser(row.userId, 'notification:new', row);
    }
  }
}
