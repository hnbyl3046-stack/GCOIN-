import {
  boolean,
  integer,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// 1. Users & Security
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  username: text('username').notNull().unique(),
  email: text('email').unique(),
  passwordHash: text('password_hash'),
  displayName: text('display_name').notNull(),
  avatarUrl: text('avatar_url'),
  bio: text('bio').default(''),
  role: text('role').notNull().default('user'), // user | support | moderator | admin | super_admin
  membershipTier: text('membership_tier').notNull().default('Free'), // Free | Silver | Gold | Platinum | VIP
  membershipExpiresAt: timestamp('membership_expires_at'),
  autoRenew: boolean('auto_renew').notNull().default(false),
  membershipCancelled: boolean('membership_cancelled').notNull().default(false),
  isVerified: boolean('is_verified').notNull().default(false),
  isBanned: boolean('is_banned').notNull().default(false),
  walletLocked: boolean('wallet_locked').notNull().default(false),
  twoFactorEnabled: boolean('two_factor_enabled').notNull().default(false),
  twoFactorCode: text('two_factor_code'),
  recoveryCodeHash: text('recovery_code_hash'),
  failedLoginAttempts: integer('failed_login_attempts').notNull().default(0),
  lockedUntil: timestamp('locked_until'),
  referralCode: text('referral_code').notNull().unique(),
  referredByUserId: integer('referred_by_user_id'),
  referralRewardStatus: text('referral_reward_status').notNull().default('none'), // none | pending | approved | rejected
  loyaltyPoints: integer('loyalty_points').notNull().default(0),
  telegramHandle: text('telegram_handle'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const userSessions = pgTable('user_sessions', {
  id: serial('id').primaryKey(),
  sessionTokenHash: text('session_token_hash').notNull().unique(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  deviceName: text('device_name').notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  isRevoked: boolean('is_revoked').notNull().default(false),
  lastActiveAt: timestamp('last_active_at').defaultNow().notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const loginLogs = pgTable('login_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id),
  identifier: text('identifier').notNull(),
  status: text('status').notNull(), // success | failed | blocked
  ipAddress: text('ip_address'),
  deviceName: text('device_name'),
  reason: text('reason'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const securityAlerts = pgTable('security_alerts', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  severity: text('severity').notNull().default('info'), // info | warning | critical
  title: text('title').notNull(),
  description: text('description').notNull(),
  isResolved: boolean('is_resolved').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 2. Platform Configuration
export const platformSettings = pgTable('platform_settings', {
  id: serial('id').primaryKey(),
  appName: text('app_name').notNull().default('Gcoin Wallet'),
  logoUrl: text('logo_url').default('/src/assets/images/gcoin_logo_emblem_1796506368969.jpg'),
  coinCreationFeeGco: numeric('coin_creation_fee_gco', { precision: 24, scale: 8 })
    .notNull()
    .default('5.00000000'),
  creatorAllocationPct: numeric('creator_allocation_pct', { precision: 10, scale: 4 })
    .notNull()
    .default('10.0000'),
  defaultTransferFeeGco: numeric('default_transfer_fee_gco', { precision: 24, scale: 8 })
    .notNull()
    .default('0.50000000'),
  tradingFeePct: numeric('trading_fee_pct', { precision: 10, scale: 4 })
    .notNull()
    .default('0.2000'),
  p2pFeePct: numeric('p2p_fee_pct', { precision: 10, scale: 4 })
    .notNull()
    .default('0.2000'),
  platformFeeSharePct: numeric('platform_fee_share_pct', { precision: 10, scale: 4 })
    .notNull()
    .default('70.0000'),
  creatorFeeSharePct: numeric('creator_fee_share_pct', { precision: 10, scale: 4 })
    .notNull()
    .default('30.0000'),
  dailyTransferLimitGco: numeric('daily_transfer_limit_gco', { precision: 24, scale: 8 })
    .notNull()
    .default('50000.00000000'),
  telegramChannelUrl: text('telegram_channel_url').notNull().default('https://t.me/gcoin_official'),
  supportUrl: text('support_url').notNull().default('https://t.me/gcoin_support'),
  paymentMethodsJson: text('payment_methods_json')
    .notNull()
    .default('["Bank Transfer","InstaPay","Vodafone Cash","Wise","Revolut"]'),
  announcementsJson: text('announcements_json')
    .notNull()
    .default('[{"id":"ann-1","title":"GCO Pegged 1:1 USD","titleAr":"عملة GCO مرتبطة 1:1 بالدولار","body":"GCO serves as the core settlement currency across all ecosystem markets.","bodyAr":"تعمل عملة GCO كعملة تسوية أساسية في كافة أسواق المنظومة."}]'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 3. Coins & Treasuries
export const coins = pgTable('coins', {
  id: serial('id').primaryKey(),
  internalCoinId: text('internal_coin_id').notNull().unique(),
  symbol: text('symbol').notNull().unique(),
  name: text('name').notNull(),
  description: text('description').default(''),
  logoUrl: text('logo_url'),
  creatorUserId: integer('creator_user_id').references(() => users.id),
  totalSupply: numeric('total_supply', { precision: 30, scale: 8 }).notNull(),
  circulatingSupply: numeric('circulating_supply', { precision: 30, scale: 8 }).notNull(),
  burnedAmount: numeric('burned_amount', { precision: 30, scale: 8 }).notNull().default('0.00000000'),
  creatorAllocationAmount: numeric('creator_allocation_amount', { precision: 30, scale: 8 })
    .notNull()
    .default('0.00000000'),
  creatorAllocationDistributed: boolean('creator_allocation_distributed').notNull().default(false),
  creatorAllocationTxId: text('creator_allocation_tx_id'),
  creatorAllocatedAt: timestamp('creator_allocated_at'),
  priceGco: numeric('price_gco', { precision: 24, scale: 8 }).notNull().default('1.00000000'),
  isNative: boolean('is_native').notNull().default(false),
  isVerified: boolean('is_verified').notNull().default(false),
  isFeatured: boolean('is_featured').notNull().default(false),
  tradingSuspended: boolean('trading_suspended').notNull().default(false),
  telegramUrl: text('telegram_url'),
  twitterUrl: text('twitter_url'),
  websiteUrl: text('website_url'),
  socialLinksJson: text('social_links_json'),
  initialLiquidityGco: numeric('initial_liquidity_gco', { precision: 24, scale: 8 })
    .notNull()
    .default('0.00000000'),
  initialLiquidityCoin: numeric('initial_liquidity_coin', { precision: 30, scale: 8 })
    .notNull()
    .default('0.00000000'),
  fingerprintHash: text('fingerprint_hash').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const wallets = pgTable(
  'wallets',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id)
      .notNull(),
    coinId: integer('coin_id')
      .references(() => coins.id)
      .notNull(),
    availableBalance: numeric('available_balance', { precision: 30, scale: 8 })
      .notNull()
      .default('0.00000000'),
    reservedBalance: numeric('reserved_balance', { precision: 30, scale: 8 })
      .notNull()
      .default('0.00000000'),
    frozenBalance: numeric('frozen_balance', { precision: 30, scale: 8 })
      .notNull()
      .default('0.00000000'),
    totalCostBasisGco: numeric('total_cost_basis_gco', { precision: 30, scale: 8 })
      .notNull()
      .default('0.00000000'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('wallets_user_coin_idx').on(table.userId, table.coinId)]
);

export const treasuries = pgTable('treasuries', {
  id: serial('id').primaryKey(),
  treasuryCode: text('treasury_code').notNull().unique(),
  name: text('name').notNull(),
  treasuryType: text('treasury_type').notNull(), // coin_treasury | creator_earnings | platform_earnings | liquidity_reserve | personal_budget | project_treasury | business_treasury
  coinId: integer('coin_id')
    .references(() => coins.id)
    .notNull(),
  balanceCoinId: integer('balance_coin_id')
    .references(() => coins.id)
    .notNull(),
  ownerUserId: integer('owner_user_id').references(() => users.id),
  projectId: integer('project_id'),
  availableBalance: numeric('available_balance', { precision: 30, scale: 8 })
    .notNull()
    .default('0.00000000'),
  reservedBalance: numeric('reserved_balance', { precision: 30, scale: 8 })
    .notNull()
    .default('0.00000000'),
  totalRevenue: numeric('total_revenue', { precision: 30, scale: 8 })
    .notNull()
    .default('0.00000000'),
  totalExpense: numeric('total_expense', { precision: 30, scale: 8 })
    .notNull()
    .default('0.00000000'),
  monthlyBudget: numeric('monthly_budget', { precision: 30, scale: 8 })
    .notNull()
    .default('0.00000000'),
  financialGoal: numeric('financial_goal', { precision: 30, scale: 8 })
    .notNull()
    .default('0.00000000'),
  targetDate: text('target_date'),
  note: text('note').default(''),
  isShared: boolean('is_shared').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 4. Double-Entry Financial Ledger (Append-only)
export const ledgerTransactions = pgTable('ledger_transactions', {
  id: serial('id').primaryKey(),
  txRef: text('tx_ref').notNull().unique(),
  idempotencyKey: text('idempotency_key').unique(),
  txType: text('tx_type').notNull(),
  status: text('status').notNull().default('committed'),
  initiatorUserId: integer('initiator_user_id').references(() => users.id),
  coinId: integer('coin_id').references(() => coins.id),
  referenceType: text('reference_type'),
  referenceId: text('reference_id'),
  description: text('description').notNull(),
  feeTotalGco: numeric('fee_total_gco', { precision: 24, scale: 8 }).notNull().default('0.00000000'),
  platformShareGco: numeric('platform_share_gco', { precision: 24, scale: 8 })
    .notNull()
    .default('0.00000000'),
  creatorShareGco: numeric('creator_share_gco', { precision: 24, scale: 8 })
    .notNull()
    .default('0.00000000'),
  reversesTxId: integer('reverses_tx_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const ledgerEntries = pgTable('ledger_entries', {
  id: serial('id').primaryKey(),
  transactionId: integer('transaction_id')
    .references(() => ledgerTransactions.id)
    .notNull(),
  accountType: text('account_type').notNull(), // user_wallet | treasury | system_issuance
  walletId: integer('wallet_id').references(() => wallets.id),
  treasuryId: integer('treasury_id').references(() => treasuries.id),
  bucket: text('bucket').notNull().default('available'), // available | reserved | frozen
  coinId: integer('coin_id')
    .references(() => coins.id)
    .notNull(),
  direction: text('direction').notNull(), // debit | credit
  amount: numeric('amount', { precision: 30, scale: 8 }).notNull(),
  balanceBefore: numeric('balance_before', { precision: 30, scale: 8 }).notNull(),
  balanceAfter: numeric('balance_after', { precision: 30, scale: 8 }).notNull(),
  sourceLabel: text('source_label'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 5. Real-Time Notifications
export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id),
  targetRole: text('target_role').notNull().default('user'), // user | admin
  category: text('category').notNull(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  metadataJson: text('metadata_json'),
  isRead: boolean('is_read').notNull().default(false),
  isHidden: boolean('is_hidden').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 6. Exchange Pro (Order Book & Matching Engine)
export const exchangeOrders = pgTable('exchange_orders', {
  id: serial('id').primaryKey(),
  orderRef: text('order_ref').notNull().unique(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  baseCoinId: integer('base_coin_id')
    .references(() => coins.id)
    .notNull(),
  quoteCoinId: integer('quote_coin_id')
    .references(() => coins.id)
    .notNull(),
  side: text('side').notNull(), // buy | sell
  orderType: text('order_type').notNull(), // market | limit | stop_loss | take_profit | oco
  price: numeric('price', { precision: 24, scale: 8 }).notNull(),
  stopPrice: numeric('stop_price', { precision: 24, scale: 8 }),
  takeProfitPrice: numeric('take_profit_price', { precision: 24, scale: 8 }),
  quantity: numeric('quantity', { precision: 30, scale: 8 }).notNull(),
  filledQuantity: numeric('filled_quantity', { precision: 30, scale: 8 })
    .notNull()
    .default('0.00000000'),
  remainingQuantity: numeric('remaining_quantity', { precision: 30, scale: 8 }).notNull(),
  reservedAmount: numeric('reserved_amount', { precision: 30, scale: 8 })
    .notNull()
    .default('0.00000000'),
  status: text('status').notNull().default('open'), // open | partial | filled | cancelled | pending_trigger
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const trades = pgTable('trades', {
  id: serial('id').primaryKey(),
  tradeRef: text('trade_ref').notNull().unique(),
  baseCoinId: integer('base_coin_id')
    .references(() => coins.id)
    .notNull(),
  quoteCoinId: integer('quote_coin_id')
    .references(() => coins.id)
    .notNull(),
  buyOrderId: integer('buy_order_id')
    .references(() => exchangeOrders.id)
    .notNull(),
  sellOrderId: integer('sell_order_id')
    .references(() => exchangeOrders.id)
    .notNull(),
  buyerId: integer('buyer_id')
    .references(() => users.id)
    .notNull(),
  sellerId: integer('seller_id')
    .references(() => users.id)
    .notNull(),
  price: numeric('price', { precision: 24, scale: 8 }).notNull(),
  quantity: numeric('quantity', { precision: 30, scale: 8 }).notNull(),
  totalGco: numeric('total_gco', { precision: 30, scale: 8 }).notNull(),
  feeGco: numeric('fee_gco', { precision: 24, scale: 8 }).notNull(),
  ledgerTxId: integer('ledger_tx_id').references(() => ledgerTransactions.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 7. Liquidity & ICO / Launchpad
export const liquidityPools = pgTable('liquidity_pools', {
  id: serial('id').primaryKey(),
  coinId: integer('coin_id')
    .references(() => coins.id)
    .notNull()
    .unique(),
  quoteCoinId: integer('quote_coin_id')
    .references(() => coins.id)
    .notNull(),
  reserveCoin: numeric('reserve_coin', { precision: 30, scale: 8 }).notNull().default('0.00000000'),
  reserveGco: numeric('reserve_gco', { precision: 30, scale: 8 }).notNull().default('0.00000000'),
  totalLpShares: numeric('total_lp_shares', { precision: 30, scale: 8 })
    .notNull()
    .default('0.00000000'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const liquidityPositions = pgTable(
  'liquidity_positions',
  {
    id: serial('id').primaryKey(),
    poolId: integer('pool_id')
      .references(() => liquidityPools.id)
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id)
      .notNull(),
    lpShares: numeric('lp_shares', { precision: 30, scale: 8 }).notNull().default('0.00000000'),
    depositedCoin: numeric('deposited_coin', { precision: 30, scale: 8 })
      .notNull()
      .default('0.00000000'),
    depositedGco: numeric('deposited_gco', { precision: 30, scale: 8 })
      .notNull()
      .default('0.00000000'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('liq_pos_pool_user_idx').on(table.poolId, table.userId)]
);

export const icoCampaigns = pgTable('ico_campaigns', {
  id: serial('id').primaryKey(),
  coinId: integer('coin_id')
    .references(() => coins.id)
    .notNull(),
  creatorUserId: integer('creator_user_id')
    .references(() => users.id)
    .notNull(),
  title: text('title').notNull(),
  description: text('description').default(''),
  priceGco: numeric('price_gco', { precision: 24, scale: 8 }).notNull(),
  targetSupply: numeric('target_supply', { precision: 30, scale: 8 }).notNull(),
  soldAmount: numeric('sold_amount', { precision: 30, scale: 8 }).notNull().default('0.00000000'),
  minContributionGco: numeric('min_contribution_gco', { precision: 24, scale: 8 })
    .notNull()
    .default('1.00000000'),
  maxContributionGco: numeric('max_contribution_gco', { precision: 24, scale: 8 })
    .notNull()
    .default('10000.00000000'),
  softCapGco: numeric('soft_cap_gco', { precision: 24, scale: 8 }).notNull(),
  hardCapGco: numeric('hard_cap_gco', { precision: 24, scale: 8 }).notNull(),
  raisedGco: numeric('raised_gco', { precision: 24, scale: 8 }).notNull().default('0.00000000'),
  status: text('status').notNull().default('active'), // active | succeeded | failed | finalized
  startsAt: timestamp('starts_at').defaultNow().notNull(),
  endsAt: timestamp('ends_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const icoContributions = pgTable('ico_contributions', {
  id: serial('id').primaryKey(),
  campaignId: integer('campaign_id')
    .references(() => icoCampaigns.id)
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  amountGco: numeric('amount_gco', { precision: 24, scale: 8 }).notNull(),
  allocatedCoin: numeric('allocated_coin', { precision: 30, scale: 8 }).notNull(),
  status: text('status').notNull().default('frozen'), // frozen | released | refunded
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 8. Deposits & Withdrawals
export const depositsWithdrawals = pgTable('deposits_withdrawals', {
  id: serial('id').primaryKey(),
  requestRef: text('request_ref').notNull().unique(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  coinId: integer('coin_id')
    .references(() => coins.id)
    .notNull(),
  type: text('type').notNull(), // deposit | withdrawal
  amount: numeric('amount', { precision: 30, scale: 8 }).notNull(),
  paymentMethod: text('payment_method').notNull(),
  paymentDetails: text('payment_details').notNull(),
  proofReference: text('proof_reference'),
  status: text('status').notNull().default('pending'), // pending | approved | rejected
  reviewedByUserId: integer('reviewed_by_user_id').references(() => users.id),
  reviewNote: text('review_note'),
  ledgerTxId: integer('ledger_tx_id').references(() => ledgerTransactions.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 9. P2P & OTC Marketplace
export const p2pAds = pgTable('p2p_ads', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  coinId: integer('coin_id')
    .references(() => coins.id)
    .notNull(),
  side: text('side').notNull(), // buy | sell
  adType: text('ad_type').notNull().default('p2p'), // p2p | otc
  priceUsd: numeric('price_usd', { precision: 24, scale: 8 }).notNull(),
  minAmount: numeric('min_amount', { precision: 30, scale: 8 }).notNull(),
  maxAmount: numeric('max_amount', { precision: 30, scale: 8 }).notNull(),
  availableAmount: numeric('available_amount', { precision: 30, scale: 8 }).notNull(),
  paymentMethodsJson: text('payment_methods_json').notNull(),
  terms: text('terms').default(''),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const p2pTrades = pgTable('p2p_trades', {
  id: serial('id').primaryKey(),
  tradeRef: text('trade_ref').notNull().unique(),
  adId: integer('ad_id')
    .references(() => p2pAds.id)
    .notNull(),
  buyerId: integer('buyer_id')
    .references(() => users.id)
    .notNull(),
  sellerId: integer('seller_id')
    .references(() => users.id)
    .notNull(),
  coinId: integer('coin_id')
    .references(() => coins.id)
    .notNull(),
  amount: numeric('amount', { precision: 30, scale: 8 }).notNull(),
  priceUsd: numeric('price_usd', { precision: 24, scale: 8 }).notNull(),
  totalUsd: numeric('total_usd', { precision: 30, scale: 8 }).notNull(),
  paymentMethod: text('payment_method').notNull(),
  proofNote: text('proof_note'),
  escrowAmount: numeric('escrow_amount', { precision: 30, scale: 8 }).notNull(),
  status: text('status').notNull().default('pending_payment'), // pending_payment | paid | disputed | released | cancelled
  disputeReason: text('dispute_reason'),
  resolvedByAdminId: integer('resolved_by_admin_id').references(() => users.id),
  rating: integer('rating'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const p2pMessages = pgTable('p2p_messages', {
  id: serial('id').primaryKey(),
  p2pTradeId: integer('p2p_trade_id')
    .references(() => p2pTrades.id)
    .notNull(),
  senderId: integer('sender_id')
    .references(() => users.id)
    .notNull(),
  message: text('message').notNull(),
  isSystem: boolean('is_system').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 10. Earn, Launchpool, Referrals & Tasks
export const earnProducts = pgTable('earn_products', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  coinId: integer('coin_id')
    .references(() => coins.id)
    .notNull(),
  rewardCoinId: integer('reward_coin_id')
    .references(() => coins.id)
    .notNull(),
  type: text('type').notNull(), // flexible | fixed | launchpool
  durationDays: integer('duration_days').notNull().default(0),
  aprPct: numeric('apr_pct', { precision: 10, scale: 4 }).notNull(),
  rewardSourceTreasuryId: integer('reward_source_treasury_id').references(() => treasuries.id),
  rewardBudgetRemaining: numeric('reward_budget_remaining', { precision: 30, scale: 8 })
    .notNull()
    .default('0.00000000'),
  minAmount: numeric('min_amount', { precision: 30, scale: 8 }).notNull().default('1.00000000'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const earnSubscriptions = pgTable('earn_subscriptions', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => earnProducts.id)
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  amount: numeric('amount', { precision: 30, scale: 8 }).notNull(),
  earnedReward: numeric('earned_reward', { precision: 30, scale: 8 })
    .notNull()
    .default('0.00000000'),
  status: text('status').notNull().default('active'), // active | redeemed
  maturesAt: timestamp('matures_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const userTasks = pgTable('user_tasks', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  taskCode: text('task_code').notNull(),
  periodKey: text('period_key').notNull(),
  pointsAwarded: integer('points_awarded').notNull().default(0),
  gcoRewarded: numeric('gco_rewarded', { precision: 24, scale: 8 }).notNull().default('0.00000000'),
  completedAt: timestamp('completed_at').defaultNow().notNull(),
});

// 11. Projects, Companies, Approvals & Scheduled Transfers
export const projects = pgTable('projects', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  description: text('description').notNull(),
  category: text('category').notNull(),
  ownerUserId: integer('owner_user_id')
    .references(() => users.id)
    .notNull(),
  treasuryId: integer('treasury_id').references(() => treasuries.id),
  fundingGoalGco: numeric('funding_goal_gco', { precision: 30, scale: 8 }).notNull(),
  raisedGco: numeric('raised_gco', { precision: 30, scale: 8 }).notNull().default('0.00000000'),
  equityOfferedPct: numeric('equity_offered_pct', { precision: 10, scale: 4 })
    .notNull()
    .default('10.0000'),
  realizedProfitGco: numeric('realized_profit_gco', { precision: 30, scale: 8 })
    .notNull()
    .default('0.00000000'),
  status: text('status').notNull().default('active'), // active | funded | completed
  coverImage: text('cover_image'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const projectMembers = pgTable('project_members', {
  id: serial('id').primaryKey(),
  projectId: integer('project_id')
    .references(() => projects.id)
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  role: text('role').notNull().default('member'), // owner | finance | member
  canApproveExpense: boolean('can_approve_expense').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const projectContributions = pgTable('project_contributions', {
  id: serial('id').primaryKey(),
  projectId: integer('project_id')
    .references(() => projects.id)
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  amountGco: numeric('amount_gco', { precision: 30, scale: 8 }).notNull(),
  sharePct: numeric('share_pct', { precision: 10, scale: 4 }).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const treasuryApprovals = pgTable('treasury_approvals', {
  id: serial('id').primaryKey(),
  treasuryId: integer('treasury_id')
    .references(() => treasuries.id)
    .notNull(),
  requestedByUserId: integer('requested_by_user_id')
    .references(() => users.id)
    .notNull(),
  recipientUserId: integer('recipient_user_id')
    .references(() => users.id)
    .notNull(),
  coinId: integer('coin_id')
    .references(() => coins.id)
    .notNull(),
  amount: numeric('amount', { precision: 30, scale: 8 }).notNull(),
  purpose: text('purpose').notNull(),
  status: text('status').notNull().default('pending'), // pending | approved | rejected
  approvedByUserId: integer('approved_by_user_id').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const scheduledTransfers = pgTable('scheduled_transfers', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  treasuryId: integer('treasury_id').references(() => treasuries.id),
  recipientUserId: integer('recipient_user_id')
    .references(() => users.id)
    .notNull(),
  coinId: integer('coin_id')
    .references(() => coins.id)
    .notNull(),
  amount: numeric('amount', { precision: 30, scale: 8 }).notNull(),
  intervalDays: integer('interval_days').notNull().default(30),
  note: text('note').default(''),
  nextRunAt: timestamp('next_run_at').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 12. Community & Social
export const communityPosts = pgTable('community_posts', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  groupId: integer('group_id'),
  content: text('content').notNull(),
  coinTag: text('coin_tag'),
  likesCount: integer('likes_count').notNull().default(0),
  commentsCount: integer('comments_count').notNull().default(0),
  isHidden: boolean('is_hidden').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const communityComments = pgTable('community_comments', {
  id: serial('id').primaryKey(),
  postId: integer('post_id')
    .references(() => communityPosts.id)
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  content: text('content').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const communityLikes = pgTable(
  'community_likes',
  {
    id: serial('id').primaryKey(),
    postId: integer('post_id')
      .references(() => communityPosts.id)
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id)
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('comm_like_post_user_idx').on(table.postId, table.userId)]
);

export const communityFollows = pgTable(
  'community_follows',
  {
    id: serial('id').primaryKey(),
    followerId: integer('follower_id')
      .references(() => users.id)
      .notNull(),
    followingId: integer('following_id')
      .references(() => users.id)
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('comm_follow_pair_idx').on(table.followerId, table.followingId)]
);

export const communityGroups = pgTable('community_groups', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description').notNull(),
  ownerUserId: integer('owner_user_id')
    .references(() => users.id)
    .notNull(),
  membersCount: integer('members_count').notNull().default(1),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const directMessages = pgTable('direct_messages', {
  id: serial('id').primaryKey(),
  senderId: integer('sender_id')
    .references(() => users.id)
    .notNull(),
  receiverId: integer('receiver_id')
    .references(() => users.id)
    .notNull(),
  message: text('message').notNull(),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const contentReports = pgTable('content_reports', {
  id: serial('id').primaryKey(),
  reporterId: integer('reporter_id')
    .references(() => users.id)
    .notNull(),
  targetType: text('target_type').notNull(), // post | user | p2p_ad
  targetId: integer('target_id').notNull(),
  reason: text('reason').notNull(),
  status: text('status').notNull().default('open'), // open | reviewed | dismissed
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 13. Mini-Apps Store & Developer Portal
export const miniApps = pgTable('mini_apps', {
  id: serial('id').primaryKey(),
  developerUserId: integer('developer_user_id')
    .references(() => users.id)
    .notNull(),
  name: text('name').notNull(),
  description: text('description').notNull(),
  category: text('category').notNull(),
  permissionsJson: text('permissions_json').notNull().default('["read:balance"]'),
  endpointUrl: text('endpoint_url').notNull(),
  status: text('status').notNull().default('pending'), // pending | approved | rejected
  ratingSum: integer('rating_sum').notNull().default(0),
  ratingCount: integer('rating_count').notNull().default(0),
  installCount: integer('install_count').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const developerApiKeys = pgTable('developer_api_keys', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  name: text('name').notNull(),
  keyPrefix: text('key_prefix').notNull(),
  keyHash: text('key_hash').notNull().unique(),
  permissions: text('permissions').notNull().default('read'), // read | read_write
  rateLimitPerMin: integer('rate_limit_per_min').notNull().default(60),
  isSandbox: boolean('is_sandbox').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  lastUsedAt: timestamp('last_used_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const developerWebhooks = pgTable('developer_webhooks', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  url: text('url').notNull(),
  eventsJson: text('events_json').notNull(),
  secretHash: text('secret_hash').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const apiUsageLogs = pgTable('api_usage_logs', {
  id: serial('id').primaryKey(),
  apiKeyId: integer('api_key_id')
    .references(() => developerApiKeys.id)
    .notNull(),
  endpoint: text('endpoint').notNull(),
  method: text('method').notNull(),
  statusCode: integer('status_code').notNull(),
  latencyMs: integer('latency_ms').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 14. Support & Audit Logs
export const supportTickets = pgTable('support_tickets', {
  id: serial('id').primaryKey(),
  ticketRef: text('ticket_ref').notNull().unique(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  subject: text('subject').notNull(),
  category: text('category').notNull(),
  priority: text('priority').notNull().default('normal'),
  status: text('status').notNull().default('open'), // open | in_progress | resolved
  assignedAdminId: integer('assigned_admin_id').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const ticketMessages = pgTable('ticket_messages', {
  id: serial('id').primaryKey(),
  ticketId: integer('ticket_id')
    .references(() => supportTickets.id)
    .notNull(),
  senderId: integer('sender_id')
    .references(() => users.id)
    .notNull(),
  isStaff: boolean('is_staff').notNull().default(false),
  message: text('message').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  actorUserId: integer('actor_user_id').references(() => users.id),
  action: text('action').notNull(),
  targetType: text('target_type').notNull(),
  targetId: text('target_id').notNull(),
  detailsJson: text('details_json'),
  ipAddress: text('ip_address'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 15. Merchant Pay, Personal Budget, Price Alerts, Watchlists & Learn Center
export const merchantPaymentRequests = pgTable('merchant_payment_requests', {
  id: serial('id').primaryKey(),
  requestCode: text('request_code').notNull().unique(),
  merchantUserId: integer('merchant_user_id')
    .references(() => users.id)
    .notNull(),
  amountGco: numeric('amount_gco', { precision: 24, scale: 8 }).notNull(),
  description: text('description').notNull(),
  status: text('status').notNull().default('open'), // open | paid | cancelled
  payerUserId: integer('payer_user_id').references(() => users.id),
  ledgerTxId: integer('ledger_tx_id').references(() => ledgerTransactions.id),
  paidAt: timestamp('paid_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const budgetEntries = pgTable('budget_entries', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  type: text('type').notNull(), // income | expense
  category: text('category').notNull(),
  amountGco: numeric('amount_gco', { precision: 24, scale: 8 }).notNull(),
  note: text('note').default(''),
  monthKey: text('month_key').notNull(), // YYYY-MM
  entryDate: text('entry_date').notNull(), // YYYY-MM-DD
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const budgetLimits = pgTable(
  'budget_limits',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id)
      .notNull(),
    category: text('category').notNull(),
    limitGco: numeric('limit_gco', { precision: 24, scale: 8 }).notNull(),
    monthKey: text('month_key').notNull(), // YYYY-MM
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('budget_limit_user_cat_month_idx').on(table.userId, table.category, table.monthKey)]
);

export const priceAlerts = pgTable('price_alerts', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  coinId: integer('coin_id')
    .references(() => coins.id)
    .notNull(),
  condition: text('condition').notNull(), // above_or_equal | below_or_equal
  targetPriceGco: numeric('target_price_gco', { precision: 24, scale: 8 }).notNull(),
  isTriggered: boolean('is_triggered').notNull().default(false),
  triggeredAt: timestamp('triggered_at'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const learnArticles = pgTable('learn_articles', {
  id: serial('id').primaryKey(),
  category: text('category').notNull(), // news | tutorials | faq
  title: text('title').notNull(),
  summary: text('summary').default(''),
  content: text('content').notNull(),
  authorUserId: integer('author_user_id').references(() => users.id),
  isPublished: boolean('is_published').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const userWatchlists = pgTable(
  'user_watchlists',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id)
      .notNull(),
    coinId: integer('coin_id')
      .references(() => coins.id)
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('watchlist_user_coin_idx').on(table.userId, table.coinId)]
);

