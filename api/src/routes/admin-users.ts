import { Router } from 'express';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '../db';
import { supabaseAdmin } from '../lib/supabase';
import { authMiddleware } from '../middlewares/auth';
import { requireRole } from '../middlewares/rbac';

const router = Router();
router.use(authMiddleware, requireRole(['SYSTEM_ADMIN']));

const roleFields = z.object({
  role: z.enum(['SYSTEM_ADMIN', 'PROJECT_ADMIN']),
  projectIds: z.array(z.string().min(1)).max(500).default([]),
}).refine(({ role, projectIds }) => role !== 'PROJECT_ADMIN' || projectIds.length > 0, {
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
  admin_assignments: { select: { project_id: true } },
} satisfies Prisma.usersSelect;

async function validateProjects(tx: Prisma.TransactionClient, role: string, ids: string[]) {
  const projectIds = role === 'PROJECT_ADMIN' ? [...new Set(ids)] : [];
  if (projectIds.length && await tx.projects.count({ where: { id: { in: projectIds } } }) !== projectIds.length) {
    throw { status: 400, message: 'One or more selected projects no longer exist.' };
  }
  return projectIds;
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
    const { email, password, role, projectIds } = createFields.parse(req.body);
    if (await prisma.users.findUnique({ where: { email }, select: { id: true } })) {
      throw { status: 409, message: 'An account already uses this email.' };
    }
    const result = await supabaseAdmin.auth.admin.createUser({ email, password, email_confirm: true });
    if (result.error || !result.data.user) {
      throw { status: 400, message: result.error?.message || 'Could not create the sign-in account.' };
    }
    authUserId = result.data.user.id;

    const admin = await prisma.$transaction(async (tx) => {
      const ids = await validateProjects(tx, role, projectIds);
      const user = await tx.users.create({
        data: { email, role, admin_assignments: { create: ids.map((id) => ({ project_id: id })) } },
        select: adminSelect,
      });
      await tx.audit_log.create({ data: {
        user_id: req.user.userId, action: 'ADMIN_CREATED', entity_type: 'USER',
        entity_id: user.id, details: { role, projectIds: ids },
      } });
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
    if (req.params.id === req.user.userId) throw { status: 400, message: 'You cannot change your own admin role.' };
    const { role, projectIds } = roleFields.parse(req.body);
    const updated = await prisma.$transaction(async (tx) => {
      const ids = await validateProjects(tx, role, projectIds);
      const user = await tx.users.update({
        where: { id: req.params.id, role: { in: ['SYSTEM_ADMIN', 'PROJECT_ADMIN'] } },
        data: { role },
        select: { id: true },
      });
      await tx.project_admin_assignments.deleteMany({ where: { user_id: user.id } });
      if (ids.length) {
        await tx.project_admin_assignments.createMany({ data: ids.map((id) => ({ user_id: user.id, project_id: id })) });
      }
      await tx.audit_log.create({ data: {
        user_id: req.user.userId, action: 'ADMIN_ACCESS_UPDATED', entity_type: 'USER',
        entity_id: user.id, details: { role, projectIds: ids },
      } });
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

export default router;
