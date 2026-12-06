import { pool } from '../db/index.ts';

let schemaPromise: Promise<void> | null = null;
let schemaReady = false;

export function resetSchemaReadyFlag() {
  schemaReady = false;
  schemaPromise = null;
}

const SCHEMA_STATEMENTS: string[] = [
  // 1. Users & Security
  `CREATE TABLE IF NOT EXISTS "users" (
    "id" serial PRIMARY KEY NOT NULL,
    "uid" text NOT NULL UNIQUE,
    "username" text NOT NULL UNIQUE,
    "email" text UNIQUE,
    "password_hash" text,
    "display_name" text NOT NULL,
    "avatar_url" text,
    "bio" text DEFAULT '',
    "role" text DEFAULT 'user' NOT NULL,
    "membership_tier" text DEFAULT 'Free' NOT NULL,
    "membership_expires_at" timestamp,
    "auto_renew" boolean DEFAULT false NOT NULL,
    "membership_cancelled" boolean DEFAULT false NOT NULL,
    "is_verified" boolean DEFAULT false NOT NULL,
    "is_banned" boolean DEFAULT false NOT NULL,
    "wallet_locked" boolean DEFAULT false NOT NULL,
    "two_factor_enabled" boolean DEFAULT false NOT NULL,
    "two_factor_code" text,
    "recovery_code_hash" text,
    "failed_login_attempts" integer DEFAULT 0 NOT NULL,
    "locked_until" timestamp,
    "referral_code" text NOT NULL UNIQUE,
    "referred_by_user_id" integer,
    "referral_reward_status" text DEFAULT 'none' NOT NULL,
    "loyalty_points" integer DEFAULT 0 NOT NULL,
    "telegram_handle" text,
    "created_at" timestamp DEFAULT now() NOT NULL,
    "updated_at" timestamp DEFAULT now() NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS "user_sessions" (
    "id" serial PRIMARY KEY NOT NULL,
    "session_token_hash" text NOT NULL UNIQUE,
    "user_id" integer NOT NULL REFERENCES "users"("id"),
    "device_name" text NOT NULL,
    "ip_address" text,
    "user_agent" text,
    "is_revoked" boolean DEFAULT false NOT NULL,
    "last_active_at" timestamp DEFAULT now() NOT NULL,
    "expires_at" timestamp NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS "login_logs" (
    "id" serial PRIMARY KEY NOT NULL,
    "user_id" integer REFERENCES "users"("id"),
    "identifier" text NOT NULL,
    "status" text NOT NULL,
    "ip_address" text,
    "device_name" text,
    "reason" text,
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS "security_alerts" (
    "id" serial PRIMARY KEY NOT NULL,
    "user_id" integer NOT NULL REFERENCES "users"("id"),
    "severity" text DEFAULT 'info' NOT NULL,
    "title" text NOT NULL,
    "description" text NOT NULL,
    "is_resolved" boolean DEFAULT false NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,

  // 2. Platform Configuration
  `CREATE TABLE IF NOT EXISTS "platform_settings" (
    "id" serial PRIMARY KEY NOT NULL,
    "app_name" text DEFAULT 'Gcoin Wallet' NOT NULL,
    "logo_url" text DEFAULT '/src/assets/images/gcoin_logo_emblem_1796506368969.jpg',
    "coin_creation_fee_gco" numeric(24, 8) DEFAULT '5.00000000' NOT NULL,
    "creator_allocation_pct" numeric(10, 4) DEFAULT '10.0000' NOT NULL,
    "default_transfer_fee_gco" numeric(24, 8) DEFAULT '0.50000000' NOT NULL,
    "trading_fee_pct" numeric(10, 4) DEFAULT '0.2000' NOT NULL,
    "p2p_fee_pct" numeric(10, 4) DEFAULT '0.2000' NOT NULL,
    "platform_fee_share_pct" numeric(10, 4) DEFAULT '70.0000' NOT NULL,
    "creator_fee_share_pct" numeric(10, 4) DEFAULT '30.0000' NOT NULL,
    "daily_transfer_limit_gco" numeric(24, 8) DEFAULT '50000.00000000' NOT NULL,
    "telegram_channel_url" text DEFAULT 'https://t.me/gcoin_official' NOT NULL,
    "support_url" text DEFAULT 'https://t.me/gcoin_support' NOT NULL,
    "payment_methods_json" text DEFAULT '["Bank Transfer","InstaPay","Vodafone Cash","Wise","Revolut"]' NOT NULL,
    "announcements_json" text DEFAULT '[{"id":"ann-1","title":"GCO Pegged 1:1 USD","titleAr":"عملة GCO مرتبطة 1:1 بالدولار","body":"GCO serves as the core settlement currency across all ecosystem markets.","bodyAr":"تعمل عملة GCO كعملة تسوية أساسية في كافة أسواق المنظومة."}]' NOT NULL,
    "updated_at" timestamp DEFAULT now() NOT NULL
  );`,

  // 3. Coins & Wallets & Treasuries
  `CREATE TABLE IF NOT EXISTS "coins" (
    "id" serial PRIMARY KEY NOT NULL,
    "internal_coin_id" text NOT NULL UNIQUE,
    "symbol" text NOT NULL UNIQUE,
    "name" text NOT NULL,
    "description" text DEFAULT '',
    "logo_url" text,
    "creator_user_id" integer REFERENCES "users"("id"),
    "total_supply" numeric(30, 8) NOT NULL,
    "circulating_supply" numeric(30, 8) NOT NULL,
    "burned_amount" numeric(30, 8) DEFAULT '0.00000000' NOT NULL,
    "creator_allocation_amount" numeric(30, 8) DEFAULT '0.00000000' NOT NULL,
    "creator_allocation_distributed" boolean DEFAULT false NOT NULL,
    "creator_allocation_tx_id" text,
    "creator_allocated_at" timestamp,
    "price_gco" numeric(24, 8) DEFAULT '1.00000000' NOT NULL,
    "is_native" boolean DEFAULT false NOT NULL,
    "is_verified" boolean DEFAULT false NOT NULL,
    "is_featured" boolean DEFAULT false NOT NULL,
    "trading_suspended" boolean DEFAULT false NOT NULL,
    "telegram_url" text,
    "twitter_url" text,
    "website_url" text,
    "social_links_json" text,
    "initial_liquidity_gco" numeric(24, 8) DEFAULT '0.00000000' NOT NULL,
    "initial_liquidity_coin" numeric(30, 8) DEFAULT '0.00000000' NOT NULL,
    "fingerprint_hash" text NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,

  `ALTER TABLE "coins" ADD COLUMN IF NOT EXISTS "is_verified" boolean DEFAULT false NOT NULL;`,

  `CREATE TABLE IF NOT EXISTS "wallets" (
    "id" serial PRIMARY KEY NOT NULL,
    "user_id" integer NOT NULL REFERENCES "users"("id"),
    "coin_id" integer NOT NULL REFERENCES "coins"("id"),
    "available_balance" numeric(30, 8) DEFAULT '0.00000000' NOT NULL,
    "reserved_balance" numeric(30, 8) DEFAULT '0.00000000' NOT NULL,
    "frozen_balance" numeric(30, 8) DEFAULT '0.00000000' NOT NULL,
    "total_cost_basis_gco" numeric(30, 8) DEFAULT '0.00000000' NOT NULL,
    "updated_at" timestamp DEFAULT now() NOT NULL
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "wallets_user_coin_idx" ON "wallets" ("user_id", "coin_id");`,

  `CREATE TABLE IF NOT EXISTS "treasuries" (
    "id" serial PRIMARY KEY NOT NULL,
    "treasury_code" text NOT NULL UNIQUE,
    "name" text NOT NULL,
    "treasury_type" text NOT NULL,
    "coin_id" integer NOT NULL REFERENCES "coins"("id"),
    "balance_coin_id" integer NOT NULL REFERENCES "coins"("id"),
    "owner_user_id" integer REFERENCES "users"("id"),
    "project_id" integer,
    "available_balance" numeric(30, 8) DEFAULT '0.00000000' NOT NULL,
    "reserved_balance" numeric(30, 8) DEFAULT '0.00000000' NOT NULL,
    "total_revenue" numeric(30, 8) DEFAULT '0.00000000' NOT NULL,
    "total_expense" numeric(30, 8) DEFAULT '0.00000000' NOT NULL,
    "monthly_budget" numeric(30, 8) DEFAULT '0.00000000' NOT NULL,
    "financial_goal" numeric(30, 8) DEFAULT '0.00000000' NOT NULL,
    "target_date" text,
    "note" text DEFAULT '',
    "is_shared" boolean DEFAULT false NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL,
    "updated_at" timestamp DEFAULT now() NOT NULL
  );`,

  // 4. Ledger
  `CREATE TABLE IF NOT EXISTS "ledger_transactions" (
    "id" serial PRIMARY KEY NOT NULL,
    "tx_ref" text NOT NULL UNIQUE,
    "idempotency_key" text UNIQUE,
    "tx_type" text NOT NULL,
    "status" text DEFAULT 'committed' NOT NULL,
    "initiator_user_id" integer REFERENCES "users"("id"),
    "coin_id" integer REFERENCES "coins"("id"),
    "reference_type" text,
    "reference_id" text,
    "description" text NOT NULL,
    "fee_total_gco" numeric(24, 8) DEFAULT '0.00000000' NOT NULL,
    "platform_share_gco" numeric(24, 8) DEFAULT '0.00000000' NOT NULL,
    "creator_share_gco" numeric(24, 8) DEFAULT '0.00000000' NOT NULL,
    "reverses_tx_id" integer,
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS "ledger_entries" (
    "id" serial PRIMARY KEY NOT NULL,
    "transaction_id" integer NOT NULL REFERENCES "ledger_transactions"("id"),
    "account_type" text NOT NULL,
    "wallet_id" integer REFERENCES "wallets"("id"),
    "treasury_id" integer REFERENCES "treasuries"("id"),
    "bucket" text DEFAULT 'available' NOT NULL,
    "coin_id" integer NOT NULL REFERENCES "coins"("id"),
    "direction" text NOT NULL,
    "amount" numeric(30, 8) NOT NULL,
    "balance_before" numeric(30, 8) NOT NULL,
    "balance_after" numeric(30, 8) NOT NULL,
    "source_label" text,
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,

  // 5. Notifications
  `CREATE TABLE IF NOT EXISTS "notifications" (
    "id" serial PRIMARY KEY NOT NULL,
    "user_id" integer REFERENCES "users"("id"),
    "target_role" text DEFAULT 'user' NOT NULL,
    "category" text NOT NULL,
    "title" text NOT NULL,
    "body" text NOT NULL,
    "metadata_json" text,
    "is_read" boolean DEFAULT false NOT NULL,
    "is_hidden" boolean DEFAULT false NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,

  // 6. Exchange Pro
  `CREATE TABLE IF NOT EXISTS "exchange_orders" (
    "id" serial PRIMARY KEY NOT NULL,
    "order_ref" text NOT NULL UNIQUE,
    "user_id" integer NOT NULL REFERENCES "users"("id"),
    "base_coin_id" integer NOT NULL REFERENCES "coins"("id"),
    "quote_coin_id" integer NOT NULL REFERENCES "coins"("id"),
    "side" text NOT NULL,
    "order_type" text NOT NULL,
    "price" numeric(24, 8) NOT NULL,
    "stop_price" numeric(24, 8),
    "take_profit_price" numeric(24, 8),
    "quantity" numeric(30, 8) NOT NULL,
    "filled_quantity" numeric(30, 8) DEFAULT '0.00000000' NOT NULL,
    "remaining_quantity" numeric(30, 8) NOT NULL,
    "reserved_amount" numeric(30, 8) DEFAULT '0.00000000' NOT NULL,
    "status" text DEFAULT 'open' NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL,
    "updated_at" timestamp DEFAULT now() NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS "trades" (
    "id" serial PRIMARY KEY NOT NULL,
    "trade_ref" text NOT NULL UNIQUE,
    "base_coin_id" integer NOT NULL REFERENCES "coins"("id"),
    "quote_coin_id" integer NOT NULL REFERENCES "coins"("id"),
    "buy_order_id" integer NOT NULL REFERENCES "exchange_orders"("id"),
    "sell_order_id" integer NOT NULL REFERENCES "exchange_orders"("id"),
    "buyer_id" integer NOT NULL REFERENCES "users"("id"),
    "seller_id" integer NOT NULL REFERENCES "users"("id"),
    "price" numeric(24, 8) NOT NULL,
    "quantity" numeric(30, 8) NOT NULL,
    "total_gco" numeric(30, 8) NOT NULL,
    "fee_gco" numeric(24, 8) NOT NULL,
    "ledger_tx_id" integer REFERENCES "ledger_transactions"("id"),
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,

  // 7. Liquidity & ICO
  `CREATE TABLE IF NOT EXISTS "liquidity_pools" (
    "id" serial PRIMARY KEY NOT NULL,
    "coin_id" integer NOT NULL UNIQUE REFERENCES "coins"("id"),
    "quote_coin_id" integer NOT NULL REFERENCES "coins"("id"),
    "reserve_coin" numeric(30, 8) DEFAULT '0.00000000' NOT NULL,
    "reserve_gco" numeric(30, 8) DEFAULT '0.00000000' NOT NULL,
    "total_lp_shares" numeric(30, 8) DEFAULT '0.00000000' NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL,
    "updated_at" timestamp DEFAULT now() NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS "liquidity_positions" (
    "id" serial PRIMARY KEY NOT NULL,
    "pool_id" integer NOT NULL REFERENCES "liquidity_pools"("id"),
    "user_id" integer NOT NULL REFERENCES "users"("id"),
    "lp_shares" numeric(30, 8) DEFAULT '0.00000000' NOT NULL,
    "deposited_coin" numeric(30, 8) DEFAULT '0.00000000' NOT NULL,
    "deposited_gco" numeric(30, 8) DEFAULT '0.00000000' NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL,
    "updated_at" timestamp DEFAULT now() NOT NULL
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "liq_pos_pool_user_idx" ON "liquidity_positions" ("pool_id", "user_id");`,

  `CREATE TABLE IF NOT EXISTS "ico_campaigns" (
    "id" serial PRIMARY KEY NOT NULL,
    "coin_id" integer NOT NULL REFERENCES "coins"("id"),
    "creator_user_id" integer NOT NULL REFERENCES "users"("id"),
    "title" text NOT NULL,
    "description" text DEFAULT '',
    "price_gco" numeric(24, 8) NOT NULL,
    "target_supply" numeric(30, 8) NOT NULL,
    "sold_amount" numeric(30, 8) DEFAULT '0.00000000' NOT NULL,
    "min_contribution_gco" numeric(24, 8) DEFAULT '1.00000000' NOT NULL,
    "max_contribution_gco" numeric(24, 8) DEFAULT '10000.00000000' NOT NULL,
    "soft_cap_gco" numeric(24, 8) NOT NULL,
    "hard_cap_gco" numeric(24, 8) NOT NULL,
    "raised_gco" numeric(24, 8) DEFAULT '0.00000000' NOT NULL,
    "status" text DEFAULT 'active' NOT NULL,
    "starts_at" timestamp DEFAULT now() NOT NULL,
    "ends_at" timestamp NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS "ico_contributions" (
    "id" serial PRIMARY KEY NOT NULL,
    "campaign_id" integer NOT NULL REFERENCES "ico_campaigns"("id"),
    "user_id" integer NOT NULL REFERENCES "users"("id"),
    "amount_gco" numeric(24, 8) NOT NULL,
    "allocated_coin" numeric(30, 8) NOT NULL,
    "status" text DEFAULT 'frozen' NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,

  // 8. Deposits & Withdrawals
  `CREATE TABLE IF NOT EXISTS "deposits_withdrawals" (
    "id" serial PRIMARY KEY NOT NULL,
    "request_ref" text NOT NULL UNIQUE,
    "user_id" integer NOT NULL REFERENCES "users"("id"),
    "coin_id" integer NOT NULL REFERENCES "coins"("id"),
    "type" text NOT NULL,
    "amount" numeric(30, 8) NOT NULL,
    "payment_method" text NOT NULL,
    "payment_details" text NOT NULL,
    "proof_reference" text,
    "status" text DEFAULT 'pending' NOT NULL,
    "reviewed_by_user_id" integer REFERENCES "users"("id"),
    "review_note" text,
    "ledger_tx_id" integer REFERENCES "ledger_transactions"("id"),
    "created_at" timestamp DEFAULT now() NOT NULL,
    "updated_at" timestamp DEFAULT now() NOT NULL
  );`,

  // 9. P2P & OTC
  `CREATE TABLE IF NOT EXISTS "p2p_ads" (
    "id" serial PRIMARY KEY NOT NULL,
    "user_id" integer NOT NULL REFERENCES "users"("id"),
    "coin_id" integer NOT NULL REFERENCES "coins"("id"),
    "side" text NOT NULL,
    "ad_type" text DEFAULT 'p2p' NOT NULL,
    "price_usd" numeric(24, 8) NOT NULL,
    "min_amount" numeric(30, 8) NOT NULL,
    "max_amount" numeric(30, 8) NOT NULL,
    "available_amount" numeric(30, 8) NOT NULL,
    "payment_methods_json" text NOT NULL,
    "terms" text DEFAULT '',
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS "p2p_trades" (
    "id" serial PRIMARY KEY NOT NULL,
    "trade_ref" text NOT NULL UNIQUE,
    "ad_id" integer NOT NULL REFERENCES "p2p_ads"("id"),
    "buyer_id" integer NOT NULL REFERENCES "users"("id"),
    "seller_id" integer NOT NULL REFERENCES "users"("id"),
    "coin_id" integer NOT NULL REFERENCES "coins"("id"),
    "amount" numeric(30, 8) NOT NULL,
    "price_usd" numeric(24, 8) NOT NULL,
    "total_usd" numeric(30, 8) NOT NULL,
    "payment_method" text NOT NULL,
    "proof_note" text,
    "escrow_amount" numeric(30, 8) NOT NULL,
    "status" text DEFAULT 'pending_payment' NOT NULL,
    "dispute_reason" text,
    "resolved_by_admin_id" integer REFERENCES "users"("id"),
    "rating" integer,
    "created_at" timestamp DEFAULT now() NOT NULL,
    "updated_at" timestamp DEFAULT now() NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS "p2p_messages" (
    "id" serial PRIMARY KEY NOT NULL,
    "p2p_trade_id" integer NOT NULL REFERENCES "p2p_trades"("id"),
    "sender_id" integer NOT NULL REFERENCES "users"("id"),
    "message" text NOT NULL,
    "is_system" boolean DEFAULT false NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,

  // 10. Earn & Tasks
  `CREATE TABLE IF NOT EXISTS "earn_products" (
    "id" serial PRIMARY KEY NOT NULL,
    "title" text NOT NULL,
    "coin_id" integer NOT NULL REFERENCES "coins"("id"),
    "reward_coin_id" integer NOT NULL REFERENCES "coins"("id"),
    "type" text NOT NULL,
    "duration_days" integer DEFAULT 0 NOT NULL,
    "apr_pct" numeric(10, 4) NOT NULL,
    "reward_source_treasury_id" integer REFERENCES "treasuries"("id"),
    "reward_budget_remaining" numeric(30, 8) DEFAULT '0.00000000' NOT NULL,
    "min_amount" numeric(30, 8) DEFAULT '1.00000000' NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS "earn_subscriptions" (
    "id" serial PRIMARY KEY NOT NULL,
    "product_id" integer NOT NULL REFERENCES "earn_products"("id"),
    "user_id" integer NOT NULL REFERENCES "users"("id"),
    "amount" numeric(30, 8) NOT NULL,
    "earned_reward" numeric(30, 8) DEFAULT '0.00000000' NOT NULL,
    "status" text DEFAULT 'active' NOT NULL,
    "matures_at" timestamp,
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS "user_tasks" (
    "id" serial PRIMARY KEY NOT NULL,
    "user_id" integer NOT NULL REFERENCES "users"("id"),
    "task_code" text NOT NULL,
    "period_key" text NOT NULL,
    "points_awarded" integer DEFAULT 0 NOT NULL,
    "gco_rewarded" numeric(24, 8) DEFAULT '0.00000000' NOT NULL,
    "completed_at" timestamp DEFAULT now() NOT NULL
  );`,

  // 11. Projects & Scheduled Transfers
  `CREATE TABLE IF NOT EXISTS "projects" (
    "id" serial PRIMARY KEY NOT NULL,
    "slug" text NOT NULL UNIQUE,
    "name" text NOT NULL,
    "description" text NOT NULL,
    "category" text NOT NULL,
    "owner_user_id" integer NOT NULL REFERENCES "users"("id"),
    "treasury_id" integer REFERENCES "treasuries"("id"),
    "funding_goal_gco" numeric(30, 8) NOT NULL,
    "raised_gco" numeric(30, 8) DEFAULT '0.00000000' NOT NULL,
    "equity_offered_pct" numeric(10, 4) DEFAULT '10.0000' NOT NULL,
    "realized_profit_gco" numeric(30, 8) DEFAULT '0.00000000' NOT NULL,
    "status" text DEFAULT 'active' NOT NULL,
    "cover_image" text,
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS "project_members" (
    "id" serial PRIMARY KEY NOT NULL,
    "project_id" integer NOT NULL REFERENCES "projects"("id"),
    "user_id" integer NOT NULL REFERENCES "users"("id"),
    "role" text DEFAULT 'member' NOT NULL,
    "can_approve_expense" boolean DEFAULT false NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS "project_contributions" (
    "id" serial PRIMARY KEY NOT NULL,
    "project_id" integer NOT NULL REFERENCES "projects"("id"),
    "user_id" integer NOT NULL REFERENCES "users"("id"),
    "amount_gco" numeric(30, 8) NOT NULL,
    "share_pct" numeric(10, 4) NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS "treasury_approvals" (
    "id" serial PRIMARY KEY NOT NULL,
    "treasury_id" integer NOT NULL REFERENCES "treasuries"("id"),
    "requested_by_user_id" integer NOT NULL REFERENCES "users"("id"),
    "recipient_user_id" integer NOT NULL REFERENCES "users"("id"),
    "coin_id" integer NOT NULL REFERENCES "coins"("id"),
    "amount" numeric(30, 8) NOT NULL,
    "purpose" text NOT NULL,
    "status" text DEFAULT 'pending' NOT NULL,
    "approved_by_user_id" integer REFERENCES "users"("id"),
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS "scheduled_transfers" (
    "id" serial PRIMARY KEY NOT NULL,
    "user_id" integer NOT NULL REFERENCES "users"("id"),
    "treasury_id" integer REFERENCES "treasuries"("id"),
    "recipient_user_id" integer NOT NULL REFERENCES "users"("id"),
    "coin_id" integer NOT NULL REFERENCES "coins"("id"),
    "amount" numeric(30, 8) NOT NULL,
    "interval_days" integer DEFAULT 30 NOT NULL,
    "note" text DEFAULT '',
    "next_run_at" timestamp NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,

  // 12. Community
  `CREATE TABLE IF NOT EXISTS "community_posts" (
    "id" serial PRIMARY KEY NOT NULL,
    "user_id" integer NOT NULL REFERENCES "users"("id"),
    "group_id" integer,
    "content" text NOT NULL,
    "coin_tag" text,
    "likes_count" integer DEFAULT 0 NOT NULL,
    "comments_count" integer DEFAULT 0 NOT NULL,
    "is_hidden" boolean DEFAULT false NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS "community_comments" (
    "id" serial PRIMARY KEY NOT NULL,
    "post_id" integer NOT NULL REFERENCES "community_posts"("id"),
    "user_id" integer NOT NULL REFERENCES "users"("id"),
    "content" text NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS "community_likes" (
    "id" serial PRIMARY KEY NOT NULL,
    "post_id" integer NOT NULL REFERENCES "community_posts"("id"),
    "user_id" integer NOT NULL REFERENCES "users"("id"),
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "comm_like_post_user_idx" ON "community_likes" ("post_id", "user_id");`,

  `CREATE TABLE IF NOT EXISTS "community_follows" (
    "id" serial PRIMARY KEY NOT NULL,
    "follower_id" integer NOT NULL REFERENCES "users"("id"),
    "following_id" integer NOT NULL REFERENCES "users"("id"),
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "comm_follow_pair_idx" ON "community_follows" ("follower_id", "following_id");`,

  `CREATE TABLE IF NOT EXISTS "community_groups" (
    "id" serial PRIMARY KEY NOT NULL,
    "name" text NOT NULL,
    "description" text NOT NULL,
    "owner_user_id" integer NOT NULL REFERENCES "users"("id"),
    "members_count" integer DEFAULT 1 NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS "direct_messages" (
    "id" serial PRIMARY KEY NOT NULL,
    "sender_id" integer NOT NULL REFERENCES "users"("id"),
    "receiver_id" integer NOT NULL REFERENCES "users"("id"),
    "message" text NOT NULL,
    "is_read" boolean DEFAULT false NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS "content_reports" (
    "id" serial PRIMARY KEY NOT NULL,
    "reporter_id" integer NOT NULL REFERENCES "users"("id"),
    "target_type" text NOT NULL,
    "target_id" integer NOT NULL,
    "reason" text NOT NULL,
    "status" text DEFAULT 'open' NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,

  // 13. Mini-Apps & Developer Portal
  `CREATE TABLE IF NOT EXISTS "mini_apps" (
    "id" serial PRIMARY KEY NOT NULL,
    "developer_user_id" integer NOT NULL REFERENCES "users"("id"),
    "name" text NOT NULL,
    "description" text NOT NULL,
    "category" text NOT NULL,
    "permissions_json" text DEFAULT '["read:balance"]' NOT NULL,
    "endpoint_url" text NOT NULL,
    "status" text DEFAULT 'pending' NOT NULL,
    "rating_sum" integer DEFAULT 0 NOT NULL,
    "rating_count" integer DEFAULT 0 NOT NULL,
    "install_count" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS "developer_api_keys" (
    "id" serial PRIMARY KEY NOT NULL,
    "user_id" integer NOT NULL REFERENCES "users"("id"),
    "name" text NOT NULL,
    "key_prefix" text NOT NULL,
    "key_hash" text NOT NULL UNIQUE,
    "permissions" text DEFAULT 'read' NOT NULL,
    "rate_limit_per_min" integer DEFAULT 60 NOT NULL,
    "is_sandbox" boolean DEFAULT false NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "last_used_at" timestamp,
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS "developer_webhooks" (
    "id" serial PRIMARY KEY NOT NULL,
    "user_id" integer NOT NULL REFERENCES "users"("id"),
    "url" text NOT NULL,
    "events_json" text NOT NULL,
    "secret_hash" text NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS "api_usage_logs" (
    "id" serial PRIMARY KEY NOT NULL,
    "api_key_id" integer NOT NULL REFERENCES "developer_api_keys"("id"),
    "endpoint" text NOT NULL,
    "method" text NOT NULL,
    "status_code" integer NOT NULL,
    "latency_ms" integer NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,

  // 14. Support & Audit Logs
  `CREATE TABLE IF NOT EXISTS "support_tickets" (
    "id" serial PRIMARY KEY NOT NULL,
    "ticket_ref" text NOT NULL UNIQUE,
    "user_id" integer NOT NULL REFERENCES "users"("id"),
    "subject" text NOT NULL,
    "category" text NOT NULL,
    "priority" text DEFAULT 'normal' NOT NULL,
    "status" text DEFAULT 'open' NOT NULL,
    "assigned_admin_id" integer REFERENCES "users"("id"),
    "created_at" timestamp DEFAULT now() NOT NULL,
    "updated_at" timestamp DEFAULT now() NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS "ticket_messages" (
    "id" serial PRIMARY KEY NOT NULL,
    "ticket_id" integer NOT NULL REFERENCES "support_tickets"("id"),
    "sender_id" integer NOT NULL REFERENCES "users"("id"),
    "is_staff" boolean DEFAULT false NOT NULL,
    "message" text NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS "audit_logs" (
    "id" serial PRIMARY KEY NOT NULL,
    "actor_user_id" integer REFERENCES "users"("id"),
    "action" text NOT NULL,
    "target_type" text NOT NULL,
    "target_id" text NOT NULL,
    "details_json" text,
    "ip_address" text,
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,

  // 15. Merchant Pay, Personal Budget, Price Alerts, Watchlists & Learn Center
  `CREATE TABLE IF NOT EXISTS "merchant_payment_requests" (
    "id" serial PRIMARY KEY NOT NULL,
    "request_code" text NOT NULL UNIQUE,
    "merchant_user_id" integer NOT NULL REFERENCES "users"("id"),
    "amount_gco" numeric(24, 8) NOT NULL,
    "description" text NOT NULL,
    "status" text DEFAULT 'open' NOT NULL,
    "payer_user_id" integer REFERENCES "users"("id"),
    "ledger_tx_id" integer REFERENCES "ledger_transactions"("id"),
    "paid_at" timestamp,
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS "budget_entries" (
    "id" serial PRIMARY KEY NOT NULL,
    "user_id" integer NOT NULL REFERENCES "users"("id"),
    "type" text NOT NULL,
    "category" text NOT NULL,
    "amount_gco" numeric(24, 8) NOT NULL,
    "note" text DEFAULT '',
    "month_key" text NOT NULL,
    "entry_date" text NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS "budget_limits" (
    "id" serial PRIMARY KEY NOT NULL,
    "user_id" integer NOT NULL REFERENCES "users"("id"),
    "category" text NOT NULL,
    "limit_gco" numeric(24, 8) NOT NULL,
    "month_key" text NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "budget_limit_user_cat_month_idx" ON "budget_limits" ("user_id", "category", "month_key");`,

  `CREATE TABLE IF NOT EXISTS "price_alerts" (
    "id" serial PRIMARY KEY NOT NULL,
    "user_id" integer NOT NULL REFERENCES "users"("id"),
    "coin_id" integer NOT NULL REFERENCES "coins"("id"),
    "condition" text NOT NULL,
    "target_price_gco" numeric(24, 8) NOT NULL,
    "is_triggered" boolean DEFAULT false NOT NULL,
    "triggered_at" timestamp,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS "learn_articles" (
    "id" serial PRIMARY KEY NOT NULL,
    "category" text NOT NULL,
    "title" text NOT NULL,
    "summary" text DEFAULT '',
    "content" text NOT NULL,
    "author_user_id" integer REFERENCES "users"("id"),
    "is_published" boolean DEFAULT true NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS "user_watchlists" (
    "id" serial PRIMARY KEY NOT NULL,
    "user_id" integer NOT NULL REFERENCES "users"("id"),
    "coin_id" integer NOT NULL REFERENCES "coins"("id"),
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "watchlist_user_coin_idx" ON "user_watchlists" ("user_id", "coin_id");`,
];

/**
 * Automatically creates all PostgreSQL tables and indexes if the database is fresh
 * (zero manual CLI migration required when uploading files to Hostinger).
 */
export async function ensureDatabaseSchema(): Promise<void> {
  if (schemaReady) return;
  if (schemaPromise) return schemaPromise;

  schemaPromise = (async () => {
    try {
      const client = await pool.connect();
      try {
        // Fast read-only check: if core & latest tables + columns already exist, skip DDL
        const check = await client.query(`
          SELECT
            to_regclass('public.users') AS users_tbl,
            to_regclass('public.coins') AS coins_tbl,
            to_regclass('public.user_watchlists') AS watch_tbl,
            EXISTS (
              SELECT 1 FROM information_schema.columns
              WHERE table_schema = 'public' AND table_name = 'coins' AND column_name = 'is_verified'
            ) AS has_is_verified
        `);
        const row = check.rows[0];
        if (row?.users_tbl && row?.coins_tbl && row?.watch_tbl && row?.has_is_verified) {
          schemaReady = true;
          return;
        }

        for (const stmt of SCHEMA_STATEMENTS) {
          await client.query(stmt);
        }
      } finally {
        client.release();
      }
      schemaReady = true;
    } catch (err) {
      schemaPromise = null;
      throw err;
    }
  })();

  return schemaPromise;
}
