import {
  boolean,
  decimal,
  int,
  mysqlTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/mysql-core';

// 1. Users & Security
export const users = mysqlTable('users', {
  id: int('id').autoincrement().primaryKey(),
  uid: varchar('uid', { length: 191 }).notNull().unique(),
  username: varchar('username', { length: 191 }).notNull().unique(),
  email: varchar('email', { length: 191 }).unique(),
  passwordHash: text('password_hash'),
  displayName: varchar('display_name', { length: 255 }).notNull(),
  avatarUrl: text('avatar_url'),
  bio: text('bio').$defaultFn(() => ''),
  role: varchar('role', { length: 64 }).notNull().default('user'), // user | support | moderator | admin | super_admin
  membershipTier: varchar('membership_tier', { length: 64 }).notNull().default('Free'), // Free | Silver | Gold | Platinum | VIP
  membershipExpiresAt: timestamp('membership_expires_at'),
  autoRenew: boolean('auto_renew').notNull().default(false),
  membershipCancelled: boolean('membership_cancelled').notNull().default(false),
  isVerified: boolean('is_verified').notNull().default(false),
  isBanned: boolean('is_banned').notNull().default(false),
  walletLocked: boolean('wallet_locked').notNull().default(false),
  twoFactorEnabled: boolean('two_factor_enabled').notNull().default(false),
  twoFactorCode: varchar('two_factor_code', { length: 32 }),
  recoveryCodeHash: text('recovery_code_hash'),
  failedLoginAttempts: int('failed_login_attempts').notNull().default(0),
  lockedUntil: timestamp('locked_until'),
  referralCode: varchar('referral_code', { length: 191 }).notNull().unique(),
  referredByUserId: int('referred_by_user_id'),
  referralRewardStatus: varchar('referral_reward_status', { length: 64 }).notNull().default('none'), // none | pending | approved | rejected
  loyaltyPoints: int('loyalty_points').notNull().default(0),
  telegramHandle: varchar('telegram_handle', { length: 191 }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const userSessions = mysqlTable('user_sessions', {
  id: int('id').autoincrement().primaryKey(),
  sessionTokenHash: varchar('session_token_hash', { length: 191 }).notNull().unique(),
  userId: int('user_id')
    .references(() => users.id)
    .notNull(),
  deviceName: varchar('device_name', { length: 255 }).notNull(),
  ipAddress: varchar('ip_address', { length: 128 }),
  userAgent: text('user_agent'),
  isRevoked: boolean('is_revoked').notNull().default(false),
  lastActiveAt: timestamp('last_active_at').defaultNow().notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const loginLogs = mysqlTable('login_logs', {
  id: int('id').autoincrement().primaryKey(),
  userId: int('user_id').references(() => users.id),
  identifier: varchar('identifier', { length: 255 }).notNull(),
  status: varchar('status', { length: 64 }).notNull(), // success | failed | blocked
  ipAddress: varchar('ip_address', { length: 128 }),
  deviceName: varchar('device_name', { length: 255 }),
  reason: varchar('reason', { length: 255 }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const securityAlerts = mysqlTable('security_alerts', {
  id: int('id').autoincrement().primaryKey(),
  userId: int('user_id')
    .references(() => users.id)
    .notNull(),
  severity: varchar('severity', { length: 64 }).notNull().default('info'), // info | warning | critical
  title: varchar('title', { length: 255 }).notNull(),
  description: text('description').notNull(),
  isResolved: boolean('is_resolved').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 2. Platform Configuration
export const platformSettings = mysqlTable('platform_settings', {
  id: int('id').autoincrement().primaryKey(),
  appName: varchar('app_name', { length: 255 }).notNull().default('Gcoin Wallet'),
  logoUrl: varchar('logo_url', { length: 512 }).default('/src/assets/images/gcoin_logo_emblem_1796506368969.jpg'),
  coinCreationFeeGco: decimal('coin_creation_fee_gco', { precision: 24, scale: 8 })
    .notNull()
    .default('5.00000000'),
  creatorAllocationPct: decimal('creator_allocation_pct', { precision: 10, scale: 4 })
    .notNull()
    .default('10.0000'),
  defaultTransferFeeGco: decimal('default_transfer_fee_gco', { precision: 24, scale: 8 })
    .notNull()
    .default('0.50000000'),
  tradingFeePct: decimal('trading_fee_pct', { precision: 10, scale: 4 })
    .notNull()
    .default('0.2000'),
  p2pFeePct: decimal('p2p_fee_pct', { precision: 10, scale: 4 })
    .notNull()
    .default('0.2000'),
  platformFeeSharePct: decimal('platform_fee_share_pct', { precision: 10, scale: 4 })
    .notNull()
    .default('70.0000'),
  creatorFeeSharePct: decimal('creator_fee_share_pct', { precision: 10, scale: 4 })
    .notNull()
    .default('30.0000'),
  dailyTransferLimitGco: decimal('daily_transfer_limit_gco', { precision: 24, scale: 8 })
    .notNull()
    .default('50000.00000000'),
  telegramChannelUrl: varchar('telegram_channel_url', { length: 512 })
    .notNull()
    .default('https://t.me/gcoin_official'),
  supportUrl: varchar('support_url', { length: 512 })
    .notNull()
    .default('https://t.me/gcoin_support'),
  paymentMethodsJson: text('payment_methods_json')
    .notNull()
    .$defaultFn(() => '["Bank Transfer","InstaPay","Vodafone Cash","Wise","Revolut"]'),
  announcementsJson: text('announcements_json')
    .notNull()
    .$defaultFn(
      () =>
        '[{"id":"ann-1","title":"GCO Pegged 1:1 USD","titleAr":"عملة GCO مرتبطة 1:1 بالدولار","body":"GCO serves as the core settlement currency across all ecosystem markets.","bodyAr":"تعمل عملة GCO كعملة تسوية أساسية في كافة أسواق المنظومة."}]'
    ),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 3. Coins & Treasuries
export const coins = mysqlTable('coins', {
  id: int('id').autoincrement().primaryKey(),
  internalCoinId: varchar('internal_coin_id', { length: 191 }).notNull().unique(),
  symbol: varchar('symbol', { length: 64 }).notNull().unique(),
  name: varchar('name', { length: 255 }).notNull(),
  description: text('description').$defaultFn(() => ''),
  logoUrl: text('logo_url'),
  creatorUserId: int('creator_user_id').references(() => users.id),
  totalSupply: decimal('total_supply', { precision: 30, scale: 8 }).notNull(),
  circulatingSupply: decimal('circulating_supply', { precision: 30, scale: 8 }).notNull(),
  burnedAmount: decimal('burned_amount', { precision: 30, scale: 8 }).notNull().default('0.00000000'),
  creatorAllocationAmount: decimal('creator_allocation_amount', { precision: 30, scale: 8 })
    .notNull()
    .default('0.00000000'),
  creatorAllocationDistributed: boolean('creator_allocation_distributed').notNull().default(false),
  creatorAllocationTxId: varchar('creator_allocation_tx_id', { length: 191 }),
  creatorAllocatedAt: timestamp('creator_allocated_at'),
  priceGco: decimal('price_gco', { precision: 24, scale: 8 }).notNull().default('1.00000000'),
  isNative: boolean('is_native').notNull().default(false),
  isVerified: boolean('is_verified').notNull().default(false),
  isFeatured: boolean('is_featured').notNull().default(false),
  tradingSuspended: boolean('trading_suspended').notNull().default(false),
  telegramUrl: text('telegram_url'),
  twitterUrl: text('twitter_url'),
  websiteUrl: text('website_url'),
  socialLinksJson: text('social_links_json'),
  initialLiquidityGco: decimal('initial_liquidity_gco', { precision: 24, scale: 8 })
    .notNull()
    .default('0.00000000'),
  initialLiquidityCoin: decimal('initial_liquidity_coin', { precision: 30, scale: 8 })
    .notNull()
    .default('0.00000000'),
  fingerprintHash: varchar('fingerprint_hash', { length: 191 }).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const wallets = mysqlTable(
  'wallets',
  {
    id: int('id').autoincrement().primaryKey(),
    userId: int('user_id')
      .references(() => users.id)
      .notNull(),
    coinId: int('coin_id')
      .references(() => coins.id)
      .notNull(),
    availableBalance: decimal('available_balance', { precision: 30, scale: 8 })
      .notNull()
      .default('0.00000000'),
    reservedBalance: decimal('reserved_balance', { precision: 30, scale: 8 })
      .notNull()
      .default('0.00000000'),
    frozenBalance: decimal('frozen_balance', { precision: 30, scale: 8 })
      .notNull()
      .default('0.00000000'),
    totalCostBasisGco: decimal('total_cost_basis_gco', { precision: 30, scale: 8 })
      .notNull()
      .default('0.00000000'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('wallets_user_coin_idx').on(table.userId, table.coinId)]
);

export const treasuries = mysqlTable('treasuries', {
  id: int('id').autoincrement().primaryKey(),
  treasuryCode: varchar('treasury_code', { length: 191 }).notNull().unique(),
  name: varchar('name', { length: 255 }).notNull(),
  treasuryType: varchar('treasury_type', { length: 64 }).notNull(), // coin_treasury | creator_earnings | platform_earnings | liquidity_reserve | personal_budget | project_treasury | business_treasury
  coinId: int('coin_id')
    .references(() => coins.id)
    .notNull(),
  balanceCoinId: int('balance_coin_id')
    .references(() => coins.id)
    .notNull(),
  ownerUserId: int('owner_user_id').references(() => users.id),
  projectId: int('project_id'),
  availableBalance: decimal('available_balance', { precision: 30, scale: 8 })
    .notNull()
    .default('0.00000000'),
  reservedBalance: decimal('reserved_balance', { precision: 30, scale: 8 })
    .notNull()
    .default('0.00000000'),
  totalRevenue: decimal('total_revenue', { precision: 30, scale: 8 })
    .notNull()
    .default('0.00000000'),
  totalExpense: decimal('total_expense', { precision: 30, scale: 8 })
    .notNull()
    .default('0.00000000'),
  monthlyBudget: decimal('monthly_budget', { precision: 30, scale: 8 })
    .notNull()
    .default('0.00000000'),
  financialGoal: decimal('financial_goal', { precision: 30, scale: 8 })
    .notNull()
    .default('0.00000000'),
  targetDate: varchar('target_date', { length: 64 }),
  note: text('note').$defaultFn(() => ''),
  isShared: boolean('is_shared').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 4. Double-Entry Financial Ledger (Append-only)
export const ledgerTransactions = mysqlTable('ledger_transactions', {
  id: int('id').autoincrement().primaryKey(),
  txRef: varchar('tx_ref', { length: 191 }).notNull().unique(),
  idempotencyKey: varchar('idempotency_key', { length: 191 }).unique(),
  txType: varchar('tx_type', { length: 64 }).notNull(),
  status: varchar('status', { length: 64 }).notNull().default('committed'),
  initiatorUserId: int('initiator_user_id').references(() => users.id),
  coinId: int('coin_id').references(() => coins.id),
  referenceType: varchar('reference_type', { length: 128 }),
  referenceId: varchar('reference_id', { length: 191 }),
  description: text('description').notNull(),
  feeTotalGco: decimal('fee_total_gco', { precision: 24, scale: 8 }).notNull().default('0.00000000'),
  platformShareGco: decimal('platform_share_gco', { precision: 24, scale: 8 })
    .notNull()
    .default('0.00000000'),
  creatorShareGco: decimal('creator_share_gco', { precision: 24, scale: 8 })
    .notNull()
    .default('0.00000000'),
  reversesTxId: int('reverses_tx_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const ledgerEntries = mysqlTable('ledger_entries', {
  id: int('id').autoincrement().primaryKey(),
  transactionId: int('transaction_id')
    .references(() => ledgerTransactions.id)
    .notNull(),
  accountType: varchar('account_type', { length: 64 }).notNull(), // user_wallet | treasury | system_issuance
  walletId: int('wallet_id').references(() => wallets.id),
  treasuryId: int('treasury_id').references(() => treasuries.id),
  bucket: varchar('bucket', { length: 64 }).notNull().default('available'), // available | reserved | frozen
  coinId: int('coin_id')
    .references(() => coins.id)
    .notNull(),
  direction: varchar('direction', { length: 32 }).notNull(), // debit | credit
  amount: decimal('amount', { precision: 30, scale: 8 }).notNull(),
  balanceBefore: decimal('balance_before', { precision: 30, scale: 8 }).notNull(),
  balanceAfter: decimal('balance_after', { precision: 30, scale: 8 }).notNull(),
  sourceLabel: varchar('source_label', { length: 255 }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 5. Real-Time Notifications
export const notifications = mysqlTable('notifications', {
  id: int('id').autoincrement().primaryKey(),
  userId: int('user_id').references(() => users.id),
  targetRole: varchar('target_role', { length: 64 }).notNull().default('user'), // user | admin
  category: varchar('category', { length: 64 }).notNull(),
  title: varchar('title', { length: 255 }).notNull(),
  body: text('body').notNull(),
  metadataJson: text('metadata_json'),
  isRead: boolean('is_read').notNull().default(false),
  isHidden: boolean('is_hidden').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 6. Exchange Pro (Order Book & Matching Engine)
export const exchangeOrders = mysqlTable('exchange_orders', {
  id: int('id').autoincrement().primaryKey(),
  orderRef: varchar('order_ref', { length: 191 }).notNull().unique(),
  userId: int('user_id')
    .references(() => users.id)
    .notNull(),
  baseCoinId: int('base_coin_id')
    .references(() => coins.id)
    .notNull(),
  quoteCoinId: int('quote_coin_id')
    .references(() => coins.id)
    .notNull(),
  side: varchar('side', { length: 32 }).notNull(), // buy | sell
  orderType: varchar('order_type', { length: 64 }).notNull(), // market | limit | stop_loss | take_profit | oco
  price: decimal('price', { precision: 24, scale: 8 }).notNull(),
  stopPrice: decimal('stop_price', { precision: 24, scale: 8 }),
  takeProfitPrice: decimal('take_profit_price', { precision: 24, scale: 8 }),
  quantity: decimal('quantity', { precision: 30, scale: 8 }).notNull(),
  filledQuantity: decimal('filled_quantity', { precision: 30, scale: 8 })
    .notNull()
    .default('0.00000000'),
  remainingQuantity: decimal('remaining_quantity', { precision: 30, scale: 8 }).notNull(),
  reservedAmount: decimal('reserved_amount', { precision: 30, scale: 8 })
    .notNull()
    .default('0.00000000'),
  status: varchar('status', { length: 64 }).notNull().default('open'), // open | partial | filled | cancelled | pending_trigger
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const trades = mysqlTable('trades', {
  id: int('id').autoincrement().primaryKey(),
  tradeRef: varchar('trade_ref', { length: 191 }).notNull().unique(),
  baseCoinId: int('base_coin_id')
    .references(() => coins.id)
    .notNull(),
  quoteCoinId: int('quote_coin_id')
    .references(() => coins.id)
    .notNull(),
  buyOrderId: int('buy_order_id')
    .references(() => exchangeOrders.id)
    .notNull(),
  sellOrderId: int('sell_order_id')
    .references(() => exchangeOrders.id)
    .notNull(),
  buyerId: int('buyer_id')
    .references(() => users.id)
    .notNull(),
  sellerId: int('seller_id')
    .references(() => users.id)
    .notNull(),
  price: decimal('price', { precision: 24, scale: 8 }).notNull(),
  quantity: decimal('quantity', { precision: 30, scale: 8 }).notNull(),
  totalGco: decimal('total_gco', { precision: 30, scale: 8 }).notNull(),
  feeGco: decimal('fee_gco', { precision: 24, scale: 8 }).notNull(),
  ledgerTxId: int('ledger_tx_id').references(() => ledgerTransactions.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 7. Liquidity & ICO / Launchpad
export const liquidityPools = mysqlTable('liquidity_pools', {
  id: int('id').autoincrement().primaryKey(),
  coinId: int('coin_id')
    .references(() => coins.id)
    .notNull()
    .unique(),
  quoteCoinId: int('quote_coin_id')
    .references(() => coins.id)
    .notNull(),
  reserveCoin: decimal('reserve_coin', { precision: 30, scale: 8 }).notNull().default('0.00000000'),
  reserveGco: decimal('reserve_gco', { precision: 30, scale: 8 }).notNull().default('0.00000000'),
  totalLpShares: decimal('total_lp_shares', { precision: 30, scale: 8 })
    .notNull()
    .default('0.00000000'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const liquidityPositions = mysqlTable(
  'liquidity_positions',
  {
    id: int('id').autoincrement().primaryKey(),
    poolId: int('pool_id')
      .references(() => liquidityPools.id)
      .notNull(),
    userId: int('user_id')
      .references(() => users.id)
      .notNull(),
    lpShares: decimal('lp_shares', { precision: 30, scale: 8 }).notNull().default('0.00000000'),
    depositedCoin: decimal('deposited_coin', { precision: 30, scale: 8 })
      .notNull()
      .default('0.00000000'),
    depositedGco: decimal('deposited_gco', { precision: 30, scale: 8 })
      .notNull()
      .default('0.00000000'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('liq_pos_pool_user_idx').on(table.poolId, table.userId)]
);

export const icoCampaigns = mysqlTable('ico_campaigns', {
  id: int('id').autoincrement().primaryKey(),
  coinId: int('coin_id')
    .references(() => coins.id)
    .notNull(),
  creatorUserId: int('creator_user_id')
    .references(() => users.id)
    .notNull(),
  title: varchar('title', { length: 255 }).notNull(),
  description: text('description').$defaultFn(() => ''),
  priceGco: decimal('price_gco', { precision: 24, scale: 8 }).notNull(),
  targetSupply: decimal('target_supply', { precision: 30, scale: 8 }).notNull(),
  soldAmount: decimal('sold_amount', { precision: 30, scale: 8 }).notNull().default('0.00000000'),
  minContributionGco: decimal('min_contribution_gco', { precision: 24, scale: 8 })
    .notNull()
    .default('1.00000000'),
  maxContributionGco: decimal('max_contribution_gco', { precision: 24, scale: 8 })
    .notNull()
    .default('10000.00000000'),
  softCapGco: decimal('soft_cap_gco', { precision: 24, scale: 8 }).notNull(),
  hardCapGco: decimal('hard_cap_gco', { precision: 24, scale: 8 }).notNull(),
  raisedGco: decimal('raised_gco', { precision: 24, scale: 8 }).notNull().default('0.00000000'),
  status: varchar('status', { length: 64 }).notNull().default('active'), // active | succeeded | failed | finalized
  startsAt: timestamp('starts_at').defaultNow().notNull(),
  endsAt: timestamp('ends_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const icoContributions = mysqlTable('ico_contributions', {
  id: int('id').autoincrement().primaryKey(),
  campaignId: int('campaign_id')
    .references(() => icoCampaigns.id)
    .notNull(),
  userId: int('user_id')
    .references(() => users.id)
    .notNull(),
  amountGco: decimal('amount_gco', { precision: 24, scale: 8 }).notNull(),
  allocatedCoin: decimal('allocated_coin', { precision: 30, scale: 8 }).notNull(),
  status: varchar('status', { length: 64 }).notNull().default('frozen'), // frozen | released | refunded
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 8. Deposits & Withdrawals
export const depositsWithdrawals = mysqlTable('deposits_withdrawals', {
  id: int('id').autoincrement().primaryKey(),
  requestRef: varchar('request_ref', { length: 191 }).notNull().unique(),
  userId: int('user_id')
    .references(() => users.id)
    .notNull(),
  coinId: int('coin_id')
    .references(() => coins.id)
    .notNull(),
  type: varchar('type', { length: 64 }).notNull(), // deposit | withdrawal
  amount: decimal('amount', { precision: 30, scale: 8 }).notNull(),
  paymentMethod: varchar('payment_method', { length: 191 }).notNull(),
  paymentDetails: text('payment_details').notNull(),
  proofReference: text('proof_reference'),
  status: varchar('status', { length: 64 }).notNull().default('pending'), // pending | approved | rejected
  reviewedByUserId: int('reviewed_by_user_id').references(() => users.id),
  reviewNote: text('review_note'),
  ledgerTxId: int('ledger_tx_id').references(() => ledgerTransactions.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 9. P2P & OTC Marketplace
export const p2pAds = mysqlTable('p2p_ads', {
  id: int('id').autoincrement().primaryKey(),
  userId: int('user_id')
    .references(() => users.id)
    .notNull(),
  coinId: int('coin_id')
    .references(() => coins.id)
    .notNull(),
  side: varchar('side', { length: 32 }).notNull(), // buy | sell
  adType: varchar('ad_type', { length: 32 }).notNull().default('p2p'), // p2p | otc
  priceUsd: decimal('price_usd', { precision: 24, scale: 8 }).notNull(),
  minAmount: decimal('min_amount', { precision: 30, scale: 8 }).notNull(),
  maxAmount: decimal('max_amount', { precision: 30, scale: 8 }).notNull(),
  availableAmount: decimal('available_amount', { precision: 30, scale: 8 }).notNull(),
  paymentMethodsJson: text('payment_methods_json').notNull(),
  terms: text('terms').$defaultFn(() => ''),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const p2pTrades = mysqlTable('p2p_trades', {
  id: int('id').autoincrement().primaryKey(),
  tradeRef: varchar('trade_ref', { length: 191 }).notNull().unique(),
  adId: int('ad_id')
    .references(() => p2pAds.id)
    .notNull(),
  buyerId: int('buyer_id')
    .references(() => users.id)
    .notNull(),
  sellerId: int('seller_id')
    .references(() => users.id)
    .notNull(),
  coinId: int('coin_id')
    .references(() => coins.id)
    .notNull(),
  amount: decimal('amount', { precision: 30, scale: 8 }).notNull(),
  priceUsd: decimal('price_usd', { precision: 24, scale: 8 }).notNull(),
  totalUsd: decimal('total_usd', { precision: 30, scale: 8 }).notNull(),
  paymentMethod: varchar('payment_method', { length: 191 }).notNull(),
  proofNote: text('proof_note'),
  escrowAmount: decimal('escrow_amount', { precision: 30, scale: 8 }).notNull(),
  status: varchar('status', { length: 64 }).notNull().default('pending_payment'), // pending_payment | paid | disputed | released | cancelled
  disputeReason: text('dispute_reason'),
  resolvedByAdminId: int('resolved_by_admin_id').references(() => users.id),
  rating: int('rating'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const p2pMessages = mysqlTable('p2p_messages', {
  id: int('id').autoincrement().primaryKey(),
  p2pTradeId: int('p2p_trade_id')
    .references(() => p2pTrades.id)
    .notNull(),
  senderId: int('sender_id')
    .references(() => users.id)
    .notNull(),
  message: text('message').notNull(),
  isSystem: boolean('is_system').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 10. Earn, Launchpool, Referrals & Tasks
export const earnProducts = mysqlTable('earn_products', {
  id: int('id').autoincrement().primaryKey(),
  title: varchar('title', { length: 255 }).notNull(),
  coinId: int('coin_id')
    .references(() => coins.id)
    .notNull(),
  rewardCoinId: int('reward_coin_id')
    .references(() => coins.id)
    .notNull(),
  type: varchar('type', { length: 64 }).notNull(), // flexible | fixed | launchpool
  durationDays: int('duration_days').notNull().default(0),
  aprPct: decimal('apr_pct', { precision: 10, scale: 4 }).notNull(),
  rewardSourceTreasuryId: int('reward_source_treasury_id').references(() => treasuries.id),
  rewardBudgetRemaining: decimal('reward_budget_remaining', { precision: 30, scale: 8 })
    .notNull()
    .default('0.00000000'),
  minAmount: decimal('min_amount', { precision: 30, scale: 8 }).notNull().default('1.00000000'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const earnSubscriptions = mysqlTable('earn_subscriptions', {
  id: int('id').autoincrement().primaryKey(),
  productId: int('product_id')
    .references(() => earnProducts.id)
    .notNull(),
  userId: int('user_id')
    .references(() => users.id)
    .notNull(),
  amount: decimal('amount', { precision: 30, scale: 8 }).notNull(),
  earnedReward: decimal('earned_reward', { precision: 30, scale: 8 })
    .notNull()
    .default('0.00000000'),
  status: varchar('status', { length: 64 }).notNull().default('active'), // active | redeemed
  maturesAt: timestamp('matures_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const userTasks = mysqlTable('user_tasks', {
  id: int('id').autoincrement().primaryKey(),
  userId: int('user_id')
    .references(() => users.id)
    .notNull(),
  taskCode: varchar('task_code', { length: 128 }).notNull(),
  periodKey: varchar('period_key', { length: 64 }).notNull(),
  pointsAwarded: int('points_awarded').notNull().default(0),
  gcoRewarded: decimal('gco_rewarded', { precision: 24, scale: 8 }).notNull().default('0.00000000'),
  completedAt: timestamp('completed_at').defaultNow().notNull(),
});

// 11. Projects, Companies, Approvals & Scheduled Transfers
export const projects = mysqlTable('projects', {
  id: int('id').autoincrement().primaryKey(),
  slug: varchar('slug', { length: 191 }).notNull().unique(),
  name: varchar('name', { length: 255 }).notNull(),
  description: text('description').notNull(),
  category: varchar('category', { length: 128 }).notNull(),
  ownerUserId: int('owner_user_id')
    .references(() => users.id)
    .notNull(),
  treasuryId: int('treasury_id').references(() => treasuries.id),
  fundingGoalGco: decimal('funding_goal_gco', { precision: 30, scale: 8 }).notNull(),
  raisedGco: decimal('raised_gco', { precision: 30, scale: 8 }).notNull().default('0.00000000'),
  equityOfferedPct: decimal('equity_offered_pct', { precision: 10, scale: 4 })
    .notNull()
    .default('10.0000'),
  realizedProfitGco: decimal('realized_profit_gco', { precision: 30, scale: 8 })
    .notNull()
    .default('0.00000000'),
  status: varchar('status', { length: 64 }).notNull().default('active'), // active | funded | completed
  coverImage: text('cover_image'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const projectMembers = mysqlTable('project_members', {
  id: int('id').autoincrement().primaryKey(),
  projectId: int('project_id')
    .references(() => projects.id)
    .notNull(),
  userId: int('user_id')
    .references(() => users.id)
    .notNull(),
  role: varchar('role', { length: 64 }).notNull().default('member'), // owner | finance | member
  canApproveExpense: boolean('can_approve_expense').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const projectContributions = mysqlTable('project_contributions', {
  id: int('id').autoincrement().primaryKey(),
  projectId: int('project_id')
    .references(() => projects.id)
    .notNull(),
  userId: int('user_id')
    .references(() => users.id)
    .notNull(),
  amountGco: decimal('amount_gco', { precision: 30, scale: 8 }).notNull(),
  sharePct: decimal('share_pct', { precision: 10, scale: 4 }).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const treasuryApprovals = mysqlTable('treasury_approvals', {
  id: int('id').autoincrement().primaryKey(),
  treasuryId: int('treasury_id')
    .references(() => treasuries.id)
    .notNull(),
  requestedByUserId: int('requested_by_user_id')
    .references(() => users.id)
    .notNull(),
  recipientUserId: int('recipient_user_id')
    .references(() => users.id)
    .notNull(),
  coinId: int('coin_id')
    .references(() => coins.id)
    .notNull(),
  amount: decimal('amount', { precision: 30, scale: 8 }).notNull(),
  purpose: text('purpose').notNull(),
  status: varchar('status', { length: 64 }).notNull().default('pending'), // pending | approved | rejected
  approvedByUserId: int('approved_by_user_id').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const scheduledTransfers = mysqlTable('scheduled_transfers', {
  id: int('id').autoincrement().primaryKey(),
  userId: int('user_id')
    .references(() => users.id)
    .notNull(),
  treasuryId: int('treasury_id').references(() => treasuries.id),
  recipientUserId: int('recipient_user_id')
    .references(() => users.id)
    .notNull(),
  coinId: int('coin_id')
    .references(() => coins.id)
    .notNull(),
  amount: decimal('amount', { precision: 30, scale: 8 }).notNull(),
  intervalDays: int('interval_days').notNull().default(30),
  note: text('note').$defaultFn(() => ''),
  nextRunAt: timestamp('next_run_at').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 12. Community & Social
export const communityPosts = mysqlTable('community_posts', {
  id: int('id').autoincrement().primaryKey(),
  userId: int('user_id')
    .references(() => users.id)
    .notNull(),
  groupId: int('group_id'),
  content: text('content').notNull(),
  coinTag: varchar('coin_tag', { length: 64 }),
  likesCount: int('likes_count').notNull().default(0),
  commentsCount: int('comments_count').notNull().default(0),
  isHidden: boolean('is_hidden').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const communityComments = mysqlTable('community_comments', {
  id: int('id').autoincrement().primaryKey(),
  postId: int('post_id')
    .references(() => communityPosts.id)
    .notNull(),
  userId: int('user_id')
    .references(() => users.id)
    .notNull(),
  content: text('content').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const communityLikes = mysqlTable(
  'community_likes',
  {
    id: int('id').autoincrement().primaryKey(),
    postId: int('post_id')
      .references(() => communityPosts.id)
      .notNull(),
    userId: int('user_id')
      .references(() => users.id)
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('comm_like_post_user_idx').on(table.postId, table.userId)]
);

export const communityFollows = mysqlTable(
  'community_follows',
  {
    id: int('id').autoincrement().primaryKey(),
    followerId: int('follower_id')
      .references(() => users.id)
      .notNull(),
    followingId: int('following_id')
      .references(() => users.id)
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('comm_follow_pair_idx').on(table.followerId, table.followingId)]
);

export const communityGroups = mysqlTable('community_groups', {
  id: int('id').autoincrement().primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  description: text('description').notNull(),
  ownerUserId: int('owner_user_id')
    .references(() => users.id)
    .notNull(),
  membersCount: int('members_count').notNull().default(1),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const directMessages = mysqlTable('direct_messages', {
  id: int('id').autoincrement().primaryKey(),
  senderId: int('sender_id')
    .references(() => users.id)
    .notNull(),
  receiverId: int('receiver_id')
    .references(() => users.id)
    .notNull(),
  message: text('message').notNull(),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const contentReports = mysqlTable('content_reports', {
  id: int('id').autoincrement().primaryKey(),
  reporterId: int('reporter_id')
    .references(() => users.id)
    .notNull(),
  targetType: varchar('target_type', { length: 64 }).notNull(), // post | user | p2p_ad
  targetId: int('target_id').notNull(),
  reason: text('reason').notNull(),
  status: varchar('status', { length: 64 }).notNull().default('open'), // open | reviewed | dismissed
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 13. Mini-Apps Store & Developer Portal
export const miniApps = mysqlTable('mini_apps', {
  id: int('id').autoincrement().primaryKey(),
  developerUserId: int('developer_user_id')
    .references(() => users.id)
    .notNull(),
  name: varchar('name', { length: 255 }).notNull(),
  description: text('description').notNull(),
  category: varchar('category', { length: 128 }).notNull(),
  permissionsJson: text('permissions_json')
    .notNull()
    .$defaultFn(() => '["read:balance"]'),
  endpointUrl: text('endpoint_url').notNull(),
  status: varchar('status', { length: 64 }).notNull().default('pending'), // pending | approved | rejected
  ratingSum: int('rating_sum').notNull().default(0),
  ratingCount: int('rating_count').notNull().default(0),
  installCount: int('install_count').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const developerApiKeys = mysqlTable('developer_api_keys', {
  id: int('id').autoincrement().primaryKey(),
  userId: int('user_id')
    .references(() => users.id)
    .notNull(),
  name: varchar('name', { length: 255 }).notNull(),
  keyPrefix: varchar('key_prefix', { length: 64 }).notNull(),
  keyHash: varchar('key_hash', { length: 191 }).notNull().unique(),
  permissions: varchar('permissions', { length: 64 }).notNull().default('read'), // read | read_write
  rateLimitPerMin: int('rate_limit_per_min').notNull().default(60),
  isSandbox: boolean('is_sandbox').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  lastUsedAt: timestamp('last_used_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const developerWebhooks = mysqlTable('developer_webhooks', {
  id: int('id').autoincrement().primaryKey(),
  userId: int('user_id')
    .references(() => users.id)
    .notNull(),
  url: text('url').notNull(),
  eventsJson: text('events_json').notNull(),
  secretHash: varchar('secret_hash', { length: 191 }).notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const apiUsageLogs = mysqlTable('api_usage_logs', {
  id: int('id').autoincrement().primaryKey(),
  apiKeyId: int('api_key_id')
    .references(() => developerApiKeys.id)
    .notNull(),
  endpoint: varchar('endpoint', { length: 255 }).notNull(),
  method: varchar('method', { length: 16 }).notNull(),
  statusCode: int('status_code').notNull(),
  latencyMs: int('latency_ms').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 14. Support & Audit Logs
export const supportTickets = mysqlTable('support_tickets', {
  id: int('id').autoincrement().primaryKey(),
  ticketRef: varchar('ticket_ref', { length: 191 }).notNull().unique(),
  userId: int('user_id')
    .references(() => users.id)
    .notNull(),
  subject: varchar('subject', { length: 255 }).notNull(),
  category: varchar('category', { length: 128 }).notNull(),
  priority: varchar('priority', { length: 64 }).notNull().default('normal'),
  status: varchar('status', { length: 64 }).notNull().default('open'), // open | in_progress | resolved
  assignedAdminId: int('assigned_admin_id').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const ticketMessages = mysqlTable('ticket_messages', {
  id: int('id').autoincrement().primaryKey(),
  ticketId: int('ticket_id')
    .references(() => supportTickets.id)
    .notNull(),
  senderId: int('sender_id')
    .references(() => users.id)
    .notNull(),
  isStaff: boolean('is_staff').notNull().default(false),
  message: text('message').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const auditLogs = mysqlTable('audit_logs', {
  id: int('id').autoincrement().primaryKey(),
  actorUserId: int('actor_user_id').references(() => users.id),
  action: varchar('action', { length: 191 }).notNull(),
  targetType: varchar('target_type', { length: 128 }).notNull(),
  targetId: varchar('target_id', { length: 191 }).notNull(),
  detailsJson: text('details_json'),
  ipAddress: varchar('ip_address', { length: 128 }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 15. Merchant Pay, Personal Budget, Price Alerts, Watchlists & Learn Center
export const merchantPaymentRequests = mysqlTable('merchant_payment_requests', {
  id: int('id').autoincrement().primaryKey(),
  requestCode: varchar('request_code', { length: 191 }).notNull().unique(),
  merchantUserId: int('merchant_user_id')
    .references(() => users.id)
    .notNull(),
  amountGco: decimal('amount_gco', { precision: 24, scale: 8 }).notNull(),
  description: text('description').notNull(),
  status: varchar('status', { length: 64 }).notNull().default('open'), // open | paid | cancelled
  payerUserId: int('payer_user_id').references(() => users.id),
  ledgerTxId: int('ledger_tx_id').references(() => ledgerTransactions.id),
  paidAt: timestamp('paid_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const budgetEntries = mysqlTable('budget_entries', {
  id: int('id').autoincrement().primaryKey(),
  userId: int('user_id')
    .references(() => users.id)
    .notNull(),
  type: varchar('type', { length: 32 }).notNull(), // income | expense
  category: varchar('category', { length: 128 }).notNull(),
  amountGco: decimal('amount_gco', { precision: 24, scale: 8 }).notNull(),
  note: text('note').$defaultFn(() => ''),
  monthKey: varchar('month_key', { length: 16 }).notNull(), // YYYY-MM
  entryDate: varchar('entry_date', { length: 16 }).notNull(), // YYYY-MM-DD
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const budgetLimits = mysqlTable(
  'budget_limits',
  {
    id: int('id').autoincrement().primaryKey(),
    userId: int('user_id')
      .references(() => users.id)
      .notNull(),
    category: varchar('category', { length: 128 }).notNull(),
    limitGco: decimal('limit_gco', { precision: 24, scale: 8 }).notNull(),
    monthKey: varchar('month_key', { length: 16 }).notNull(), // YYYY-MM
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('budget_limit_user_cat_month_idx').on(table.userId, table.category, table.monthKey)]
);

export const priceAlerts = mysqlTable('price_alerts', {
  id: int('id').autoincrement().primaryKey(),
  userId: int('user_id')
    .references(() => users.id)
    .notNull(),
  coinId: int('coin_id')
    .references(() => coins.id)
    .notNull(),
  condition: varchar('condition', { length: 64 }).notNull(), // above_or_equal | below_or_equal
  targetPriceGco: decimal('target_price_gco', { precision: 24, scale: 8 }).notNull(),
  isTriggered: boolean('is_triggered').notNull().default(false),
  triggeredAt: timestamp('triggered_at'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const learnArticles = mysqlTable('learn_articles', {
  id: int('id').autoincrement().primaryKey(),
  category: varchar('category', { length: 64 }).notNull(), // news | tutorials | faq
  title: varchar('title', { length: 255 }).notNull(),
  summary: text('summary').$defaultFn(() => ''),
  content: text('content').notNull(),
  authorUserId: int('author_user_id').references(() => users.id),
  isPublished: boolean('is_published').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const userWatchlists = mysqlTable(
  'user_watchlists',
  {
    id: int('id').autoincrement().primaryKey(),
    userId: int('user_id')
      .references(() => users.id)
      .notNull(),
    coinId: int('coin_id')
      .references(() => coins.id)
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('watchlist_user_coin_idx').on(table.userId, table.coinId)]
);
