import crypto from 'crypto';
import { Router } from 'express';
import { and, asc, desc, eq, inArray, or, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  apiUsageLogs,
  coins,
  communityComments,
  communityFollows,
  communityGroups,
  communityLikes,
  communityPosts,
  contentReports,
  developerApiKeys,
  developerWebhooks,
  directMessages,
  earnProducts,
  earnSubscriptions,
  exchangeOrders,
  learnArticles,
  ledgerEntries,
  ledgerTransactions,
  liquidityPools,
  miniApps,
  notifications,
  p2pTrades,
  priceAlerts,
  projectContributions,
  projectMembers,
  projects,
  supportTickets,
  ticketMessages,
  trades,
  treasuries,
  userTasks,
  users,
  wallets,
} from '../../db/schema.ts';
import { AuthedRequest, hashToken, requireAuth } from '../auth.ts';
import {
  executeLedgerTx,
  getCoinTreasuries,
  getGcoCoin,
  recordAndDispatchNotifications,
} from '../ledger.ts';
import { formatUnits, parseUnits } from '../math.ts';
import { emitToUser } from '../realtime.ts';
import {
  createProjectWithTreasury,
  fundProject,
  redeemEarnSubscription,
  subscribeEarnProduct,
} from '../services/ecosystemService.ts';
import { evaluatePriceAlertsForCoin } from '../services/priceAlertHelper.ts';

export const ecosystemRouter = Router();
ecosystemRouter.use(requireAuth);

// 1. Earn & Launchpool
ecosystemRouter.get('/earn', async (req: AuthedRequest, res) => {
  const products = await db
    .select({
      product: earnProducts,
      coinSymbol: coins.symbol,
    })
    .from(earnProducts)
    .innerJoin(coins, eq(earnProducts.coinId, coins.id))
    .where(eq(earnProducts.isActive, true));

  const subscriptions = await db
    .select()
    .from(earnSubscriptions)
    .where(eq(earnSubscriptions.userId, req.authUser!.id))
    .orderBy(desc(earnSubscriptions.createdAt));

  res.json({ products, subscriptions });
});

ecosystemRouter.post('/earn/subscribe', async (req: AuthedRequest, res) => {
  try {
    const sub = await subscribeEarnProduct({
      userId: req.authUser!.id,
      productId: Number(req.body?.productId),
      amount: req.body?.amount,
    });
    res.status(201).json({ subscription: sub });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Earn subscription failed' });
  }
});

ecosystemRouter.post('/earn/subscriptions/:id/redeem', async (req: AuthedRequest, res) => {
  try {
    const sub = await redeemEarnSubscription({
      userId: req.authUser!.id,
      subscriptionId: Number(req.params.id),
    });
    res.json({ subscription: sub });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Redemption failed' });
  }
});

// 2. Referrals, Tasks, Loyalty & Achievements
ecosystemRouter.get('/rewards', async (req: AuthedRequest, res) => {
  const userId = req.authUser!.id;
  const invited = await db
    .select({
      id: users.id,
      username: users.username,
      displayName: users.displayName,
      referralRewardStatus: users.referralRewardStatus,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.referredByUserId, userId));

  const completedTasks = await db
    .select()
    .from(userTasks)
    .where(eq(userTasks.userId, userId))
    .orderBy(desc(userTasks.completedAt));

  const pendingCount = invited.filter((u) => u.referralRewardStatus === 'pending').length;
  const approvedCount = invited.filter((u) => u.referralRewardStatus === 'approved').length;
  const earnedGco = (approvedCount * 2).toFixed(2);

  const [me] = await db.select().from(users).where(eq(users.id, userId));
  res.json({
    referralCode: me.referralCode,
    loyaltyPoints: me.loyaltyPoints,
    invitedUsers: invited,
    completedTasks,
    referralStats: {
      invitedCount: invited.length,
      pendingCount,
      approvedCount,
      earnedGco,
      rewardPerReferralGco: '2',
    },
  });
});

