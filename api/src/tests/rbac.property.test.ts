// Feature: stand-vault, Property 4: Buyer data isolation
// Feature: stand-vault, Property 5: Project administrator project isolation
// Feature: stand-vault, Property 6: Buyer cannot mutate financial records
// Feature: stand-vault, Property 8: Unauthorised access is logged

import { describe, it, expect, vi, beforeEach } from 'vitest';
import fc from 'fast-check';
import {
  requireBuyerIsolation,
  requireProjectIsolation,
  preventBuyerFinancialMutation,
  requireRole,
  requireProofProjectAccess,
  requireDocumentProjectAccess,
  requireProjectPermission,
  requireBuyerOrProjectPermission,
} from '../middlewares/rbac';
import { prisma } from '../db';

vi.mock('../db', () => ({
  prisma: {
    buyers: { findFirst: vi.fn() },
    pop_submissions: { findFirst: vi.fn() },
    documents: { findFirst: vi.fn() },
    project_admin_assignments: { findUnique: vi.fn() },
    audit_log: { create: vi.fn() }
  }
}));

const mockResponse = () => {
  const res: any = {};
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  return res;
};

const mockNext = () => vi.fn();

describe('RBAC Middleware Property Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('Property 4: Buyer data isolation', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom('BUYER', 'PROJECT_ADMIN', 'SYSTEM_ADMIN'),
        fc.string({ minLength: 1 }),
        fc.string({ minLength: 1 }),
        fc.boolean(), // Does param exist?
        fc.boolean(), // Is same buyer?
        async (role, userId, requestedBuyerId, hasParam, isSame) => {
          const req: any = {
            user: { role, userId, buyerId: isSame ? requestedBuyerId : null },
            params: hasParam ? { buyer_id: requestedBuyerId } : {},
            body: {},
            originalUrl: '/test'
          };
          const res = mockResponse();
          const next = mockNext();

          vi.mocked(prisma.buyers.findFirst).mockResolvedValue(isSame ? { id: requestedBuyerId } as any : null);

          await requireBuyerIsolation(req, res, next);

          if (!hasParam) {
            expect(res.status).toHaveBeenCalledWith(400);
            expect(next).not.toHaveBeenCalled();
          } else if (role === 'SYSTEM_ADMIN' || isSame) {
            expect(next).toHaveBeenCalled();
            expect(res.status).not.toHaveBeenCalled();
          } else {
            expect(res.status).toHaveBeenCalledWith(403);
            expect(prisma.audit_log.create).toHaveBeenCalled();
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  it('Property 5: Project administrator project isolation', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom('PROJECT_ADMIN', 'SYSTEM_ADMIN', 'BUYER'),
        fc.string({ minLength: 1 }),
        fc.string({ minLength: 1 }),
        fc.boolean(), // has Param
        fc.boolean(), // Is assigned
        async (role, userId, requestedProjectId, hasParam, isAssigned) => {
          const req: any = {
            user: { role, userId },
            params: hasParam ? { project_id: requestedProjectId } : {},
            body: {}
          };
          const res = mockResponse();
          const next = mockNext();

          if (isAssigned) {
            vi.mocked(prisma.project_admin_assignments.findUnique).mockResolvedValue({ id: 'assignment-id' } as any);
          } else {
            vi.mocked(prisma.project_admin_assignments.findUnique).mockResolvedValue(null);
          }

          await requireProjectIsolation(req, res, next);

          if (!hasParam) {
            expect(res.status).toHaveBeenCalledWith(400);
            expect(next).not.toHaveBeenCalled();
          } else if (role === 'BUYER') {
            expect(res.status).toHaveBeenCalledWith(403);
            expect(next).not.toHaveBeenCalled();
          } else if (role === 'SYSTEM_ADMIN') {
            expect(next).toHaveBeenCalled();
            expect(res.status).not.toHaveBeenCalled();
          } else if (role === 'PROJECT_ADMIN') {
            if (isAssigned) {
              expect(next).toHaveBeenCalled();
              expect(res.status).not.toHaveBeenCalled();
            } else {
              expect(res.status).toHaveBeenCalledWith(403);
              expect(prisma.audit_log.create).toHaveBeenCalled();
            }
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  it('uses the target buyer’s project assignment for admin requests', async () => {
    const req: any = { user: { role: 'PROJECT_ADMIN', userId: 'admin' }, params: { buyer_id: 'buyer-b' } };
    vi.mocked(prisma.buyers.findFirst).mockResolvedValueOnce(null);
    const res = mockResponse();
    const next = mockNext();
    await requireBuyerIsolation(req, res, next);
    expect(prisma.buyers.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'buyer-b', stand: { project: { admins: { some: { user_id: 'admin' } } } } },
    }));
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  it.each([
    [requireProofProjectAccess, prisma.pop_submissions.findFirst, { submission_id: 'asset' }],
    [requireDocumentProjectAccess, prisma.documents.findFirst, { doc_id: 'asset' }],
  ] as const)('checks the project of proofs and documents', async (middleware, lookup, params) => {
    const req: any = { user: { role: 'PROJECT_ADMIN', userId: 'admin' }, params };
    const next = mockNext();
    const res = mockResponse();
    vi.mocked(lookup).mockResolvedValueOnce(null);
    await middleware(req, res, next);
    expect(lookup).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'asset', buyer: { stand: { project: { admins: { some: { user_id: 'admin' } } } } } },
    }));
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
    vi.mocked(lookup).mockResolvedValueOnce({ id: 'asset' } as any);
    await middleware(req, mockResponse(), next);
    expect(next).toHaveBeenCalledOnce();
  });

  it('Property 6: Buyer cannot mutate financial records', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom('BUYER', 'PROJECT_ADMIN', 'SYSTEM_ADMIN'),
        fc.constantFrom('GET', 'POST', 'PUT', 'PATCH', 'DELETE'),
        fc.constantFrom('/ledger', '/charges', '/penalty', '/pop/approve', '/pop/reject', '/pop/submit', '/profile'),
        async (role, method, path) => {
          const req: any = {
            user: { role, userId: 'user-1' },
            method,
            originalUrl: path
          };
          const res = mockResponse();
          const next = mockNext();

          await preventBuyerFinancialMutation(req, res, next);

          const isMutation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method);
          const isFinancialPath = path.includes('/ledger') || path.includes('/charges') || path.includes('/penalty') || path.includes('/pop');
          
          let shouldBlock = false;
          if (role === 'BUYER' && isMutation && isFinancialPath) {
            shouldBlock = true;
            if (path.includes('/pop') && method === 'POST' && !path.includes('/approve') && !path.includes('/reject')) {
              shouldBlock = false;
            }
          }

          if (shouldBlock) {
            expect(res.status).toHaveBeenCalledWith(403);
            expect(prisma.audit_log.create).toHaveBeenCalled();
          } else {
            expect(next).toHaveBeenCalled();
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  it('Property 8: Unauthorised access is logged', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom('BUYER', 'PROJECT_ADMIN'),
        fc.array(fc.constantFrom('SYSTEM_ADMIN'), { minLength: 1, maxLength: 1 }),
        async (userRole, allowedRoles) => {
          const req: any = {
            user: { role: userRole, userId: 'user-1' },
            originalUrl: '/admin-only'
          };
          const res = mockResponse();
          const next = mockNext();

          const middleware = requireRole(allowedRoles);
          await middleware(req, res, next);

          expect(res.status).toHaveBeenCalledWith(403);
          expect(prisma.audit_log.create).toHaveBeenCalledWith(expect.objectContaining({
            data: expect.objectContaining({
              action: 'UNAUTHORIZED_ACCESS',
              details: expect.objectContaining({ reason: 'ROLE_RESTRICTION' })
            })
          }));
        }
      ),
      { numRuns: 100 }
    );
  });

  describe('Granular Per-Project Role Permissions', () => {
    it.each([
      ['VIEWER', 'dashboard:view', true],
      ['VIEWER', 'reports:export', true],
      ['VIEWER', 'payments:record', false],
      ['VIEWER', 'buyers:manage', false],
      ['VIEWER', 'pop:review', false],
      ['VIEWER', 'stands:create', false],
      ['VIEWER', 'team:manage', false],
      ['VIEWER', 'migration:manage', false],
      ['SALES', 'buyers:manage', true],
      ['SALES', 'stands:status', true],
      ['SALES', 'announcements:manage', true],
      ['SALES', 'payments:record', false],
      ['SALES', 'pop:review', false],
      ['SALES', 'fees:manage', false],
      ['SALES', 'reports:export', false],
      ['SALES', 'migration:manage', false],
      ['SALES', 'team:manage', false],
      ['FINANCE', 'payments:record', true],
      ['FINANCE', 'pop:review', true],
      ['FINANCE', 'fees:manage', true],
      ['FINANCE', 'reconciliation:manage', true],
      ['FINANCE', 'reports:export', true],
      ['FINANCE', 'buyers:manage', false],
      ['FINANCE', 'stands:create', false],
      ['FINANCE', 'migration:manage', false],
      ['FINANCE', 'team:manage', false],
      ['PROJECT_OWNER', 'team:manage', true],
      ['PROJECT_OWNER', 'migration:manage', true],
      ['PROJECT_OWNER', 'buyers:delete', true],
      ['PROJECT_OWNER', 'payments:record', true],
    ] as const)('enforces %s permission %s -> %s', async (projectRole, permission, allowed) => {
      const req: any = {
        user: { role: 'PROJECT_ADMIN', userId: 'admin-1' },
        projectRole,
        originalUrl: '/projects/p1/action',
        method: 'POST',
      };
      const res = mockResponse();
      const next = mockNext();

      await requireProjectPermission(permission)(req, res, next);

      if (allowed) {
        expect(next).toHaveBeenCalledOnce();
        expect(res.status).not.toHaveBeenCalled();
      } else {
        expect(res.status).toHaveBeenCalledWith(403);
        expect(next).not.toHaveBeenCalled();
        expect(prisma.audit_log.create).toHaveBeenCalledWith(expect.objectContaining({
          data: expect.objectContaining({
            action: 'UNAUTHORIZED_ACCESS',
            details: expect.objectContaining({ reason: `PERMISSION_RESTRICTION:${permission}` }),
          }),
        }));
      }
    });

    it('always grants SYSTEM_ADMIN all project permissions', async () => {
      const req: any = {
        user: { role: 'SYSTEM_ADMIN', userId: 'sys-1' },
        projectRole: 'SYSTEM_ADMIN',
        originalUrl: '/projects/p1/team',
        method: 'POST',
      };
      const res = mockResponse();
      const next = mockNext();

      await requireProjectPermission('team:manage')(req, res, next);
      expect(next).toHaveBeenCalledOnce();
      expect(res.status).not.toHaveBeenCalled();
    });

    it('allows BUYER self-edits on requireBuyerOrProjectPermission while restricting VIEWER admins', async () => {
      const buyerReq: any = { user: { role: 'BUYER', userId: 'b-1' }, originalUrl: '/buyers/b-1/details' };
      const buyerNext = mockNext();
      await requireBuyerOrProjectPermission('buyers:manage')(buyerReq, mockResponse(), buyerNext);
      expect(buyerNext).toHaveBeenCalledOnce();

      const viewerReq: any = {
        user: { role: 'PROJECT_ADMIN', userId: 'v-1' },
        projectRole: 'VIEWER',
        originalUrl: '/buyers/b-1/details',
      };
      const viewerRes = mockResponse();
      const viewerNext = mockNext();
      await requireBuyerOrProjectPermission('buyers:manage')(viewerReq, viewerRes, viewerNext);
      expect(viewerRes.status).toHaveBeenCalledWith(403);
      expect(viewerNext).not.toHaveBeenCalled();
    });
  });
});
