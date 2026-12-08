import { Response, NextFunction } from 'express';
import { prisma } from '../db';
import { supabaseAdmin } from '../lib/supabase';

export const authMiddleware = (req: any, res: Response, next: NextFunction) => {
  (async () => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next({ status: 401, message: 'Unauthorized' });
    }

    const token = authHeader.split(' ')[1];

    try {
      const { data, error } = await supabaseAdmin.auth.getUser(token);
      if (error || !data.user?.email) {
        return next({ status: 401, message: 'Unauthorized' });
      }

      const user = await prisma.users.findUnique({
        where: { email: data.user.email.toLowerCase() },
        include: {
          admin_assignments: {
            select: {
              project_id: true,
              role: true,
              project: { select: { name: true } }
            }
          }
        }
      });

      if (!user) {
        return next({ status: 401, message: 'Unauthorized' });
      }

      if (user.is_active === false) {
        return next({ status: 403, message: 'Your account has been deactivated. Contact your administrator.' });
      }

      const buyerProfile = user.role === 'BUYER'
        ? await prisma.buyers.findFirst({ where: { user_id: user.id } })
        : null;

      req.user = {
        userId: user.id,
        id: user.id,
        email: user.email,
        role: user.role,
        isActive: user.is_active,
        buyerId: buyerProfile?.id || null,
        supabaseUserId: data.user.id,
        projectAssignments: (user.admin_assignments || []).map((a) => ({
          projectId: a.project_id,
          projectName: a.project?.name || '',
          role: a.role,
        })),
      };
      next();
    } catch {
      next({ status: 401, message: 'Unauthorized' });
    }
  })();
};
