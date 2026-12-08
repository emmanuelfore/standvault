import { Router } from 'express';
import { z } from 'zod';
import { Prisma, ProjectRole } from '@prisma/client';
import { prisma } from '../db';
import { supabaseAdmin } from '../lib/supabase';
import { authMiddleware } from '../middlewares/auth';
import { requireRole } from '../middlewares/rbac';
import { AuthService } from '../services/auth.services';

const router = Router();
router.use(authMiddleware, requireRole(['SYSTEM_ADMIN']));

const projectRoleEnum = z.enum(['PROJECT_OWNER', 'FINANCE', 'SALES', 'VIEWER']);

const assignmentInput = z.object({
  projectId: z.string().min(1),
  role: projectRoleEnum.default('PROJECT_OWNER'),
});

const roleFields = z.object({
  role: z.enum(['SYSTEM_ADMIN', 'PROJECT_ADMIN']),
  projectIds: z.array(z.string().min(1)).max(500).optional(),
  projectAssignments: z.array(assignmentInput).max(500).optional(),
  isActive: z.boolean().optional(),
}).refine(({ role, projectIds, projectAssignments }) => {
  if (role !== 'PROJECT_ADMIN') return true;
  const count = (projectAssignments?.length ?? 0) + (projectIds?.length ?? 0);
  return count > 0;
}, {
  message: 'Assign at least one project to a project admin.',
});

const createFields = roleFields.safeExtend({
  email: z.email().transform((email) => email.toLowerCase()),
  password: z.string().min(12).max(72).refine((value) => Buffer.byteLength(value) <= 72, {
    message: 'Password must fit within 72 UTF-8 bytes.',
  }),
});

const adminSelect = {
  id: true,
  email: true,
  role: true,
  is_active: true,
  created_at: true,
  admin_assignments: {
    select: {
      project_id: true,
      role: true,
    },
  },
} satisfies Prisma.usersSelect;

function normalizeAssignments(
  role: 'SYSTEM_ADMIN' | 'PROJECT_ADMIN',
  projectIds?: string[],
  projectAssignments?: Array<{ projectId: string; role: ProjectRole }>
): Array<{ projectId: string; role: ProjectRole }> {
  if (role !== 'PROJECT_ADMIN') return [];
  const map = new Map<string, ProjectRole>();
  for (const id of projectIds || []) {
    map.set(id, 'PROJECT_OWNER');
  }
  for (const item of projectAssignments || []) {
    map.set(item.projectId, item.role);
  }
  return Array.from(map.entries()).map(([projectId, projectRole]) => ({ projectId, role: projectRole }));
}

async function validateAssignments(
  tx: Prisma.TransactionClient,
  role: 'SYSTEM_ADMIN' | 'PROJECT_ADMIN',
  projectIds?: string[],
  projectAssignments?: Array<{ projectId: string; role: ProjectRole }>
) {
  const normalized = normalizeAssignments(role, projectIds, projectAssignments);
  const uniqueIds = normalized.map((a) => a.projectId);
  if (uniqueIds.length && (await tx.projects.count({ where: { id: { in: uniqueIds } } })) !== uniqueIds.length) {
    throw { status: 400, message: 'One or more selected projects no longer exist.' };
  }
  return normalized;
}

router.get('/', async (_req, res, next) => {
  try {
    res.json(await prisma.users.findMany({
      where: { role: { in: ['SYSTEM_ADMIN', 'PROJECT_ADMIN'] } },
      select: adminSelect,
      orderBy: { email: 'asc' },
    }));
  } catch (error) { next(error); }
});

