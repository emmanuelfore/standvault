import { Router } from 'express';
import { ProjectService } from '../services/project.services';
import { z } from 'zod';
import { authMiddleware } from '../middlewares/auth';
import { requireRole, requireProjectIsolation, requireProjectPermission } from '../middlewares/rbac';
import { StandStatus, PaymentStatus, ProjectRole } from '@prisma/client';
import { supabaseAdmin } from '../lib/supabase';
import { AuthService } from '../services/auth.services';
import { BuyerService } from '../services/buyer.services';
import { PopService } from '../services/pop.services';
import { AuditService } from '../services/audit.services';
import { LedgerService } from '../services/ledger.services';
import { ReconciliationService } from '../services/reconciliation.services';
import { NotificationService } from '../services/notification.services';
import { ReportService } from '../services/report.services';
import { unlink } from 'node:fs/promises';
import { getUploadedFileUrl, uploadProofFile } from './upload';
import { validateStoredProof } from '../lib/proof-files';
import { prisma } from '../db';

const router = Router();

// Protect all project routes
router.use(authMiddleware);
router.use('/:id', requireProjectIsolation);

router.get('/:id/action-counts', requireRole(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), async (req, res, next) => {
  const buyer = { stand: { project_id: req.params.id } };
  try {
    const [pendingProofs, missingProofs] = await Promise.all([
      prisma.pop_submissions.count({ where: { buyer, status: 'PENDING' } }),
      prisma.ledger_entries.count({ where: { buyer, entry_type: 'PAYMENT', pop_submissions: { none: {} } } }),
    ]);
    res.json({ pendingProofs, missingProofs });
  } catch (error) {
    next(error);
  }
});

router.post('/:id/payments/:entry_id/proof', requireRole(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), requireProjectPermission('payments:record'), uploadProofFile, async (req: any, res, next) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

  try {
    const url = getUploadedFileUrl(req, req.file.filename);
    await validateStoredProof(url);
    const proof = await LedgerService.attachPaymentProof(
      req.params.id, req.params.entry_id, url, req.user.userId
    );
    res.status(201).json(proof);
  } catch (err) {
    await unlink(req.file.path).catch((error) => console.error('Could not remove unattached upload', error));
    next(err);
  }
});

router.get('/', async (req: any, res, next) => {
  try {
    const projects = await ProjectService.listProjects(req.user.userId, req.user.role);
    res.json(projects);
  } catch (err) {
    next(err);
  }
});

const isoCurrencySchema = z
  .string()
  .trim()
  .transform((v) => v.toUpperCase())
  .refine((v) => /^[A-Z]{3}$/.test(v), 'Currency must be a 3-letter ISO code (e.g. USD, ZAR).');

const validDateParam = z
  .string()
  .refine((val) => !Number.isNaN(new Date(val).getTime()), 'Invalid date value.');

