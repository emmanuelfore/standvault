"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const project_services_1 = require("../services/project.services");
const zod_1 = require("zod");
const auth_1 = require("../middlewares/auth");
const rbac_1 = require("../middlewares/rbac");
const client_1 = require("@prisma/client");
const supabase_1 = require("../lib/supabase");
const auth_services_1 = require("../services/auth.services");
const buyer_services_1 = require("../services/buyer.services");
const pop_services_1 = require("../services/pop.services");
const audit_services_1 = require("../services/audit.services");
const ledger_services_1 = require("../services/ledger.services");
const reconciliation_services_1 = require("../services/reconciliation.services");
const notification_services_1 = require("../services/notification.services");
const report_services_1 = require("../services/report.services");
const promises_1 = require("node:fs/promises");
const upload_1 = require("./upload");
const proof_files_1 = require("../lib/proof-files");
const db_1 = require("../db");
const router = (0, express_1.Router)();
// Protect all project routes
router.use(auth_1.authMiddleware);
router.use('/:id', rbac_1.requireProjectIsolation);
router.get('/:id/action-counts', (0, rbac_1.requireRole)(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), async (req, res, next) => {
    const buyer = { stand: { project_id: req.params.id } };
    try {
        const [pendingProofs, missingProofs] = await Promise.all([
            db_1.prisma.pop_submissions.count({ where: { buyer, status: 'PENDING' } }),
            db_1.prisma.ledger_entries.count({ where: { buyer, entry_type: 'PAYMENT', pop_submissions: { none: {} } } }),
        ]);
        res.json({ pendingProofs, missingProofs });
    }
    catch (error) {
        next(error);
    }
});
router.post('/:id/payments/:entry_id/proof', (0, rbac_1.requireRole)(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), (0, rbac_1.requireProjectPermission)('payments:record'), upload_1.uploadProofFile, async (req, res, next) => {
    if (!req.file)
        return res.status(400).json({ error: 'No file uploaded' });
    try {
        const url = (0, upload_1.getUploadedFileUrl)(req, req.file.filename);
        await (0, proof_files_1.validateStoredProof)(url);
        const proof = await ledger_services_1.LedgerService.attachPaymentProof(req.params.id, req.params.entry_id, url, req.user.userId);
        res.status(201).json(proof);
    }
    catch (err) {
        await (0, promises_1.unlink)(req.file.path).catch((error) => console.error('Could not remove unattached upload', error));
        next(err);
    }
});
router.get('/', async (req, res, next) => {
    try {
        const projects = await project_services_1.ProjectService.listProjects(req.user.userId, req.user.role);
        res.json(projects);
    }
    catch (err) {
        next(err);
    }
});
const isoCurrencySchema = zod_1.z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .refine((v) => /^[A-Z]{3}$/.test(v), 'Currency must be a 3-letter ISO code (e.g. USD, ZAR).');
const validDateParam = zod_1.z
    .string()
    .refine((val) => !Number.isNaN(new Date(val).getTime()), 'Invalid date value.');
