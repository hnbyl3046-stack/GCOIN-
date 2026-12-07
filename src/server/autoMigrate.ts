import { pool } from '../db/index.ts';

let schemaPromise: Promise<void> | null = null;
let schemaReady = false;

export function resetSchemaReadyFlag() {
  schemaReady = false;
  schemaPromise = null;
}

const SCHEMA_STATEMENTS: string[] = [
  // 1. Users & Security
  `CREATE TABLE IF NOT EXISTS \`users\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`uid\` VARCHAR(191) NOT NULL UNIQUE,
    \`username\` VARCHAR(191) NOT NULL UNIQUE,
    \`email\` VARCHAR(191) UNIQUE,
    \`password_hash\` TEXT,
    \`display_name\` VARCHAR(255) NOT NULL,
    \`avatar_url\` TEXT,
    \`bio\` TEXT,
    \`role\` VARCHAR(64) NOT NULL DEFAULT 'user',
    \`membership_tier\` VARCHAR(64) NOT NULL DEFAULT 'Free',
    \`membership_expires_at\` DATETIME NULL DEFAULT NULL,
    \`auto_renew\` TINYINT(1) NOT NULL DEFAULT 0,
    \`membership_cancelled\` TINYINT(1) NOT NULL DEFAULT 0,
    \`is_verified\` TINYINT(1) NOT NULL DEFAULT 0,
    \`is_banned\` TINYINT(1) NOT NULL DEFAULT 0,
    \`wallet_locked\` TINYINT(1) NOT NULL DEFAULT 0,
    \`two_factor_enabled\` TINYINT(1) NOT NULL DEFAULT 0,
    \`two_factor_code\` VARCHAR(32),
    \`recovery_code_hash\` TEXT,
    \`failed_login_attempts\` INT NOT NULL DEFAULT 0,
    \`locked_until\` DATETIME NULL DEFAULT NULL,
    \`referral_code\` VARCHAR(191) NOT NULL UNIQUE,
    \`referred_by_user_id\` INT,
    \`referral_reward_status\` VARCHAR(64) NOT NULL DEFAULT 'none',
    \`loyalty_points\` INT NOT NULL DEFAULT 0,
    \`telegram_handle\` VARCHAR(191),
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS \`user_sessions\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`session_token_hash\` VARCHAR(191) NOT NULL UNIQUE,
    \`user_id\` INT NOT NULL,
    \`device_name\` VARCHAR(255) NOT NULL,
    \`ip_address\` VARCHAR(128),
    \`user_agent\` TEXT,
    \`is_revoked\` TINYINT(1) NOT NULL DEFAULT 0,
    \`last_active_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    \`expires_at\` DATETIME NOT NULL,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT \`fk_user_sessions_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS \`login_logs\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`user_id\` INT,
    \`identifier\` VARCHAR(255) NOT NULL,
    \`status\` VARCHAR(64) NOT NULL,
    \`ip_address\` VARCHAR(128),
    \`device_name\` VARCHAR(255),
    \`reason\` VARCHAR(255),
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT \`fk_login_logs_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS \`security_alerts\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`user_id\` INT NOT NULL,
    \`severity\` VARCHAR(64) NOT NULL DEFAULT 'info',
    \`title\` VARCHAR(255) NOT NULL,
    \`description\` TEXT NOT NULL,
    \`is_resolved\` TINYINT(1) NOT NULL DEFAULT 0,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT \`fk_security_alerts_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  // 2. Platform Configuration
  `CREATE TABLE IF NOT EXISTS \`platform_settings\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`app_name\` VARCHAR(255) NOT NULL DEFAULT 'Gcoin Wallet',
    \`logo_url\` VARCHAR(512) DEFAULT '/src/assets/images/gcoin_logo_emblem_1796506368969.jpg',
    \`coin_creation_fee_gco\` DECIMAL(24, 8) NOT NULL DEFAULT '5.00000000',
    \`creator_allocation_pct\` DECIMAL(10, 4) NOT NULL DEFAULT '10.0000',
    \`default_transfer_fee_gco\` DECIMAL(24, 8) NOT NULL DEFAULT '0.50000000',
    \`trading_fee_pct\` DECIMAL(10, 4) NOT NULL DEFAULT '0.2000',
    \`p2p_fee_pct\` DECIMAL(10, 4) NOT NULL DEFAULT '0.2000',
    \`platform_fee_share_pct\` DECIMAL(10, 4) NOT NULL DEFAULT '70.0000',
    \`creator_fee_share_pct\` DECIMAL(10, 4) NOT NULL DEFAULT '30.0000',
    \`daily_transfer_limit_gco\` DECIMAL(24, 8) NOT NULL DEFAULT '50000.00000000',
    \`telegram_channel_url\` VARCHAR(512) NOT NULL DEFAULT 'https://t.me/gcoin_official',
    \`support_url\` VARCHAR(512) NOT NULL DEFAULT 'https://t.me/gcoin_support',
    \`payment_methods_json\` TEXT NOT NULL,
    \`announcements_json\` TEXT NOT NULL,
    \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  // 3. Coins & Wallets & Treasuries
  `CREATE TABLE IF NOT EXISTS \`coins\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`internal_coin_id\` VARCHAR(191) NOT NULL UNIQUE,
    \`symbol\` VARCHAR(64) NOT NULL UNIQUE,
    \`name\` VARCHAR(255) NOT NULL,
    \`description\` TEXT,
    \`logo_url\` TEXT,
    \`creator_user_id\` INT,
    \`total_supply\` DECIMAL(30, 8) NOT NULL,
    \`circulating_supply\` DECIMAL(30, 8) NOT NULL,
    \`burned_amount\` DECIMAL(30, 8) NOT NULL DEFAULT '0.00000000',
    \`creator_allocation_amount\` DECIMAL(30, 8) NOT NULL DEFAULT '0.00000000',
    \`creator_allocation_distributed\` TINYINT(1) NOT NULL DEFAULT 0,
    \`creator_allocation_tx_id\` VARCHAR(191),
    \`creator_allocated_at\` DATETIME NULL DEFAULT NULL,
    \`price_gco\` DECIMAL(24, 8) NOT NULL DEFAULT '1.00000000',
    \`is_native\` TINYINT(1) NOT NULL DEFAULT 0,
    \`is_verified\` TINYINT(1) NOT NULL DEFAULT 0,
    \`is_featured\` TINYINT(1) NOT NULL DEFAULT 0,
    \`trading_suspended\` TINYINT(1) NOT NULL DEFAULT 0,
    \`telegram_url\` TEXT,
    \`twitter_url\` TEXT,
    \`website_url\` TEXT,
    \`social_links_json\` TEXT,
    \`initial_liquidity_gco\` DECIMAL(24, 8) NOT NULL DEFAULT '0.00000000',
    \`initial_liquidity_coin\` DECIMAL(30, 8) NOT NULL DEFAULT '0.00000000',
    \`fingerprint_hash\` VARCHAR(191) NOT NULL,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT \`fk_coins_creator\` FOREIGN KEY (\`creator_user_id\`) REFERENCES \`users\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS \`wallets\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`user_id\` INT NOT NULL,
    \`coin_id\` INT NOT NULL,
    \`available_balance\` DECIMAL(30, 8) NOT NULL DEFAULT '0.00000000',
    \`reserved_balance\` DECIMAL(30, 8) NOT NULL DEFAULT '0.00000000',
    \`frozen_balance\` DECIMAL(30, 8) NOT NULL DEFAULT '0.00000000',
    \`total_cost_basis_gco\` DECIMAL(30, 8) NOT NULL DEFAULT '0.00000000',
    \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY \`wallets_user_coin_idx\` (\`user_id\`, \`coin_id\`),
    CONSTRAINT \`fk_wallets_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`),
    CONSTRAINT \`fk_wallets_coin\` FOREIGN KEY (\`coin_id\`) REFERENCES \`coins\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS \`treasuries\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`treasury_code\` VARCHAR(191) NOT NULL UNIQUE,
    \`name\` VARCHAR(255) NOT NULL,
    \`treasury_type\` VARCHAR(64) NOT NULL,
    \`coin_id\` INT NOT NULL,
    \`balance_coin_id\` INT NOT NULL,
    \`owner_user_id\` INT,
    \`project_id\` INT,
    \`available_balance\` DECIMAL(30, 8) NOT NULL DEFAULT '0.00000000',
    \`reserved_balance\` DECIMAL(30, 8) NOT NULL DEFAULT '0.00000000',
    \`total_revenue\` DECIMAL(30, 8) NOT NULL DEFAULT '0.00000000',
    \`total_expense\` DECIMAL(30, 8) NOT NULL DEFAULT '0.00000000',
    \`monthly_budget\` DECIMAL(30, 8) NOT NULL DEFAULT '0.00000000',
    \`financial_goal\` DECIMAL(30, 8) NOT NULL DEFAULT '0.00000000',
    \`target_date\` VARCHAR(64),
    \`note\` TEXT,
    \`is_shared\` TINYINT(1) NOT NULL DEFAULT 0,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT \`fk_treasuries_coin\` FOREIGN KEY (\`coin_id\`) REFERENCES \`coins\`(\`id\`),
    CONSTRAINT \`fk_treasuries_balance_coin\` FOREIGN KEY (\`balance_coin_id\`) REFERENCES \`coins\`(\`id\`),
    CONSTRAINT \`fk_treasuries_owner\` FOREIGN KEY (\`owner_user_id\`) REFERENCES \`users\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  // 4. Ledger
  `CREATE TABLE IF NOT EXISTS \`ledger_transactions\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`tx_ref\` VARCHAR(191) NOT NULL UNIQUE,
    \`idempotency_key\` VARCHAR(191) UNIQUE,
    \`tx_type\` VARCHAR(64) NOT NULL,
    \`status\` VARCHAR(64) NOT NULL DEFAULT 'committed',
    \`initiator_user_id\` INT,
    \`coin_id\` INT,
    \`reference_type\` VARCHAR(128),
    \`reference_id\` VARCHAR(191),
    \`description\` TEXT NOT NULL,
    \`fee_total_gco\` DECIMAL(24, 8) NOT NULL DEFAULT '0.00000000',
    \`platform_share_gco\` DECIMAL(24, 8) NOT NULL DEFAULT '0.00000000',
    \`creator_share_gco\` DECIMAL(24, 8) NOT NULL DEFAULT '0.00000000',
    \`reverses_tx_id\` INT,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT \`fk_ledger_tx_initiator\` FOREIGN KEY (\`initiator_user_id\`) REFERENCES \`users\`(\`id\`),
    CONSTRAINT \`fk_ledger_tx_coin\` FOREIGN KEY (\`coin_id\`) REFERENCES \`coins\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS \`ledger_entries\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`transaction_id\` INT NOT NULL,
    \`account_type\` VARCHAR(64) NOT NULL,
    \`wallet_id\` INT,
    \`treasury_id\` INT,
    \`bucket\` VARCHAR(64) NOT NULL DEFAULT 'available',
    \`coin_id\` INT NOT NULL,
    \`direction\` VARCHAR(32) NOT NULL,
    \`amount\` DECIMAL(30, 8) NOT NULL,
    \`balance_before\` DECIMAL(30, 8) NOT NULL,
    \`balance_after\` DECIMAL(30, 8) NOT NULL,
    \`source_label\` VARCHAR(255),
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT \`fk_ledger_entries_tx\` FOREIGN KEY (\`transaction_id\`) REFERENCES \`ledger_transactions\`(\`id\`),
    CONSTRAINT \`fk_ledger_entries_wallet\` FOREIGN KEY (\`wallet_id\`) REFERENCES \`wallets\`(\`id\`),
    CONSTRAINT \`fk_ledger_entries_treasury\` FOREIGN KEY (\`treasury_id\`) REFERENCES \`treasuries\`(\`id\`),
    CONSTRAINT \`fk_ledger_entries_coin\` FOREIGN KEY (\`coin_id\`) REFERENCES \`coins\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  // 5. Notifications
  `CREATE TABLE IF NOT EXISTS \`notifications\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`user_id\` INT,
    \`target_role\` VARCHAR(64) NOT NULL DEFAULT 'user',
    \`category\` VARCHAR(64) NOT NULL,
    \`title\` VARCHAR(255) NOT NULL,
    \`body\` TEXT NOT NULL,
    \`metadata_json\` TEXT,
    \`is_read\` TINYINT(1) NOT NULL DEFAULT 0,
    \`is_hidden\` TINYINT(1) NOT NULL DEFAULT 0,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT \`fk_notifications_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  // 6. Exchange Pro
  `CREATE TABLE IF NOT EXISTS \`exchange_orders\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`order_ref\` VARCHAR(191) NOT NULL UNIQUE,
    \`user_id\` INT NOT NULL,
    \`base_coin_id\` INT NOT NULL,
    \`quote_coin_id\` INT NOT NULL,
    \`side\` VARCHAR(32) NOT NULL,
    \`order_type\` VARCHAR(64) NOT NULL,
    \`price\` DECIMAL(24, 8) NOT NULL,
    \`stop_price\` DECIMAL(24, 8),
    \`take_profit_price\` DECIMAL(24, 8),
    \`quantity\` DECIMAL(30, 8) NOT NULL,
    \`filled_quantity\` DECIMAL(30, 8) NOT NULL DEFAULT '0.00000000',
    \`remaining_quantity\` DECIMAL(30, 8) NOT NULL,
    \`reserved_amount\` DECIMAL(30, 8) NOT NULL DEFAULT '0.00000000',
    \`status\` VARCHAR(64) NOT NULL DEFAULT 'open',
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT \`fk_exchange_orders_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`),
    CONSTRAINT \`fk_exchange_orders_base\` FOREIGN KEY (\`base_coin_id\`) REFERENCES \`coins\`(\`id\`),
    CONSTRAINT \`fk_exchange_orders_quote\` FOREIGN KEY (\`quote_coin_id\`) REFERENCES \`coins\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS \`trades\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`trade_ref\` VARCHAR(191) NOT NULL UNIQUE,
    \`base_coin_id\` INT NOT NULL,
    \`quote_coin_id\` INT NOT NULL,
    \`buy_order_id\` INT NOT NULL,
    \`sell_order_id\` INT NOT NULL,
    \`buyer_id\` INT NOT NULL,
    \`seller_id\` INT NOT NULL,
    \`price\` DECIMAL(24, 8) NOT NULL,
    \`quantity\` DECIMAL(30, 8) NOT NULL,
    \`total_gco\` DECIMAL(30, 8) NOT NULL,
    \`fee_gco\` DECIMAL(24, 8) NOT NULL,
    \`ledger_tx_id\` INT,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT \`fk_trades_base\` FOREIGN KEY (\`base_coin_id\`) REFERENCES \`coins\`(\`id\`),
    CONSTRAINT \`fk_trades_quote\` FOREIGN KEY (\`quote_coin_id\`) REFERENCES \`coins\`(\`id\`),
    CONSTRAINT \`fk_trades_buy_order\` FOREIGN KEY (\`buy_order_id\`) REFERENCES \`exchange_orders\`(\`id\`),
    CONSTRAINT \`fk_trades_sell_order\` FOREIGN KEY (\`sell_order_id\`) REFERENCES \`exchange_orders\`(\`id\`),
    CONSTRAINT \`fk_trades_buyer\` FOREIGN KEY (\`buyer_id\`) REFERENCES \`users\`(\`id\`),
    CONSTRAINT \`fk_trades_seller\` FOREIGN KEY (\`seller_id\`) REFERENCES \`users\`(\`id\`),
    CONSTRAINT \`fk_trades_ledger\` FOREIGN KEY (\`ledger_tx_id\`) REFERENCES \`ledger_transactions\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  // 7. Liquidity & ICO
  `CREATE TABLE IF NOT EXISTS \`liquidity_pools\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`coin_id\` INT NOT NULL UNIQUE,
    \`quote_coin_id\` INT NOT NULL,
    \`reserve_coin\` DECIMAL(30, 8) NOT NULL DEFAULT '0.00000000',
    \`reserve_gco\` DECIMAL(30, 8) NOT NULL DEFAULT '0.00000000',
    \`total_lp_shares\` DECIMAL(30, 8) NOT NULL DEFAULT '0.00000000',
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT \`fk_liq_pools_coin\` FOREIGN KEY (\`coin_id\`) REFERENCES \`coins\`(\`id\`),
    CONSTRAINT \`fk_liq_pools_quote\` FOREIGN KEY (\`quote_coin_id\`) REFERENCES \`coins\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS \`liquidity_positions\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`pool_id\` INT NOT NULL,
    \`user_id\` INT NOT NULL,
    \`lp_shares\` DECIMAL(30, 8) NOT NULL DEFAULT '0.00000000',
    \`deposited_coin\` DECIMAL(30, 8) NOT NULL DEFAULT '0.00000000',
    \`deposited_gco\` DECIMAL(30, 8) NOT NULL DEFAULT '0.00000000',
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY \`liq_pos_pool_user_idx\` (\`pool_id\`, \`user_id\`),
    CONSTRAINT \`fk_liq_pos_pool\` FOREIGN KEY (\`pool_id\`) REFERENCES \`liquidity_pools\`(\`id\`),
    CONSTRAINT \`fk_liq_pos_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS \`ico_campaigns\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`coin_id\` INT NOT NULL,
    \`creator_user_id\` INT NOT NULL,
    \`title\` VARCHAR(255) NOT NULL,
    \`description\` TEXT,
    \`price_gco\` DECIMAL(24, 8) NOT NULL,
    \`target_supply\` DECIMAL(30, 8) NOT NULL,
    \`sold_amount\` DECIMAL(30, 8) NOT NULL DEFAULT '0.00000000',
    \`min_contribution_gco\` DECIMAL(24, 8) NOT NULL DEFAULT '1.00000000',
    \`max_contribution_gco\` DECIMAL(24, 8) NOT NULL DEFAULT '10000.00000000',
    \`soft_cap_gco\` DECIMAL(24, 8) NOT NULL,
    \`hard_cap_gco\` DECIMAL(24, 8) NOT NULL,
    \`raised_gco\` DECIMAL(24, 8) NOT NULL DEFAULT '0.00000000',
    \`status\` VARCHAR(64) NOT NULL DEFAULT 'active',
    \`starts_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    \`ends_at\` DATETIME NOT NULL,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT \`fk_ico_coin\` FOREIGN KEY (\`coin_id\`) REFERENCES \`coins\`(\`id\`),
    CONSTRAINT \`fk_ico_creator\` FOREIGN KEY (\`creator_user_id\`) REFERENCES \`users\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS \`ico_contributions\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`campaign_id\` INT NOT NULL,
    \`user_id\` INT NOT NULL,
    \`amount_gco\` DECIMAL(24, 8) NOT NULL,
    \`allocated_coin\` DECIMAL(30, 8) NOT NULL,
    \`status\` VARCHAR(64) NOT NULL DEFAULT 'frozen',
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT \`fk_ico_contrib_campaign\` FOREIGN KEY (\`campaign_id\`) REFERENCES \`ico_campaigns\`(\`id\`),
    CONSTRAINT \`fk_ico_contrib_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  // 8. Deposits & Withdrawals
  `CREATE TABLE IF NOT EXISTS \`deposits_withdrawals\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`request_ref\` VARCHAR(191) NOT NULL UNIQUE,
    \`user_id\` INT NOT NULL,
    \`coin_id\` INT NOT NULL,
    \`type\` VARCHAR(64) NOT NULL,
    \`amount\` DECIMAL(30, 8) NOT NULL,
    \`payment_method\` VARCHAR(191) NOT NULL,
    \`payment_details\` TEXT NOT NULL,
    \`proof_reference\` TEXT,
    \`status\` VARCHAR(64) NOT NULL DEFAULT 'pending',
    \`reviewed_by_user_id\` INT,
    \`review_note\` TEXT,
    \`ledger_tx_id\` INT,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT \`fk_dep_wd_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`),
    CONSTRAINT \`fk_dep_wd_coin\` FOREIGN KEY (\`coin_id\`) REFERENCES \`coins\`(\`id\`),
    CONSTRAINT \`fk_dep_wd_reviewer\` FOREIGN KEY (\`reviewed_by_user_id\`) REFERENCES \`users\`(\`id\`),
    CONSTRAINT \`fk_dep_wd_ledger\` FOREIGN KEY (\`ledger_tx_id\`) REFERENCES \`ledger_transactions\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  // 9. P2P & OTC
  `CREATE TABLE IF NOT EXISTS \`p2p_ads\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`user_id\` INT NOT NULL,
    \`coin_id\` INT NOT NULL,
    \`side\` VARCHAR(32) NOT NULL,
    \`ad_type\` VARCHAR(32) NOT NULL DEFAULT 'p2p',
    \`price_usd\` DECIMAL(24, 8) NOT NULL,
    \`min_amount\` DECIMAL(30, 8) NOT NULL,
    \`max_amount\` DECIMAL(30, 8) NOT NULL,
    \`available_amount\` DECIMAL(30, 8) NOT NULL,
    \`payment_methods_json\` TEXT NOT NULL,
    \`terms\` TEXT,
    \`is_active\` TINYINT(1) NOT NULL DEFAULT 1,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT \`fk_p2p_ads_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`),
    CONSTRAINT \`fk_p2p_ads_coin\` FOREIGN KEY (\`coin_id\`) REFERENCES \`coins\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS \`p2p_trades\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`trade_ref\` VARCHAR(191) NOT NULL UNIQUE,
    \`ad_id\` INT NOT NULL,
    \`buyer_id\` INT NOT NULL,
    \`seller_id\` INT NOT NULL,
    \`coin_id\` INT NOT NULL,
    \`amount\` DECIMAL(30, 8) NOT NULL,
    \`price_usd\` DECIMAL(24, 8) NOT NULL,
    \`total_usd\` DECIMAL(30, 8) NOT NULL,
    \`payment_method\` VARCHAR(191) NOT NULL,
    \`proof_note\` TEXT,
    \`escrow_amount\` DECIMAL(30, 8) NOT NULL,
    \`status\` VARCHAR(64) NOT NULL DEFAULT 'pending_payment',
    \`dispute_reason\` TEXT,
    \`resolved_by_admin_id\` INT,
    \`rating\` INT,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT \`fk_p2p_trades_ad\` FOREIGN KEY (\`ad_id\`) REFERENCES \`p2p_ads\`(\`id\`),
    CONSTRAINT \`fk_p2p_trades_buyer\` FOREIGN KEY (\`buyer_id\`) REFERENCES \`users\`(\`id\`),
    CONSTRAINT \`fk_p2p_trades_seller\` FOREIGN KEY (\`seller_id\`) REFERENCES \`users\`(\`id\`),
    CONSTRAINT \`fk_p2p_trades_coin\` FOREIGN KEY (\`coin_id\`) REFERENCES \`coins\`(\`id\`),
    CONSTRAINT \`fk_p2p_trades_admin\` FOREIGN KEY (\`resolved_by_admin_id\`) REFERENCES \`users\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS \`p2p_messages\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`p2p_trade_id\` INT NOT NULL,
    \`sender_id\` INT NOT NULL,
    \`message\` TEXT NOT NULL,
    \`is_system\` TINYINT(1) NOT NULL DEFAULT 0,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT \`fk_p2p_msg_trade\` FOREIGN KEY (\`p2p_trade_id\`) REFERENCES \`p2p_trades\`(\`id\`),
    CONSTRAINT \`fk_p2p_msg_sender\` FOREIGN KEY (\`sender_id\`) REFERENCES \`users\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  // 10. Earn & Tasks
  `CREATE TABLE IF NOT EXISTS \`earn_products\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`title\` VARCHAR(255) NOT NULL,
    \`coin_id\` INT NOT NULL,
    \`reward_coin_id\` INT NOT NULL,
    \`type\` VARCHAR(64) NOT NULL,
    \`duration_days\` INT NOT NULL DEFAULT 0,
    \`apr_pct\` DECIMAL(10, 4) NOT NULL,
    \`reward_source_treasury_id\` INT,
    \`reward_budget_remaining\` DECIMAL(30, 8) NOT NULL DEFAULT '0.00000000',
    \`min_amount\` DECIMAL(30, 8) NOT NULL DEFAULT '1.00000000',
    \`is_active\` TINYINT(1) NOT NULL DEFAULT 1,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT \`fk_earn_prod_coin\` FOREIGN KEY (\`coin_id\`) REFERENCES \`coins\`(\`id\`),
    CONSTRAINT \`fk_earn_prod_reward\` FOREIGN KEY (\`reward_coin_id\`) REFERENCES \`coins\`(\`id\`),
    CONSTRAINT \`fk_earn_prod_treasury\` FOREIGN KEY (\`reward_source_treasury_id\`) REFERENCES \`treasuries\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS \`earn_subscriptions\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`product_id\` INT NOT NULL,
    \`user_id\` INT NOT NULL,
    \`amount\` DECIMAL(30, 8) NOT NULL,
    \`earned_reward\` DECIMAL(30, 8) NOT NULL DEFAULT '0.00000000',
    \`status\` VARCHAR(64) NOT NULL DEFAULT 'active',
    \`matures_at\` DATETIME NULL DEFAULT NULL,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT \`fk_earn_sub_prod\` FOREIGN KEY (\`product_id\`) REFERENCES \`earn_products\`(\`id\`),
    CONSTRAINT \`fk_earn_sub_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS \`user_tasks\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`user_id\` INT NOT NULL,
    \`task_code\` VARCHAR(128) NOT NULL,
    \`period_key\` VARCHAR(64) NOT NULL,
    \`points_awarded\` INT NOT NULL DEFAULT 0,
    \`gco_rewarded\` DECIMAL(24, 8) NOT NULL DEFAULT '0.00000000',
    \`completed_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT \`fk_user_tasks_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  // 11. Projects & Scheduled Transfers
  `CREATE TABLE IF NOT EXISTS \`projects\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`slug\` VARCHAR(191) NOT NULL UNIQUE,
    \`name\` VARCHAR(255) NOT NULL,
    \`description\` TEXT NOT NULL,
    \`category\` VARCHAR(128) NOT NULL,
    \`owner_user_id\` INT NOT NULL,
    \`treasury_id\` INT,
    \`funding_goal_gco\` DECIMAL(30, 8) NOT NULL,
    \`raised_gco\` DECIMAL(30, 8) NOT NULL DEFAULT '0.00000000',
    \`equity_offered_pct\` DECIMAL(10, 4) NOT NULL DEFAULT '10.0000',
    \`realized_profit_gco\` DECIMAL(30, 8) NOT NULL DEFAULT '0.00000000',
    \`status\` VARCHAR(64) NOT NULL DEFAULT 'active',
    \`cover_image\` TEXT,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT \`fk_projects_owner\` FOREIGN KEY (\`owner_user_id\`) REFERENCES \`users\`(\`id\`),
    CONSTRAINT \`fk_projects_treasury\` FOREIGN KEY (\`treasury_id\`) REFERENCES \`treasuries\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS \`project_members\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`project_id\` INT NOT NULL,
    \`user_id\` INT NOT NULL,
    \`role\` VARCHAR(64) NOT NULL DEFAULT 'member',
    \`can_approve_expense\` TINYINT(1) NOT NULL DEFAULT 0,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT \`fk_proj_members_proj\` FOREIGN KEY (\`project_id\`) REFERENCES \`projects\`(\`id\`),
    CONSTRAINT \`fk_proj_members_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS \`project_contributions\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`project_id\` INT NOT NULL,
    \`user_id\` INT NOT NULL,
    \`amount_gco\` DECIMAL(30, 8) NOT NULL,
    \`share_pct\` DECIMAL(10, 4) NOT NULL,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT \`fk_proj_contrib_proj\` FOREIGN KEY (\`project_id\`) REFERENCES \`projects\`(\`id\`),
    CONSTRAINT \`fk_proj_contrib_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS \`treasury_approvals\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`treasury_id\` INT NOT NULL,
    \`requested_by_user_id\` INT NOT NULL,
    \`recipient_user_id\` INT NOT NULL,
    \`coin_id\` INT NOT NULL,
    \`amount\` DECIMAL(30, 8) NOT NULL,
    \`purpose\` TEXT NOT NULL,
    \`status\` VARCHAR(64) NOT NULL DEFAULT 'pending',
    \`approved_by_user_id\` INT,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT \`fk_tr_app_treasury\` FOREIGN KEY (\`treasury_id\`) REFERENCES \`treasuries\`(\`id\`),
    CONSTRAINT \`fk_tr_app_req\` FOREIGN KEY (\`requested_by_user_id\`) REFERENCES \`users\`(\`id\`),
    CONSTRAINT \`fk_tr_app_recip\` FOREIGN KEY (\`recipient_user_id\`) REFERENCES \`users\`(\`id\`),
    CONSTRAINT \`fk_tr_app_coin\` FOREIGN KEY (\`coin_id\`) REFERENCES \`coins\`(\`id\`),
    CONSTRAINT \`fk_tr_app_approver\` FOREIGN KEY (\`approved_by_user_id\`) REFERENCES \`users\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS \`scheduled_transfers\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`user_id\` INT NOT NULL,
    \`treasury_id\` INT,
    \`recipient_user_id\` INT NOT NULL,
    \`coin_id\` INT NOT NULL,
    \`amount\` DECIMAL(30, 8) NOT NULL,
    \`interval_days\` INT NOT NULL DEFAULT 30,
    \`note\` TEXT,
    \`next_run_at\` DATETIME NOT NULL,
    \`is_active\` TINYINT(1) NOT NULL DEFAULT 1,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT \`fk_sched_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`),
    CONSTRAINT \`fk_sched_treasury\` FOREIGN KEY (\`treasury_id\`) REFERENCES \`treasuries\`(\`id\`),
    CONSTRAINT \`fk_sched_recip\` FOREIGN KEY (\`recipient_user_id\`) REFERENCES \`users\`(\`id\`),
    CONSTRAINT \`fk_sched_coin\` FOREIGN KEY (\`coin_id\`) REFERENCES \`coins\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  // 12. Community
  `CREATE TABLE IF NOT EXISTS \`community_posts\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`user_id\` INT NOT NULL,
    \`group_id\` INT,
    \`content\` TEXT NOT NULL,
    \`coin_tag\` VARCHAR(64),
    \`likes_count\` INT NOT NULL DEFAULT 0,
    \`comments_count\` INT NOT NULL DEFAULT 0,
    \`is_hidden\` TINYINT(1) NOT NULL DEFAULT 0,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT \`fk_comm_posts_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS \`community_comments\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`post_id\` INT NOT NULL,
    \`user_id\` INT NOT NULL,
    \`content\` TEXT NOT NULL,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT \`fk_comm_comments_post\` FOREIGN KEY (\`post_id\`) REFERENCES \`community_posts\`(\`id\`),
    CONSTRAINT \`fk_comm_comments_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS \`community_likes\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`post_id\` INT NOT NULL,
    \`user_id\` INT NOT NULL,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY \`comm_like_post_user_idx\` (\`post_id\`, \`user_id\`),
    CONSTRAINT \`fk_comm_likes_post\` FOREIGN KEY (\`post_id\`) REFERENCES \`community_posts\`(\`id\`),
    CONSTRAINT \`fk_comm_likes_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS \`community_follows\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`follower_id\` INT NOT NULL,
    \`following_id\` INT NOT NULL,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY \`comm_follow_pair_idx\` (\`follower_id\`, \`following_id\`),
    CONSTRAINT \`fk_comm_follows_follower\` FOREIGN KEY (\`follower_id\`) REFERENCES \`users\`(\`id\`),
    CONSTRAINT \`fk_comm_follows_following\` FOREIGN KEY (\`following_id\`) REFERENCES \`users\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS \`community_groups\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`name\` VARCHAR(255) NOT NULL,
    \`description\` TEXT NOT NULL,
    \`owner_user_id\` INT NOT NULL,
    \`members_count\` INT NOT NULL DEFAULT 1,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT \`fk_comm_groups_owner\` FOREIGN KEY (\`owner_user_id\`) REFERENCES \`users\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS \`direct_messages\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`sender_id\` INT NOT NULL,
    \`receiver_id\` INT NOT NULL,
    \`message\` TEXT NOT NULL,
    \`is_read\` TINYINT(1) NOT NULL DEFAULT 0,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT \`fk_dm_sender\` FOREIGN KEY (\`sender_id\`) REFERENCES \`users\`(\`id\`),
    CONSTRAINT \`fk_dm_receiver\` FOREIGN KEY (\`receiver_id\`) REFERENCES \`users\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS \`content_reports\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`reporter_id\` INT NOT NULL,
    \`target_type\` VARCHAR(64) NOT NULL,
    \`target_id\` INT NOT NULL,
    \`reason\` TEXT NOT NULL,
    \`status\` VARCHAR(64) NOT NULL DEFAULT 'open',
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT \`fk_reports_reporter\` FOREIGN KEY (\`reporter_id\`) REFERENCES \`users\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  // 13. Mini-Apps & Developer Portal
  `CREATE TABLE IF NOT EXISTS \`mini_apps\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`developer_user_id\` INT NOT NULL,
    \`name\` VARCHAR(255) NOT NULL,
    \`description\` TEXT NOT NULL,
    \`category\` VARCHAR(128) NOT NULL,
    \`permissions_json\` TEXT NOT NULL,
    \`endpoint_url\` TEXT NOT NULL,
    \`status\` VARCHAR(64) NOT NULL DEFAULT 'pending',
    \`rating_sum\` INT NOT NULL DEFAULT 0,
    \`rating_count\` INT NOT NULL DEFAULT 0,
    \`install_count\` INT NOT NULL DEFAULT 0,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT \`fk_mini_apps_dev\` FOREIGN KEY (\`developer_user_id\`) REFERENCES \`users\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS \`developer_api_keys\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`user_id\` INT NOT NULL,
    \`name\` VARCHAR(255) NOT NULL,
    \`key_prefix\` VARCHAR(64) NOT NULL,
    \`key_hash\` VARCHAR(191) NOT NULL UNIQUE,
    \`permissions\` VARCHAR(64) NOT NULL DEFAULT 'read',
    \`rate_limit_per_min\` INT NOT NULL DEFAULT 60,
    \`is_sandbox\` TINYINT(1) NOT NULL DEFAULT 0,
    \`is_active\` TINYINT(1) NOT NULL DEFAULT 1,
    \`last_used_at\` DATETIME NULL DEFAULT NULL,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT \`fk_dev_keys_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS \`developer_webhooks\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`user_id\` INT NOT NULL,
    \`url\` TEXT NOT NULL,
    \`events_json\` TEXT NOT NULL,
    \`secret_hash\` VARCHAR(191) NOT NULL,
    \`is_active\` TINYINT(1) NOT NULL DEFAULT 1,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT \`fk_dev_webhooks_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS \`api_usage_logs\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`api_key_id\` INT NOT NULL,
    \`endpoint\` VARCHAR(255) NOT NULL,
    \`method\` VARCHAR(16) NOT NULL,
    \`status_code\` INT NOT NULL,
    \`latency_ms\` INT NOT NULL,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT \`fk_api_usage_key\` FOREIGN KEY (\`api_key_id\`) REFERENCES \`developer_api_keys\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  // 14. Support & Audit Logs
  `CREATE TABLE IF NOT EXISTS \`support_tickets\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`ticket_ref\` VARCHAR(191) NOT NULL UNIQUE,
    \`user_id\` INT NOT NULL,
    \`subject\` VARCHAR(255) NOT NULL,
    \`category\` VARCHAR(128) NOT NULL,
    \`priority\` VARCHAR(64) NOT NULL DEFAULT 'normal',
    \`status\` VARCHAR(64) NOT NULL DEFAULT 'open',
    \`assigned_admin_id\` INT,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT \`fk_tickets_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`),
    CONSTRAINT \`fk_tickets_admin\` FOREIGN KEY (\`assigned_admin_id\`) REFERENCES \`users\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS \`ticket_messages\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`ticket_id\` INT NOT NULL,
    \`sender_id\` INT NOT NULL,
    \`is_staff\` TINYINT(1) NOT NULL DEFAULT 0,
    \`message\` TEXT NOT NULL,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT \`fk_ticket_msg_ticket\` FOREIGN KEY (\`ticket_id\`) REFERENCES \`support_tickets\`(\`id\`),
    CONSTRAINT \`fk_ticket_msg_sender\` FOREIGN KEY (\`sender_id\`) REFERENCES \`users\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS \`audit_logs\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`actor_user_id\` INT,
    \`action\` VARCHAR(191) NOT NULL,
    \`target_type\` VARCHAR(128) NOT NULL,
    \`target_id\` VARCHAR(191) NOT NULL,
    \`details_json\` TEXT,
    \`ip_address\` VARCHAR(128),
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT \`fk_audit_actor\` FOREIGN KEY (\`actor_user_id\`) REFERENCES \`users\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  // 15. Merchant Pay, Personal Budget, Price Alerts, Watchlists & Learn Center
  `CREATE TABLE IF NOT EXISTS \`merchant_payment_requests\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`request_code\` VARCHAR(191) NOT NULL UNIQUE,
    \`merchant_user_id\` INT NOT NULL,
    \`amount_gco\` DECIMAL(24, 8) NOT NULL,
    \`description\` TEXT NOT NULL,
    \`status\` VARCHAR(64) NOT NULL DEFAULT 'open',
    \`payer_user_id\` INT,
    \`ledger_tx_id\` INT,
    \`paid_at\` DATETIME NULL DEFAULT NULL,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT \`fk_merchant_req_merchant\` FOREIGN KEY (\`merchant_user_id\`) REFERENCES \`users\`(\`id\`),
    CONSTRAINT \`fk_merchant_req_payer\` FOREIGN KEY (\`payer_user_id\`) REFERENCES \`users\`(\`id\`),
    CONSTRAINT \`fk_merchant_req_ledger\` FOREIGN KEY (\`ledger_tx_id\`) REFERENCES \`ledger_transactions\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS \`budget_entries\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`user_id\` INT NOT NULL,
    \`type\` VARCHAR(32) NOT NULL,
    \`category\` VARCHAR(128) NOT NULL,
    \`amount_gco\` DECIMAL(24, 8) NOT NULL,
    \`note\` TEXT,
    \`month_key\` VARCHAR(16) NOT NULL,
    \`entry_date\` VARCHAR(16) NOT NULL,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT \`fk_budget_entries_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS \`budget_limits\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`user_id\` INT NOT NULL,
    \`category\` VARCHAR(128) NOT NULL,
    \`limit_gco\` DECIMAL(24, 8) NOT NULL,
    \`month_key\` VARCHAR(16) NOT NULL,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY \`budget_limit_user_cat_month_idx\` (\`user_id\`, \`category\`, \`month_key\`),
    CONSTRAINT \`fk_budget_limits_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS \`price_alerts\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`user_id\` INT NOT NULL,
    \`coin_id\` INT NOT NULL,
    \`condition\` VARCHAR(64) NOT NULL,
    \`target_price_gco\` DECIMAL(24, 8) NOT NULL,
    \`is_triggered\` TINYINT(1) NOT NULL DEFAULT 0,
    \`triggered_at\` DATETIME NULL DEFAULT NULL,
    \`is_active\` TINYINT(1) NOT NULL DEFAULT 1,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT \`fk_price_alerts_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`),
    CONSTRAINT \`fk_price_alerts_coin\` FOREIGN KEY (\`coin_id\`) REFERENCES \`coins\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS \`learn_articles\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`category\` VARCHAR(64) NOT NULL,
    \`title\` VARCHAR(255) NOT NULL,
    \`summary\` TEXT,
    \`content\` TEXT NOT NULL,
    \`author_user_id\` INT,
    \`is_published\` TINYINT(1) NOT NULL DEFAULT 1,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT \`fk_learn_author\` FOREIGN KEY (\`author_user_id\`) REFERENCES \`users\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS \`user_watchlists\` (
    \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    \`user_id\` INT NOT NULL,
    \`coin_id\` INT NOT NULL,
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY \`watchlist_user_coin_idx\` (\`user_id\`, \`coin_id\`),
    CONSTRAINT \`fk_watchlist_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`),
    CONSTRAINT \`fk_watchlist_coin\` FOREIGN KEY (\`coin_id\`) REFERENCES \`coins\`(\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,
];

/**
 * Automatically creates all MySQL/MariaDB tables and indexes if the database is fresh
 * (zero manual CLI migration required when uploading files to Hostinger).
 */
export async function ensureDatabaseSchema(): Promise<void> {
  if (schemaReady) return;
  if (schemaPromise) return schemaPromise;

  schemaPromise = (async () => {
    try {
      const conn = await pool.getConnection();
      try {
        const [tblRows] = (await conn.query(
          `SELECT table_name FROM information_schema.tables
           WHERE table_schema = DATABASE()
             AND table_name IN ('users', 'coins', 'user_watchlists')`
        )) as unknown as [Array<{ table_name?: string; TABLE_NAME?: string }>, unknown];

        const foundNames = new Set(
          tblRows.map((r) => String(r.table_name ?? r.TABLE_NAME ?? '').toLowerCase())
        );

        const [colRows] = (await conn.query(
          `SELECT column_name FROM information_schema.columns
           WHERE table_schema = DATABASE()
             AND table_name = 'coins'
             AND column_name = 'is_verified'`
        )) as unknown as [Array<{ column_name?: string; COLUMN_NAME?: string }>, unknown];

        const hasIsVerified = colRows.length > 0;

        if (
          foundNames.has('users') &&
          foundNames.has('coins') &&
          foundNames.has('user_watchlists') &&
          hasIsVerified
        ) {
          schemaReady = true;
          return;
        }

        for (const stmt of SCHEMA_STATEMENTS) {
          await conn.query(stmt);
        }

        if (foundNames.has('coins') && !hasIsVerified) {
          await conn.query(
            `ALTER TABLE \`coins\` ADD COLUMN \`is_verified\` TINYINT(1) NOT NULL DEFAULT 0`
          );
        }
      } finally {
        conn.release();
      }
      schemaReady = true;
    } catch (err) {
      schemaPromise = null;
      throw err;
    }
  })();

  return schemaPromise;
}