ecosystemRouter.post('/rewards/claim-task', async (req: AuthedRequest, res) => {
  try {
    const userId = req.authUser!.id;
    const taskCode = String(req.body?.taskCode || '');
    const catalog: Record<string, { points: number; gco: string; period: 'daily' | 'weekly' }> = {
      DAILY_CHECKIN: { points: 10, gco: '0.10000000', period: 'daily' },
      WEEKLY_TRADER: { points: 50, gco: '0.50000000', period: 'weekly' },
      COMMUNITY_ENGAGE: { points: 20, gco: '0.20000000', period: 'daily' },
    };
    const spec = catalog[taskCode];
    if (!spec) return res.status(400).json({ error: 'Unknown task code' });

    const now = new Date();
    const periodKey =
      spec.period === 'daily'
        ? now.toISOString().slice(0, 10)
        : `${now.getUTCFullYear()}-W${Math.ceil(now.getUTCDate() / 7)}`;

    const existing = await db
      .select()
      .from(userTasks)
      .where(
        and(
          eq(userTasks.userId, userId),
          eq(userTasks.taskCode, taskCode),
          eq(userTasks.periodKey, periodKey)
        )
      )
      .limit(1);
    if (existing.length > 0) {
      return res.status(400).json({ error: 'Task reward already claimed for this period' });
    }

    await db.transaction(async (tx) => {
      const gco = await getGcoCoin(tx);
      const [rewardsTr] = await tx
        .select()
        .from(treasuries)
        .where(eq(treasuries.treasuryCode, 'TR-GCO-REWARDS'))
        .limit(1);
      if (!rewardsTr) throw new Error('Rewards pool treasury unavailable');

      await executeLedgerTx(tx, {
        txType: 'task_reward',
        initiatorUserId: userId,
        coinId: gco.id,
        idempotencyKey: `TASK:${userId}:${taskCode}:${periodKey}`,
        description: `Task reward ${taskCode} (${periodKey})`,
        postings: [
          {
            accountType: 'treasury',
            treasuryId: rewardsTr.id,
            coinId: gco.id,
            direction: 'debit',
            amountUnits: parseUnits(spec.gco),
            sourceLabel: `task_reward:${taskCode}`,
          },
          {
            accountType: 'user_wallet',
            userId,
            coinId: gco.id,
            direction: 'credit',
            amountUnits: parseUnits(spec.gco),
            sourceLabel: `task_reward:${taskCode}`,
          },
        ],
      });

      await tx.insert(userTasks).values({
        userId,
        taskCode,
        periodKey,
        pointsAwarded: spec.points,
        gcoRewarded: spec.gco,
      });

      await tx
        .update(users)
        .set({ loyaltyPoints: sql`${users.loyaltyPoints} + ${spec.points}` })
        .where(eq(users.id, userId));
    });

    emitToUser(userId, 'wallet:updated', { taskReward: taskCode });
    res.json({ ok: true, points: spec.points, gcoRewarded: spec.gco });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Task claim failed' });
  }
});

// 3. Projects & Businesses
ecosystemRouter.get('/projects', async (req: AuthedRequest, res) => {
  const allProjects = await db
    .select({
      project: projects,
      ownerUsername: users.username,
      treasuryBalance: treasuries.availableBalance,
    })
    .from(projects)
    .innerJoin(users, eq(projects.ownerUserId, users.id))
    .leftJoin(treasuries, eq(projects.treasuryId, treasuries.id))
    .orderBy(desc(projects.createdAt));

  const myContributions = await db
    .select()
    .from(projectContributions)
    .where(eq(projectContributions.userId, req.authUser!.id));

  res.json({ projects: allProjects, myContributions });
});

ecosystemRouter.post('/projects', async (req: AuthedRequest, res) => {
  try {
    const result = await createProjectWithTreasury({
      ownerUserId: req.authUser!.id,
      ...req.body,
    });
    res.status(201).json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Project creation failed' });
  }
});

ecosystemRouter.post('/projects/:id/fund', async (req: AuthedRequest, res) => {
  try {
    const contrib = await fundProject({
      userId: req.authUser!.id,
      projectId: Number(req.params.id),
      amountGco: req.body?.amountGco,
    });
    res.status(201).json({ contribution: contrib });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Project funding failed' });
  }
});

ecosystemRouter.post('/projects/:id/distribute-profit', async (req: AuthedRequest, res) => {
  try {
    const projectId = Number(req.params.id);
    const profitUnits = parseUnits(req.body?.amountGco);
    if (profitUnits <= 0n) throw new Error('Profit distribution amount must be positive');

    const count = await db.transaction(async (tx) => {
      const gco = await getGcoCoin(tx);
      const [project] = await tx.select().from(projects).where(eq(projects.id, projectId));
      if (!project || project.ownerUserId !== req.authUser!.id || !project.treasuryId) {
        throw new Error('Only project owner can distribute realized profits');
      }

      const contribs = await tx
        .select()
        .from(projectContributions)
        .where(eq(projectContributions.projectId, projectId));
      if (contribs.length === 0) throw new Error('No investors to distribute profits to');

      const totalRaised = parseUnits(project.raisedGco);
      if (totalRaised <= 0n) throw new Error('Project has zero raised capital');

      for (const c of contribs) {
        const shareAmount = (profitUnits * parseUnits(c.amountGco)) / totalRaised;
        if (shareAmount <= 0n) continue;
        await executeLedgerTx(tx, {
          txType: 'project_dividend',
          initiatorUserId: req.authUser!.id,
          coinId: gco.id,
          referenceType: 'project',
          referenceId: String(project.id),
          description: `Realized profit distribution from ${project.name}`,
          postings: [
            {
              accountType: 'treasury',
              treasuryId: project.treasuryId,
              coinId: gco.id,
              direction: 'debit',
              amountUnits: shareAmount,
              sourceLabel: 'project_profit_payout',
            },
            {
              accountType: 'user_wallet',
              userId: c.userId,
              coinId: gco.id,
              direction: 'credit',
              amountUnits: shareAmount,
              sourceLabel: 'project_dividend_received',
            },
          ],
        });
      }

      await tx
        .update(projects)
        .set({ realizedProfitGco: formatUnits(parseUnits(project.realizedProfitGco) + profitUnits) })
        .where(eq(projects.id, projectId));
      return contribs.length;
    });

    res.json({ distributedToContributors: count });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Profit distribution failed' });
  }
});

