import { Request, Response, NextFunction } from 'express';
import { prisma } from '../db';
import { hasProjectPermission, type ProjectPermission, type ProjectRoleType } from '../lib/permissions';

export const requireRole = (allowedRoles: string[]) => {
  return async (req: any, res: Response, next: NextFunction) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      await logUnauthorizedAccess(req, 'ROLE_RESTRICTION');
      return res.status(403).json({ message: 'Forbidden' });
    }
    next();
  };
};

type ScopedRequest = Request & {
  user?: { userId: string; role: string; buyerId?: string | null };
  projectRole?: ProjectRoleType | 'SYSTEM_ADMIN';
};

const assignedBuyerScope = (userId: string) => ({
  stand: { project: { admins: { some: { user_id: userId } } } },
});

async function denyAccess(req: ScopedRequest, res: Response, reason: string, message = 'Forbidden') {
  await logUnauthorizedAccess(req, reason);
  res.status(403).json({ message });
}

export const requireBuyerIsolation = async (req: ScopedRequest, res: Response, next: NextFunction) => {
  const buyerId = req.params.buyer_id;
  if (typeof buyerId !== 'string' || !buyerId) {
    res.status(400).json({ message: 'buyer_id is required' });
    return;
  }
  const user = req.user;
  if (user?.role === 'SYSTEM_ADMIN') {
    req.projectRole = 'SYSTEM_ADMIN';
    return next();
  }
  if (user?.role === 'BUYER' && user.buyerId === buyerId) {
    return next();
  }
  if (user?.role === 'PROJECT_ADMIN') {
    const buyer = await prisma.buyers.findFirst({
      where: { id: buyerId, ...assignedBuyerScope(user.userId) },
      select: {
        id: true,
        stand: {
          select: {
            project: {
              select: {
                admins: {
                  where: { user_id: user.userId },
                  select: { role: true },
                  take: 1,
                },
              },
            },
          },
        },
      },
    });
    if (buyer) {
      req.projectRole = (buyer.stand?.project?.admins?.[0]?.role as ProjectRoleType | undefined) ?? 'PROJECT_OWNER';
      return next();
    }
  }
  await denyAccess(req, res, 'BUYER_ISOLATION');
};

export const requireProjectIsolation = async (req: ScopedRequest, res: Response, next: NextFunction) => {
  const projectId = req.params.id || req.params.project_id || req.body?.project_id;
  if (typeof projectId !== 'string' || !projectId) {
    res.status(400).json({ message: 'project_id is required' });
    return;
  }
  const user = req.user;
  if (user?.role === 'SYSTEM_ADMIN') {
    req.projectRole = 'SYSTEM_ADMIN';
    return next();
  }
  if (user?.role === 'PROJECT_ADMIN') {
    const assignment = await prisma.project_admin_assignments.findUnique({
      where: { project_id_user_id: { project_id: projectId, user_id: user.userId } },
      select: { project_id: true, role: true },
    });
    if (assignment) {
      req.projectRole = (assignment.role as ProjectRoleType | undefined) ?? 'PROJECT_OWNER';
      return next();
    }
  }
  await denyAccess(req, res, 'PROJECT_ISOLATION');
};

export const requireProofProjectAccess = async (req: ScopedRequest, res: Response, next: NextFunction) => {
  const user = req.user;
  if (user?.role === 'SYSTEM_ADMIN') {
    req.projectRole = 'SYSTEM_ADMIN';
    return next();
  }
  const id = req.params.submission_id;
  if (user?.role === 'PROJECT_ADMIN' && typeof id === 'string' && id) {
    const proof = await prisma.pop_submissions.findFirst({
      where: { id, buyer: assignedBuyerScope(user.userId) },
      select: {
        id: true,
        buyer: {
          select: {
            stand: {
              select: {
                project: {
                  select: {
                    admins: {
                      where: { user_id: user.userId },
                      select: { role: true },
                      take: 1,
                    },
                  },
                },
              },
            },
          },
        },
      },
    });
    if (proof) {
      req.projectRole = (proof.buyer?.stand?.project?.admins?.[0]?.role as ProjectRoleType | undefined) ?? 'PROJECT_OWNER';
      return next();
    }
  }
  await denyAccess(req, res, 'PROJECT_ISOLATION');
};

export const requireDocumentProjectAccess = async (req: ScopedRequest, res: Response, next: NextFunction) => {
  const user = req.user;
  if (user?.role === 'SYSTEM_ADMIN') {
    req.projectRole = 'SYSTEM_ADMIN';
    return next();
  }
  const id = req.params.doc_id;
  if (user?.role === 'PROJECT_ADMIN' && typeof id === 'string' && id) {
    const doc = await prisma.documents.findFirst({
      where: { id, buyer: assignedBuyerScope(user.userId) },
      select: {
        id: true,
        buyer: {
          select: {
            stand: {
              select: {
                project: {
                  select: {
                    admins: {
                      where: { user_id: user.userId },
                      select: { role: true },
                      take: 1,
                    },
                  },
                },
              },
            },
          },
        },
      },
    });
    if (doc) {
      req.projectRole = (doc.buyer?.stand?.project?.admins?.[0]?.role as ProjectRoleType | undefined) ?? 'PROJECT_OWNER';
      return next();
    }
  }
  await denyAccess(req, res, 'PROJECT_ISOLATION');
};

export const requireProjectPermission = (permission: ProjectPermission) => {
  return async (req: any, res: Response, next: NextFunction) => {
    if (hasProjectPermission(req.user?.role, req.projectRole, permission)) {
      return next();
    }
    await denyAccess(
      req,
      res,
      `PERMISSION_RESTRICTION:${permission}`,
      'Your role does not have permission to perform this action.'
    );
  };
};

export const requireBuyerOrProjectPermission = (permission: ProjectPermission) => {
  return async (req: any, res: Response, next: NextFunction) => {
    if (req.user?.role === 'BUYER') return next();
    if (hasProjectPermission(req.user?.role, req.projectRole, permission)) {
      return next();
    }
    await denyAccess(
      req,
      res,
      `PERMISSION_RESTRICTION:${permission}`,
      'Your role does not have permission to perform this action.'
    );
  };
};

export const preventBuyerFinancialMutation = async (req: any, res: Response, next: NextFunction) => {
  if (req.user.role === 'BUYER' && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const path = req.originalUrl || req.url;
    if (path.includes('/ledger') || path.includes('/charges') || path.includes('/penalty') || path.includes('/pop/')) {
      if (path.includes('/pop') && req.method === 'POST' && !path.includes('/approve') && !path.includes('/reject')) {
        return next();
      }

      await logUnauthorizedAccess(req, 'FINANCIAL_MUTATION_RESTRICTION');
      return res.status(403).json({ message: 'Forbidden' });
    }
  }
  next();
};

const logUnauthorizedAccess = async (req: any, reason: string) => {
  try {
    await prisma.audit_log.create({
      data: {
        user_id: req.user?.userId || null,
        action: 'UNAUTHORIZED_ACCESS',
        entity_type: 'ROUTE',
        entity_id: req.originalUrl || req.url,
        details: { reason, method: req.method },
        ip_address: req.ip || null,
      }
    });
  } catch (error) {
    console.error('Failed to write audit log for unauthorized access', error);
  }
};