router.post('/', async (req: any, res, next) => {
  let authUserId: string | undefined;
  try {
    const { email, password, role, projectIds, projectAssignments } = createFields.parse(req.body);
    if (await prisma.users.findUnique({ where: { email }, select: { id: true } })) {
      throw { status: 409, message: 'An account already uses this email.' };
    }
    const result = await supabaseAdmin.auth.admin.createUser({ email, password, email_confirm: true });
    if (result.error || !result.data.user) {
      throw { status: 400, message: result.error?.message || 'Could not create the sign-in account.' };
    }
    authUserId = result.data.user.id;

    const admin = await prisma.$transaction(async (tx) => {
      const assignments = await validateAssignments(tx, role, projectIds, projectAssignments as any);
      const user = await tx.users.create({
        data: {
          email,
          role,
          is_active: true,
          admin_assignments: {
            create: assignments.map((a) => ({ project_id: a.projectId, role: a.role })),
          },
        },
        select: adminSelect,
      });
      await tx.audit_log.create({
        data: {
          user_id: req.user.userId,
          action: 'ADMIN_CREATED',
          entity_type: 'USER',
          entity_id: user.id,
          details: { role, assignments },
        },
      });
      return user;
    }, { timeout: 20000 });
    authUserId = undefined;
    res.status(201).json(admin);
  } catch (error) {
    if (authUserId) {
      try {
        const cleanup = await supabaseAdmin.auth.admin.deleteUser(authUserId);
        if (cleanup.error) console.error('Could not clean up failed admin creation', cleanup.error);
      } catch (cleanupError) {
        console.error('Could not clean up failed admin creation', cleanupError);
      }
    }
    next(error);
  }
});

router.patch('/:id', async (req: any, res, next) => {
  try {
    if (req.params.id === req.user.userId) {
      throw { status: 400, message: 'You cannot change your own admin role or deactivate yourself.' };
    }
    const { role, projectIds, projectAssignments, isActive } = roleFields.parse(req.body);
    const updated = await prisma.$transaction(async (tx) => {
      const assignments = await validateAssignments(tx, role, projectIds, projectAssignments as any);
      const user = await tx.users.update({
        where: { id: req.params.id, role: { in: ['SYSTEM_ADMIN', 'PROJECT_ADMIN'] } },
        data: {
          role,
          ...(typeof isActive === 'boolean' ? { is_active: isActive } : {}),
        },
        select: { id: true },
      });
      await tx.project_admin_assignments.deleteMany({ where: { user_id: user.id } });
      if (assignments.length) {
        await tx.project_admin_assignments.createMany({
          data: assignments.map((a) => ({ user_id: user.id, project_id: a.projectId, role: a.role })),
        });
      }
      await tx.audit_log.create({
        data: {
          user_id: req.user.userId,
          action: 'ADMIN_ACCESS_UPDATED',
          entity_type: 'USER',
          entity_id: user.id,
          details: { role, assignments, isActive },
        },
      });
      return tx.users.findUniqueOrThrow({ where: { id: user.id }, select: adminSelect });
    }, { timeout: 20000 });
    res.json(updated);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return next({ status: 404, message: 'Admin account not found.' });
    }
    next(error);
  }
});

router.patch('/:id/status', async (req: any, res, next) => {
  try {
    if (req.params.id === req.user.userId) {
      throw { status: 400, message: 'You cannot deactivate your own account.' };
    }
    const { isActive } = z.object({ isActive: z.boolean() }).parse(req.body);
    const updated = await prisma.$transaction(async (tx) => {
      const user = await tx.users.update({
        where: { id: req.params.id, role: { in: ['SYSTEM_ADMIN', 'PROJECT_ADMIN'] } },
        data: { is_active: isActive },
        select: adminSelect,
      });
      await tx.audit_log.create({
        data: {
          user_id: req.user.userId,
          action: isActive ? 'ADMIN_ACTIVATED' : 'ADMIN_DEACTIVATED',
          entity_type: 'USER',
          entity_id: user.id,
          details: { isActive },
        },
      });
      return user;
    });
    res.json(updated);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return next({ status: 404, message: 'Admin account not found.' });
    }
    next(error);
  }
});

router.post('/:id/send-reset', async (req: any, res, next) => {
  try {
    const admin = await prisma.users.findFirst({
      where: { id: req.params.id, role: { in: ['SYSTEM_ADMIN', 'PROJECT_ADMIN'] } },
      select: { id: true, email: true },
    });
    if (!admin) throw { status: 404, message: 'Admin account not found.' };
    const redirectTo = process.env.ADMIN_RESET_URL || 'https://standvault.co.zw/admin/reset-password';
    await AuthService.forgotPassword(admin.email, redirectTo, 'admin');
    res.json({ message: `Password reset email sent to ${admin.email}.` });
  } catch (error) {
    next(error);
  }
});

export default router;