ecosystemRouter.post('/projects/:id/members', async (req: AuthedRequest, res) => {
  try {
    const projectId = Number(req.params.id);
    const [project] = await db.select().from(projects).where(eq(projects.id, projectId));
    if (!project || project.ownerUserId !== req.authUser!.id) {
      return res.status(403).json({ error: 'Only project owner can add team members' });
    }
    const [memberUser] = await db
      .select()
      .from(users)
      .where(eq(users.username, String(req.body?.username || '').trim()));
    if (!memberUser) return res.status(404).json({ error: 'User not found' });

    const [{ id: memberId }] = await db
      .insert(projectMembers)
      .values({
        projectId,
        userId: memberUser.id,
        role: String(req.body?.role || 'member'),
        canApproveExpense: Boolean(req.body?.canApproveExpense),
      })
      .$returningId();
    const [created] = await db.select().from(projectMembers).where(eq(projectMembers.id, memberId));
    res.status(201).json({ member: created });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to add member' });
  }
});

// 4. Community, Profiles, Groups & Private DMs
ecosystemRouter.get('/community', async (req: AuthedRequest, res) => {
  const posts = await db
    .select({
      post: communityPosts,
      authorUsername: users.username,
      authorDisplayName: users.displayName,
      authorAvatar: users.avatarUrl,
      authorVerified: users.isVerified,
    })
    .from(communityPosts)
    .innerJoin(users, eq(communityPosts.userId, users.id))
    .where(eq(communityPosts.isHidden, false))
    .orderBy(desc(communityPosts.createdAt))
    .limit(40);

  const groups = await db.select().from(communityGroups).orderBy(desc(communityGroups.membersCount));

  const directory = await db
    .select({
      id: users.id,
      uid: users.uid,
      username: users.username,
      displayName: users.displayName,
      avatarUrl: users.avatarUrl,
      isVerified: users.isVerified,
      membershipTier: users.membershipTier,
    })
    .from(users)
    .limit(30);

  const myFollows = await db
    .select()
    .from(communityFollows)
    .where(eq(communityFollows.followerId, req.authUser!.id));

  res.json({ posts, groups, directory, followingIds: myFollows.map((f) => f.followingId) });
});

ecosystemRouter.post('/community/posts', async (req: AuthedRequest, res) => {
  const content = String(req.body?.content || '').trim();
  if (!content) return res.status(400).json({ error: 'Post content required' });
  const [{ id: postId }] = await db
    .insert(communityPosts)
    .values({
      userId: req.authUser!.id,
      groupId: req.body?.groupId ? Number(req.body.groupId) : null,
      content,
      coinTag: req.body?.coinTag ? String(req.body.coinTag).toUpperCase() : null,
    })
    .$returningId();
  const [created] = await db.select().from(communityPosts).where(eq(communityPosts.id, postId));
  res.status(201).json({ post: created });
});

ecosystemRouter.post('/community/posts/:id/like', async (req: AuthedRequest, res) => {
  const postId = Number(req.params.id);
  const existing = await db
    .select()
    .from(communityLikes)
    .where(and(eq(communityLikes.postId, postId), eq(communityLikes.userId, req.authUser!.id)))
    .limit(1);

  if (existing.length > 0) {
    return res.json({ liked: true });
  }
  await db.insert(communityLikes).values({ postId, userId: req.authUser!.id });
  await db
    .update(communityPosts)
    .set({ likesCount: sql`${communityPosts.likesCount} + 1` })
    .where(eq(communityPosts.id, postId));
  res.json({ liked: true });
});

ecosystemRouter.get('/community/posts/:id/comments', async (req, res) => {
  const rows = await db
    .select({ comment: communityComments, username: users.username })
    .from(communityComments)
    .innerJoin(users, eq(communityComments.userId, users.id))
    .where(eq(communityComments.postId, Number(req.params.id)))
    .orderBy(asc(communityComments.createdAt));
  res.json({ comments: rows });
});

ecosystemRouter.post('/community/posts/:id/comment', async (req: AuthedRequest, res) => {
  const postId = Number(req.params.id);
  const content = String(req.body?.content || '').trim();
  if (!content) return res.status(400).json({ error: 'Comment required' });
  const [{ id: commentId }] = await db
    .insert(communityComments)
    .values({ postId, userId: req.authUser!.id, content })
    .$returningId();
  const [created] = await db.select().from(communityComments).where(eq(communityComments.id, commentId));
  await db
    .update(communityPosts)
    .set({ commentsCount: sql`${communityPosts.commentsCount} + 1` })
    .where(eq(communityPosts.id, postId));
  res.status(201).json({ comment: created });
});

ecosystemRouter.post('/community/follow/:userId', async (req: AuthedRequest, res) => {
  const targetId = Number(req.params.userId);
  if (targetId === req.authUser!.id) return res.status(400).json({ error: 'Cannot follow yourself' });
  await db
    .insert(communityFollows)
    .values({ followerId: req.authUser!.id, followingId: targetId })
    .onDuplicateKeyUpdate({ set: { id: sql`${communityFollows.id}` } });
  res.json({ following: true });
});

ecosystemRouter.post('/community/groups', async (req: AuthedRequest, res) => {
  const [{ id: groupId }] = await db
    .insert(communityGroups)
    .values({
      name: String(req.body?.name || '').trim(),
      description: String(req.body?.description || '').trim(),
      ownerUserId: req.authUser!.id,
    })
    .$returningId();
  const [created] = await db.select().from(communityGroups).where(eq(communityGroups.id, groupId));
  res.status(201).json({ group: created });
});

