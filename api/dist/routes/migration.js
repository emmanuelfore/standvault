"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_1 = require("../middlewares/auth");
const rbac_1 = require("../middlewares/rbac");
const migration_services_1 = require("../services/migration.services");
const zod_1 = require("zod");
const multer_1 = __importDefault(require("multer"));
const upload = (0, multer_1.default)({
    storage: multer_1.default.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024 }, // 10MB cap: unbounded in-memory uploads are a DoS vector
    fileFilter: (_req, file, cb) => {
        const name = (file.originalname || '').toLowerCase();
        const mime = file.mimetype || '';
        const looksXlsx = name.endsWith('.xlsx') ||
            mime === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
        if (!looksXlsx) {
            return cb(Object.assign(new Error('Only .xlsx migration workbooks are accepted.'), { status: 400 }));
        }
        cb(null, true);
    }
});
const router = (0, express_1.Router)();
router.use(auth_1.authMiddleware);
router.use((0, rbac_1.requireRole)(['SYSTEM_ADMIN', 'PROJECT_ADMIN']));
const importSchema = zod_1.z.object({
    project_id: zod_1.z.string(),
    stands_csv: zod_1.z.string().optional(),
    purchasers_csv: zod_1.z.string().optional(),
    ledger_csv: zod_1.z.string().optional()
});
router.get('/template', (req, res) => {
    const buffer = migration_services_1.MigrationService.generateTemplate();
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="migration_template.xlsx"');
    res.send(buffer);
});
router.post('/validate', rbac_1.requireProjectIsolation, (0, rbac_1.requireProjectPermission)('migration:manage'), async (req, res, next) => {
    try {
        const parsed = importSchema.parse(req.body);
        const report = await migration_services_1.MigrationService.validateStructuredImport(parsed);
        res.json(report);
    }
    catch (err) {
        next(err);
    }
});
router.post('/upload', upload.single('file'), rbac_1.requireProjectIsolation, (0, rbac_1.requireProjectPermission)('migration:manage'), async (req, res, next) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded' });
        }
        const projectId = req.body.project_id;
        if (!projectId) {
            return res.status(400).json({ error: 'project_id is required' });
        }
        const data = migration_services_1.MigrationService.processExcelFile(req.file.buffer);
        const report = await migration_services_1.MigrationService.validateStructuredImport({
            ...data,
            project_id: projectId
        });
        res.json(report);
    }
    catch (err) {
        next(err);
    }
});
const httpUrlSchema = zod_1.z.url({ protocol: /^https?$/ });
router.post('/commit', rbac_1.requireProjectIsolation, (0, rbac_1.requireProjectPermission)('migration:manage'), async (req, res, next) => {
    try {
        const schema = importSchema.extend({
            invite_base_url: httpUrlSchema.optional()
        });
        const parsed = schema.parse(req.body);
        const result = await migration_services_1.MigrationService.commitStructuredImport(parsed, req.user.userId, {
            inviteBaseUrl: parsed.invite_base_url
        });
        res.status(201).json(result);
    }
    catch (err) {
        next(err);
    }
});
router.post('/commit-upload', upload.single('file'), rbac_1.requireProjectIsolation, (0, rbac_1.requireProjectPermission)('migration:manage'), async (req, res, next) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded' });
        }
        const projectId = req.body.project_id;
        const rawInviteBaseUrl = req.body.invite_base_url;
        if (!projectId) {
            return res.status(400).json({ error: 'project_id is required' });
        }
        if (rawInviteBaseUrl !== undefined) {
            const urlCheck = httpUrlSchema.safeParse(rawInviteBaseUrl);
            if (!urlCheck.success) {
                return res.status(400).json({ error: 'invite_base_url must be a valid HTTP(S) URL' });
            }
        }
        const inviteBaseUrl = rawInviteBaseUrl;
        const data = migration_services_1.MigrationService.processExcelFile(req.file.buffer);
        const result = await migration_services_1.MigrationService.commitStructuredImport({
            ...data,
            project_id: projectId
        }, req.user.userId, {
            inviteBaseUrl
        });
        res.status(201).json(result);
    }
    catch (err) {
        next(err);
    }
});
router.post('/invitations', rbac_1.requireProjectIsolation, (0, rbac_1.requireProjectPermission)('migration:manage'), async (req, res, next) => {
    try {
        const schema = zod_1.z.object({
            project_id: zod_1.z.string(),
            emails: zod_1.z.array(zod_1.z.string().email()).min(1),
            invite_base_url: httpUrlSchema
        });
        const parsed = schema.parse(req.body);
        const result = await migration_services_1.MigrationService.createInvitationLinks(parsed.project_id, parsed.emails, parsed.invite_base_url);
        res.json(result);
    }
    catch (err) {
        next(err);
    }
});
exports.default = router;