router.post('/', (0, rbac_1.requireRole)(['SYSTEM_ADMIN']), async (req, res, next) => {
    try {
        const schema = zod_1.z.object({
            name: zod_1.z.string().trim().min(1),
            config: zod_1.z.object({
                currency: isoCurrencySchema,
                deposit_pct: zod_1.z.number().min(0).max(100),
                deposit_amount: zod_1.z.number().min(0).optional(),
                deposit_type: zod_1.z.enum(['PERCENTAGE', 'FIXED']).optional(),
                instalments_max: zod_1.z.number().int().positive(),
                interest_rate: zod_1.z.number().min(0),
                penalty_rate: zod_1.z.number().min(0)
            })
        });
        const parsed = schema.parse(req.body);
        const project = await project_services_1.ProjectService.createProject(parsed);
        res.status(201).json(project);
    }
    catch (err) {
        next(err);
    }
});
router.get('/:id', async (req, res, next) => {
    try {
        const project = await project_services_1.ProjectService.getProject(req.params.id);
        if (!project)
            return next({ status: 404, message: 'Not found' });
        res.json(project);
    }
    catch (err) {
        next(err);
    }
});
router.patch('/:id/config', (0, rbac_1.requireRole)(['SYSTEM_ADMIN']), async (req, res, next) => {
    try {
        const schema = zod_1.z.object({
            currency: isoCurrencySchema.optional(),
            deposit_pct: zod_1.z.number().min(0).max(100).optional(),
            deposit_amount: zod_1.z.number().min(0).optional(),
            deposit_type: zod_1.z.enum(['PERCENTAGE', 'FIXED']).optional(),
            instalments_max: zod_1.z.number().int().positive().optional(),
            interest_rate: zod_1.z.number().min(0).optional(),
            penalty_rate: zod_1.z.number().min(0).optional()
        });
        const parsed = schema.parse(req.body);
        const newConfig = await project_services_1.ProjectService.updateProjectConfig(req.params.id, parsed);
        res.json(newConfig);
    }
    catch (err) {
        next(err);
    }
});
router.post('/:id/admins', (0, rbac_1.requireRole)(['SYSTEM_ADMIN']), async (req, res, next) => {
    try {
        const schema = zod_1.z.object({ user_id: zod_1.z.string() });
        const parsed = schema.parse(req.body);
        const assignment = await project_services_1.ProjectService.assignAdmin(req.params.id, parsed.user_id);
        res.status(201).json(assignment);
    }
    catch (err) {
        next(err);
    }
});
router.get('/:id/stands', async (req, res, next) => {
    try {
        const schema = zod_1.z.object({ status: zod_1.z.nativeEnum(client_1.StandStatus).optional() });
        const parsed = schema.parse(req.query);
        const stands = await project_services_1.ProjectService.getStands(req.params.id, parsed.status);
        res.json(stands);
    }
    catch (err) {
        next(err);
    }
});
router.post('/:id/stands', (0, rbac_1.requireRole)(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), (0, rbac_1.requireProjectPermission)('stands:create'), async (req, res, next) => {
    try {
        const schema = zod_1.z.object({
            stand_number: zod_1.z.string(),
            size_sqm: zod_1.z.number().positive(),
            price_per_sqm: zod_1.z.number().positive(),
            status: zod_1.z.nativeEnum(client_1.StandStatus).optional()
        });
        const parsed = schema.parse(req.body);
        const stand = await project_services_1.ProjectService.createStand(req.params.id, parsed);
        res.status(201).json(stand);
    }
    catch (err) {
        next(err);
    }
});
router.post('/:id/stands/bulk', (0, rbac_1.requireRole)(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), (0, rbac_1.requireProjectPermission)('stands:create'), async (req, res, next) => {
    try {
        const schema = zod_1.z.array(zod_1.z.object({
            stand_number: zod_1.z.string(),
            size_sqm: zod_1.z.number().positive(),
            price_per_sqm: zod_1.z.number().positive(),
            status: zod_1.z.nativeEnum(client_1.StandStatus).optional()
        }));
        const parsed = schema.parse(req.body);
        const result = await project_services_1.ProjectService.createStands(req.params.id, parsed);
        res.status(201).json(result);
    }
    catch (err) {
        next(err);
    }
});
router.patch('/:id/stands/:stand_id', (0, rbac_1.requireRole)(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), (0, rbac_1.requireProjectPermission)('stands:status'), async (req, res, next) => {
    try {
        const schema = zod_1.z.object({ status: zod_1.z.nativeEnum(client_1.StandStatus) });
        const parsed = schema.parse(req.body);
        const stand = await project_services_1.ProjectService.updateStand(req.params.id, req.params.stand_id, parsed.status);
        res.json(stand);
    }
    catch (err) {
        if (err instanceof zod_1.z.ZodError)
            return next({ status: 400, message: 'Invalid stand status enum value' });
        next(err);
    }
});
router.post('/:id/buyers', (0, rbac_1.requireRole)(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), (0, rbac_1.requireProjectPermission)('buyers:manage'), async (req, res, next) => {
    try {
        const schema = zod_1.z.object({
            stand_id: zod_1.z.string(),
            first_name: zod_1.z.string(),
            last_name: zod_1.z.string(),
            email: zod_1.z.string().email(),
            id_number: zod_1.z.string().optional(),
            phone_number: zod_1.z.string().optional(),
            allocation_date: zod_1.z.string().optional()
        });
        const parsed = schema.parse(req.body);
        const buyer = await buyer_services_1.BuyerService.createBuyer(req.params.id, parsed);
        res.status(201).json(buyer);
    }
    catch (err) {
        next(err);
    }
});
router.get('/:id/buyers', async (req, res, next) => {
    try {
        const schema = zod_1.z.object({
            name: zod_1.z.string().optional(),
            stand_number: zod_1.z.string().optional(),
            payment_status: zod_1.z.nativeEnum(client_1.PaymentStatus).optional(),
            arrears_status: zod_1.z.enum(['true', 'false']).optional()
        });
        const parsed = schema.parse(req.query);
        const buyers = await buyer_services_1.BuyerService.listProjectBuyers(req.params.id, parsed);
        res.json(buyers);
    }
    catch (err) {
        next(err);
    }
});
router.get('/:id/buyer-accounts', (0, rbac_1.requireRole)(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), async (req, res, next) => {
    try {
        const accounts = await buyer_services_1.BuyerService.listBuyerAccounts(req.params.id);
        res.json(accounts);
    }
    catch (err) {
        next(err);
    }
});
router.post('/:id/buyer-accounts/:buyer_id/send-access', (0, rbac_1.requireRole)(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), (0, rbac_1.requireProjectPermission)('buyers:manage'), async (req, res, next) => {
    try {
        const result = await buyer_services_1.BuyerService.sendBuyerAccessEmail(req.params.id, req.params.buyer_id);
        res.json(result);
    }
    catch (err) {
        next(err);
    }
});
router.get('/:id/payments', (0, rbac_1.requireRole)(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), async (req, res, next) => {
    try {
        const schema = zod_1.z.object({
            name: zod_1.z.string().optional(),
            stand_number: zod_1.z.string().optional(),
            start_date: zod_1.z.string().optional(),
            end_date: zod_1.z.string().optional(),
            allocation_type: zod_1.z.string().optional()
        });
        const parsed = schema.parse(req.query);
        const payments = await ledger_services_1.LedgerService.listProjectPayments(req.params.id, parsed);
        res.json(payments);
    }
    catch (err) {
        next(err);
    }
});
router.get('/:id/fees', (0, rbac_1.requireRole)(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), async (req, res, next) => {
    try {
        const schema = zod_1.z.object({
            name: zod_1.z.string().optional(),
            stand_number: zod_1.z.string().optional(),
            start_date: zod_1.z.string().optional(),
            end_date: zod_1.z.string().optional()
        });
        const parsed = schema.parse(req.query);
        const charges = await ledger_services_1.LedgerService.listProjectCharges(req.params.id, parsed);
        res.json(charges);
    }
    catch (err) {
        next(err);
    }
});
router.get('/:id/pop/queue', (0, rbac_1.requireRole)(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), async (req, res, next) => {
    try {
        const queue = await pop_services_1.PopService.listQueue(req.params.id);
        res.json(queue);
    }
    catch (err) {
        next(err);
    }
});
router.get('/:id/audit-logs', (0, rbac_1.requireRole)(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), async (req, res, next) => {
    try {
        const schema = zod_1.z.object({
            action: zod_1.z.string().optional(),
            entity_type: zod_1.z.string().optional(),
            entity_id: zod_1.z.string().optional(),
            user_id: zod_1.z.string().optional()
        });
        const parsed = schema.parse(req.query);
        const logs = await audit_services_1.AuditService.getLogs(req.params.id, parsed);
        res.json(logs);
    }
    catch (err) {
        next(err);
    }
});
router.post('/:id/bulk-fees', (0, rbac_1.requireRole)(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), (0, rbac_1.requireProjectPermission)('fees:manage'), async (req, res, next) => {
    try {
        const schema = zod_1.z.object({
            amount: zod_1.z.number().positive(),
            description: zod_1.z.string().min(1),
            effective_date: zod_1.z.string()
        });
        const parsed = schema.parse(req.body);
        const result = await ledger_services_1.LedgerService.addBulkCharge(req.params.id, parsed, req.user.userId);
        res.status(201).json(result);
    }
    catch (err) {
        next(err);
    }
});
router.get('/:id/reconciliation', (0, rbac_1.requireRole)(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), async (req, res, next) => {
    try {
        const periods = await reconciliation_services_1.ReconciliationService.listPeriods(req.params.id);
        res.json(periods);
    }
    catch (err) {
        next(err);
    }
});
router.post('/:id/reconciliation', (0, rbac_1.requireRole)(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), (0, rbac_1.requireProjectPermission)('reconciliation:manage'), async (req, res, next) => {
    try {
        const schema = zod_1.z.object({
            start_date: zod_1.z.string(),
            end_date: zod_1.z.string()
        });
        const parsed = schema.parse(req.body);
        const period = await reconciliation_services_1.ReconciliationService.openPeriod(req.params.id, new Date(parsed.start_date), new Date(parsed.end_date));
        res.status(201).json(period);
    }
    catch (err) {
        next(err);
    }
});
router.post('/:id/reconciliation/:period_id/close', (0, rbac_1.requireRole)(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), (0, rbac_1.requireProjectPermission)('reconciliation:manage'), async (req, res, next) => {
    try {
        const period = await reconciliation_services_1.ReconciliationService.closePeriod(req.params.period_id, req.user.userId, req.params.id);
        res.json(period);
    }
    catch (err) {
        next(err);
    }
});
router.get('/:id/announcements', (0, rbac_1.requireRole)(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), async (req, res, next) => {
    try {
        const announcements = await notification_services_1.NotificationService.getProjectAnnouncements(req.params.id);
        res.json(announcements);
    }
    catch (err) {
        next(err);
    }
});
router.post('/:id/announcements', (0, rbac_1.requireRole)(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), (0, rbac_1.requireProjectPermission)('announcements:manage'), async (req, res, next) => {
    try {
        const schema = zod_1.z.object({
            title: zod_1.z.string().min(1),
            message: zod_1.z.string().min(1),
            buyerIds: zod_1.z.array(zod_1.z.string()).optional()
        });
        const parsed = schema.parse(req.body);
        const result = await notification_services_1.NotificationService.broadcastAnnouncement(req.params.id, parsed, req.user.userId);
        res.status(201).json(result);
    }
    catch (err) {
        next(err);
    }
});
router.get('/:id/reports/custom', (0, rbac_1.requireRole)(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), (0, rbac_1.requireProjectPermission)('reports:export'), async (req, res, next) => {
    try {
        const format = req.query.format || 'xlsx';
        await report_services_1.ReportService.generateCustomReport(req.params.id, req.query, format, res);
    }
    catch (err) {
        next(err);
    }
});
router.get('/:id/reports/:type', (0, rbac_1.requireRole)(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), (0, rbac_1.requireProjectPermission)('reports:export'), async (req, res, next) => {
    try {
        const format = req.query.format || 'json';
        await report_services_1.ReportService.generateReport(req.params.type, req.params.id, format, res, req.query);
    }
    catch (err) {
        next(err);
    }
});
router.get('/:id/dashboard', (0, rbac_1.requireRole)(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), async (req, res, next) => {
    try {
        const schema = zod_1.z.object({
            start_date: validDateParam.optional(),
            end_date: validDateParam.optional()
        });
        const parsed = schema.parse(req.query);
        const data = await project_services_1.ProjectService.getDashboardData(req.params.id, {
            startDate: parsed.start_date ? new Date(parsed.start_date) : undefined,
            endDate: parsed.end_date ? new Date(parsed.end_date) : undefined
        });
        res.json(data);
    }
    catch (err) {
        next(err);
    }
});
// Project-scoped team management (for PROJECT_OWNER & SYSTEM_ADMIN)
const projectRoleSchema = zod_1.z.enum(['PROJECT_OWNER', 'FINANCE', 'SALES', 'VIEWER']);
router.get('/:id/team', (0, rbac_1.requireRole)(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), (0, rbac_1.requireProjectPermission)('team:manage'), async (req, res, next) => {
    try {
        const assignments = await db_1.prisma.project_admin_assignments.findMany({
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
    }
    catch (err) {
        next(err);
    }
});
router.post('/:id/team', (0, rbac_1.requireRole)(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), (0, rbac_1.requireProjectPermission)('team:manage'), async (req, res, next) => {
    let createdAuthUserId;
    try {
        const schema = zod_1.z.object({
            email: zod_1.z.email().transform((e) => e.toLowerCase()),
            password: zod_1.z.string().min(12).max(72).refine((v) => Buffer.byteLength(v) <= 72, 'Password must fit within 72 UTF-8 bytes.').optional(),
            projectRole: projectRoleSchema.default('VIEWER'),
        });
        const { email, password, projectRole } = schema.parse(req.body);
        const projectId = req.params.id;
        const existingUser = await db_1.prisma.users.findUnique({ where: { email } });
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
            const authRes = await supabase_1.supabaseAdmin.auth.admin.createUser({ email, password, email_confirm: true });
            if (authRes.error || !authRes.data.user) {
                throw { status: 400, message: authRes.error?.message || 'Could not create sign-in account.' };
            }
            createdAuthUserId = authRes.data.user.id;
        }
        const member = await db_1.prisma.$transaction(async (tx) => {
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
                    role: projectRole,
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
    }
    catch (err) {
        if (createdAuthUserId) {
            await supabase_1.supabaseAdmin.auth.admin.deleteUser(createdAuthUserId).catch(() => { });
        }
        next(err);
    }
});
router.patch('/:id/team/:user_id', (0, rbac_1.requireRole)(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), (0, rbac_1.requireProjectPermission)('team:manage'), async (req, res, next) => {
    try {
        if (req.params.user_id === req.user.userId) {
            throw { status: 400, message: 'You cannot change your own role on this project.' };
        }
        const { projectRole } = zod_1.z.object({ projectRole: projectRoleSchema }).parse(req.body);
        const projectId = req.params.id;
        const updated = await db_1.prisma.$transaction(async (tx) => {
            const assignment = await tx.project_admin_assignments.findUnique({
                where: { project_id_user_id: { project_id: projectId, user_id: req.params.user_id } },
            });
            if (!assignment) {
                throw { status: 404, message: 'Team member not found on this project.' };
            }
            const nextAssignment = await tx.project_admin_assignments.update({
                where: { project_id_user_id: { project_id: projectId, user_id: req.params.user_id } },
                data: { role: projectRole },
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
    }
    catch (err) {
        next(err);
    }
});
router.delete('/:id/team/:user_id', (0, rbac_1.requireRole)(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), (0, rbac_1.requireProjectPermission)('team:manage'), async (req, res, next) => {
    try {
        if (req.params.user_id === req.user.userId) {
            throw { status: 400, message: 'You cannot remove yourself from this project.' };
        }
        const projectId = req.params.id;
        const deleted = await db_1.prisma.$transaction(async (tx) => {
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
    }
    catch (err) {
        next(err);
    }
});
router.post('/:id/team/:user_id/send-reset', (0, rbac_1.requireRole)(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), (0, rbac_1.requireProjectPermission)('team:manage'), async (req, res, next) => {
    try {
        const assignment = await db_1.prisma.project_admin_assignments.findUnique({
            where: { project_id_user_id: { project_id: req.params.id, user_id: req.params.user_id } },
            include: { user: { select: { email: true } } },
        });
        if (!assignment)
            throw { status: 404, message: 'Team member not found on this project.' };
        const redirectTo = process.env.ADMIN_RESET_URL || 'https://standvault.co.zw/admin/reset-password';
        await auth_services_1.AuthService.forgotPassword(assignment.user.email, redirectTo, 'admin');
        res.json({ message: `Password reset email sent to ${assignment.user.email}.` });
    }
    catch (err) {
        next(err);
    }
});
exports.default = router;