ecosystemRouter.get('/community/dm/:peerId', async (req: AuthedRequest, res) => {
  const me = req.authUser!.id;
  const peer = Number(req.params.peerId);
  const msgs = await db
    .select()
    .from(directMessages)
    .where(
      or(
        and(eq(directMessages.senderId, me), eq(directMessages.receiverId, peer)),
        and(eq(directMessages.senderId, peer), eq(directMessages.receiverId, me))
      )
    )
    .orderBy(asc(directMessages.createdAt));
  res.json({ messages: msgs });
});

ecosystemRouter.post('/community/dm/:peerId', async (req: AuthedRequest, res) => {
  const me = req.authUser!.id;
  const peer = Number(req.params.peerId);
  const message = String(req.body?.message || '').trim();
  if (!message) return res.status(400).json({ error: 'Message required' });
  const [{ id: dmId }] = await db
    .insert(directMessages)
    .values({ senderId: me, receiverId: peer, message })
    .$returningId();
  const [created] = await db.select().from(directMessages).where(eq(directMessages.id, dmId));
  emitToUser(peer, 'dm:new', created);
  res.status(201).json({ message: created });
});

ecosystemRouter.post('/community/reports', async (req: AuthedRequest, res) => {
  const [{ id: reportId }] = await db
    .insert(contentReports)
    .values({
      reporterId: req.authUser!.id,
      targetType: String(req.body?.targetType || 'post'),
      targetId: Number(req.body?.targetId),
      reason: String(req.body?.reason || 'Inappropriate content'),
    })
    .$returningId();
  const [created] = await db.select().from(contentReports).where(eq(contentReports.id, reportId));
  res.status(201).json({ report: created });
});

// 5. Memberships & Mini-App Store (Exact Screenshot Pricing: 50 / 120 / 300 / 800 GCO)
const TIER_PRICES: Record<string, { monthly: string; annual: string; feeDiscountPct: number }> = {
  Silver: { monthly: '50.00000000', annual: '500.00000000', feeDiscountPct: 10 },
  Gold: { monthly: '120.00000000', annual: '1200.00000000', feeDiscountPct: 25 },
  Platinum: { monthly: '300.00000000', annual: '3000.00000000', feeDiscountPct: 40 },
  VIP: { monthly: '800.00000000', annual: '8000.00000000', feeDiscountPct: 60 },
};

ecosystemRouter.get('/memberships', async (req: AuthedRequest, res) => {
  const [me] = await db.select().from(users).where(eq(users.id, req.authUser!.id));
  res.json({
    currentTier: me?.membershipTier || req.authUser!.membershipTier,
    expiresAt: me?.membershipExpiresAt ?? null,
    autoRenew: Boolean(me?.autoRenew),
    membershipCancelled: Boolean(me?.membershipCancelled),
    tiers: TIER_PRICES,
  });
});

ecosystemRouter.post('/memberships/upgrade', async (req: AuthedRequest, res) => {
  try {
    const tier = String(req.body?.tier || '');
    const billing = req.body?.billing === 'annual' ? 'annual' : 'monthly';
    const spec = TIER_PRICES[tier];
    if (!spec) return res.status(400).json({ error: 'Invalid membership tier' });
    const priceUnits = parseUnits(spec[billing]);

    const expires = new Date(Date.now() + (billing === 'annual' ? 365 : 30) * 86400_000);
    await db.transaction(async (tx) => {
      const gco = await getGcoCoin(tx);
      const gcoTr = await getCoinTreasuries(tx, gco.id);
      if (!gcoTr.platformEarnings) throw new Error('Platform earnings treasury missing');

      await executeLedgerTx(tx, {
        txType: 'membership_purchase',
        initiatorUserId: req.authUser!.id,
        coinId: gco.id,
        description: `Upgrade to ${tier} (${billing}) membership`,
        feeTotalGco: priceUnits,
        platformShareGco: priceUnits,
        postings: [
          {
            accountType: 'user_wallet',
            userId: req.authUser!.id,
            coinId: gco.id,
            direction: 'debit',
            amountUnits: priceUnits,
            sourceLabel: `membership_${tier.toLowerCase()}`,
          },
          {
            accountType: 'treasury',
            treasuryId: gcoTr.platformEarnings.id,
            coinId: gco.id,
            direction: 'credit',
            amountUnits: priceUnits,
            sourceLabel: `membership_${tier.toLowerCase()}`,
          },
        ],
      });

      await tx
        .update(users)
        .set({
          membershipTier: tier,
          membershipExpiresAt: expires,
          membershipCancelled: false,
          autoRenew: true,
        })
        .where(eq(users.id, req.authUser!.id));
    });

    emitToUser(req.authUser!.id, 'wallet:updated', { membershipTier: tier });
    res.json({ membershipTier: tier, expiresAt: expires, autoRenew: true, membershipCancelled: false });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Membership upgrade failed' });
  }
});

ecosystemRouter.post('/memberships/cancel', async (req: AuthedRequest, res) => {
  await db
    .update(users)
    .set({
      membershipCancelled: true,
      autoRenew: false,
    })
    .where(eq(users.id, req.authUser!.id));
  res.json({ membershipCancelled: true, autoRenew: false });
});

ecosystemRouter.post('/memberships/auto-renew', async (req: AuthedRequest, res) => {
  const enabled = Boolean(req.body?.enabled);
  await db
    .update(users)
    .set({
      autoRenew: enabled,
      ...(enabled ? { membershipCancelled: false } : {}),
    })
    .where(eq(users.id, req.authUser!.id));
  res.json({ autoRenew: enabled });
});