router.post('/', requireRole(['SYSTEM_ADMIN']), async (req, res, next) => {
  try {
    const schema = z.object({
      name: z.string().trim().min(1),
      config: z.object({
        currency: isoCurrencySchema,
        deposit_pct: z.number().min(0).max(100),
        deposit_amount: z.number().min(0).optional(),
        deposit_type: z.enum(['PERCENTAGE', 'FIXED']).optional(),
        instalments_max: z.number().int().positive(),
        interest_rate: z.number().min(0),
        penalty_rate: z.number().min(0)
      })
    });
    const parsed = schema.parse(req.body);
    const project = await ProjectService.createProject(parsed);
    res.status(201).json(project);
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const project = await ProjectService.getProject(req.params.id);
    if (!project) return next({ status: 404, message: 'Not found' });
    res.json(project);
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/config', requireRole(['SYSTEM_ADMIN']), async (req, res, next) => {
  try {
    const schema = z.object({
      currency: isoCurrencySchema.optional(),
      deposit_pct: z.number().min(0).max(100).optional(),
      deposit_amount: z.number().min(0).optional(),
      deposit_type: z.enum(['PERCENTAGE', 'FIXED']).optional(),
      instalments_max: z.number().int().positive().optional(),
      interest_rate: z.number().min(0).optional(),
      penalty_rate: z.number().min(0).optional()
    });
    const parsed = schema.parse(req.body);
    const newConfig = await ProjectService.updateProjectConfig(req.params.id, parsed);
    res.json(newConfig);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/admins', requireRole(['SYSTEM_ADMIN']), async (req, res, next) => {
  try {
    const schema = z.object({ user_id: z.string() });
    const parsed = schema.parse(req.body);
    const assignment = await ProjectService.assignAdmin(req.params.id, parsed.user_id);
    res.status(201).json(assignment);
  } catch (err) {
    next(err);
  }
});

router.get('/:id/stands', async (req, res, next) => {
  try {
    const schema = z.object({ status: z.nativeEnum(StandStatus).optional() });
    const parsed = schema.parse(req.query);
    const stands = await ProjectService.getStands(req.params.id, parsed.status);
    res.json(stands);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/stands', requireRole(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), requireProjectPermission('stands:create'), async (req, res, next) => {
  try {
    const schema = z.object({
      stand_number: z.string(),
      size_sqm: z.number().positive(),
      price_per_sqm: z.number().positive(),
      status: z.nativeEnum(StandStatus).optional()
    });
    const parsed = schema.parse(req.body);
    const stand = await ProjectService.createStand(req.params.id, parsed);
    res.status(201).json(stand);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/stands/bulk', requireRole(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), requireProjectPermission('stands:create'), async (req, res, next) => {
  try {
    const schema = z.array(z.object({
      stand_number: z.string(),
      size_sqm: z.number().positive(),
      price_per_sqm: z.number().positive(),
      status: z.nativeEnum(StandStatus).optional()
    }));
    const parsed = schema.parse(req.body);
    const result = await ProjectService.createStands(req.params.id, parsed);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/stands/:stand_id', requireRole(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), requireProjectPermission('stands:status'), async (req, res, next) => {
  try {
    const schema = z.object({ status: z.nativeEnum(StandStatus) });
    const parsed = schema.parse(req.body);
    const stand = await ProjectService.updateStand(req.params.id, req.params.stand_id, parsed.status);
    res.json(stand);
  } catch (err) {
    if (err instanceof z.ZodError) return next({ status: 400, message: 'Invalid stand status enum value' });
    next(err);
  }
});

router.post('/:id/buyers', requireRole(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), requireProjectPermission('buyers:manage'), async (req, res, next) => {
  try {
    const schema = z.object({
      stand_id: z.string(),
      first_name: z.string(),
      last_name: z.string(),
      email: z.string().email(),
      id_number: z.string().optional(),
      phone_number: z.string().optional(),
      allocation_date: z.string().optional()
    });
    const parsed = schema.parse(req.body);
    const buyer = await BuyerService.createBuyer(req.params.id, parsed);
    res.status(201).json(buyer);
  } catch (err) {
    next(err);
  }
});

router.get('/:id/buyers', async (req, res, next) => {
  try {
    const schema = z.object({
      name: z.string().optional(),
      stand_number: z.string().optional(),
      payment_status: z.nativeEnum(PaymentStatus).optional(),
      arrears_status: z.enum(['true', 'false']).optional()
    });
    const parsed = schema.parse(req.query);
    const buyers = await BuyerService.listProjectBuyers(req.params.id, parsed);
    res.json(buyers);
  } catch (err) {
    next(err);
  }
});

router.get('/:id/buyer-accounts', requireRole(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), async (req, res, next) => {
  try {
    const accounts = await BuyerService.listBuyerAccounts(req.params.id);
    res.json(accounts);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/buyer-accounts/:buyer_id/send-access', requireRole(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), requireProjectPermission('buyers:manage'), async (req, res, next) => {
  try {
    const result = await BuyerService.sendBuyerAccessEmail(req.params.id, req.params.buyer_id);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/buyer-accounts/:buyer_id/access', requireRole(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), requireProjectPermission('buyers:manage'), async (req: any, res, next) => {
  try {
    const schema = z.object({ is_active: z.boolean() });
    const { is_active } = schema.parse(req.body);
    const result = await BuyerService.setBuyerAccess(req.params.id, req.params.buyer_id, is_active, req.user?.userId);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/buyer-accounts/bulk-access', requireRole(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), requireProjectPermission('buyers:manage'), async (req: any, res, next) => {
  try {
    const schema = z.object({
      buyer_ids: z.array(z.string().min(1)).min(1).max(500),
      is_active: z.boolean()
    });
    const { buyer_ids, is_active } = schema.parse(req.body);
    const result = await BuyerService.bulkSetBuyerAccess(req.params.id, buyer_ids, is_active, req.user?.userId);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/:id/payments', requireRole(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), async (req, res, next) => {
  try {
    const schema = z.object({
      name: z.string().optional(),
      stand_number: z.string().optional(),
      start_date: z.string().optional(),
      end_date: z.string().optional(),
      allocation_type: z.string().optional()
    });
    const parsed = schema.parse(req.query);
    const payments = await LedgerService.listProjectPayments(req.params.id, parsed);
    res.json(payments);
  } catch (err) {
    next(err);
  }
});

router.get('/:id/fees', requireRole(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), async (req, res, next) => {
  try {
    const schema = z.object({
      name: z.string().optional(),
      stand_number: z.string().optional(),
      start_date: z.string().optional(),
      end_date: z.string().optional()
    });
    const parsed = schema.parse(req.query);
    const charges = await LedgerService.listProjectCharges(req.params.id, parsed);
    res.json(charges);
  } catch (err) {
    next(err);
  }
});

router.get('/:id/pop/queue', requireRole(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), async (req, res, next) => {
  try {
    const queue = await PopService.listQueue(req.params.id);
    res.json(queue);
  } catch (err) {
    next(err);
  }
});

router.get('/:id/audit-logs', requireRole(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), async (req, res, next) => {
  try {
    const schema = z.object({
      action: z.string().optional(),
      entity_type: z.string().optional(),
      entity_id: z.string().optional(),
      user_id: z.string().optional()
    });
    const parsed = schema.parse(req.query);
    const logs = await AuditService.getLogs(req.params.id, parsed);
    res.json(logs);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/bulk-fees', requireRole(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), requireProjectPermission('fees:manage'), async (req: any, res, next) => {
  try {
    const schema = z.object({
      amount: z.number().positive(),
      description: z.string().min(1),
      effective_date: z.string()
    });
    const parsed = schema.parse(req.body);
    const result = await LedgerService.addBulkCharge(req.params.id, parsed, req.user.userId);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/:id/reconciliation', requireRole(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), async (req, res, next) => {
  try {
    const periods = await ReconciliationService.listPeriods(req.params.id);
    res.json(periods);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/reconciliation', requireRole(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), requireProjectPermission('reconciliation:manage'), async (req, res, next) => {
  try {
    const schema = z.object({
      start_date: z.string(),
      end_date: z.string()
    });
    const parsed = schema.parse(req.body);
    const period = await ReconciliationService.openPeriod(req.params.id, new Date(parsed.start_date), new Date(parsed.end_date));
    res.status(201).json(period);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/reconciliation/:period_id/close', requireRole(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), requireProjectPermission('reconciliation:manage'), async (req: any, res, next) => {
  try {
    const period = await ReconciliationService.closePeriod(req.params.period_id, req.user.userId, req.params.id);
    res.json(period);
  } catch (err) {
    next(err);
  }
});

router.get('/:id/announcements', requireRole(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), async (req, res, next) => {
  try {
    const announcements = await NotificationService.getProjectAnnouncements(req.params.id);
    res.json(announcements);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/announcements', requireRole(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), requireProjectPermission('announcements:manage'), async (req: any, res, next) => {
  try {
    const schema = z.object({
      title: z.string().min(1),
      message: z.string().min(1),
      buyerIds: z.array(z.string()).optional()
    });
    const parsed = schema.parse(req.body);
    const result = await NotificationService.broadcastAnnouncement(req.params.id, parsed, req.user.userId);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/:id/payment-reminders/preview', requireRole(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), requireProjectPermission('announcements:manage'), async (req, res, next) => {
  try {
    const daysAhead = req.query.daysAhead !== undefined ? Number(req.query.daysAhead) : 7;
    const includeOverdue = req.query.includeOverdue !== 'false';
    if (!Number.isFinite(daysAhead) || daysAhead < 0 || daysAhead > 90) {
      return res.status(400).json({ error: 'daysAhead must be between 0 and 90.' });
    }
    const preview = await NotificationService.previewMonthlyReminders(req.params.id, {
      daysAhead,
      includeOverdue,
    });
    res.json(preview);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/payment-reminders/send', requireRole(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), requireProjectPermission('announcements:manage'), async (req: any, res, next) => {
  try {
    const schema = z.object({
      daysAhead: z.number().int().min(0).max(90).optional(),
      includeOverdue: z.boolean().optional(),
      buyerIds: z.array(z.string().min(1)).max(500).optional(),
      customNote: z.string().max(400).optional(),
    });
    const parsed = schema.parse(req.body);
    const result = await NotificationService.sendMonthlyReminders(req.params.id, req.user.userId, parsed);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/:id/reports/custom', requireRole(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), requireProjectPermission('reports:export'), async (req, res, next) => {
  try {
    const format = req.query.format as string || 'xlsx';
    await ReportService.generateCustomReport(req.params.id, req.query, format, res);
  } catch (err) {
    next(err);
  }
});

router.get('/:id/reports/:type', requireRole(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), requireProjectPermission('reports:export'), async (req, res, next) => {
  try {
    const format = req.query.format as string || 'json';
    await ReportService.generateReport(req.params.type, req.params.id, format, res, req.query);
  } catch (err) {
    next(err);
  }
});

router.get('/:id/dashboard', requireRole(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), async (req, res, next) => {
  try {
    const schema = z.object({
      start_date: validDateParam.optional(),
      end_date: validDateParam.optional()
    });
    const parsed = schema.parse(req.query);
    const data = await ProjectService.getDashboardData(req.params.id, {
      startDate: parsed.start_date ? new Date(parsed.start_date) : undefined,
      endDate: parsed.end_date ? new Date(parsed.end_date) : undefined
    });
    res.json(data);
  } catch (err) {
    next(err);
  }
});

// Project-scoped team management (for PROJECT_OWNER & SYSTEM_ADMIN)
const projectRoleSchema = z.enum(['PROJECT_OWNER', 'FINANCE', 'SALES', 'VIEWER']);

router.get('/:id/team', requireRole(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), requireProjectPermission('team:manage'), async (req, res, next) => {
  try {
    const assignments = await prisma.project_admin_assignments.findMany({
      where: { project_id: req.params.id },
      include: {
        user: { select: { id: true, email: true, role: true, is_active: true, created_at: true } },
      },
      orderBy: { user: { email: 'asc' } },
    });
    res.json(assignments.map((a) => ({
      id: a.user.id,
      email: a.user.email,
      systemRole: a.user.role,
      projectRole: a.role,
      isActive: a.user.is_active,
      assignedAt: a.created_at,
    })));
  } catch (err) {
    next(err);
  }
});

router.post('/:id/team', requireRole(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), requireProjectPermission('team:manage'), async (req: any, res, next) => {
  let createdAuthUserId: string | undefined;
  try {
    const schema = z.object({
      email: z.email().transform((e) => e.toLowerCase()),
      password: z.string().min(12).max(72).refine((v) => Buffer.byteLength(v) <= 72, 'Password must fit within 72 UTF-8 bytes.').optional(),
      projectRole: projectRoleSchema.default('VIEWER'),
    });
    const { email, password, projectRole } = schema.parse(req.body);
    const projectId = req.params.id;

    const existingUser = await prisma.users.findUnique({ where: { email } });
    if (existingUser && existingUser.role === 'BUYER') {
      throw { status: 400, message: 'This email belongs to a buyer account and cannot be added as project staff.' };
    }
    if (existingUser && existingUser.role === 'SYSTEM_ADMIN') {
      throw { status: 400, message: 'System admins already have access to all projects.' };
    }

    let userId = existingUser?.id;

    if (!existingUser) {
      if (!password) {
        throw { status: 400, message: 'Initial password (12+ characters) is required when creating a new team member.' };
      }
      const authRes = await supabaseAdmin.auth.admin.createUser({ email, password, email_confirm: true });
      if (authRes.error || !authRes.data.user) {
        throw { status: 400, message: authRes.error?.message || 'Could not create sign-in account.' };
      }
      createdAuthUserId = authRes.data.user.id;
    }

    const member = await prisma.$transaction(async (tx) => {
      let user = existingUser;
      if (!user) {
        user = await tx.users.create({
          data: { email, role: 'PROJECT_ADMIN', is_active: true },
        });
      }
      userId = user.id;

      const existingAssignment = await tx.project_admin_assignments.findUnique({
        where: { project_id_user_id: { project_id: projectId, user_id: user.id } },
      });
      if (existingAssignment) {
        throw { status: 409, message: 'This user is already assigned to this project.' };
      }

      const assignment = await tx.project_admin_assignments.create({
        data: {
          project_id: projectId,
          user_id: user.id,
          role: projectRole as ProjectRole,
        },
      });

      await tx.audit_log.create({
        data: {
          user_id: req.user.userId,
          action: 'PROJECT_TEAM_MEMBER_ADDED',
          entity_type: 'PROJECT',
          entity_id: projectId,
          details: { member_user_id: user.id, email: user.email, projectRole },
        },
      });

      return {
        id: user.id,
        email: user.email,
        systemRole: user.role,
        projectRole: assignment.role,
        isActive: user.is_active,
        assignedAt: assignment.created_at,
      };
    }, { timeout: 20000 });

    createdAuthUserId = undefined;
    res.status(201).json(member);
  } catch (err) {
    if (createdAuthUserId) {
      await supabaseAdmin.auth.admin.deleteUser(createdAuthUserId).catch(() => {});
    }
    next(err);
  }
});

router.patch('/:id/team/:user_id', requireRole(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), requireProjectPermission('team:manage'), async (req: any, res, next) => {
  try {
    if (req.params.user_id === req.user.userId) {
      throw { status: 400, message: 'You cannot change your own role on this project.' };
    }
    const { projectRole } = z.object({ projectRole: projectRoleSchema }).parse(req.body);
    const projectId = req.params.id;

    const updated = await prisma.$transaction(async (tx) => {
      const assignment = await tx.project_admin_assignments.findUnique({
        where: { project_id_user_id: { project_id: projectId, user_id: req.params.user_id } },
      });
      if (!assignment) {
        throw { status: 404, message: 'Team member not found on this project.' };
      }
      const nextAssignment = await tx.project_admin_assignments.update({
        where: { project_id_user_id: { project_id: projectId, user_id: req.params.user_id } },
        data: { role: projectRole as ProjectRole },
        include: { user: { select: { id: true, email: true, role: true, is_active: true } } },
      });
      await tx.audit_log.create({
        data: {
          user_id: req.user.userId,
          action: 'PROJECT_TEAM_ROLE_UPDATED',
          entity_type: 'PROJECT',
          entity_id: projectId,
          details: { member_user_id: req.params.user_id, projectRole },
        },
      });
      return {
        id: nextAssignment.user.id,
        email: nextAssignment.user.email,
        systemRole: nextAssignment.user.role,
        projectRole: nextAssignment.role,
        isActive: nextAssignment.user.is_active,
        assignedAt: nextAssignment.created_at,
      };
    });

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id/team/:user_id', requireRole(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), requireProjectPermission('team:manage'), async (req: any, res, next) => {
  try {
    if (req.params.user_id === req.user.userId) {
      throw { status: 400, message: 'You cannot remove yourself from this project.' };
    }
    const projectId = req.params.id;
    const deleted = await prisma.$transaction(async (tx) => {
      const removed = await tx.project_admin_assignments.deleteMany({
        where: { project_id: projectId, user_id: req.params.user_id },
      });
      if (removed.count === 0) {
        throw { status: 404, message: 'Team member not found on this project.' };
      }
      await tx.audit_log.create({
        data: {
          user_id: req.user.userId,
          action: 'PROJECT_TEAM_MEMBER_REMOVED',
          entity_type: 'PROJECT',
          entity_id: projectId,
          details: { member_user_id: req.params.user_id },
        },
      });
      return { removed: true };
    });
    res.json(deleted);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/team/:user_id/send-reset', requireRole(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), requireProjectPermission('team:manage'), async (req, res, next) => {
  try {
    const assignment = await prisma.project_admin_assignments.findUnique({
      where: { project_id_user_id: { project_id: req.params.id, user_id: req.params.user_id } },
      include: { user: { select: { email: true } } },
    });
    if (!assignment) throw { status: 404, message: 'Team member not found on this project.' };
    const redirectTo = process.env.ADMIN_RESET_URL || 'https://standvault.co.zw/admin/reset-password';
    await AuthService.forgotPassword(assignment.user.email, redirectTo, 'admin');
    res.json({ message: `Password reset email sent to ${assignment.user.email}.` });
  } catch (err) {
    next(err);
  }
});

export default router;
