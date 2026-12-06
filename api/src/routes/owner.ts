import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db';
import { authMiddleware } from '../middlewares/auth';
import { requireRole } from '../middlewares/rbac';

const router = Router();
const landingEvents = z.enum(['landing_view', 'signup_click', 'admin_login_click', 'buyer_portal_click', 'demo_click', 'contact_click']);
const sourceRateLimits = new Map<string, number>();
let limitWindow = 0;

router.post('/landing-events', async (req, res, next) => {
  const event = landingEvents.safeParse(req.body?.event);
  if (!event.success) return res.status(400).json({ error: 'Unknown landing page event.' });

  const minute = Math.floor(Date.now() / 60000);
  if (minute !== limitWindow) {
    sourceRateLimits.clear();
    limitWindow = minute;
  }
  const address = req.ip ?? '';
  const count = sourceRateLimits.get(address) ?? 0;
  if (count >= 60 || (!count && sourceRateLimits.size >= 10000)) return res.sendStatus(429);
  sourceRateLimits.set(address, count + 1);

  try {
    await prisma.platform_activity.create({ data: { kind: event.data } });
    res.sendStatus(204);
  } catch (error) { next(error); }
});

router.use(authMiddleware, requireRole(['SYSTEM_ADMIN']));

router.get('/overview', async (req, res, next) => {
  try {
    const range = z.enum(['7', '30', '90']).default('30').parse(req.query.days);
    const since = new Date();
    since.setUTCHours(0, 0, 0, 0);
    since.setUTCDate(since.getUTCDate() - Number(range) + 1);
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Harare' });
    const weekEnd = new Date(today + 'T00:00:00Z');
    weekEnd.setUTCDate(weekEnd.getUTCDate() + 7);
    const weekEndDate = weekEnd.toISOString().slice(0, 10);

    const [events, counts, accounts, signups, projects, due, pendingProofs] = await Promise.all([
      prisma.$queryRaw<Array<{ date: string; kind: string; total: number }>>`
        SELECT created_at::date::text AS date, kind, COUNT(*)::int AS total
        FROM platform_activity
        WHERE created_at >= ${since}
        GROUP BY created_at::date, kind
        ORDER BY created_at::date
      `,
      prisma.users.groupBy({ by: ['role'], _count: { _all: true }, where: { created_at: { gte: since } } }),
      prisma.users.findMany({
        where: { created_at: { gte: since } },
        select: { id: true, email: true, role: true, created_at: true },
        orderBy: { created_at: 'desc' }, take: 15,
      }),
      prisma.platform_activity.findMany({
        where: { kind: 'signup_requested', created_at: { gte: since } },
        select: { id: true, email: true, organization: true, created_at: true },
        orderBy: { created_at: 'desc' }, take: 15,
      }),
      prisma.projects.findMany({
        select: { id: true, name: true, subscription: true },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
      }),
      prisma.$queryRaw<Array<{ currency: string; overdue: string; due_this_week: string }>>`
        WITH current_schedule AS (
          SELECT DISTINCT ON (buyer_id) id, buyer_id
          FROM instalment_schedules
          WHERE status = 'ACTIVE'
          ORDER BY buyer_id, version DESC
        )
        SELECT c.currency,
          COALESCE(SUM(GREATEST(p.total_expected - p.paid_amount, 0))
            FILTER (WHERE p.due_date::date < ${today}::text::date), 0)::text AS overdue,
          COALESCE(SUM(GREATEST(p.total_expected - p.paid_amount, 0))
            FILTER (WHERE p.due_date::date >= ${today}::text::date), 0)::text AS due_this_week
        FROM current_schedule s
        JOIN instalment_periods p ON p.schedule_id = s.id
        JOIN buyers b ON b.id = s.buyer_id
        JOIN project_configs c ON c.id = b.project_config_id
        WHERE p.due_date::date <= ${weekEndDate}::text::date AND p.total_expected > p.paid_amount
        GROUP BY c.currency
        ORDER BY c.currency
      `,
      prisma.pop_submissions.count({ where: { status: 'PENDING' } }),
    ]);

    const activated = await prisma.users.findMany({
      where: { id: { in: signups.map((signup) => signup.id) }, role: 'PROJECT_ADMIN' },
      select: { id: true },
    });
    const activatedIds = new Set(activated.map((user) => user.id));
    res.json({
      today, since: since.toISOString().slice(0, 10), events, counts, accounts, projects, due, pendingProofs,
      signups: signups.map((signup) => ({ ...signup, workspaceCreated: activatedIds.has(signup.id) })),
    });
  } catch (error) { next(error); }
});

const subscriptionFields = z.object({
  plan: z.string().trim().min(1).max(80),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/),
  amount: z.string().regex(/^\d{1,10}(\.\d{1,2})?$/),
  billing_cycle: z.enum(['MONTHLY', 'ANNUAL']),
  status: z.enum(['ACTIVE', 'PAUSED', 'CANCELED']),
  next_due: z.iso.date(),
});

router.put('/subscriptions/:projectId', async (req, res, next) => {
  try {
    const { next_due, ...fields } = subscriptionFields.parse(req.body);
    const project_id = z.string().uuid().parse(req.params.projectId);
    if (!await prisma.projects.findUnique({ where: { id: project_id }, select: { id: true } })) {
      return res.status(404).json({ error: 'Workspace does not exist.' });
    }
    const data = { ...fields, next_due: new Date(next_due + 'T00:00:00Z') };
    const subscription = await prisma.workspace_subscriptions.upsert({
      where: { project_id },
      create: { ...data, project_id },
      update: data,
    });
    res.json(subscription);
  } catch (error) { next(error); }
});

router.post('/subscriptions/:projectId/record-payment', async (req, res, next) => {
  try {
    const project_id = z.string().uuid().parse(req.params.projectId);
    const { due } = z.object({ due: z.iso.date() }).parse(req.body);
    const userId = (req as RequestWithUser).user?.userId;
    if (!userId) return res.sendStatus(401);
    const subscription = await prisma.workspace_subscriptions.findUnique({ where: { project_id } });
    if (!subscription || subscription.status !== 'ACTIVE' || subscription.next_due.toISOString().slice(0, 10) !== due) {
      return res.status(409).json({ error: 'The subscription changed. Reload and check the due date before recording payment.' });
    }

    const next = new Date(subscription.next_due);
    const day = next.getUTCDate();
    next.setUTCDate(1);
    next.setUTCMonth(next.getUTCMonth() + (subscription.billing_cycle === 'ANNUAL' ? 12 : 1));
    const monthEnd = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
    next.setUTCDate(Math.min(day, monthEnd));

    const paidAt = new Date();
    const result = await prisma.$transaction(async (tx) => {
      const payment = await tx.workspace_subscriptions.updateMany({
        where: { project_id, updated_at: subscription.updated_at },
        data: { next_due: next, last_paid_at: paidAt },
      });
      if (!payment.count) return false;
      await tx.audit_log.create({ data: {
        user_id: userId,
        action: 'SUBSCRIPTION_PAYMENT_RECORDED',
        entity_type: 'PROJECT',
        entity_id: project_id,
        details: { amount: subscription.amount.toString(), currency: subscription.currency, due },
      } });
      return true;
    });
    if (!result) return res.status(409).json({ error: 'The subscription changed. Reload before recording payment.' });
    res.json({ ...subscription, next_due: next, last_paid_at: paidAt });
  } catch (error) { next(error); }
});

type RequestWithUser = import('express').Request<{ projectId: string }> & { user?: { userId: string } };

export default router;