ecosystemRouter.get('/mini-apps', async (_req, res) => {
  const apps = await db
    .select({
      app: miniApps,
      developerUsername: users.username,
    })
    .from(miniApps)
    .innerJoin(users, eq(miniApps.developerUserId, users.id))
    .orderBy(desc(miniApps.createdAt));
  res.json({ apps });
});

ecosystemRouter.post('/mini-apps', async (req: AuthedRequest, res) => {
  const { name, description, category, endpointUrl, permissions } = req.body ?? {};
  if (!name || !endpointUrl) return res.status(400).json({ error: 'Name and endpoint URL required' });
  const [{ id: appId }] = await db
    .insert(miniApps)
    .values({
      developerUserId: req.authUser!.id,
      name: String(name).trim(),
      description: String(description || '').trim(),
      category: String(category || 'Finance'),
      endpointUrl: String(endpointUrl).trim(),
      permissionsJson: JSON.stringify(Array.isArray(permissions) ? permissions : ['read:balance']),
      status: 'pending',
    })
    .$returningId();
  const [created] = await db.select().from(miniApps).where(eq(miniApps.id, appId));
  res.status(201).json({ app: created });
});

ecosystemRouter.post('/mini-apps/:id/rate', async (req: AuthedRequest, res) => {
  const appId = Number(req.params.id);
  const rating = Math.min(5, Math.max(1, Number(req.body?.rating || 5)));
  await db
    .update(miniApps)
    .set({
      ratingSum: sql`${miniApps.ratingSum} + ${rating}`,
      ratingCount: sql`${miniApps.ratingCount} + 1`,
    })
    .where(eq(miniApps.id, appId));
  const [updated] = await db.select().from(miniApps).where(eq(miniApps.id, appId));
  res.json({ app: updated });
});

ecosystemRouter.post('/mini-apps/:id/install', async (req: AuthedRequest, res) => {
  const appId = Number(req.params.id);
  await db
    .update(miniApps)
    .set({ installCount: sql`${miniApps.installCount} + 1` })
    .where(eq(miniApps.id, appId));
  const [updated] = await db.select().from(miniApps).where(eq(miniApps.id, appId));
  res.json({ app: updated });
});

// 6. Developer Portal (API Keys, Webhooks, Sandbox & Usage Logs)
ecosystemRouter.get('/developer', async (req: AuthedRequest, res) => {
  const keys = await db
    .select({
      id: developerApiKeys.id,
      name: developerApiKeys.name,
      keyPrefix: developerApiKeys.keyPrefix,
      permissions: developerApiKeys.permissions,
      rateLimitPerMin: developerApiKeys.rateLimitPerMin,
      isSandbox: developerApiKeys.isSandbox,
      isActive: developerApiKeys.isActive,
      lastUsedAt: developerApiKeys.lastUsedAt,
      createdAt: developerApiKeys.createdAt,
    })
    .from(developerApiKeys)
    .where(eq(developerApiKeys.userId, req.authUser!.id))
    .orderBy(desc(developerApiKeys.createdAt));

  const webhooks = await db
    .select({
      id: developerWebhooks.id,
      url: developerWebhooks.url,
      eventsJson: developerWebhooks.eventsJson,
      isActive: developerWebhooks.isActive,
      createdAt: developerWebhooks.createdAt,
    })
    .from(developerWebhooks)
    .where(eq(developerWebhooks.userId, req.authUser!.id));

  const keyIds = keys.map((k) => k.id);
  const usageLogs =
    keyIds.length > 0
      ? await db
          .select()
          .from(apiUsageLogs)
          .where(inArray(apiUsageLogs.apiKeyId, keyIds))
          .orderBy(desc(apiUsageLogs.createdAt))
          .limit(30)
      : [];

  res.json({ keys, webhooks, usageLogs });
});

ecosystemRouter.post('/developer/keys', async (req: AuthedRequest, res) => {
  const { name, permissions, isSandbox, rateLimitPerMin } = req.body ?? {};
  const prefix = isSandbox ? 'gc_sbx_' : 'gc_live_';
  const rawSecret = `${prefix}${crypto.randomBytes(20).toString('hex')}`;
  const [{ id: keyId }] = await db
    .insert(developerApiKeys)
    .values({
      userId: req.authUser!.id,
      name: String(name || 'API Key'),
      keyPrefix: rawSecret.slice(0, 14),
      keyHash: hashToken(rawSecret),
      permissions: permissions === 'read_write' ? 'read_write' : 'read',
      rateLimitPerMin: Math.min(600, Math.max(10, Number(rateLimitPerMin || 60))),
      isSandbox: Boolean(isSandbox),
    })
    .$returningId();
  const [created] = await db.select().from(developerApiKeys).where(eq(developerApiKeys.id, keyId));

  res.status(201).json({ apiKey: created, rawSecret }); // Raw secret shown once
});

ecosystemRouter.delete('/developer/keys/:id', async (req: AuthedRequest, res) => {
  await db
    .update(developerApiKeys)
    .set({ isActive: false })
    .where(and(eq(developerApiKeys.id, Number(req.params.id)), eq(developerApiKeys.userId, req.authUser!.id)));
  res.json({ ok: true });
});

ecosystemRouter.post('/developer/webhooks', async (req: AuthedRequest, res) => {
  const { url, events } = req.body ?? {};
  if (!url || !String(url).startsWith('https://')) {
    return res.status(400).json({ error: 'Webhook URL must use HTTPS' });
  }
  const secret = `whsec_${crypto.randomBytes(16).toString('hex')}`;
  const [{ id: webhookId }] = await db
    .insert(developerWebhooks)
    .values({
      userId: req.authUser!.id,
      url: String(url).trim(),
      eventsJson: JSON.stringify(Array.isArray(events) ? events : ['transfer.completed', 'trade.matched']),
      secretHash: hashToken(secret),
    })
    .$returningId();
  const [created] = await db.select().from(developerWebhooks).where(eq(developerWebhooks.id, webhookId));
  res.status(201).json({ webhook: created, signingSecret: secret });
});

ecosystemRouter.post('/developer/sandbox/test', async (req: AuthedRequest, res) => {
  const keyId = Number(req.body?.apiKeyId);
  const [keyRow] = await db
    .select()
    .from(developerApiKeys)
    .where(and(eq(developerApiKeys.id, keyId), eq(developerApiKeys.userId, req.authUser!.id)));
  if (!keyRow || !keyRow.isActive) return res.status(404).json({ error: 'Active API key not found' });

  const started = Date.now();
  const userWallets = await db.select().from(wallets).where(eq(wallets.userId, req.authUser!.id));
  const latency = Math.max(1, Date.now() - started);

  await db.insert(apiUsageLogs).values({
    apiKeyId: keyRow.id,
    endpoint: '/api/v1/sandbox/wallets',
    method: 'GET',
    statusCode: 200,
    latencyMs: latency,
  });
  await db
    .update(developerApiKeys)
    .set({ lastUsedAt: new Date() })
    .where(eq(developerApiKeys.id, keyRow.id));

  res.json({
    sandbox: keyRow.isSandbox,
    status: 200,
    latencyMs: latency,
    payload: { uid: req.authUser!.uid, walletCount: userWallets.length },
  });
});

// 7. Notifications & Support Tickets
ecosystemRouter.get('/notifications', async (req: AuthedRequest, res) => {
  const isAdmin = ['admin', 'super_admin'].includes(req.authUser!.role);
  const rows = await db
    .select()
    .from(notifications)
    .where(
      and(
        eq(notifications.isHidden, false),
        isAdmin
          ? or(eq(notifications.userId, req.authUser!.id), eq(notifications.targetRole, 'admin'))
          : eq(notifications.userId, req.authUser!.id)
      )
    )
    .orderBy(desc(notifications.createdAt))
    .limit(60);
  res.json({ notifications: rows });
});

ecosystemRouter.post('/notifications/read-all', async (req: AuthedRequest, res) => {
  await db
    .update(notifications)
    .set({ isRead: true })
    .where(eq(notifications.userId, req.authUser!.id));
  res.json({ ok: true });
});

ecosystemRouter.post('/notifications/:id/read', async (req: AuthedRequest, res) => {
  await db
    .update(notifications)
    .set({ isRead: true })
    .where(eq(notifications.id, Number(req.params.id)));
  res.json({ ok: true });
});

ecosystemRouter.delete('/notifications/:id', async (req: AuthedRequest, res) => {
  await db
    .update(notifications)
    .set({ isHidden: true, isRead: true })
    .where(and(eq(notifications.id, Number(req.params.id)), eq(notifications.userId, req.authUser!.id)));
  res.json({ ok: true });
});

ecosystemRouter.get('/support/tickets', async (req: AuthedRequest, res) => {
  const rows = await db
    .select()
    .from(supportTickets)
    .where(eq(supportTickets.userId, req.authUser!.id))
    .orderBy(desc(supportTickets.createdAt));

  const ids = rows.map((r) => r.id);
  const msgs =
    ids.length > 0
      ? await db
          .select()
          .from(ticketMessages)
          .where(inArray(ticketMessages.ticketId, ids))
          .orderBy(asc(ticketMessages.createdAt))
      : [];
  res.json({ tickets: rows, messages: msgs });
});

ecosystemRouter.post('/support/tickets', async (req: AuthedRequest, res) => {
  const { subject, category, priority, message } = req.body ?? {};
  const ticketRef = `TKT-${Date.now().toString(36).toUpperCase()}`;
  const [{ id: ticketId }] = await db
    .insert(supportTickets)
    .values({
      ticketRef,
      userId: req.authUser!.id,
      subject: String(subject || 'Support Inquiry').trim(),
      category: String(category || 'general'),
      priority: String(priority || 'normal'),
    })
    .$returningId();
  const [ticket] = await db.select().from(supportTickets).where(eq(supportTickets.id, ticketId));

  if (message) {
    await db.insert(ticketMessages).values({
      ticketId: ticket.id,
      senderId: req.authUser!.id,
      isStaff: false,
      message: String(message).trim(),
    });
  }

  await recordAndDispatchNotifications([
    {
      userId: null,
      targetRole: 'admin',
      category: 'security',
      title: `تذكرة دعم جديدة (${ticketRef})`,
      body: ticket.subject,
    },
  ]);
  res.status(201).json({ ticket });
});

ecosystemRouter.post('/support/tickets/:id/messages', async (req: AuthedRequest, res) => {
  const ticketId = Number(req.params.id);
  const [ticket] = await db.select().from(supportTickets).where(eq(supportTickets.id, ticketId));
  if (!ticket || ticket.userId !== req.authUser!.id) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  const [{ id: msgId }] = await db
    .insert(ticketMessages)
    .values({
      ticketId,
      senderId: req.authUser!.id,
      isStaff: false,
      message: String(req.body?.message || '').trim(),
    })
    .$returningId();
  const [msg] = await db.select().from(ticketMessages).where(eq(ticketMessages.id, msgId));
  res.status(201).json({ message: msg });
});

// 8. Real-Time Aggregated Analytics Center
ecosystemRouter.get('/analytics', async (_req, res) => {
  const [usersCount] = await db.select({ count: sql<number>`COUNT(*)` }).from(users);
  const [coinsCount] = await db.select({ count: sql<number>`COUNT(*)` }).from(coins);
  const [tradesAgg] = await db
    .select({
      count: sql<number>`COUNT(*)`,
      volumeGco: sql<string>`COALESCE(SUM(${trades.totalGco}), 0)`,
      feesGco: sql<string>`COALESCE(SUM(${trades.feeGco}), 0)`,
    })
    .from(trades);
  const [liqAgg] = await db
    .select({
      totalReserveGco: sql<string>`COALESCE(SUM(${liquidityPools.reserveGco}), 0)`,
    })
    .from(liquidityPools);
  const [projectsCount] = await db.select({ count: sql<number>`COUNT(*)` }).from(projects);
  const [earnCount] = await db
    .select({ count: sql<number>`COUNT(*)` })
    .from(earnSubscriptions);
  const [disputesCount] = await db
    .select({ count: sql<number>`COUNT(*)` })
    .from(p2pTrades)
    .where(eq(p2pTrades.status, 'disputed'));

  const creatorTreasuries = await db
    .select()
    .from(treasuries)
    .where(eq(treasuries.treasuryType, 'creator_earnings'));
  const platformTreasuries = await db
    .select()
    .from(treasuries)
    .where(eq(treasuries.treasuryType, 'platform_earnings'));

  const totalCreatorEarningsGco = creatorTreasuries.reduce(
    (acc, t) => acc + parseUnits(t.totalRevenue),
    0n
  );
  const totalPlatformEarningsGco = platformTreasuries.reduce(
    (acc, t) => acc + parseUnits(t.totalRevenue),
    0n
  );

  const perCoinRevenue = await db
    .select({
      coinId: coins.id,
      symbol: coins.symbol,
      name: coins.name,
      priceGco: coins.priceGco,
      treasuryType: treasuries.treasuryType,
      totalRevenue: treasuries.totalRevenue,
      availableBalance: treasuries.availableBalance,
    })
    .from(treasuries)
    .innerJoin(coins, eq(treasuries.coinId, coins.id));

  const recentLedger = await db
    .select()
    .from(ledgerTransactions)
    .orderBy(desc(ledgerTransactions.createdAt))
    .limit(50);

  res.json({
    metrics: {
      totalUsers: Number(usersCount?.count ?? 0),
      totalCoins: Number(coinsCount?.count ?? 0),
      totalTrades: Number(tradesAgg?.count ?? 0),
      tradeVolumeGco: String(tradesAgg?.volumeGco ?? '0'),
      tradeFeesGco: String(tradesAgg?.feesGco ?? '0'),
      liquidityReserveGco: String(liqAgg?.totalReserveGco ?? '0'),
      totalCreatorEarningsGco: formatUnits(totalCreatorEarningsGco),
      totalPlatformEarningsGco: formatUnits(totalPlatformEarningsGco),
      totalProjects: Number(projectsCount?.count ?? 0),
      activeEarnSubscriptions: Number(earnCount?.count ?? 0),
      openDisputes: Number(disputesCount?.count ?? 0),
    },
    perCoinRevenue,
    recentLedger,
  });
});

// 9. Price Alerts (تنبيهات الأسعار)
ecosystemRouter.get('/price-alerts', async (req: AuthedRequest, res) => {
  const rows = await db
    .select({
      alert: priceAlerts,
      coinSymbol: coins.symbol,
      coinName: coins.name,
      currentPriceGco: coins.priceGco,
      coinLogoUrl: coins.logoUrl,
    })
    .from(priceAlerts)
    .innerJoin(coins, eq(priceAlerts.coinId, coins.id))
    .where(eq(priceAlerts.userId, req.authUser!.id))
    .orderBy(desc(priceAlerts.createdAt));

  res.json({ alerts: rows });
});

ecosystemRouter.post('/price-alerts', async (req: AuthedRequest, res) => {
  try {
    const coinId = Number(req.body?.coinId);
    const condition =
      req.body?.condition === 'below_or_equal' ? 'below_or_equal' : 'above_or_equal';
    const targetUnits = parseUnits(req.body?.targetPriceGco);
    if (!coinId || targetUnits <= 0n) {
      return res.status(400).json({ error: 'Valid coin and positive target price required' });
    }

    const [{ id: alertId }] = await db
      .insert(priceAlerts)
      .values({
        userId: req.authUser!.id,
        coinId,
        condition,
        targetPriceGco: formatUnits(targetUnits),
        isActive: true,
        isTriggered: false,
      })
      .$returningId();

    await evaluatePriceAlertsForCoin(coinId);
    const [refreshed] = await db.select().from(priceAlerts).where(eq(priceAlerts.id, alertId));
    res.status(201).json({ alert: refreshed });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to create price alert' });
  }
});

ecosystemRouter.delete('/price-alerts/:id', async (req: AuthedRequest, res) => {
  await db
    .delete(priceAlerts)
    .where(and(eq(priceAlerts.id, Number(req.params.id)), eq(priceAlerts.userId, req.authUser!.id)));
  res.json({ ok: true });
});

// 10. Learn & News (التعلّم والأخبار)
ecosystemRouter.get('/learn', async (req, res) => {
  const category = req.query.category ? String(req.query.category) : null;
  const rows = await db
    .select()
    .from(learnArticles)
    .where(
      category && ['news', 'tutorials', 'faq'].includes(category)
        ? and(eq(learnArticles.isPublished, true), eq(learnArticles.category, category))
        : eq(learnArticles.isPublished, true)
    )
    .orderBy(desc(learnArticles.createdAt));
  res.json({ articles: rows });
});

// 11. Global Search (البحث)
ecosystemRouter.get('/search', async (req: AuthedRequest, res) => {
  const q = String(req.query.q || '').trim();
  if (q.length < 2) {
    return res.json({ coins: [], users: [], articles: [], transactions: [] });
  }
  const pattern = `%${q.toLowerCase()}%`;

  const matchedCoins = await db
    .select()
    .from(coins)
    .where(
      or(
        sql`LOWER(${coins.name}) LIKE ${pattern}`,
        sql`LOWER(${coins.symbol}) LIKE ${pattern}`,
        sql`LOWER(${coins.internalCoinId}) LIKE ${pattern}`
      )
    )
    .limit(12);

  const matchedUsers = await db
    .select({
      id: users.id,
      uid: users.uid,
      username: users.username,
      displayName: users.displayName,
      avatarUrl: users.avatarUrl,
      isVerified: users.isVerified,
    })
    .from(users)
    .where(
      or(
        sql`LOWER(${users.username}) LIKE ${pattern}`,
        sql`LOWER(${users.displayName}) LIKE ${pattern}`,
        sql`LOWER(${users.uid}) LIKE ${pattern}`
      )
    )
    .limit(10);

  const matchedArticles = await db
    .select()
    .from(learnArticles)
    .where(
      and(
        eq(learnArticles.isPublished, true),
        or(
          sql`LOWER(${learnArticles.title}) LIKE ${pattern}`,
          sql`LOWER(${learnArticles.summary}) LIKE ${pattern}`
        )
      )
    )
    .limit(10);

  const matchedTransactions = await db
    .select()
    .from(ledgerTransactions)
    .where(
      and(
        eq(ledgerTransactions.initiatorUserId, req.authUser!.id),
        or(
          sql`LOWER(${ledgerTransactions.description}) LIKE ${pattern}`,
          sql`LOWER(${ledgerTransactions.txRef}) LIKE ${pattern}`
        )
      )
    )
    .orderBy(desc(ledgerTransactions.createdAt))
    .limit(10);

  res.json({
    coins: matchedCoins,
    users: matchedUsers,
    articles: matchedArticles,
    transactions: matchedTransactions,
  });
});

// 12. Service Status (حالة الخدمات)
ecosystemRouter.get('/system/status', async (_req, res) => {
  const started = Date.now();
  await db.execute(sql`SELECT 1`);
  const dbLatencyMs = Math.max(1, Date.now() - started);

  const [execRows] = (await db.execute(sql`
    SELECT
      COALESCE(SUM(CASE WHEN direction = 'debit' THEN amount ELSE 0 END), 0) AS total_debits,
      COALESCE(SUM(CASE WHEN direction = 'credit' THEN amount ELSE 0 END), 0) AS total_credits,
      COUNT(*) AS total_entries
    FROM ledger_entries
  `)) as unknown as [
    Array<{ total_debits: string | number; total_credits: string | number; total_entries: string | number }>,
    unknown,
  ];
  const debitCreditCheck = execRows[0];

  const [openOrdersAgg] = await db
    .select({ count: sql<number>`COUNT(*)` })
    .from(exchangeOrders)
    .where(or(eq(exchangeOrders.status, 'open'), eq(exchangeOrders.status, 'partial')));
  const [poolsAgg] = await db.select({ count: sql<number>`COUNT(*)` }).from(liquidityPools);

  const ledgerBalanced =
    parseUnits(String(debitCreditCheck?.total_debits ?? '0')) ===
    parseUnits(String(debitCreditCheck?.total_credits ?? '0'));

  res.json({
    overallStatus: ledgerBalanced ? 'operational' : 'degraded',
    checkedAt: new Date().toISOString(),
    services: [
      { key: 'database', nameAr: 'قاعدة البيانات MySQL', status: 'operational', latencyMs: dbLatencyMs },
      { key: 'ledger', nameAr: 'دفتر الأستاذ المزدوج (Double-Entry)', status: ledgerBalanced ? 'operational' : 'degraded', entriesCount: Number(debitCreditCheck?.total_entries || 0) },
      { key: 'exchange', nameAr: 'محرك التداول الفوري وسوق الأوامر', status: 'operational', activeOrders: Number(openOrdersAgg?.count ?? 0) },
      { key: 'liquidity', nameAr: 'برك السيولة والتسعير الآلي AMM', status: 'operational', activePools: Number(poolsAgg?.count ?? 0) },
      { key: 'websocket', nameAr: 'خادم التحديثات الفورية WebSocket', status: 'operational' },
    ],
  });
});
